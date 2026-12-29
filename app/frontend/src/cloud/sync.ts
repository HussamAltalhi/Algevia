// O-09 / CL-004: the sync engine (docs/cloud/OFFLINE_SYNC.md §5–9). Loaded only in a build with an API origin, after
// the owner turned cloud sign-in on. Nothing here runs while the app is closed (no Background Sync).
//
// One cycle, under the Web Lock "algevia-sync" (one runner per browser; other tabs hear about it on the
// BroadcastChannel "algevia-personal"):
//   1. compare LocalStorage favourites/settings with the records and queue the differences (the mirror);
//   2. push the outbox in creation order, ≤ 100 per request, until it is empty;
//   3. only then pull the change feed from the checkpoint, page by page.
// Failures never drop queued changes: offline/timeouts/5xx back off (2 s × 2ⁿ ± 20 %, ≤ 15 min); 429/503 honour
// Retry-After; 401 refreshes once, then stops with "sign in to sync"; a 400 stops without retrying; a full disk stops
// recording and says so.
import { API_ORIGIN } from './config.ts';
import { hasDatabase, StorageError } from './idb.ts';
import {
  allRecords,
  applyPage,
  counts,
  deviceId,
  getMeta,
  getSyncConfig,
  markTried,
  queueChanges,
  readOutbox,
  requeueAll,
  setMeta,
  setUnresolved,
  settlePush,
  startSnapshot,
  type Effects,
  type LocalChange,
  type LocalRecord,
  type SyncConfig,
} from './local.ts';
import {
  backoff,
  canonical,
  FEED_LIMIT,
  isChangesResponse,
  isPushResponse,
  ITEM_ID,
  ITEM_KINDS,
  MASS_DELETE_LIMIT,
  MAX_ITEM_BYTES,
  MAX_SESSION_BYTES,
  PUSH_BYTES,
  PUSH_LIMIT,
  recordId,
  retryAfterMs,
  syncedKeys,
  TIMEOUT_MS,
  type ItemDoc,
  type PrefKey,
  type SessionDoc,
  type WireMutation,
} from './protocol.ts';
import {
  deleteItem,
  deleteSession,
  listItems,
  listSessions,
  putItem,
  saveSession,
  type PersonalItem,
} from '../learning/store.ts';
import { isCustom } from '../learning/custom.ts';
import type { LearningSession } from '../learning/types.ts';
import { resolveFavorites } from './resolve.ts';
import { dropAccessToken, getAccessToken, CloudError } from './session.ts';
import { changeTime } from './ulid.ts';
import {
  getFavorites,
  getSettings,
  sanitizeSettings,
  setFavorites,
  setSettings,
  type FavRef,
  type Settings,
} from '../settings/store.ts';

// ---------- status (read by the Settings card)

export type SyncState =
  | 'local_only' // never turned on: favourites and settings stay on this device
  | 'paused' // turned off or signed out after it was on: nothing is queued, nothing is sent
  | 'blocked' // data of another API origin: refused, export offered
  | 'auth_required'
  | 'offline'
  | 'syncing'
  | 'synced'
  | 'pending'
  | 'error';

export interface SyncStatus {
  state: SyncState;
  pending: number;
  attention: number;
  lastSyncAt: number | null;
  /** error key suffix (sync.err.<code>) for state "error" */
  error: string | null;
  nextRetryAt: number | null;
  massDelete: number;
  persisted: boolean | null;
  /** D-62: learning results are synced too (the owner's separate choice) */
  results: boolean;
  /** Release B (D-63): personal items are synced too (another separate choice) */
  items: boolean;
}

let status: SyncStatus = {
  state: 'local_only',
  pending: 0,
  attention: 0,
  lastSyncAt: null,
  error: null,
  nextRetryAt: null,
  massDelete: 0,
  persisted: null,
  results: false,
  items: false,
};
const listeners = new Set<() => void>();
export const getStatus = () => status;
export function subscribeStatus(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}
function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  listeners.forEach((f) => f());
}

