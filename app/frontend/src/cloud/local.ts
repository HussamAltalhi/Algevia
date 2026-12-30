// O-09 / CL-004: personal records on this device (docs/cloud/OFFLINE_SYNC.md §2–7). Every function here is ONE
// IndexedDB transaction, so a crash or a full disk leaves either the whole change or none of it:
//   - queueChanges: record + outbox entry together (a local edit is durable before anything reports it saved);
//   - settlePush: the server's verdict for a sent batch;
//   - applyPage: one page of the change feed + the checkpoint (the checkpoint never passes an uncommitted page);
//   - requeueAll: after a server restore (epoch change).
// Results and items live in another database, algevia-results. A row of the account that has to be written there is marked
// (`todo`) in the transaction that records it, and the mark goes only when the row is safely there (receivedRows, storedRows):
// a page that closes in between, or storage that is full, costs nothing but time.
// Unfinished puzzles (Release Z, G06, D-89) use the same stores with a record of their own shape; what happens to them is
// decided by the pure rules of puzzle-rules.ts, and src/cloud/puzzles.ts settles them with the stored puzzles.
// LocalStorage (favourites, settings) stays the source the app reads. When the server's data changes it, the
// change is written to LocalStorage first and the IndexedDB transaction commits after: if the page dies in between,
// the next comparison sees a LocalStorage value newer than the record and re-queues it — the same value, never a loss.
import { req, transact, StorageError } from './idb.ts';
import {
  docBytes,
  newPuzzleRecord,
  onMissing,
  onPushed,
  onRestored,
  onRow,
  sending,
  type KeptVersion,
  type PuzzleRecord,
} from './puzzle-rules.ts';
import {
  favFromRef,
  favoriteServerKey,
  PUSH_BYTES,
  PUSH_LIMIT,
  recordId,
  TRASH_DAYS,
  type Change,
  type EndDoc,
  type Entity,
  type ExerciseRef,
  type MutationData,
  type ItemDoc,
  type Op,
  type PushResult,
  type SessionDoc,
  type SnapshotDoc,
} from './protocol.ts';
import { changeTime, ulid } from './ulid.ts';
import type { FavRef } from '../settings/store.ts';

export interface LocalRecord {
  id: string; // "<entity>:<key>": the exercise id, the settings key, the session id or the item id
  entity: Exclude<Entity, 'puzzle_snapshot'>;
  key: string;
  data: MutationData; // favourite: {exercise}; preference: {key, value}; {session}; {item} (kept on tombstones)
  rev: number; // last server rev known for this record; 0 = never confirmed
  changed_at: number;
  device_id: string;
  deleted: boolean;
  /** `changed_at` of the last version the account confirmed. A change made here is later than it, whatever this clock says. */
  known_at?: number;
  /** this version is not written into algevia-results yet (index "todo") */
  todo?: Category;
}

export interface OutboxEntry {
  seq: string; // ULID at creation: push order
  mutation_id: string; // replaced when a newer edit of the same record is merged in (coalescing)
  record_id: string;
  entity: Entity;
  key: string;
  op: Op;
  changed_at: number;
  data: MutationData;
  tries: number;
}

/** copy: a version of a puzzle that was not continued (listed in My Workspace, not here) */
export type AttentionKind = 'rejected' | 'conflict' | 'trash' | 'unresolved' | 'copy';
export interface AttentionItem {
  id: string;
  kind: AttentionKind;
  entity: Entity;
  key: string;
  op: Op;
  data: MutationData | null;
  changed_at: number;
  reason: string;
  at: number;
}

/** What a server change means for LocalStorage. */
export interface Effects {
  favAdd: FavRef[];
  favRemove: string[];
  prefs: Record<string, unknown>;
}
export const noEffects = (): Effects => ({ favAdd: [], favRemove: [], prefs: {} });
const hasEffects = (e: Effects) => e.favAdd.length + e.favRemove.length + Object.keys(e.prefs).length > 0;

/** A server personal item, or null when it is not one (wrong id, not JSON). */
export function parseItem(json: string, key: string): ItemDoc | null {
  try {
    const s = JSON.parse(json) as unknown;
    if (typeof s !== 'object' || s === null || Array.isArray(s)) return null;
    const d = s as ItemDoc;
    return d.id === key && typeof d.updatedAt === 'number' && typeof d.kind === 'string' ? d : null;
  } catch {
    return null;
  }
}

/** A server session document, or null when it is not one (wrong id, not JSON). */
export function parseSession(json: string, key: string): SessionDoc | null {
  try {
    const s = JSON.parse(json) as unknown;
    if (typeof s !== 'object' || s === null || Array.isArray(s)) return null;
    const d = s as SessionDoc;
    return d.id === key && typeof d.updatedAt === 'number' && typeof d.status === 'string' ? d : null;
  } catch {
    return null;
  }
}

