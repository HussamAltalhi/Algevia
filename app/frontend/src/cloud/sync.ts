// O-09 / CL-004: the sync engine (docs/cloud/OFFLINE_SYNC.md §5–9). Loaded only in a build with an API origin, after
// the owner turned cloud sign-in on. Nothing here runs while the app is closed (no Background Sync).
//
// One cycle, under the Web Lock "algevia-sync" (one runner per browser; other tabs hear about it on the
// BroadcastChannel "algevia-personal"):
//   1. compare favourites, settings, results and items with the records and queue the differences (the mirror);
//   2. push the outbox in creation order, ≤ 50 per request, until it is empty;
//   3. only then pull the change feed from the checkpoint, page by page.
// Rows for the results database are marked when they are recorded and written there afterwards (storeReceived), in this cycle
// or a later one. Unfinished puzzles (Release Z, D-89) are settled and queued before the push and once more after the pull
// (src/cloud/puzzles.ts); what follows from that is pushed at the end.
// Failures never drop queued changes: offline/timeouts/5xx back off (2 s × 2ⁿ ± 20 %, ≤ 15 min); 429/503 honour
// Retry-After; 401 refreshes once, then stops with "sign in to sync"; a 400 stops without retrying; storage that is full
// stops only what has to be stored, and the card says so.
import { API_ORIGIN } from './config.ts';
import { allowDatabase, asStorageError, hasDatabase, StorageError, type StorageProblem } from './idb.ts';
import { withData, withLock } from './lock.ts';
import { showPuzzles, workPuzzles } from './puzzles.ts';
import {
  allRecords,
  applyPage,
  beginCategories,
  CATEGORIES,
  changeConfig,
  configure,
  counts,
  deletionDone,
  deletionOf,
  deletions,
  deviceId,
  forget,
  getMeta,
  getRecord,
  getSyncConfig,
  markTried,
  pullState,
  puzzleConsent,
  puzzleDeleted,
  queueChanges,
  receivedRows,
  rememberDeletion,
  requeueAll,
  setMeta,
  setUnresolved,
  settlePush,
  startSnapshot,
  storedRows,
  takeBatch,
  writeAgain,
  type Category,
  type Effects,
  type LocalChange,
  type LocalRecord,
  type OutboxEntry,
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
  LEARNING_ITEM_KINDS,
  MASS_DELETE_LIMIT,
  MAX_ITEM_BYTES,
  MAX_SESSION_BYTES,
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
  getItem,
  getSession,
  isUnsaved,
  listItems,
  listPuzzles,
  listSessions,
  receive,
  saveAgain,
  type PersonalItem,
  type Received,
} from '../learning/store.ts';
import { isCustom } from '../learning/custom.ts';
import { joinItem } from '../learning/itemmerge.ts';
import { endRank, isOpenPuzzle, type LearningSession } from '../learning/types.ts';
import { docBytes, sendable } from './puzzle-rules.ts';
import { resolveFavorites } from './resolve.ts';
import { deleteDeviceData, dropAccessToken, getAccessToken, CloudError } from './session.ts';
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

/** The owner's separate choices: learning results (D-62), personal items (Release B), unfinished puzzles and learning
 *  progress (Release Z). */
export type Consents = Record<Category, boolean>;
export interface SyncStatus extends Consents {
  state: SyncState;
  pending: number;
  attention: number;
  lastSyncAt: number | null;
  /** error key suffix (sync.err.<code>) for state "error" */
  error: string | null;
  nextRetryAt: number | null;
  massDelete: number;
  persisted: boolean | null;
}
const consentsOf = (cfg: Partial<Consents>): Consents => ({
  results: cfg.results === true,
  items: cfg.items === true,
  puzzles: cfg.puzzles === true,
  learning: cfg.learning === true,
});