/** The sync settings, or null while this device has no personal database (sync never turned on here). */
async function configIfAny(): Promise<SyncConfig | null> {
  if (!(await hasDatabase())) return null;
  return getSyncConfig();
}

export async function refreshCounts(): Promise<void> {
  try {
    if (!(await hasDatabase())) return setStatus({ state: 'local_only', pending: 0, attention: 0 });
    const [c, cfg, last, mass, persisted] = await Promise.all([
      counts(),
      getSyncConfig(),
      getMeta<number>('last_sync_at'),
      getMeta<string[] | null>('mass_delete'),
      getMeta<boolean | null>('persisted'),
    ]);
    const base: Partial<SyncStatus> = {
      pending: c.outbox,
      attention: c.attention,
      lastSyncAt: last ?? null,
      massDelete: mass?.length ?? 0,
      persisted: persisted ?? null,
      results: cfg.results === true,
      items: cfg.items === true,
    };
    if (cfg.state === 'off') base.state = 'local_only';
    else if (cfg.state === 'paused') base.state = 'paused';
    else if (cfg.binding !== API_ORIGIN) base.state = 'blocked';
    // 'synced' means confirmed by the server: it is set by a completed cycle (here or in another tab), never assumed
    else if (status.state === 'local_only' || status.state === 'paused') base.state = 'pending';
    else if (status.state === 'synced' && c.outbox > 0) base.state = 'pending';
    else if (status.state === 'pending' && c.outbox === 0 && !cfg.prefsAfterPull && last) base.state = 'synced';
    setStatus(base);
  } catch (e) {
    setStatus({ state: 'error', error: e instanceof StorageError ? `storage_${e.problem}` : 'storage_unavailable' });
  }
}

// ---------- LocalStorage effects of server changes

const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('algevia-personal') : null;

/** Writes server changes into the app's LocalStorage stores (synchronously, inside the IndexedDB transaction). */
export function applyEffects(fx: Effects): void {
  if (fx.favAdd.length + fx.favRemove.length > 0) {
    const remove = new Set(fx.favRemove);
    const list: FavRef[] = getFavorites().filter((f) => !remove.has(f.id));
    const have = new Set(list.map((f) => f.id));
    for (const f of fx.favAdd)
      if (!have.has(f.id)) {
        list.push(f);
        have.add(f.id);
      }
    setFavorites(list);
  }
  if (Object.keys(fx.prefs).length > 0) setSettings(fx.prefs as Partial<Settings>);
  // learning sessions live in their own IndexedDB database: written after this transaction, never sent back
  // (remote: true). If the page closes first, the next pull does not repeat them, but the next mirror never deletes
  // or overwrites a newer server copy with an older local one (planDifferences), and History re-reads on change.
  for (const s of fx.sessions)
    void saveSession(s as unknown as LearningSession, { remote: true }).catch(() => undefined);
  for (const id of fx.sessionRemove) void deleteSession(id, { remote: true }).catch(() => undefined);
  // Release B: personal items likewise (written as received, never sent back)
  for (const it of fx.items) void putItem(it as PersonalItem, { remote: true }).catch(() => undefined);
  for (const id of fx.itemRemove) void deleteItem(id, { remote: true }).catch(() => undefined);
}

// ---------- the mirror: LocalStorage → records + outbox

/** The value the app would show for a synced setting stored as `value` (sanitised exactly like an import). */
const shown = (s: Settings, k: PrefKey, value: unknown) => canonical(sanitizeSettings({ ...s, [k]: value })[k]);

export interface Plan {
  changes: LocalChange[];
  favAdd: number;
  favRemove: string[];
  unresolved: { id: string; reason: string }[];
  prefKeys: PrefKey[];
  /** D-62: learning sessions queued, and those kept on this device because they are larger than the server allows */
  sessions: number;
  sessionsTooLarge: number;
  /** Release B: personal items queued, and those kept on this device because they are too large */
  items: number;
  itemsTooLarge: number;
}