export interface SyncConfig {
  /** off: never adopted (local only); on: mirror + sync; paused: signed out or stopped — nothing is queued */
  state: 'off' | 'on' | 'paused';
  display: boolean;
  adoptedAt: number | null;
  /** API origin this data was synced with; a different one is refused (no merging across accounts) */
  binding: string | null;
  /**
   * "Keep the account's settings": this device's settings are held back until the first complete pull has applied
   * the account's values; then only the keys the account does not have are sent (with the current time).
   */
  prefsAfterPull?: boolean;
  /** D-62: learning results (practice, test and puzzle sessions) are synced too — the owner's separate choice */
  results?: boolean;
  /** Release B (D-63): personal items (review marks, goals, settings, collections, notes, test templates) are synced
   *  too — a separate choice, never implied by another one */
  items?: boolean;
  /** Release Z (D-89): unfinished puzzles can be continued on the owner's other devices — a separate choice */
  puzzles?: boolean;
  /** Release Z (D-89): lesson progress, flashcard reviews, diagnostics, revision sessions and bookmarks — a separate choice */
  learning?: boolean;
}
/** The categories with a consent of their own. */
export type Category = 'results' | 'items' | 'puzzles' | 'learning';
export const CATEGORIES: readonly Category[] = ['results', 'items', 'puzzles', 'learning'];
const CATEGORY_OF: Partial<Record<Entity, Category>> = {
  practice_session: 'results',
  personal_item: 'items',
  puzzle_snapshot: 'puzzles',
  learning_item: 'learning',
};
/** Rows of a category the owner did not choose on this device are neither sent, counted nor applied. */
const allowed = (cfg: SyncConfig, e: Entity): boolean => {
  const c = CATEGORY_OF[e];
  return c === undefined || cfg[c] === true;
};
export const DEFAULT_SYNC: SyncConfig = { state: 'off', display: false, adoptedAt: null, binding: null };
const configIn = async (t: IDBTransaction): Promise<SyncConfig> => ({
  ...DEFAULT_SYNC,
  ...((await req(t.objectStore('meta').get('sync'))) as SyncConfig | undefined),
});

export interface LocalChange {
  entity: LocalRecord['entity'];
  key: string;
  op: Op;
  data: MutationData;
  changed_at: number;
  /** algevia-results does not have this version: it is to be written there, like a row of the account */
  unwritten?: boolean;
}

// ---------- meta

export type MetaKey =
  | 'device_id'
  | 'epoch'
  | 'checkpoint'
  | 'snapshot'
  | 'renew'
  | 'sync'
  | 'last_sync_at'
  | 'last_error'
  | 'mass_delete'
  | 'deletions'
  | 'persisted';

export async function getMeta<T>(key: MetaKey): Promise<T | undefined> {
  return transact(['meta'], 'readonly', async (t) => (await req(t.objectStore('meta').get(key))) as T | undefined);
}
export async function setMeta(key: MetaKey, value: unknown): Promise<void> {
  await transact(['meta'], 'readwrite', async (t) => {
    await req(t.objectStore('meta').put(value, key));
  });
}

/** This browser's random device id (created once; used only as a tie-break and label). */
export async function deviceId(): Promise<string> {
  return transact(['meta'], 'readwrite', async (t) => {
    const s = t.objectStore('meta');
    const id = (await req(s.get('device_id'))) as string | undefined;
    if (id) return id;
    const created = ulid();
    await req(s.put(created, 'device_id'));
    return created;
  });
}

export const getSyncConfig = (): Promise<SyncConfig> => transact(['meta'], 'readonly', configIn);

/** Changes the sync settings in the transaction that reads them: a choice of the owner is never overwritten by a cycle that is
 *  running, nor the other way round. It counts at once, because every batch and every page looks at them again. The result
 *  is what they were. */
export async function configure(t: IDBTransaction, f: (cfg: SyncConfig) => SyncConfig): Promise<SyncConfig> {
  const before = await configIn(t);
  await req(t.objectStore('meta').put(f(before), 'sync'));
  return before;
}
export async function changeConfig(
  f: (cfg: SyncConfig) => SyncConfig,
  extra?: (t: IDBTransaction) => Promise<void>,
): Promise<void> {
  await transact(['records', 'outbox', 'meta'], 'readwrite', async (t) => {
    await configure(t, f);
    if (extra) await extra(t);
  });
}

/** Categories that were off until now, or not kept up to date while sync was paused. Rows of the account were skipped
 *  (`fresh`: it is listed again), and what was deleted here was not reported: what is known of the account is written into
 *  algevia-results once more. */
export async function beginCategories(
  t: IDBTransaction,
  categories: readonly Category[],
  fresh: boolean,
): Promise<void> {
  const all = (await req(t.objectStore('records').getAll())) as StoredRecord[];
  const known = (r: StoredRecord) => categories.includes(CATEGORY_OF[r.entity]!);
  await writeAgain(t, all.filter(known));
  if (fresh) await req(t.objectStore('meta').put(true, 'renew'));
}

/** The account's version of these results and items (with a change of this device that waits to be sent) is not what
 *  algevia-results holds: it is written there again. */
export async function writeAgain(t: IDBTransaction, recs: readonly { id: string }[]): Promise<void> {
  const records = t.objectStore('records');
  for (const { id } of recs) {
    const rec = (await req(records.get(id))) as StoredRecord | undefined;
    if (!rec || isPuzzle(rec) || rec.deleted || rec.rev === 0 || rec.todo) continue;
    await req(records.put({ ...rec, todo: CATEGORY_OF[rec.entity] } satisfies LocalRecord));
  }
}

// ---------- reads

type StoredRecord = LocalRecord | PuzzleRecord;
const isPuzzle = (r: StoredRecord): r is PuzzleRecord => r.entity === 'puzzle_snapshot';
/** All ids that begin with `prefix`. */
const startingWith = (prefix: string) => IDBKeyRange.bound(prefix, `${prefix}\uffff`);