let status: SyncStatus = {
  state: 'local_only',
  pending: 0,
  attention: 0,
  lastSyncAt: null,
  error: null,
  nextRetryAt: null,
  massDelete: 0,
  persisted: null,
  ...consentsOf({}),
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

const NOTHING_HERE: Partial<SyncStatus> = { state: 'local_only', pending: 0, attention: 0, ...consentsOf({}) };
export async function refreshCounts(): Promise<void> {
  try {
    if (!(await hasDatabase())) return setStatus(NOTHING_HERE);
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
      ...consentsOf(cfg),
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
    if (!(await hasDatabase().catch(() => true))) return setStatus(NOTHING_HERE); // deleted meanwhile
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
}

// ---------- rows of the account → results database (algevia-results)

/** What went wrong with the storage in this cycle without stopping it. */
let problem: StorageProblem | null = null;
/** This device knows something that the account does not: what arrived met something newer or better here. */
let ahead = false;
/** A step that the others do not depend on: when the storage refuses it, what waits is sent all the same, and the end of the
 *  cycle reports it. */
async function attempt(step: () => Promise<void>): Promise<void> {
  try {
    await step();
  } catch (e) {
    if (!(e instanceof StorageError)) throw e;
    problem ??= e.problem;
  }
}

/** The document of a result or an item, as far as this device knows it (kept on a deletion). */
const docOf = (r: LocalRecord): SessionDoc | ItemDoc | null =>
  'session' in r.data ? r.data.session : 'item' in r.data ? r.data.item : null;
/** What was changed here later than this is not what the account deleted. */
const deletedAt = (r: LocalRecord): number => Math.max(r.changed_at, docOf(r)?.updatedAt ?? 0);

function received(r: LocalRecord): Received[] {
  const id = r.key;
  const session = r.entity === 'practice_session';
  if (r.deleted) return [{ id, doc: { deleted: session ? 'session' : 'item', at: deletedAt(r) } }];
  const doc = docOf(r) as unknown;
  if (!session) return [{ id, doc: { item: doc as PersonalItem } }];
  // An unfinished puzzle is not a result: up to 3.5.1 it was sent as one, now it has a consent of its own (puzzles.ts)
  return isOpenPuzzle(doc as LearningSession) ? [] : [{ id, doc: { session: doc as LearningSession } }];
}

const ROWS_AT_ONCE = 100;
/** Writes the rows that wait into the results database: joined with what is here, never over something newer or better. */
async function storeReceived(): Promise<void> {
  if (problem) return;
  const rows = await receivedRows();
  for (let i = 0; i < rows.length; i += ROWS_AT_ONCE) {
    const part = rows.slice(i, i + ROWS_AT_ONCE);
    const given = part.flatMap(received);
    try {
      if (given.length > 0 && (await receive(given, joinItem))) ahead = true;
    } catch (e) {
      problem = asStorageError(e).problem; // they stay marked
      return;
    }
    await storedRows(part);
  }
}

// ---------- the mirror: LocalStorage and results database → records + outbox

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
  /** Release Z: records of learning progress and bookmarks, the same */
  learning: number;
  learningTooLarge: number;
  /** Release Z: results and items of which the account has a version that this device should have, but does not */
  behind: LocalRecord[];
}
/** What a comparison of the results or of the items finds. */
interface Found {
  changes: LocalChange[];
  tooLarge: number;
  behind: LocalRecord[];
}

/** A result or an item is sent with the time of its last edit, however late it is sent: an old copy never comes before a
 *  later edit or a deletion that the account already has. (queueChanges puts it after the version it continues.) */
const editTime = (updatedAt: number) => Math.min(changeTime(), updatedAt);
/** The account deleted it, and this device will do so, too. What is here once that is done was made afterwards. */
const goingAway = (rec: LocalRecord | undefined, updatedAt: number): boolean =>
  !!rec?.deleted && rec.todo !== undefined && updatedAt <= deletedAt(rec);

/**
 * Learning sessions to upload (D-62): new on this device, changed here after the copy the account has, or with a better end
 * than it has (types.ts, endRank). Never a deletion (those are queued only by an explicit delete in Results History), so a
 * results store that was cleared or is still catching up can never remove or roll back the account's.
 */
async function sessionChanges(records: LocalRecord[]): Promise<Found> {
  const known = new Map<string, LocalRecord>();
  for (const r of records) if (r.entity === 'practice_session') known.set(r.key, r);
  const changes: LocalChange[] = [];
  const behind: LocalRecord[] = [];
  let tooLarge = 0;
  for (const s of await listSessions()) {
    // a puzzle of the owner's own stays on this device (D-88); an unfinished one has a consent of its own (D-89)
    if (isCustom(s) || isOpenPuzzle(s)) continue;
    const rec = known.get(s.id);
    if (goingAway(rec, s.updatedAt)) continue;
    const theirs = rec && !rec.deleted && 'session' in rec.data ? rec.data.session : null;
    if (theirs) {
      // of two ends of the same kind the account's stands, of two unfinished states the later one
      const rank = endRank(s);
      const better = rank - endRank(theirs) || (rank > 0 ? 0 : s.updatedAt - theirs.updatedAt);
      if (better < 0 || (better === 0 && s.updatedAt !== theirs.updatedAt)) behind.push(rec!);
      if (better <= 0) continue;
    }
    const doc = s as unknown as SessionDoc;
    if (docBytes(doc) > MAX_SESSION_BYTES) {
      tooLarge++;
      continue;
    }
    changes.push({
      entity: 'practice_session',
      key: s.id,
      op: 'upsert',
      data: { session: doc },
      changed_at: editTime(s.updatedAt),
      unwritten: isUnsaved(s.id),
    });
  }
  return { changes, tooLarge, behind };
}

type ItemEntity = 'personal_item' | 'learning_item';
/** The entity of an item the server accepts (known kind, well-formed id); null: it stays on this device. */
const itemEntity = (i: Pick<PersonalItem, 'id' | 'kind'>): ItemEntity | null =>
  !ITEM_ID.test(i.id)
    ? null
    : (ITEM_KINDS as readonly string[]).includes(i.kind)
      ? 'personal_item'
      : (LEARNING_ITEM_KINDS as readonly string[]).includes(i.kind)
        ? 'learning_item'
        : null;

/**
 * Items of one entity to upload (Release B, D-63): new on this device, or edited here after the copy the account has.
 * Never a deletion (queued only when the owner deletes an item) and never an item the account deleted unless it was
 * edited here after that deletion — so synchronisation never resurrects a deleted item. Release Z: a record of learning
 * progress that arrived and could not be written here yet is joined with the one here, never replaced by it.
 */
async function itemChanges(records: LocalRecord[], entity: ItemEntity): Promise<Found> {
  const known = new Map<string, LocalRecord>();
  for (const r of records) if (r.entity === entity) known.set(r.key, r);
  const changes: LocalChange[] = [];
  const behind: LocalRecord[] = [];
  let tooLarge = 0;
  for (const here of await listItems()) {
    if (itemEntity(here) !== entity) continue;
    const rec = known.get(here.id);
    if (goingAway(rec, here.updatedAt)) continue;
    const theirs = rec && !rec.deleted && 'item' in rec.data ? (rec.data.item as PersonalItem) : null;
    const it = theirs && rec?.todo && entity === 'learning_item' ? joinItem(here, theirs) : here;
    if (theirs && it.updatedAt < theirs.updatedAt) behind.push(rec!);
    if (theirs && it.updatedAt <= theirs.updatedAt) continue;
    const doc: ItemDoc = { id: it.id, kind: it.kind, updatedAt: it.updatedAt, data: it.data };
    if (docBytes(doc) > MAX_ITEM_BYTES) {
      tooLarge++;
      continue;
    }
    changes.push({
      entity,
      key: it.id,
      op: 'upsert',
      data: { item: doc },
      changed_at: editTime(it.updatedAt),
      unwritten: it !== here || isUnsaved(it.id),
    });
  }
  return { changes, tooLarge, behind };
}

/**
 * Differences between what the app shows (LocalStorage) and the records. Favourites are resolved to full exercise
 * references first (corpus: the published record; generated: regenerated from seed + level); those that cannot be
 * resolved (offline and not downloaded, unknown id) are listed and stay on this device.
 */
export async function planDifferences(
  cfg: Pick<SyncConfig, 'display' | 'prefsAfterPull' | 'results' | 'items' | 'learning'>,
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
  const none: Found = { changes: [], tooLarge: 0, behind: [] };
  const sess = cfg.results ? await sessionChanges(records) : none;
  const its = cfg.items ? await itemChanges(records, 'personal_item') : none;
  const learn = cfg.learning ? await itemChanges(records, 'learning_item') : none;
  changes.push(...sess.changes, ...its.changes, ...learn.changes);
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
    learning: learn.changes.length,
    learningTooLarge: learn.tooLarge,
    behind: [...sess.behind, ...its.behind, ...learn.behind],
  };
}