const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).byteLength;

/**
 * Learning sessions to upload (D-62): new on this device, or changed here after the copy the account has. Never
 * a deletion (those are queued only by an explicit delete in Results History) and never an older copy over a newer
 * one, so a results store that was cleared or is still catching up can never remove or roll back the account's.
 */
async function sessionChanges(records: LocalRecord[]): Promise<{ changes: LocalChange[]; tooLarge: number }> {
  const known = new Map<string, LocalRecord>();
  for (const r of records) if (r.entity === 'practice_session') known.set(r.key, r);
  const changes: LocalChange[] = [];
  let tooLarge = 0;
  for (const s of await listSessions()) {
    if (isCustom(s)) continue; // a puzzle of the owner's own stays on this device (D-88)
    const rec = known.get(s.id);
    const theirs = rec && 'session' in rec.data ? rec.data.session : null;
    if (rec?.deleted) continue;
    if (theirs && (theirs.status === 'completed' || s.updatedAt <= theirs.updatedAt)) continue;
    const doc = s as unknown as SessionDoc;
    if (bytes(doc) > MAX_SESSION_BYTES) {
      tooLarge++;
      continue;
    }
    changes.push({
      entity: 'practice_session',
      key: s.id,
      op: 'upsert',
      data: { session: doc },
      changed_at: changeTime(),
    });
  }
  return { changes, tooLarge };
}

/** Items the server accepts (known kind, well-formed id); anything else stays on this device. */
const syncableItem = (i: PersonalItem) => (ITEM_KINDS as readonly string[]).includes(i.kind) && ITEM_ID.test(i.id);

/**
 * Personal items to upload (Release B, D-63): new on this device, or edited here after the copy the account has.
 * Never a deletion (queued only when the owner deletes an item) and never an item the account deleted unless it was
 * edited here after that deletion — so synchronisation never resurrects a deleted item.
 */
async function itemChanges(records: LocalRecord[]): Promise<{ changes: LocalChange[]; tooLarge: number }> {
  const known = new Map<string, LocalRecord>();
  for (const r of records) if (r.entity === 'personal_item') known.set(r.key, r);
  const changes: LocalChange[] = [];
  let tooLarge = 0;
  for (const it of await listItems()) {
    if (!syncableItem(it)) continue;
    const rec = known.get(it.id);
    if (rec?.deleted && it.updatedAt <= rec.changed_at) continue;
    const theirs = rec && !rec.deleted && 'item' in rec.data ? rec.data.item : null;
    if (theirs && it.updatedAt <= theirs.updatedAt) continue;
    const doc: ItemDoc = { id: it.id, kind: it.kind, updatedAt: it.updatedAt, data: it.data };
    if (bytes(doc) > MAX_ITEM_BYTES) {
      tooLarge++;
      continue;
    }
    changes.push({ entity: 'personal_item', key: it.id, op: 'upsert', data: { item: doc }, changed_at: changeTime() });
  }
  return { changes, tooLarge };
}

/**
 * Differences between what the app shows (LocalStorage) and the records. Favourites are resolved to full exercise
 * references first (corpus: the published record; generated: regenerated from seed + level); those that cannot be
 * resolved (offline and not downloaded, unknown id) are listed and stay on this device.
 */