/** Every record except the unfinished puzzles (puzzleRows). */
export async function allRecords(): Promise<LocalRecord[]> {
  return transact(['records'], 'readonly', async (t) =>
    ((await req(t.objectStore('records').getAll())) as StoredRecord[]).filter((r): r is LocalRecord => !isPuzzle(r)),
  );
}

export const getRecord = (entity: LocalRecord['entity'], key: string): Promise<LocalRecord | undefined> =>
  transact(
    ['records'],
    'readonly',
    async (t) => (await req(t.objectStore('records').get(recordId(entity, key)))) as LocalRecord | undefined,
  );

/** The account's version of some learning sessions and the device it came from, as far as this device knows them. */
export async function sessionsKnown(ids: string[]): Promise<Map<string, { session: SessionDoc; device: string }>> {
  const out = new Map<string, { session: SessionDoc; device: string }>();
  if (ids.length > 0)
    await transact(['records'], 'readonly', async (t) => {
      for (const id of ids) {
        const r = (await req(t.objectStore('records').get(recordId('practice_session', id)))) as
          LocalRecord | undefined;
        if (r && !r.deleted && 'session' in r.data) out.set(id, { session: r.data.session, device: r.device_id });
      }
    });
  return out;
}

/** What is waiting to be sent or to be written here (only of the categories the owner chose), what needs the owner, and all
 *  records. */
export async function counts(): Promise<{ outbox: number; attention: number; records: number }> {
  return transact(['outbox', 'attention', 'records', 'meta'], 'readonly', async (t) => {
    const cfg = await configIn(t);
    let outbox = await req(t.objectStore('outbox').count());
    for (const e of Object.keys(CATEGORY_OF) as Entity[])
      if (!allowed(cfg, e))
        outbox -= await req(
          t
            .objectStore('outbox')
            .index('record')
            .count(startingWith(`${e}:`)),
        );
    for (const c of CATEGORIES) if (cfg[c]) outbox += await req(t.objectStore('records').index('todo').count(c));
    const attention = t.objectStore('attention');
    return {
      outbox,
      attention: (await req(attention.count())) - (await req(attention.count(startingWith('copy:')))),
      records: await req(t.objectStore('records').count()),
    };
  });
}

export async function attentionItems(): Promise<AttentionItem[]> {
  return transact(['attention'], 'readonly', async (t) =>
    ((await req(t.objectStore('attention').getAll())) as AttentionItem[]).filter((x) => x.kind !== 'copy'),
  );
}

// ---------- local edits

async function queueIn(t: IDBTransaction, c: LocalChange, device: string): Promise<void> {
  const records = t.objectStore('records');
  const id = recordId(c.entity, c.key);
  const old = (await req(records.get(id))) as LocalRecord | undefined;
  let known_at = old?.known_at;
  // a record from before Release Z: its time is that of the account unless a change of this device waits
  if (known_at === undefined && old && old.rev > 0)
    if ((await req(t.objectStore('outbox').index('record').count(id))) === 0) known_at = old.changed_at;
  const changed_at = Math.max(c.changed_at, (known_at ?? -1) + 1);
  const todo = c.unwritten ? CATEGORY_OF[c.entity] : undefined;
  await req(
    records.put({
      id,
      entity: c.entity,
      key: c.key,
      data: c.data,
      rev: old?.rev ?? 0,
      changed_at,
      device_id: device,
      deleted: c.op === 'delete',
      ...(known_at === undefined ? {} : { known_at }),
      ...(todo ? { todo } : {}),
    } satisfies LocalRecord),
  );
  await enqueue(t, { ...c, changed_at });
}

/** The outbox entry of a change; a record never has more than one. */
async function enqueue(t: IDBTransaction, c: Omit<LocalChange, 'entity'> & { entity: Entity }): Promise<void> {
  const outbox = t.objectStore('outbox');
  const id = recordId(c.entity, c.key);
  const pending = (await req(outbox.index('record').getAll(id))) as OutboxEntry[];
  const earliest = pending.sort((a, b) => (a.seq < b.seq ? -1 : 1))[0];
  if (earliest) {
    // coalesce into the earliest entry: its position is kept, its content and mutation id become the newest
    // (a new id, so a result for the older content that was already in flight cannot remove the newer one)
    await req(
      outbox.put({ ...earliest, mutation_id: ulid(), op: c.op, data: c.data, changed_at: c.changed_at, tries: 0 }),
    );
    for (const extra of pending.slice(1)) await req(outbox.delete(extra.seq));
  } else {
    const seq = ulid();
    await req(
      outbox.add({
        seq,
        mutation_id: ulid(),
        record_id: id,
        entity: c.entity,
        key: c.key,
        op: c.op,
        changed_at: c.changed_at,
        data: c.data,
        tries: 0,
      } satisfies OutboxEntry),
    );
  }
}

/** Writes each record and its outbox entry in one transaction (all of them, or none). */
export async function queueChanges(
  changes: LocalChange[],
  device: string,
  extra?: (t: IDBTransaction) => Promise<void>,
) {
  if (changes.length === 0 && !extra) return;
  await transact(['records', 'outbox', 'attention', 'meta'], 'readwrite', async (t) => {
    for (const c of changes) await queueIn(t, c, device);
    if (extra) await extra(t);
  });
}