/** The owner is about to delete a result or an item here. It is remembered first: a running cycle has the lock, and the page can
 *  be closed at any moment. */
export async function deleting(key: string, at: number): Promise<void> {
  const cfg = await configIfAny();
  if (!cfg) return;
  const on = cfg.state === 'on' && cfg.binding === API_ORIGIN;
  await rememberDeletion({ key, at, told: CATEGORIES.filter((c) => on && cfg[c]) });
}
/** It is deleted. */
export async function deleted(): Promise<void> {
  if (!(await configIfAny())) return;
  const news = await withData(queueDeletions, false);
  await refreshCounts();
  if (news) schedule(30_000, 'local');
}

const DELETABLE: [entity: 'practice_session' | ItemEntity, category: Category][] = [
  ['practice_session', 'results'],
  ['personal_item', 'items'],
  ['learning_item', 'learning'],
];
/** Queues what the owner deleted here, as far as the account has it. The result says whether there was anything to tell.
 *  Runs under the lock of the cycle. */
async function queueDeletions(): Promise<boolean> {
  const device = await deviceId();
  let news = false;
  for (const d of await deletions()) {
    const { key } = d;
    const changes: LocalChange[] = [];
    const unsent: string[] = [];
    for (const [entity, category] of DELETABLE) {
      const rec = await getRecord(entity, key);
      const data = rec && !rec.deleted ? deletionOf(rec.data) : null;
      if (!rec || !data) continue;
      const here = await (entity === 'practice_session' ? getSession(key) : getItem(key));
      // made again since, or a later version of another device that a running cycle has written meanwhile: it stays
      if (here && here.updatedAt >= d.at) continue;
      if (d.told.includes(category)) {
        const unwritten = here !== undefined || isUnsaved(key);
        changes.push({ entity, key, op: 'delete', data, changed_at: editTime(d.at), unwritten });
      } else if (rec.rev === 0 && !here) unsent.push(rec.id);
    }
    await queueChanges(changes, device, async (t) => {
      for (const id of unsent) await forget(t, id);
      // an unfinished puzzle of the account ends with it, now or when the owner turns puzzles on again
      const puzzle = await puzzleDeleted(t, key);
      await deletionDone(t, d);
      news ||= puzzle || changes.length > 0;
    });
  }
  return news;
}