export async function planDifferences(
  cfg: Pick<SyncConfig, 'display' | 'prefsAfterPull' | 'results' | 'items'>,
): Promise<Plan> {
  const records = await allRecords();
  const liveFav = new Map<string, LocalRecord>();
  const prefRec = new Map<string, LocalRecord>();
  for (const r of records) {
    if (r.entity === 'favorite' && !r.deleted) liveFav.set(r.key, r);
    if (r.entity === 'preference') prefRec.set(r.key, r);
  }
  const favs = getFavorites();
  const ids = new Set(favs.map((f) => f.id));
  const { resolved, unresolved } = await resolveFavorites(favs.filter((f) => !liveFav.has(f.id)));
  const now = changeTime();
  const changes: LocalChange[] = resolved.map((r) => ({
    entity: 'favorite',
    key: r.fav.id,
    op: 'upsert',
    data: { exercise: r.ref },
    changed_at: changeTime(),
  }));
  const favRemove = [...liveFav.keys()].filter((id) => !ids.has(id));
  const s = getSettings();
  const prefKeys: PrefKey[] = [];
  for (const k of syncedKeys(cfg.display)) {
    if (cfg.prefsAfterPull) break; // waiting for the account's values (adopt with "keep the account's settings")
    const rec = prefRec.get(k);
    const local = canonical(s[k]);
    const stored = rec && !rec.deleted ? shown(s, k, (rec.data as { value: unknown }).value) : null;
    if (stored === local) continue;
    prefKeys.push(k);
    changes.push({
      entity: 'preference',
      key: k,
      op: 'upsert',
      data: { key: k, value: s[k] },
      changed_at: now,
    });
  }
  const sess = cfg.results ? await sessionChanges(records) : { changes: [], tooLarge: 0 };
  changes.push(...sess.changes);
  const its = cfg.items ? await itemChanges(records) : { changes: [], tooLarge: 0 };
  changes.push(...its.changes);
  return {
    changes,
    favAdd: resolved.length,
    favRemove,
    unresolved,
    prefKeys,
    sessions: sess.changes.length,
    sessionsTooLarge: sess.tooLarge,
    items: its.changes.length,
    itemsTooLarge: its.tooLarge,
  };
}

/** Queues the deletion of a personal item the owner deleted (only if the account has it). */
export async function itemDeleted(id: string, kind: string): Promise<void> {
  const cfg = await configIfAny().catch(() => null);
  if (!cfg || cfg.state !== 'on' || !cfg.items || cfg.binding !== API_ORIGIN) return;
  await withLock(async () => {
    const rec = (await allRecords()).find((r) => r.id === recordId('personal_item', id));
    if (!rec || rec.deleted) return;
    const data = { item: { id, kind, updatedAt: Date.now() } } as { item: ItemDoc };
    await queueChanges(
      [{ entity: 'personal_item', key: id, op: 'delete', data, changed_at: changeTime() }],
      await deviceId(),
    );
  });
  await refreshCounts();
  schedule(30_000, 'local');
}

/** The owner's choice to sync personal items too (Release B), after sync is already on. */
export async function setItemsSync(on: boolean): Promise<void> {
  await withLock(async () => {
    const cfg = await getSyncConfig();
    await setMeta('sync', { ...cfg, items: on } satisfies SyncConfig);
    if (on) await startSnapshot(); // fetch the account's items, which this device skipped while it was off
  });
  await refreshCounts();
  if (on) void runSync('manual');
}

/** Queues the deletion of a learning session the owner deleted in Results History (only if the account has it). */
export async function sessionDeleted(id: string): Promise<void> {
  const cfg = await configIfAny().catch(() => null);
  if (!cfg || cfg.state !== 'on' || !cfg.results || cfg.binding !== API_ORIGIN) return;
  await withLock(async () => {
    const rec = (await allRecords()).find((r) => r.id === recordId('practice_session', id));
    if (!rec || rec.deleted || !('session' in rec.data)) return;
    const s = rec.data.session;
    const data = {
      session: {
        id,
        activity: s.activity,
        mode: s.mode,
        status: s.status,
        startedAt: s.startedAt,
        updatedAt: s.updatedAt,
      },
    } as { session: SessionDoc };
    await queueChanges(
      [{ entity: 'practice_session', key: id, op: 'delete', data, changed_at: changeTime() }],
      await deviceId(),
    );
  });
  await refreshCounts();
  schedule(30_000, 'local');
}