// ---------- deletions that wait for their turn

/** What the owner deletes here. It is remembered before it is gone and queued under the lock of the sync cycle: when the page is
 *  closed meanwhile, the next cycle does what is left. */
export interface Deletion {
  key: string;
  at: number;
  /** The categories that were on. In the others the account hears nothing of it, and keeps what it has. */
  told: Category[];
}
const deletionsIn = async (t: IDBTransaction): Promise<Deletion[]> =>
  ((await req(t.objectStore('meta').get('deletions'))) as Deletion[] | undefined) ?? [];

export const deletions = (): Promise<Deletion[]> => transact(['meta'], 'readonly', deletionsIn);
export async function rememberDeletion(d: Deletion): Promise<void> {
  await transact(['meta'], 'readwrite', async (t) => {
    await req(t.objectStore('meta').put([...(await deletionsIn(t)), d], 'deletions'));
  });
}
/** It is queued, or there is nothing to tell. */
export async function deletionDone(t: IDBTransaction, d: Deletion): Promise<void> {
  const left = (await deletionsIn(t)).filter((x) => x.key !== d.key || x.at !== d.at);
  await req(t.objectStore('meta').put(left, 'deletions'));
}

// ---------- sending

/** The oldest queued changes of the categories the owner chose. */
async function oldest(t: IDBTransaction, cfg: SyncConfig, limit: number): Promise<OutboxEntry[]> {
  const found: OutboxEntry[] = [];
  let after: IDBKeyRange | null = null;
  for (;;) {
    const part = (await req(t.objectStore('outbox').getAll(after, limit))) as OutboxEntry[];
    found.push(...part.filter((e) => allowed(cfg, e.entity)));
    if (part.length < limit || found.length >= limit) return found.slice(0, limit);
    after = IDBKeyRange.lowerBound(part[part.length - 1]!.seq, true);
  }
}

export interface Batch {
  epoch: number;
  entries: OutboxEntry[];
  /** the revision that a change of a puzzle or of learning progress continues, by record */
  bases: Map<string, number>;
}
/** The next batch, taken right before it leaves: a consent that was withdrawn a moment ago counts, and nothing is sent while
 *  sync is paused. The states of puzzles are remembered, so that a lost answer is recognised later. */
export async function takeBatch(): Promise<Batch> {
  return transact(['records', 'outbox', 'meta'], 'readwrite', async (t) => {
    const cfg = await configIn(t);
    const epoch = ((await req(t.objectStore('meta').get('epoch'))) as number | null | undefined) ?? 0;
    const batch: Batch = { epoch, entries: [], bases: new Map() };
    if (cfg.state !== 'on') return batch;
    // D-62: learning sessions are large; a push stays under PUSH_BYTES (always at least one mutation)
    let size = 0;
    for (const e of await oldest(t, cfg, PUSH_LIMIT)) {
      size += docBytes(e.data) + 200;
      if (batch.entries.length > 0 && size > PUSH_BYTES) break;
      batch.entries.push(e);
      if (e.entity !== 'puzzle_snapshot' && e.entity !== 'learning_item') continue;
      const records = t.objectStore('records');
      const rec = (await req(records.get(e.record_id))) as StoredRecord | undefined;
      batch.bases.set(e.record_id, rec?.rev ?? 0);
      if (rec && isPuzzle(rec))
        await req(records.put(sending(rec, (e.data as { snapshot: SnapshotDoc | EndDoc }).snapshot)));
    }
    return batch;
  });
}

// ---------- applying server rows

function localKeyOf(c: Change): string {
  if (c.entity === 'favorite' && c.data && 'exercise' in c.data) return c.data.exercise.exercise_id;
  return c.key;
}

/** Writes a server row into a record. What it means for LocalStorage is added to `fx`; a row for algevia-results is marked. */
async function applyServerRow(t: IDBTransaction, c: Change, fx: Effects): Promise<void> {
  if (c.entity === 'puzzle_snapshot') return; // parked and settled by its own rules
  const records = t.objectStore('records');
  const key = localKeyOf(c);
  const id = recordId(c.entity, key);
  const old = (await req(records.get(id))) as LocalRecord | undefined;
  const todo = CATEGORY_OF[c.entity];
  let data: MutationData;
  // (a deletion keeps the document that was known: its time tells whether the one stored here is the deleted one)
  if (c.entity === 'personal_item' || c.entity === 'learning_item') {
    const doc = c.deleted ? null : parseItem((c.data as { item_json: string }).item_json, key);
    if (!c.deleted && !doc) return;
    const kind = c.entity === 'personal_item' ? 'pref' : 'lesson';
    data = doc ? { item: doc } : (old?.data ?? { item: { id: key, kind, updatedAt: 0 } });
  } else if (c.entity === 'practice_session') {
    const doc = c.deleted ? null : parseSession((c.data as { session_json: string }).session_json, key);
    if (!c.deleted && !doc) return; // not a session document: ignored (the shape check makes this unreachable)
    data = doc ? { session: doc } : (old?.data ?? { session: { id: key, updatedAt: 0, status: 'completed' } });
  } else if (c.entity === 'favorite') {
    const exercise = (c.data as { exercise: ExerciseRef }).exercise;
    data = { exercise };
    // the latest row for an id decides (a push can settle two mutations of one favourite)
    fx.favAdd = fx.favAdd.filter((f) => f.id !== key);
    fx.favRemove = fx.favRemove.filter((id) => id !== key);
    if (c.deleted) fx.favRemove.push(key);
    else fx.favAdd.push(favFromRef(exercise));
  } else {
    const value = c.deleted
      ? (old?.data as { value?: unknown } | undefined)?.value
      : (c.data as { value: unknown }).value;
    data = { key: c.key, value };
    if (!c.deleted) fx.prefs[c.key] = value;
  }
  await req(
    records.put({
      id,
      entity: c.entity,
      key,
      data,
      rev: c.rev,
      changed_at: c.changed_at,
      device_id: c.device_id,
      deleted: c.deleted,
      known_at: c.changed_at,
      ...(todo ? { todo } : {}),
    } satisfies LocalRecord),
  );
}