/** The owner's choice to sync one more category (or not any more), after sync is already on. It counts at once, also for a
 *  cycle that is running: nothing of a category leaves this device once it is switched off. */
export async function setCategory(category: Category, on: boolean): Promise<void> {
  if (await hasDatabase())
    await changeConfig(
      (cfg) => ({ ...cfg, [category]: on }),
      async (t) => {
        if (on) await beginCategories(t, [category], true);
      },
    );
  await refreshCounts();
  if (category === 'puzzles') {
    // what waits of a puzzle changes only under the lock of the cycle
    await withData(
      () =>
        changeConfig(
          (cfg) => cfg,
          (t) => puzzleConsent(t, on),
        ),
      undefined,
    );
    await refreshCounts();
    await showPuzzles(puzzlesOn());
  }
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
    await writeAgain(t, plan.behind);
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
  /** what this device has of each category; it is uploaded only when the owner ticks that category */
  has: Record<Category, number>;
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
  allowDatabase();
  const cfg = await getSyncConfig();
  const plan = await planDifferences({ display });
  const items = (await listItems()).map(itemEntity); // null: kinds that stay on this device, such as feedback notes
  const { LEARNING_KEYS, DISPLAY_KEYS } = await import('./protocol.ts');
  return {
    has: {
      results: (await listSessions()).filter((s) => !isCustom(s) && !isOpenPuzzle(s)).length,
      items: items.filter((e) => e === 'personal_item').length,
      puzzles: (await listPuzzles()).filter(sendable).length,
      learning: items.filter((e) => e === 'learning_item').length,
    },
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
export async function adopt(opts: { display: boolean; keepAccount: boolean } & Partial<Consents>): Promise<Plan> {
  const chosen = consentsOf(opts);
  allowDatabase();
  const plan = await withLock(async () => {
    const p = await planDifferences({
      display: opts.display,
      prefsAfterPull: opts.keepAccount,
      ...chosen,
    });
    const device = await deviceId();
    const byId = new Map((await allRecords()).map((r) => [r.id, r]));
    await queueChanges([...p.changes, ...removals(p.favRemove, byId)], device, async (t) => {
      const before = await configure(t, (cfg) => ({
        state: 'on',
        display: opts.display,
        adoptedAt: cfg.adoptedAt ?? Date.now(),
        binding: API_ORIGIN,
        prefsAfterPull: opts.keepAccount,
        ...chosen,
      }));
      t.objectStore('meta').put(null, 'mass_delete');
      await puzzleConsent(t, chosen.puzzles);
      const on = CATEGORIES.filter((c) => chosen[c]);
      await beginCategories(
        t,
        on,
        on.some((c) => !before[c]),
      );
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

/** Stops queueing and sending on this device (signed out or turned off), also in a cycle that is running. Records and the
 *  outbox are kept. */
export async function pause(): Promise<void> {
  if (await hasDatabase()) await changeConfig((cfg) => (cfg.state === 'on' ? { ...cfg, state: 'paused' } : cfg));
  clearTimer();
  await refreshCounts();
  await showPuzzles(puzzlesOn());
}

/** "Delete this device's sync data", confirmed by the owner. The app's other tabs are told. */
export async function deleteHere(): Promise<void> {
  clearTimer();
  await deleteDeviceData();
  channel?.postMessage({ type: 'changed' });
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

class Stop extends Error {
  readonly patch: Partial<SyncStatus>;
  constructor(patch: Partial<SyncStatus>) {
    super('stop');
    this.patch = patch;
  }
}

/** A request with the access token; on 401 the token is refreshed once. `body` is asked for when the token is there, right
 *  before the request leaves; null: there is nothing to send, and the answer is null. */
async function authed(path: string, body?: () => Promise<object | null>): Promise<unknown> {
  for (let tries = 0; tries < 2; tries++) {
    const token = await getAccessToken();
    if (token === null) break;
    const content = await body?.();
    if (content === null) return null;
    try {
      return await call(path, token, content);
    } catch (e) {
      if (!(e instanceof HttpError) || e.status !== 401) throw e;
    }
    dropAccessToken(); // revoked elsewhere or a server restore: one refresh, then give up
  }
  throw new Stop({ state: 'auth_required' });
}

// ---------- one cycle

/** Sends what is queued. The result says whether there was anything. */
async function pushAll(device: string): Promise<boolean> {
  for (let guard = 0; guard < 1000; guard++) {
    let batch: OutboxEntry[] = [];
    let epoch = 0;
    let res: unknown;
    try {
      res = await authed('/v1/sync/push', async () => {
        const next = await takeBatch();
        batch = next.entries;
        epoch = next.epoch;
        const mutations = batch.map((e): WireMutation => {
          const base_rev = next.bases.get(e.record_id);
          return {
            id: e.mutation_id,
            entity: e.entity,
            op: e.op,
            changed_at: e.changed_at,
            ...(base_rev === undefined ? {} : { base_rev }),
            data: e.data,
          };
        });
        return batch.length > 0 ? { device_id: device, epoch, mutations } : null;
      });
    } catch (e) {
      if (!(e instanceof Stop)) await markTried(batch);
      throw e;
    }
    if (batch.length === 0) return guard > 0;
    if (!isPushResponse(res)) throw new HttpError(502, null);
    if (res.epoch_changed) {
      if (epoch === 0)
        await setMeta('epoch', res.epoch); // first contact with this server
      else await requeueAll(res.epoch); // the server was restored: re-send, then a snapshot
      continue;
    }
    const { settled } = await settlePush(batch, res.results, applyEffects);
    if (settled === 0 && res.results.length === 0) throw new HttpError(502, null); // no progress: never spin
  }
  return true;
}

async function pullAll(): Promise<void> {
  let done = false;
  for (let guard = 0; guard < 10_000; guard++) {
    // the owner's choices are looked at for every page
    const next = await pullState(done);
    if (!next) return;
    const { cfg, checkpoint, listing } = next;
    if (cfg.state !== 'on') throw new Stop({ state: 'paused' });
    const asked = CATEGORIES.filter((c) => cfg[c]);
    // rows of these two are sent only when they are asked for (an older app does not know them)
    const extra = [...(cfg.puzzles ? ['puzzle_snapshot'] : []), ...(cfg.learning ? ['learning_item'] : [])];
    const also = extra.length > 0 ? `&with=${extra.join(',')}` : '';
    const q = `since=${checkpoint}&limit=${FEED_LIMIT}${listing && checkpoint > 0 ? '&snapshot=1' : ''}${also}`;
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
    if (!isChangesResponse(res)) throw new HttpError(502, null);
    const epoch = await getMeta<number | null>('epoch');
    if (epoch && res.epoch !== epoch) {
      await requeueAll(res.epoch);
      throw new Restart();
    }
    const { again } = await applyPage(res.changes, res, asked, applyEffects);
    done = !res.more && !again;
    await storeReceived();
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

const isOn = (): boolean => !['local_only', 'paused', 'blocked'].includes(status.state);
/** The owner's choice to continue puzzles on other devices is in force (not while sync is paused). */
export const puzzlesOn = (): boolean => status.puzzles && isOn();
/** Puzzles ask for cycles of their own; these keep this distance from the last one. */
const PUZZLE_GAP_MS = 20_000;
/** A timer never waits longer (a clock that was set back would make it wait for ever, or not at all). */
const PUZZLE_MAX_MS = 60 * 60_000;
let lastCycle = 0;
let puzzleTimer: ReturnType<typeof setTimeout> | null = null;
let puzzleAt = Infinity;
/** Runs a cycle for the unfinished puzzles at `at` (the earliest wish wins). Waiting after a failure is not cut short. */
export function puzzleCycle(at: number): void {
  if (!puzzlesOn()) return;
  const when = Math.max(at, lastCycle + PUZZLE_GAP_MS, status.nextRetryAt ?? 0);
  if (when >= puzzleAt) return;
  if (puzzleTimer) clearTimeout(puzzleTimer);
  puzzleAt = when;
  puzzleTimer = setTimeout(
    () => {
      puzzleAt = Infinity;
      puzzleTimer = null;
      void runSync('puzzle');
    },
    Math.min(when - Date.now(), PUZZLE_MAX_MS),
  );
}

let running: Promise<void> | null = null;

/** One full cycle (mirror → push until empty → pull). Safe to call at any time; overlapping calls share one run. */
/** What started the last cycle (diagnostics only: start, online, local, interval, manual, retry, adopt). */
export let lastTrigger = '';
/** What was asked for while a cycle was running and may have come too late for it: a sign-in or sign-out, a choice of the
 *  owner, or a puzzle's state. */
let rerun: string | null = null;
export function runSync(reason: string): Promise<void> {
  if (running) {
    if (reason === 'session' || reason === 'manual' || reason === 'adopt') rerun = reason;
    if (reason === 'puzzle') rerun ??= reason;
    return running;
  }
  lastTrigger = reason;
  running = cycle().finally(() => {
    running = null;
    lastCycle = Date.now();
    const next = rerun;
    rerun = null;
    if (next === 'puzzle') puzzleCycle(0);
    else if (next) void runSync(next);
  });
  return running;
}

async function cycle(): Promise<void> {
  const cfg = await configIfAny().catch(() => null);
  if (!cfg || cfg.state !== 'on') return refreshCounts();
  if (cfg.binding !== API_ORIGIN) return void setStatus({ state: 'blocked' });
  clearTimer();
  /** when a puzzle that is being played should be looked at again */
  let look: number | null = null;
  try {
    await withLock(async () => {
      if (!(await hasDatabase())) throw new Stop({ state: 'local_only' }); // deleted while this cycle waited
      problem = null;
      ahead = false;
      const device = await deviceId();
      const puzzles = () =>
        attempt(async () => {
          const on = (await getSyncConfig()).puzzles === true;
          look = await workPuzzles(device, on, (e) => (problem ??= e.problem));
        });
      // first what was deleted here, what this tab could not store, what arrived earlier, and what changed here
      await attempt(async () => void (await queueDeletions()));
      await saveAgain();
      await storeReceived();
      await attempt(mirror);
      await puzzles();
      if (!navigator.onLine) throw new Stop({ state: 'offline' });
      setStatus({ state: 'syncing', error: null, nextRetryAt: null });
      for (let i = 0; i < 3; i++) {
        try {
          await pushAll(device);
          await pullAll();
          break;
        } catch (e) {
          if (!(e instanceof Restart)) throw e;
        }
      }
      // the account's settings are applied on this device: send only the settings the account did not have
      if ((await getSyncConfig()).prefsAfterPull) {
        await changeConfig((cfg) => ({ ...cfg, prefsAfterPull: false }));
        ahead = true;
      }
      // what arrived is settled with the results, the items and the puzzles of this device; what follows from that is sent,
      // and the answer can be another version again
      const settle = async () => {
        await storeReceived();
        if (!ahead) return false;
        ahead = false;
        await attempt(mirror);
        return true;
      };
      for (let i = 0; i < 3; i++) {
        await settle();
        await puzzles();
        if (!(await pushAll(device))) break;
      }
      if (await settle()) schedule(30_000, 'local'); // the account keeps changing: go on in the next cycle
      if (problem) return;
      await setMeta('last_sync_at', Date.now());
      await setMeta('last_error', null);
    });
    failures = 0;
    channel?.postMessage({ type: 'changed' });
    await refreshCounts();
    await showPuzzles(puzzlesOn()).catch(() => undefined);
    if (!isOn()) return; // paused, or the data deleted, while the last answer was on its way
    setStatus({
      state: problem ? 'error' : status.pending > 0 ? 'pending' : 'synced',
      error: problem ? `storage_${problem}` : null,
      nextRetryAt: null,
    });
    if (look !== null) puzzleCycle(look);
  } catch (e) {
    await refreshCounts();
    await showPuzzles(puzzlesOn()).catch(() => undefined);
    if (!isOn()) return;
    if (e instanceof Stop) {
      // offline, and the storage refused something: "saved on this device" would not be true
      const failed = problem && e.patch.state === 'offline';
      setStatus({ ...(failed ? { state: 'error', error: `storage_${problem}` } : e.patch), nextRetryAt: null });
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
    await withData(mirror, undefined);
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