/** The owner's choice to sync learning results too (D-62), after sync is already on. */
export async function setResultsSync(on: boolean): Promise<void> {
  await withLock(async () => {
    const cfg = await getSyncConfig();
    await setMeta('sync', { ...cfg, results: on } satisfies SyncConfig);
    if (on) await startSnapshot(); // fetch the account's results, which this device skipped while it was off
  });
  await refreshCounts();
  if (on) void runSync('manual');
}

function removals(ids: string[], records: Map<string, LocalRecord>): LocalChange[] {
  return ids.flatMap((id) => {
    const r = records.get(recordId('favorite', id));
    return r
      ? [{ entity: 'favorite' as const, key: id, op: 'delete' as const, data: r.data, changed_at: changeTime() }]
      : [];
  });
}

/** Queues what changed locally (step 1 of a cycle, and after every local edit). Mass removals wait for the owner. */
async function mirror(): Promise<void> {
  const cfg = await getSyncConfig();
  if (cfg.state !== 'on' || cfg.binding !== API_ORIGIN) return;
  const plan = await planDifferences(cfg);
  const device = await deviceId();
  const byId = new Map((await allRecords()).map((r) => [r.id, r]));
  let pendingMass: string[] | null = null;
  let dels = plan.favRemove;
  if (dels.length > MASS_DELETE_LIMIT) {
    pendingMass = dels; // e.g. a settings import that replaced every favourite: ask before deleting in the account
    dels = [];
  }
  await queueChanges([...plan.changes, ...removals(dels, byId)], device, async (t) => {
    t.objectStore('meta').put(pendingMass, 'mass_delete');
  });
  await setUnresolved(plan.unresolved);
}

/** The owner confirmed (true) or refused (false) the pending mass removal of favourites. */
export async function resolveMassDelete(confirm: boolean): Promise<void> {
  await withLock(async () => {
    const ids = (await getMeta<string[] | null>('mass_delete')) ?? [];
    const byId = new Map((await allRecords()).map((r) => [r.id, r]));
    const still = ids.filter((id) => !getFavorites().some((f) => f.id === id));
    if (confirm) {
      await queueChanges(removals(still, byId), await deviceId(), async (t) => {
        t.objectStore('meta').put(null, 'mass_delete');
      });
    } else {
      // put them back on this device: the account keeps them
      const back = still.flatMap((id) => {
        const r = byId.get(recordId('favorite', id));
        return r && 'exercise' in r.data ? [r.data.exercise] : [];
      });
      const { favFromRef } = await import('./protocol.ts');
      setFavorites([...getFavorites(), ...back.map(favFromRef)]);
      await setMeta('mass_delete', null);
    }
  });
  await refreshCounts();
  schedule(1_000);
}

// ---------- adoption (first migration, or resuming after a pause)

export interface Preview {
  /** D-62: learning sessions on this device (uploaded only when the owner ticks "also sync learning results") */
  sessions: number;
  /** Release B: personal items on this device (uploaded only when the owner ticks "also sync my workspace") */
  items: number;
  favourites: number;
  favouritesToAdd: number;
  favouritesToRemove: number;
  unresolved: { id: string; reason: string }[];
  learningKeys: PrefKey[];
  displayKeys: PrefKey[];
  alreadyOn: boolean;
}

/** What turning sync on would queue — read-only: nothing is written anywhere. */
export async function preview(display: boolean): Promise<Preview> {
  const cfg = await getSyncConfig();
  const plan = await planDifferences({ display });
  const sessions = (await listSessions()).filter((s) => !isCustom(s)).length; // puzzles of the owner's own are never sent
  const items = (await listItems()).filter(syncableItem).length; // local-only kinds (feedback notes) are never sent
  const { LEARNING_KEYS, DISPLAY_KEYS } = await import('./protocol.ts');
  return {
    sessions,
    items,
    favourites: getFavorites().length,
    favouritesToAdd: plan.favAdd,
    favouritesToRemove: plan.favRemove.length,
    unresolved: plan.unresolved,
    learningKeys: [...LEARNING_KEYS],
    displayKeys: display ? [...DISPLAY_KEYS] : [],
    alreadyOn: cfg.state === 'on',
  };
}