/** Rows of the account that are not written into algevia-results yet, of the categories the owner chose. */
export async function receivedRows(): Promise<LocalRecord[]> {
  return transact(['records', 'meta'], 'readonly', async (t) => {
    const cfg = await configIn(t);
    const rows: LocalRecord[] = [];
    for (const c of CATEGORIES)
      if (cfg[c]) rows.push(...((await req(t.objectStore('records').index('todo').getAll(c))) as LocalRecord[]));
    return rows;
  });
}
/** They are written there. */
export async function storedRows(rows: readonly LocalRecord[]): Promise<void> {
  if (rows.length === 0) return;
  await transact(['records'], 'readwrite', async (t) => {
    const records = t.objectStore('records');
    for (const r of rows) {
      const now = (await req(records.get(r.id))) as LocalRecord | undefined;
      if (!now?.todo || now.rev !== r.rev || now.changed_at !== r.changed_at) continue; // another version came meanwhile
      const { todo: _done, ...rest } = now;
      void _done;
      await req(records.put(rest satisfies LocalRecord));
    }
  });
}

/**
 * Settles a pushed batch with the server's results. An entry is removed only when the result is for the mutation
 * id it still carries (a newer edit merged in meanwhile keeps it queued). Superseded rows are applied unless a newer
 * local edit is pending; rejected mutations move to "needs attention" — nothing is dropped silently.
 */
export async function settlePush(
  sent: OutboxEntry[],
  results: PushResult[],
  applyEffects: (fx: Effects) => void,
): Promise<{ settled: number }> {
  const bySent = new Map(sent.map((e) => [e.mutation_id, e]));
  return transact(['records', 'outbox', 'attention'], 'readwrite', async (t) => {
    const outbox = t.objectStore('outbox');
    const records = t.objectStore('records');
    const attention = t.objectStore('attention');
    const fx = noEffects();
    let settled = 0;
    for (const r of results) {
      const entry = bySent.get(r.id);
      if (!entry) continue;
      const now = (await req(outbox.get(entry.seq))) as OutboxEntry | undefined;
      const same = now !== undefined && now.mutation_id === r.id;
      if (entry.entity === 'puzzle_snapshot') {
        const rec = (await req(records.get(entry.record_id))) as PuzzleRecord | undefined;
        if (!same || !rec) continue; // (the queue of a puzzle changes only under the lock of the sync cycle)
        const out = onPushed(rec, (entry.data as { snapshot: SnapshotDoc | EndDoc }).snapshot, r);
        await req(records.put(out.rec));
        if (out.keep) continue;
        await req(outbox.delete(entry.seq));
        settled++;
        continue;
      }
      if (same) {
        await req(outbox.delete(entry.seq));
        settled++;
      }
      const rec = (await req(records.get(entry.record_id))) as LocalRecord | undefined;
      if (r.status === 'applied' || r.status === 'duplicate') {
        if (rec && r.rev > rec.rev)
          await req(records.put({ ...rec, rev: r.rev, known_at: entry.changed_at } satisfies LocalRecord));
      } else if (r.status === 'superseded') {
        // (edited again meanwhile: the answer to that change decides. The record must not claim to know this row until then)
        if (same) await applyServerRow(t, r.current, fx);
      } else if (r.status === 'rejected') {
        await req(
          attention.put({
            id: r.id,
            kind: 'rejected',
            entity: entry.entity,
            key: entry.key,
            op: entry.op,
            data: entry.data,
            changed_at: entry.changed_at,
            reason: r.reason,
            at: Date.now(),
          } satisfies AttentionItem),
        );
      }
    }
    if (hasEffects(fx)) applyEffects(fx);
    return { settled };
  });
}

/** Counts a failed attempt on each sent entry (shown to the owner; the entries stay queued). */
export async function markTried(sent: OutboxEntry[]): Promise<void> {
  await transact(['outbox'], 'readwrite', async (t) => {
    const outbox = t.objectStore('outbox');
    for (const e of sent) {
      const now = (await req(outbox.get(e.seq))) as OutboxEntry | undefined;
      if (now) await req(outbox.put({ ...now, tries: now.tries + 1 }));
    }
  });
}

/** A complete listing of what the account has (a snapshot, since=0), while its pages are read. */
interface Listing {
  /** the records that came */
  seen: string[];
  /** the categories whose rows were in every page so far and were applied (missing until the first page is) */
  covers?: Category[];
  /** the account's newest revision when the first page was read: what changed since then is asked for afterwards */
  from?: number;
}

/**
 * Applies one change-feed page and advances the checkpoint in the same transaction. A change is skipped when the
 * record has a queued local edit (that edit is pushed next and its result settles the record) or when the record
 * already has this rev. `asked`: the categories that were chosen when the page was requested.
 *
 * At the end of a listing, records that did not come and have no queued edit are settled. Results and items are sent once
 * more as the account had them, with their old time: the answer says whether they were deleted there (then they are
 * deleted here, too) or the account merely lost them (then it has them back). Favourites and settings move to the trash
 * list for 30 days instead of being deleted. `again`: the account changed while it was listed, so the changes since then
 * have to be asked for.
 */
export async function applyPage(
  changes: Change[],
  page: { next: number; more: boolean; epoch: number; rev?: number },
  asked: readonly Category[],
  applyEffects: (fx: Effects) => void,
): Promise<{ applied: number; trashed: number; again: boolean }> {
  return transact(['records', 'outbox', 'attention', 'meta'], 'readwrite', async (t) => {
    const records = t.objectStore('records');
    const outbox = t.objectStore('outbox');
    const meta = t.objectStore('meta');
    const fx = noEffects();
    const listing = (await req(meta.get('snapshot'))) as Listing | null | undefined;
    const seen = listing ? new Set(listing.seen) : null;
    // D-62: rows of a category are applied only on a device where the owner chose it (turning it on later takes a
    // snapshot, so nothing skipped here is missed)
    const cfg = await configIn(t);
    const before = listing?.covers;
    const covers = CATEGORIES.filter((c) => cfg[c] && asked.includes(c) && (!before || before.includes(c)));
    const from = before ? listing?.from : page.rev;
    const device = (await req(meta.get('device_id'))) as string;
    let applied = 0;
    for (const c of changes) {
      if (!allowed(cfg, c.entity)) continue;
      const id = recordId(c.entity, localKeyOf(c));
      seen?.add(id);
      if (c.entity === 'puzzle_snapshot') {
        const old = (await req(records.get(id))) as PuzzleRecord | undefined;
        if (!old && c.deleted) continue; // over, and never known here: nothing to remember
        const parked = onRow(old ?? newPuzzleRecord(c.key, device), c);
        if (parked === old) continue;
        await req(records.put(parked));
        applied++;
        continue;
      }
      if ((await req(outbox.index('record').count(id))) > 0) continue;
      const rec = (await req(records.get(id))) as LocalRecord | undefined;
      if (rec && rec.rev >= c.rev) continue;
      await applyServerRow(t, c, fx);
      applied++;
    }
    let trashed = 0;
    if (seen && !page.more) {
      const all = (await req(records.getAll())) as StoredRecord[];
      for (const rec of all) {
        const category = CATEGORY_OF[rec.entity];
        if (seen.has(rec.id) || (category && !covers.includes(category))) continue;
        if (isPuzzle(rec)) {
          await req(records.put(onMissing(rec)));
          continue;
        }
        if (rec.deleted || rec.rev === 0) continue;
        if ((await req(outbox.index('record').count(rec.id))) > 0) continue;
        if (category) {
          const { entity, key, data } = rec;
          await enqueue(t, { entity, key, op: 'upsert', data, changed_at: rec.known_at ?? rec.changed_at });
          continue;
        }
        await req(
          t.objectStore('attention').put({
            id: `trash:${rec.id}`,
            kind: 'trash',
            entity: rec.entity,
            key: rec.key,
            op: 'upsert',
            data: rec.data,
            changed_at: rec.changed_at,
            reason: 'not_on_server',
            at: Date.now(),
          } satisfies AttentionItem),
        );
        await req(records.delete(rec.id));
        if (rec.entity === 'favorite') fx.favRemove.push(rec.key);
        trashed++;
      }
      await req(meta.put(null, 'snapshot'));
    } else if (seen) {
      await req(meta.put({ seen: [...seen], covers, from } satisfies Listing, 'snapshot'));
    }
    const listed = seen && !page.more;
    await req(meta.put(listed ? (from ?? page.next) : page.next, 'checkpoint'));
    await req(meta.put(page.epoch, 'epoch'));
    if (hasEffects(fx)) applyEffects(fx);
    return { applied, trashed, again: !!listed && page.rev !== from };
  });
}

/** Starts a snapshot (first sync, a category switched on, `410 checkpoint_expired`, server restore): checkpoint 0, nothing
 *  seen yet. */
async function beginListing(t: IDBTransaction): Promise<void> {
  const meta = t.objectStore('meta');
  await req(meta.put(0, 'checkpoint'));
  await req(meta.put({ seen: [] } satisfies Listing, 'snapshot'));
  await req(meta.delete('renew'));
}
export const startSnapshot = (): Promise<void> => transact(['meta'], 'readwrite', beginListing);

/** What the next request of a pull needs, or null when there is nothing more to ask for (`done`: the last answer was
 *  complete). A listing begins here when it is due: for a category that was switched on only once the changes since the
 *  checkpoint are here, so that what was deleted meanwhile arrives as a deletion. */