/**
 * The owner's explicit consent: queue this device's favourites and synced settings (one transaction with the new
 * sync state). `keepAccount`: settings are queued with the oldest possible time, so a value the account already has
 * wins and is applied here; otherwise this device's values replace the account's. LocalStorage is not cleared or
 * changed. Running it twice queues nothing new (records already match).
 */
export async function adopt(opts: {
  display: boolean;
  keepAccount: boolean;
  results?: boolean;
  items?: boolean;
}): Promise<Plan> {
  const plan = await withLock(async () => {
    const before = await getSyncConfig();
    const p = await planDifferences({
      display: opts.display,
      prefsAfterPull: opts.keepAccount,
      results: opts.results === true,
      items: opts.items === true,
    });
    const device = await deviceId();
    const byId = new Map((await allRecords()).map((r) => [r.id, r]));
    const cfg: SyncConfig = {
      state: 'on',
      display: opts.display,
      adoptedAt: before.adoptedAt ?? Date.now(),
      binding: API_ORIGIN,
      prefsAfterPull: opts.keepAccount,
      results: opts.results === true,
      items: opts.items === true,
    };
    await queueChanges([...p.changes, ...removals(p.favRemove, byId)], device, async (t) => {
      t.objectStore('meta').put(cfg, 'sync');
      t.objectStore('meta').put(null, 'mass_delete');
      if ((cfg.results && !before.results) || (cfg.items && !before.items)) {
        // results were skipped by earlier pulls on this device: take a snapshot to fetch the account's
        t.objectStore('meta').put(0, 'checkpoint');
        t.objectStore('meta').put({ seen: [] }, 'snapshot');
      }
    });
    await setUnresolved(p.unresolved);
    return p;
  });
  try {
    // ask the browser not to evict this database under storage pressure; the answer is shown in the card
    const persisted = navigator.storage?.persist ? await navigator.storage.persist() : null;
    await setMeta('persisted', persisted);
  } catch {
    /* not supported: shown as unknown */
  }
  await refreshCounts();
  void runSync('adopt');
  return plan;
}

/** Stops queueing and sending on this device (signed out or turned off). Records and the outbox are kept. */
export async function pause(): Promise<void> {
  await withLock(async () => {
    const cfg = await getSyncConfig();
    if (cfg.state === 'on') await setMeta('sync', { ...cfg, state: 'paused' } satisfies SyncConfig);
  });
  clearTimer();
  await refreshCounts();
}

// ---------- network

class HttpError extends Error {
  readonly status: number;
  readonly retryAfter: number | null;
  constructor(status: number, retryAfter: number | null) {
    super(`HTTP ${status}`);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

async function call(path: string, token: string, body?: unknown): Promise<unknown> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${API_ORIGIN}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal: ctl.signal,
    });
  } catch {
    throw new CloudError('network');
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new HttpError(res.status, retryAfterMs(res.headers.get('Retry-After')));
  try {
    return (await res.json()) as unknown;
  } catch {
    throw new HttpError(502, null);
  }
}

/** A request with the access token; on 401 the token is refreshed once. null = the session is over. */
async function authed(path: string, body?: unknown): Promise<unknown | null> {
  const token = await getAccessToken();
  if (token === null) return null;
  try {
    return await call(path, token, body);
  } catch (e) {
    if (!(e instanceof HttpError) || e.status !== 401) throw e;
  }
  dropAccessToken(); // revoked elsewhere or a server restore: one refresh, then give up
  const again = await getAccessToken();
  if (again === null) return null;
  try {
    return await call(path, again, body);
  } catch (e) {
    if (e instanceof HttpError && e.status === 401) return null;
    throw e;
  }
}