export async function pullState(
  done: boolean,
): Promise<{ cfg: SyncConfig; checkpoint: number; listing: boolean } | null> {
  return transact(['meta'], 'readwrite', async (t) => {
    const meta = t.objectStore('meta');
    const cfg = await configIn(t);
    const renew = done && (await req(meta.get('renew'))) === true;
    if (done && !renew) return null;
    const checkpoint = ((await req(meta.get('checkpoint'))) as number | undefined) ?? 0;
    const listing = (await req(meta.get('snapshot'))) as Listing | null | undefined;
    // (one that an older version of the app began does not say what it covers: it starts again)
    if (!renew && (listing ? checkpoint === 0 || listing.covers : checkpoint > 0))
      return { cfg, checkpoint, listing: !!listing };
    await beginListing(t);
    return { cfg, checkpoint: 0, listing: true };
  });
}

/** What the account has to know of something that was deleted; null: this device never knew enough of it. */
export function deletionOf(data: MutationData): MutationData | null {
  if ('session' in data) {
    const { id, activity, mode, status, startedAt, updatedAt } = data.session;
    return typeof activity === 'string' ? { session: { id, activity, mode, status, startedAt, updatedAt } } : null;
  }
  if ('item' in data) return { item: { id: data.item.id, kind: data.item.kind, updatedAt: data.item.updatedAt } };
  return data;
}

/**
 * Server restored (new epoch, docs/cloud/OFFLINE_SYNC.md §7): every local record without a queued edit is queued
 * again with its original time, so whatever the restore lost is re-sent (last-writer-wins keeps newer server rows);
 * then a snapshot replaces the checkpoint. The outbox itself is kept as it is, and so are the records: the revisions
 * they know are above those of the restored rows.
 */
export async function requeueAll(epoch: number): Promise<number> {
  return transact(['records', 'outbox', 'meta', 'attention'], 'readwrite', async (t) => {
    const all = (await req(t.objectStore('records').getAll())) as StoredRecord[];
    let n = 0;
    for (const rec of all) {
      if (isPuzzle(rec)) {
        await req(t.objectStore('records').put(onRestored(rec))); // sent again by the plan that follows
        continue;
      }
      if ((await req(t.objectStore('outbox').index('record').count(rec.id))) > 0) continue;
      const { entity, key, changed_at } = rec;
      const data = rec.deleted ? deletionOf(rec.data) : rec.data;
      if (!data) continue; // the device that deleted it tells the account again
      await enqueue(t, { entity, key, op: rec.deleted ? 'delete' : 'upsert', data, changed_at });
      n++;
    }
    await req(t.objectStore('meta').put(epoch, 'epoch'));
    await beginListing(t);
    return n;
  });
}

// ---------- needs attention

export async function dismissAttention(id: string): Promise<void> {
  await transact(['attention'], 'readwrite', async (t) => {
    await req(t.objectStore('attention').delete(id));
  });
}

/** Re-applies an attention item as a new local change (now), and removes it from the list — one transaction. */
export async function retryAttention(id: string, device: string, changedAt: number): Promise<AttentionItem | null> {
  let item: AttentionItem | null = null;
  await transact(['records', 'outbox', 'attention', 'meta'], 'readwrite', async (t) => {
    const a = t.objectStore('attention');
    item = ((await req(a.get(id))) as AttentionItem | undefined) ?? null;
    if (!item || !item.data || item.entity === 'puzzle_snapshot') return;
    const { entity, key, op, data } = item;
    // results and items are written into algevia-results again, too, unless there is a later version there
    await queueIn(t, { entity, key, op, data, changed_at: changedAt, unwritten: true }, device);
    await req(a.delete(id));
  });
  return item;
}

/** Replaces the list of favourites that could not be resolved to a full exercise reference. */
export async function setUnresolved(items: { id: string; reason: string }[]): Promise<void> {
  await transact(['attention'], 'readwrite', async (t) => {
    const a = t.objectStore('attention');
    const all = (await req(a.getAll())) as AttentionItem[];
    for (const x of all) if (x.kind === 'unresolved') await req(a.delete(x.id));
    for (const x of items)
      await req(
        a.put({
          id: `unresolved:${x.id}`,
          kind: 'unresolved',
          entity: 'favorite',
          key: x.id,
          op: 'upsert',
          data: null,
          changed_at: 0,
          reason: x.reason,
          at: Date.now(),
        } satisfies AttentionItem),
      );
  });
}

/** Drops trash items and kept versions of puzzles older than 30 days (they were already removed from the records). */
export async function pruneTrash(now = Date.now()): Promise<void> {
  await transact(['attention'], 'readwrite', async (t) => {
    const a = t.objectStore('attention');
    const all = (await req(a.getAll())) as AttentionItem[];
    for (const x of all)
      if ((x.kind === 'trash' || x.kind === 'copy') && now - x.at > TRASH_DAYS * 86_400_000) await req(a.delete(x.id));
  });
}

// ---------- unfinished puzzles (Release Z, G06; docs/cloud/OFFLINE_SYNC.md §18)

/** What is known of the puzzles (or of one), and the change of each that waits to be sent. */
export async function puzzleRows(
  key?: string,
): Promise<{ recs: PuzzleRecord[]; queued: Map<string, SnapshotDoc | EndDoc> }> {
  const range = key === undefined ? startingWith('puzzle_snapshot:') : recordId('puzzle_snapshot', key);
  return transact(['records', 'outbox'], 'readonly', async (t) => {
    const recs = (await req(t.objectStore('records').getAll(range))) as PuzzleRecord[];
    const out = (await req(t.objectStore('outbox').index('record').getAll(range))) as OutboxEntry[];
    return {
      recs,
      queued: new Map(out.map((e) => [e.key, (e.data as { snapshot: SnapshotDoc | EndDoc }).snapshot])),
    };
  });
}