// ---------- one cycle

class Stop extends Error {
  readonly patch: Partial<SyncStatus>;
  constructor(patch: Partial<SyncStatus>) {
    super('stop');
    this.patch = patch;
  }
}

async function pushAll(device: string): Promise<void> {
  for (let guard = 0; guard < 1000; guard++) {
    const queued = await readOutbox(PUSH_LIMIT);
    if (queued.length === 0) return;
    // D-62: learning sessions are large; a push stays under PUSH_BYTES (always at least one mutation)
    let size = 0;
    const batch = queued.filter((e, i) => {
      size += bytes(e.data) + 200;
      return i === 0 || size <= PUSH_BYTES;
    });
    const cut = batch.findIndex((_, i) => i > 0 && batch[i] !== queued[i]);
    if (cut > 0) batch.length = cut;
    const epoch = (await getMeta<number | null>('epoch')) ?? 0;
    const mutations: WireMutation[] = batch.map((e) => ({
      id: e.mutation_id,
      entity: e.entity,
      op: e.op,
      changed_at: e.changed_at,
      data: e.data,
    }));
    let res: unknown;
    try {
      res = await authed('/v1/sync/push', { device_id: device, epoch, mutations });
    } catch (e) {
      await markTried(batch);
      throw e;
    }
    if (res === null) throw new Stop({ state: 'auth_required' });
    if (!isPushResponse(res)) throw new HttpError(502, null);
    if (res.epoch_changed) {
      if (epoch === 0)
        await setMeta('epoch', res.epoch); // first contact with this server
      else await requeueAll(res.epoch, device); // the server was restored: re-send, then a snapshot
      continue;
    }
    const { settled } = await settlePush(batch, res.results, applyEffects);
    if (settled === 0 && res.results.length === 0) throw new HttpError(502, null); // no progress: never spin
  }
}

async function pullAll(): Promise<void> {
  for (let guard = 0; guard < 10_000; guard++) {
    const checkpoint = (await getMeta<number>('checkpoint')) ?? 0;
    const snapshot = await getMeta<{ seen: string[] } | null>('snapshot');
    if (checkpoint === 0 && !snapshot) await startSnapshot();
    const q = `since=${checkpoint}&limit=${FEED_LIMIT}${snapshot && checkpoint > 0 ? '&snapshot=1' : ''}`;
    let res: unknown;
    try {
      res = await authed(`/v1/sync/changes?${q}`);
    } catch (e) {
      if (e instanceof HttpError && e.status === 410) {
        await startSnapshot(); // offline longer than the tombstone horizon: take a snapshot
        continue;
      }
      throw e;
    }
    if (res === null) throw new Stop({ state: 'auth_required' });
    if (!isChangesResponse(res)) throw new HttpError(502, null);
    const epoch = await getMeta<number | null>('epoch');
    if (epoch && res.epoch !== epoch) {
      await requeueAll(res.epoch, await deviceId());
      throw new Restart();
    }
    await applyPage(res.changes, res, applyEffects);
    if (!res.more) return;
  }
}

class Restart extends Error {}

let failures = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
function clearTimer() {
  if (timer) clearTimeout(timer);
  timer = null;
}
/** Runs a cycle after `ms` (replacing any later one already planned). */
export function schedule(ms: number, reason = 'timer'): void {
  if (timer && status.nextRetryAt !== null && status.nextRetryAt <= Date.now() + ms) return;
  clearTimer();
  timer = setTimeout(() => void runSync(reason), ms);
}

async function withLock<T>(run: () => Promise<T>): Promise<T> {
  return navigator.locks ? (navigator.locks.request('algevia-sync', run) as Promise<T>) : run();
}

let running: Promise<void> | null = null;