/** Queues a puzzle's state, or its end, with its record. */
export async function queuePuzzle(rec: PuzzleRecord, doc: SnapshotDoc | EndDoc, now: number): Promise<void> {
  await transact(['records', 'outbox'], 'readwrite', async (t) => {
    await req(t.objectStore('records').put({ ...rec, queuedAt: now } satisfies PuzzleRecord));
    await enqueue(t, {
      entity: 'puzzle_snapshot',
      key: rec.key,
      op: 'ended' in doc ? 'delete' : 'upsert',
      data: { snapshot: doc },
      changed_at: changeTime(),
    });
  });
}

const unqueue = async (t: IDBTransaction, record: string) => {
  const outbox = t.objectStore('outbox');
  for (const seq of await req(outbox.index('record').getAllKeys(record))) await req(outbox.delete(seq));
};

/** A settled puzzle: the kept version (if any), its record, and no queued change of it. */
export async function commitPuzzle(rec: PuzzleRecord, copy?: KeptVersion): Promise<void> {
  await transact(['records', 'outbox', 'attention'], 'readwrite', async (t) => {
    if (copy) await req(t.objectStore('attention').put(copyItem(copy)));
    await req(t.objectStore('records').put(rec));
    await unqueue(t, rec.id);
  });
}

/** It is over before any of it was sent: nothing about it is needed. */
export async function forget(t: IDBTransaction, id: string): Promise<void> {
  await req(t.objectStore('records').delete(id));
  await unqueue(t, id);
}
export const forgetPuzzle = (key: string): Promise<void> =>
  transact(['records', 'outbox'], 'readwrite', (t) => forget(t, recordId('puzzle_snapshot', key)));

/** The owner deleted an unfinished puzzle in the history: its session cannot tell it any more. The result says whether there
 *  is anything to tell. */
export async function puzzleDeleted(t: IDBTransaction, key: string): Promise<boolean> {
  const records = t.objectStore('records');
  const rec = (await req(records.get(recordId('puzzle_snapshot', key)))) as PuzzleRecord | undefined;
  if (!rec || rec.deleted) return false;
  await req(records.put({ ...rec, ending: 'deleted' } satisfies PuzzleRecord));
  return true;
}

/** The consent for puzzles changed. Off: nothing of them stays queued (their state is planned again when it is turned on).
 *  On: what the account refused is tried once more. */
export async function puzzleConsent(t: IDBTransaction, on: boolean): Promise<void> {
  const records = t.objectStore('records');
  for (const rec of (await req(records.getAll(startingWith('puzzle_snapshot:')))) as PuzzleRecord[]) {
    if (!on) await unqueue(t, rec.id);
    else if (rec.refused) await req(records.put({ ...rec, refused: undefined } satisfies PuzzleRecord));
  }
}

const copyItem = (c: KeptVersion): AttentionItem => ({
  id: c.id,
  kind: 'copy',
  entity: 'puzzle_snapshot',
  key: c.snapshot.id,
  op: 'upsert',
  data: { snapshot: c.snapshot },
  changed_at: c.snapshot.session.updatedAt,
  reason: c.why,
  at: Date.now(),
});
export async function keepVersion(copy: KeptVersion): Promise<void> {
  await transact(['attention'], 'readwrite', async (t) => {
    await req(t.objectStore('attention').put(copyItem(copy)));
  });
}
/** The versions of puzzles that were not continued, newest first (kept for 30 days). */
export async function keptVersions(): Promise<{ id: string; snapshot: SnapshotDoc; why: string; at: number }[]> {
  const all = await transact(
    ['attention'],
    'readonly',
    async (t) => (await req(t.objectStore('attention').getAll(startingWith('copy:')))) as AttentionItem[],
  );
  return all
    .map((x) => ({ id: x.id, snapshot: (x.data as { snapshot: SnapshotDoc }).snapshot, why: x.reason, at: x.at }))
    .sort((a, b) => b.at - a.at);
}

// ---------- personal-data export / import (docs/cloud/OFFLINE_SYNC.md §10)

export const EXPORT_FORMAT = 'algevia-personal';
export const EXPORT_SCHEMA = 1;

/** Everything personal on this device except credentials (the "auth" store is never read here). */
export async function exportPersonal(): Promise<string> {
  const doc = await transact(['records', 'outbox', 'attention', 'meta'], 'readonly', async (t) => {
    const meta = t.objectStore('meta');
    const get = async (k: MetaKey) => (await req(meta.get(k))) as unknown;
    return {
      format: EXPORT_FORMAT,
      schemaVersion: EXPORT_SCHEMA,
      exported: new Date().toISOString(),
      device_id: await get('device_id'),
      epoch: await get('epoch'),
      checkpoint: await get('checkpoint'),
      sync: await get('sync'),
      records: await req(t.objectStore('records').getAll()),
      outbox: await req(t.objectStore('outbox').getAll()),
      needs_attention: await req(t.objectStore('attention').getAll()),
    };
  });
  return JSON.stringify(doc, null, 2);
}

export { StorageError, favoriteServerKey };