/** One full cycle (mirror → push until empty → pull). Safe to call at any time; overlapping calls share one run. */
/** What started the last cycle (diagnostics only: start, online, local, interval, manual, retry, adopt). */
export let lastTrigger = '';
/** A sign-in (or sign-out) arrived while a cycle was running: that cycle may have started without the session. */
let rerun = false;
export function runSync(reason: string): Promise<void> {
  if (running) {
    if (reason === 'session') rerun = true;
    return running;
  }
  lastTrigger = reason;
  running = cycle().finally(() => {
    running = null;
    if (rerun) {
      rerun = false;
      void runSync('session');
    }
  });
  return running;
}

async function cycle(): Promise<void> {
  const cfg = await configIfAny().catch(() => null);
  if (!cfg || cfg.state !== 'on') return refreshCounts();
  if (cfg.binding !== API_ORIGIN) return void setStatus({ state: 'blocked' });
  clearTimer();
  try {
    await withLock(async () => {
      await mirror();
      if (!navigator.onLine) throw new Stop({ state: 'offline' });
      setStatus({ state: 'syncing', error: null, nextRetryAt: null });
      const device = await deviceId();
      for (let i = 0; i < 3; i++) {
        try {
          await pushAll(device);
          await pullAll();
          break;
        } catch (e) {
          if (!(e instanceof Restart)) throw e;
        }
      }
      const now = await getSyncConfig();
      if (now.prefsAfterPull) {
        // the account's settings are applied on this device: send only the settings the account did not have
        await setMeta('sync', { ...now, prefsAfterPull: false } satisfies SyncConfig);
        await mirror();
        await pushAll(device);
      }
      await setMeta('last_sync_at', Date.now());
      await setMeta('last_error', null);
    });
    failures = 0;
    channel?.postMessage({ type: 'changed' });
    await refreshCounts();
    setStatus({ state: status.pending > 0 ? 'pending' : 'synced', error: null, nextRetryAt: null });
  } catch (e) {
    await refreshCounts();
    if (e instanceof Stop) {
      setStatus({ ...e.patch, nextRetryAt: null });
      return;
    }
    if (e instanceof StorageError) {
      setStatus({ state: 'error', error: `storage_${e.problem}`, nextRetryAt: null });
      return;
    }
    if (e instanceof HttpError && (e.status === 400 || e.status === 413 || e.status === 415)) {
      // a bug or tampering: stop and keep everything queued; no retry loop
      await setMeta('last_error', `http_${e.status}`).catch(() => undefined);
      setStatus({ state: 'error', error: 'rejected_request', nextRetryAt: null });
      return;
    }
    const offline = e instanceof CloudError && e.code === 'network';
    const wait = e instanceof HttpError && e.retryAfter !== null ? e.retryAfter : backoff(failures, Math.random());
    failures++;
    const next = Date.now() + wait;
    setStatus({
      state: offline ? 'offline' : 'error',
      error: offline
        ? null
        : e instanceof HttpError && (e.status === 429 || e.status === 503)
          ? 'unavailable'
          : 'server',
      nextRetryAt: next,
    });
    clearTimer();
    timer = setTimeout(() => void runSync('retry'), wait);
  }
}

/** Queue local edits now (debounced by the caller) and sync 30 s after the last one. */
export async function localChanged(): Promise<void> {
  const cfg = await configIfAny().catch(() => null);
  if (!cfg || cfg.state !== 'on') return;
  try {
    await withLock(mirror);
    await refreshCounts(); // synced → pending only when something was actually queued
  } catch (e) {
    setStatus({ state: 'error', error: e instanceof StorageError ? `storage_${e.problem}` : 'storage_unavailable' });
    return;
  }
  schedule(30_000, 'local');
}

export function onBroadcast(f: () => void): () => void {
  if (!channel) return () => undefined;
  const h = (ev: MessageEvent) => {
    if ((ev.data as { type?: string } | null)?.type === 'changed') f();
  };
  channel.addEventListener('message', h);
  return () => channel.removeEventListener('message', h);
}

export const _test = { resetFailures: () => (failures = 0) };
export type { Effects };
