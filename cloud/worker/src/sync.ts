// Synchronisation endpoints (CL-004): POST /v1/sync/push and GET /v1/sync/changes for the entities enabled so far —
// favourites and preferences (docs/cloud/API_DESIGN.md §4–5, docs/cloud/OFFLINE_SYNC.md §4–7), and since D-62 (owner
// feedback FB-07) learning sessions: one document per practice, test or puzzle session, final once completed — a
// completed session is never overwritten (only deleted), by the decision below and by the SQL guard — and since
// Algevia 3.0 Release B (D-63) personal items (review marks, goals, settings, collections, notes, test templates).
// Release Z (D-89): the one thing that replaces a completed session is a better end of the same one (entities.ts, endRank).
//
// Push, per request (the owner's token is already verified, HMAC and expiry, without D1): (1) the whole body is
// validated (400 before any D1 access); (2) ONE read batch runs the owner's session check first (checked before any
// other result is used; 401 otherwise) and loads meta and every target row; (3) each mutation is decided in order, in
// memory: duplicate (the row was last written by this mutation id), rejected (future / older than the pruning horizon
// / value outside the app's rules), superseded (the row holds a newer (changed_at, device_id)) or applied; (4) ONE
// write batch — a single SQLite transaction — stores the applied ones, each preceded by a meta.rev increment and
// guarded so an older write can never overwrite a newer one even if another push raced in between, and then re-reads
// the written rows inside the same transaction: a row that carries the mutation's id was applied, any other outcome is
// reported as superseded with the current row. At most 2 D1 queries per push including the owner check (each batch
// counts as one), never one per mutation (D-59: each D1 round trip costs ~1.5–2.5 ms of Worker CPU).
//
// The change feed reads each synced table from its rev index, merges by rev and returns at most `limit` changes.
// `since=0` (and `snapshot=1` to continue one) is a snapshot: live rows only, never 410.
//
// Algevia 4.0 Release Z (D-89) adds learning items (like personal items, own table and consent) and unfinished puzzles.
// For these two the last writer does not win: the mutation names the revision it was made from, and no clock is compared.
//  - A learning item made from an older revision is answered with `superseded` and the current row; the device joins the two
//    records and sends the result (docs/cloud/OFFLINE_SYNC.md §19). Only for a deletion, or a deleted row, the time decides.
//  - A puzzle's state that continues another revision is answered with `conflict` and the current row (§18). An ended puzzle
//    is final.
// The feed returns both only to a device that asks.
import type { OwnerCheck } from './auth.ts';
import { CURRENT_REV_SQL, type Meta } from './db.ts';
import { CHANGES_SESSION_LIMIT, CHANGES_SNAPSHOT_LIMIT } from './config.ts';
import {
  endRank,
  favoriteKey,
  LEARNING_ITEM_KINDS,
  preferenceValueAllowed,
  validateFavoriteData,
  validateItemData,
  sessionTable,
  validatePreferenceData,
  validateSessionData,
  validateSnapshotData,
  type FavoriteData,
  type ItemData,
  type PreferenceData,
  type SessionData,
  type SnapshotData,
} from './entities.ts';
import { ApiError, json } from './http.ts';
import { classifyChangedAt, validatePushRequest, type ChangesQuery, type ExerciseRef } from './validate.ts';

type Op = 'upsert' | 'delete';

interface FavoriteMutation {
  id: string;
  entity: 'favorite';
  op: Op;
  changed_at: number;
  data: FavoriteData;
}
interface PreferenceMutation {
  id: string;
  entity: 'preference';
  op: Op;
  changed_at: number;
  data: PreferenceData;
}
interface SessionMutation {
  id: string;
  entity: 'practice_session';
  op: Op;
  changed_at: number;
  data: SessionData;
}
interface LearningMutation extends Omit<ItemMutation, 'entity'> {
  entity: 'learning_item';
  /** the last revision this device joined; 0 = it never had one */
  base_rev: number;
}
interface ItemMutation {
  id: string;
  entity: 'personal_item';
  op: Op;
  changed_at: number;
  data: ItemData;
}
interface SnapshotMutation {
  id: string;
  entity: 'puzzle_snapshot';
  op: Op;
  changed_at: number;
  /** the revision this state continues; 0 = the account never had it */
  base_rev: number;
  data: SnapshotData;
}
export type SyncMutation =
  FavoriteMutation | PreferenceMutation | SessionMutation | ItemMutation | LearningMutation | SnapshotMutation;

export interface ParsedPush {
  device_id: string;
  epoch: number;
  mutations: SyncMutation[];
}

/** A server row as the client sees it: the same shape in push results (`current`) and in the change feed. */
export interface Change {
  rev: number;
  entity: SyncMutation['entity'];
  key: string;
  deleted: boolean;
  changed_at: number;
  device_id: string;
  /** learning sessions: the stored document as JSON text (not re-parsed here: the Worker's CPU stays flat) */
  data?:
    | { exercise: ExerciseRef }
    | { key: string; value: unknown }
    | { session_json: string }
    | { item_json: string }
    | { snapshot_json: string }
    /** an unfinished puzzle that ended: how, and the revision the ender knew */
    | { ended: string; base_rev: number };
}

export type Result =
  | { id: string; status: 'applied' | 'duplicate'; rev: number }
  | { id: string; status: 'superseded' | 'conflict'; rev: number; current: Change }
  | { id: string; status: 'rejected'; reason: 'future' | 'too_old' | 'invalid_value' | 'too_large' | 'unknown_base' };

/** Structural validation plus each enabled entity's payload rules; throws 400/413 for a malformed request. */
export function parsePush(body: unknown): ParsedPush {
  const req = validatePushRequest(body);
  const puzzles = new Set<string>();
  const mutations = req.mutations.map((m, i): SyncMutation => {
    const p = `mutations[${i}].data`;
    if (m.entity === 'favorite')
      return {
        id: m.id,
        entity: 'favorite',
        op: m.op,
        changed_at: m.changed_at,
        data: validateFavoriteData(m.data, p),
      };
    if (m.entity === 'preference')
      return {
        id: m.id,
        entity: 'preference',
        op: m.op,
        changed_at: m.changed_at,
        data: validatePreferenceData(m.data, m.op, p),
      };
    if (m.entity === 'practice_session')
      return {
        id: m.id,
        entity: 'practice_session',
        op: m.op,
        changed_at: m.changed_at,
        data: validateSessionData(m.data, m.op, p),
      };
    if (m.entity === 'personal_item')
      return {
        id: m.id,
        entity: 'personal_item',
        op: m.op,
        changed_at: m.changed_at,
        data: validateItemData(m.data, m.op, p),
      };
    if (m.entity === 'learning_item')
      return {
        id: m.id,
        entity: 'learning_item',
        op: m.op,
        changed_at: m.changed_at,
        base_rev: m.base_rev ?? 0,
        data: validateItemData(m.data, m.op, p, LEARNING_ITEM_KINDS),
      };
    if (m.entity === 'puzzle_snapshot') {
      const data = validateSnapshotData(m.data, m.op, p);
      // the app joins its changes of one puzzle before sending; a second one here would continue an unknown revision
      if (puzzles.has(data.id)) throw new ApiError('invalid_request', `${p}.snapshot.id: one change per puzzle`);
      puzzles.add(data.id);
      return {
        id: m.id,
        entity: 'puzzle_snapshot',
        op: m.op,
        changed_at: m.changed_at,
        base_rev: m.base_rev ?? 0,
        data,
      };
    }
    // validatePushRequest refuses every entity that is not enabled; this line is unreachable
    throw new ApiError('invalid_request', `mutations[${i}].entity: not enabled on this server`);
  });
  return { device_id: req.device_id, epoch: req.epoch, mutations };
}

// ---------- SQL (constant text; values only through bind)

const FAVORITE_COLUMNS =
  'f.rev, f.changed_at, f.device_id, f.mutation_id, f.deleted_at, r.kind, r.exercise_id, r.fingerprint, r.generator_version, r.dataset_version, r.seed, r.category, r.difficulty';
// Set-based statements (D-59): each D1 statement costs Worker CPU, so a push reads and writes all of its favourites
// with one statement per table instead of one to three per mutation. The values still arrive only through bind():
// one JSON array per statement, unpacked by SQLite's json_each (data, never SQL text). Ordering by json_each's key
// keeps the mutations' order, so two writes of one record in one push are applied in order, as before.
const J = (field: string) => `json_extract(j.value, '$.${field}')`;
const SELECT_FAVORITES = `SELECT ${FAVORITE_COLUMNS} FROM json_each(?1) j JOIN exercise_refs r ON r.exercise_id = ${J('exercise_id')} AND r.fingerprint = ${J('fingerprint')} AND r.generator_version = ${J('generator_version')} JOIN favorites f ON f.ref_id = r.id LIMIT 100`;
const PREFERENCE_COLUMNS = 'rev, changed_at, device_id, mutation_id, deleted_at, key, value';
const SELECT_PREFERENCES = `SELECT ${PREFERENCE_COLUMNS} FROM preferences WHERE key IN (SELECT value FROM json_each(?1)) LIMIT 100`;

// Change numbers: one increment of meta.rev by n per push; the i-th planned mutation (1-based, in order) gets
// rev = (old rev) + i = (new rev) - n + i — the numbers n separate increments gave before D-59.
const BUMP_REV = "UPDATE meta SET value = value + ?1 WHERE key = 'rev'";
const REV_OF = (n: string, i: string) => `${CURRENT_REV_SQL} - ${n} + ${i}`;
// "WHERE true" keeps SQLite from reading ON CONFLICT as a join constraint (INSERT … SELECT … ON CONFLICT).
const INSERT_REFS = `INSERT INTO exercise_refs (kind, exercise_id, fingerprint, generator_version, dataset_version, seed, category, difficulty) SELECT ${J('kind')}, ${J('exercise_id')}, ${J('fingerprint')}, ${J('generator_version')}, ${J('dataset_version')}, ${J('seed')}, ${J('category')}, ${J('difficulty')} FROM json_each(?1) j WHERE true ORDER BY j.key ON CONFLICT (exercise_id, fingerprint, generator_version) DO NOTHING`;
// The guard compares the (changed_at, device_id) tuples, so a write that lost a race to a newer one changes nothing.
const UPSERT_FAVORITES = `INSERT INTO favorites (ref_id, device_id, mutation_id, changed_at, rev, deleted_at) SELECT r.id, ?2, ${J('id')}, ${J('changed_at')}, ${REV_OF('?3', J('i'))}, ${J('deleted_at')} FROM json_each(?1) j JOIN exercise_refs r ON r.exercise_id = ${J('exercise_id')} AND r.fingerprint = ${J('fingerprint')} AND r.generator_version = ${J('generator_version')} WHERE true ORDER BY j.key ON CONFLICT (ref_id) DO UPDATE SET device_id = excluded.device_id, mutation_id = excluded.mutation_id, changed_at = excluded.changed_at, rev = excluded.rev, deleted_at = excluded.deleted_at WHERE (excluded.changed_at, excluded.device_id) > (favorites.changed_at, favorites.device_id)`;
// Learning sessions (D-62): set-based like favourites. The guard adds the finality rule: a completed, live session
// is changed only by a deletion or by a better end (Release Z). A deletion stores '{}' as the body: the document itself is
// removed, only the tombstone's sync columns remain.
const SESSION_COLUMNS =
  'rev, changed_at, device_id, mutation_id, deleted_at, id, activity, mode, status, started_at, body';
// Release F (D-68): logic-puzzle sessions live in puzzle_sessions (0007); a session's activity never changes, so its
// id is in exactly one of the two tables. Reads look in both; writes go to the table of the activity.
const SELECT_SESSIONS = `SELECT ${SESSION_COLUMNS} FROM learning_sessions WHERE id IN (SELECT value FROM json_each(?1)) UNION ALL SELECT ${SESSION_COLUMNS} FROM puzzle_sessions WHERE id IN (SELECT value FROM json_each(?1)) LIMIT 100`;
const RANK = (r: string) =>
  `CASE WHEN ${r}.status <> 'completed' THEN 0 WHEN ${r}.mode <> 'play' THEN 1 WHEN json_extract(${r}.body, '$.items[0].completed') = 1 THEN 3 WHEN json_extract(${r}.body, '$.items[0].revealed') = 1 OR json_extract(${r}.body, '$.items[0].stopped') IS NOT NULL THEN 2 ELSE 1 END`;
const SESSION_GUARD = (t: string) =>
  `CASE WHEN excluded.deleted_at IS NOT NULL OR ${t}.deleted_at IS NOT NULL OR (excluded.status <> 'completed' AND ${t}.status <> 'completed') THEN (excluded.changed_at, excluded.device_id) > (${t}.changed_at, ${t}.device_id) ELSE ${RANK('excluded')} > ${RANK(t)} END`;
const UPSERT_SESSIONS = `INSERT INTO learning_sessions (id, activity, mode, status, started_at, body, device_id, mutation_id, changed_at, rev, deleted_at) SELECT ${J('sid')}, ${J('activity')}, ${J('mode')}, ${J('status')}, ${J('started_at')}, ${J('body')}, ?2, ${J('id')}, ${J('changed_at')}, ${REV_OF('?3', J('i'))}, ${J('deleted_at')} FROM json_each(?1) j WHERE true ORDER BY j.key ON CONFLICT (id) DO UPDATE SET activity = excluded.activity, mode = excluded.mode, status = excluded.status, started_at = excluded.started_at, body = excluded.body, device_id = excluded.device_id, mutation_id = excluded.mutation_id, changed_at = excluded.changed_at, rev = excluded.rev, deleted_at = excluded.deleted_at WHERE ${SESSION_GUARD('learning_sessions')}`;
const UPSERT_PUZZLE_SESSIONS = `INSERT INTO puzzle_sessions (id, activity, mode, status, started_at, body, device_id, mutation_id, changed_at, rev, deleted_at) SELECT ${J('sid')}, ${J('activity')}, ${J('mode')}, ${J('status')}, ${J('started_at')}, ${J('body')}, ?2, ${J('id')}, ${J('changed_at')}, ${REV_OF('?3', J('i'))}, ${J('deleted_at')} FROM json_each(?1) j WHERE true ORDER BY j.key ON CONFLICT (id) DO UPDATE SET activity = excluded.activity, mode = excluded.mode, status = excluded.status, started_at = excluded.started_at, body = excluded.body, device_id = excluded.device_id, mutation_id = excluded.mutation_id, changed_at = excluded.changed_at, rev = excluded.rev, deleted_at = excluded.deleted_at WHERE ${SESSION_GUARD('puzzle_sessions')}`;
// Personal items (Release B, D-63): set-based like sessions, plain last-writer-wins guard (no finality rule).
const ITEM_COLUMNS = 'rev, changed_at, device_id, mutation_id, deleted_at, id, kind, body';
const SELECT_ITEMS = `SELECT ${ITEM_COLUMNS} FROM personal_items WHERE id IN (SELECT value FROM json_each(?1)) LIMIT 100`;
const UPSERT_ITEMS = `INSERT INTO personal_items (id, kind, body, device_id, mutation_id, changed_at, rev, deleted_at) SELECT ${J('iid')}, ${J('kind')}, ${J('body')}, ?2, ${J('id')}, ${J('changed_at')}, ${REV_OF('?3', J('i'))}, ${J('deleted_at')} FROM json_each(?1) j WHERE true ORDER BY j.key ON CONFLICT (id) DO UPDATE SET kind = excluded.kind, body = excluded.body, device_id = excluded.device_id, mutation_id = excluded.mutation_id, changed_at = excluded.changed_at, rev = excluded.rev, deleted_at = excluded.deleted_at WHERE (excluded.changed_at, excluded.device_id) > (personal_items.changed_at, personal_items.device_id)`;
// Learning items (Release Z, D-89): the same statements on their own table; the guard compares revisions first.
const SELECT_LEARNING = `SELECT ${ITEM_COLUMNS} FROM learning_items WHERE id IN (SELECT value FROM json_each(?1)) LIMIT 100`;
const UPSERT_LEARNING = `INSERT INTO learning_items (id, kind, base_rev, body, device_id, mutation_id, changed_at, rev, deleted_at) SELECT ${J('iid')}, ${J('kind')}, ${J('base_rev')}, ${J('body')}, ?2, ${J('id')}, ${J('changed_at')}, ${REV_OF('?3', J('i'))}, ${J('deleted_at')} FROM json_each(?1) j WHERE true ORDER BY j.key ON CONFLICT (id) DO UPDATE SET kind = excluded.kind, base_rev = excluded.base_rev, body = excluded.body, device_id = excluded.device_id, mutation_id = excluded.mutation_id, changed_at = excluded.changed_at, rev = excluded.rev, deleted_at = excluded.deleted_at WHERE excluded.base_rev >= learning_items.rev OR ((excluded.deleted_at IS NOT NULL OR learning_items.deleted_at IS NOT NULL) AND (excluded.changed_at, excluded.device_id) > (learning_items.changed_at, learning_items.device_id))`;
// Unfinished puzzles (Release Z, G06): the guard compares revisions, never times. A live row is changed by a state or an end
// that continues exactly its revision, or by the end of a finished puzzle; an ended row by nothing. An end that comes from
// the device that wrote the row knew that row, even when it never saw the answer: the tombstone then names the row's rev.
const SNAPSHOT_COLUMNS = 'rev, changed_at, device_id, mutation_id, deleted_at, id, activity, ended, base_rev, body';
const SELECT_SNAPSHOTS = `SELECT ${SNAPSHOT_COLUMNS} FROM puzzle_snapshots WHERE id IN (SELECT value FROM json_each(?1)) LIMIT 100`;
const UPSERT_SNAPSHOTS = `INSERT INTO puzzle_snapshots (id, activity, ended, base_rev, body, device_id, mutation_id, changed_at, rev, deleted_at) SELECT ${J('zid')}, ${J('activity')}, ${J('ended')}, ${J('base_rev')}, ${J('body')}, ?2, ${J('id')}, ${J('changed_at')}, ${REV_OF('?3', J('i'))}, ${J('deleted_at')} FROM json_each(?1) j WHERE true ORDER BY j.key ON CONFLICT (id) DO UPDATE SET activity = excluded.activity, ended = excluded.ended, base_rev = CASE WHEN excluded.deleted_at IS NOT NULL AND puzzle_snapshots.device_id = excluded.device_id THEN puzzle_snapshots.rev ELSE excluded.base_rev END, body = excluded.body, device_id = excluded.device_id, mutation_id = excluded.mutation_id, changed_at = excluded.changed_at, rev = excluded.rev, deleted_at = excluded.deleted_at WHERE puzzle_snapshots.deleted_at IS NULL AND (excluded.base_rev = puzzle_snapshots.rev OR excluded.ended = 'completed')`;
/** The set-based statements, for the query-plan test (each must use an index, never scan a table). */
export const PUSH_SQL = {
  SELECT_FAVORITES,
  SELECT_PREFERENCES,
  INSERT_REFS,
  UPSERT_FAVORITES,
  SELECT_SESSIONS,
  UPSERT_SESSIONS,
  UPSERT_PUZZLE_SESSIONS,
  SELECT_ITEMS,
  UPSERT_ITEMS,
  SELECT_LEARNING,
  UPSERT_LEARNING,
  SELECT_SNAPSHOTS,
  UPSERT_SNAPSHOTS,
} as const;
// Preferences are few (one row per setting key), so they keep one statement per mutation.
const UPSERT_PREFERENCE = `INSERT INTO preferences (key, value, device_id, mutation_id, changed_at, rev, deleted_at) VALUES (?1, ?2, ?3, ?4, ?5, ${REV_OF('?7', '?8')}, ?6) ON CONFLICT (key) DO UPDATE SET value = excluded.value, device_id = excluded.device_id, mutation_id = excluded.mutation_id, changed_at = excluded.changed_at, rev = excluded.rev, deleted_at = excluded.deleted_at WHERE (excluded.changed_at, excluded.device_id) > (preferences.changed_at, preferences.device_id)`;

const FEED_FAVORITES = `SELECT ${FAVORITE_COLUMNS} FROM favorites f JOIN exercise_refs r ON r.id = f.ref_id WHERE f.rev > ?1 ORDER BY f.rev LIMIT ?2`;
const FEED_FAVORITES_LIVE = `SELECT ${FAVORITE_COLUMNS} FROM favorites f JOIN exercise_refs r ON r.id = f.ref_id WHERE f.rev > ?1 AND f.deleted_at IS NULL ORDER BY f.rev LIMIT ?2`;
const FEED_PREFERENCES = `SELECT ${PREFERENCE_COLUMNS} FROM preferences WHERE rev > ?1 ORDER BY rev LIMIT ?2`;
const FEED_PREFERENCES_LIVE = `SELECT ${PREFERENCE_COLUMNS} FROM preferences WHERE rev > ?1 AND deleted_at IS NULL ORDER BY rev LIMIT ?2`;
// a tombstone's document is not sent back (the key is enough to delete it on a device)
const FEED_SESSION_COLUMNS = `rev, changed_at, device_id, mutation_id, deleted_at, id, activity, mode, status, started_at, CASE WHEN deleted_at IS NULL THEN body ELSE '{}' END AS body`;
const FEED_SESSIONS = `SELECT ${FEED_SESSION_COLUMNS} FROM learning_sessions WHERE rev > ?1 ORDER BY rev LIMIT ?2`;
const FEED_SESSIONS_LIVE = `SELECT ${FEED_SESSION_COLUMNS} FROM learning_sessions WHERE rev > ?1 AND deleted_at IS NULL ORDER BY rev LIMIT ?2`;
const FEED_PUZZLES = `SELECT ${FEED_SESSION_COLUMNS} FROM puzzle_sessions WHERE rev > ?1 ORDER BY rev LIMIT ?2`;
const FEED_PUZZLES_LIVE = `SELECT ${FEED_SESSION_COLUMNS} FROM puzzle_sessions WHERE rev > ?1 AND deleted_at IS NULL ORDER BY rev LIMIT ?2`;
const FEED_ITEM_COLUMNS = `rev, changed_at, device_id, mutation_id, deleted_at, id, kind, CASE WHEN deleted_at IS NULL THEN body ELSE '{}' END AS body`;
const FEED_ITEMS = `SELECT ${FEED_ITEM_COLUMNS} FROM personal_items WHERE rev > ?1 ORDER BY rev LIMIT ?2`;
const FEED_ITEMS_LIVE = `SELECT ${FEED_ITEM_COLUMNS} FROM personal_items WHERE rev > ?1 AND deleted_at IS NULL ORDER BY rev LIMIT ?2`;
const FEED_LEARNING = `SELECT ${FEED_ITEM_COLUMNS} FROM learning_items WHERE rev > ?1 ORDER BY rev LIMIT ?2`;
const FEED_LEARNING_LIVE = `SELECT ${FEED_ITEM_COLUMNS} FROM learning_items WHERE rev > ?1 AND deleted_at IS NULL ORDER BY rev LIMIT ?2`;
const FEED_SNAPSHOTS = `SELECT ${SNAPSHOT_COLUMNS} FROM puzzle_snapshots WHERE rev > ?1 ORDER BY rev LIMIT ?2`;
const FEED_SNAPSHOTS_LIVE = `SELECT ${SNAPSHOT_COLUMNS} FROM puzzle_snapshots WHERE rev > ?1 AND deleted_at IS NULL ORDER BY rev LIMIT ?2`;

interface Row {
  rev: number;
  changed_at: number;
  device_id: string;
  mutation_id: string;
  deleted_at: number | null;
}
interface FavoriteRow extends Row {
  kind: 'corpus' | 'generated';
  exercise_id: string;
  fingerprint: string;
  generator_version: string;
  dataset_version: string | null;
  seed: string | null;
  category: string;
  difficulty: number;
}
interface PreferenceRow extends Row {
  key: string;
  value: string;
}
interface ItemRow extends Row {
  id: string;
  kind: string;
  body: string;
}
interface SessionRow extends Row {
  id: string;
  activity: string;
  mode: string;
  status: string;
  started_at: number;
  body: string;
  /** known for a row that this push plans to write */
  rank?: number;
}
interface SnapshotRow extends Row {
  id: string;
  activity: string;
  ended: string | null;
  base_rev: number;
  body: string;
}

function favoriteChange(r: FavoriteRow): Change {
  const exercise: ExerciseRef = {
    kind: r.kind,
    exercise_id: r.exercise_id,
    fingerprint: r.fingerprint,
    generator_version: r.generator_version,
    dataset_version: r.dataset_version,
    seed: r.seed,
    category: r.category,
    difficulty: r.difficulty,
  };
  const deleted = r.deleted_at !== null;
  // a tombstone still names its exercise (the key alone would not let a device find a generated favourite)
  return {
    rev: r.rev,
    entity: 'favorite',
    key: favoriteKey(r),
    deleted,
    changed_at: r.changed_at,
    device_id: r.device_id,
    data: { exercise },
  };
}

function preferenceChange(r: PreferenceRow): Change {
  const deleted = r.deleted_at !== null;
  return {
    rev: r.rev,
    entity: 'preference',
    key: r.key,
    deleted,
    changed_at: r.changed_at,
    device_id: r.device_id,
    ...(deleted ? {} : { data: { key: r.key, value: JSON.parse(r.value) as unknown } }),
  };
}

function sessionChange(r: SessionRow): Change {
  const deleted = r.deleted_at !== null;
  return {
    rev: r.rev,
    entity: 'practice_session',
    key: r.id,
    deleted,
    changed_at: r.changed_at,
    device_id: r.device_id,
    ...(deleted ? {} : { data: { session_json: r.body } }),
  };
}

function itemChange(r: ItemRow, entity: 'personal_item' | 'learning_item'): Change {
  const deleted = r.deleted_at !== null;
  return {
    rev: r.rev,
    entity,
    key: r.id,
    deleted,
    changed_at: r.changed_at,
    device_id: r.device_id,
    ...(deleted ? {} : { data: { item_json: r.body } }),
  };
}

function snapshotChange(r: SnapshotRow): Change {
  const deleted = r.deleted_at !== null;
  return {
    rev: r.rev,
    entity: 'puzzle_snapshot',
    key: r.id,
    deleted,
    changed_at: r.changed_at,
    device_id: r.device_id,
    data: deleted ? { ended: r.ended ?? 'deleted', base_rev: r.base_rev } : { snapshot_json: r.body },
  };
}

// ---------- push

const keyOf = (m: SyncMutation) =>
  m.entity === 'favorite'
    ? `f:${favoriteKey(m.data.exercise)}`
    : m.entity === 'preference'
      ? `p:${m.data.key}`
      : m.entity === 'personal_item'
        ? `i:${m.data.id}`
        : m.entity === 'learning_item'
          ? `l:${m.data.id}`
          : m.entity === 'puzzle_snapshot'
            ? `z:${m.data.id}`
            : `s:${m.data.id}`;

function toChange(m: SyncMutation, row: Row | undefined): Change | undefined {
  if (row === undefined) return undefined;
  if (m.entity === 'favorite') return favoriteChange(row as FavoriteRow);
  if (m.entity === 'preference') return preferenceChange(row as PreferenceRow);
  if (m.entity === 'personal_item' || m.entity === 'learning_item') return itemChange(row as ItemRow, m.entity);
  if (m.entity === 'puzzle_snapshot') return snapshotChange(row as SnapshotRow);
  return sessionChange(row as SessionRow);
}

/** What happens to a change of an unfinished puzzle (docs/cloud/OFFLINE_SYNC.md §18); the SQL guard repeats it. */
function snapshotVerdict(
  m: SnapshotMutation,
  row: SnapshotRow | undefined,
): 'apply' | 'unknown_base' | 'superseded' | 'conflict' {
  if (row === undefined) return m.op === 'upsert' && m.base_rev > 0 ? 'unknown_base' : 'apply';
  if (row.deleted_at !== null) return 'superseded';
  return m.base_rev === row.rev || m.data.ended === 'completed' ? 'apply' : 'conflict';
}

/** Does this change replace the row (every entity but unfinished puzzles)? The SQL guards repeat it. */
function replaces(m: Exclude<SyncMutation, SnapshotMutation>, row: Row, device_id: string): boolean {
  const live = m.op === 'upsert' && row.deleted_at === null;
  if (m.entity === 'practice_session' && live) {
    const r = row as SessionRow;
    // an end comes before any unfinished state, and only a better end replaces an end; the stored document is read only then
    if (r.status === 'completed')
      return (
        m.data.rank > 1 &&
        m.data.rank > (r.rank ?? endRank(r.status, r.mode, (JSON.parse(r.body) as { items?: unknown }).items))
      );
    if (m.data.rank > 0) return true;
  }
  if (m.entity === 'learning_item') {
    if (m.base_rev >= row.rev) return true;
    if (live) return false;
  }
  return newer({ changed_at: m.changed_at, device_id }, row);
}

/** At most one SELECT per table for all distinct targets; `rowsOf` maps the results back by key. */
function targetReads(db: D1Database, ms: SyncMutation[]) {
  const favs = new Map<string, Pick<ExerciseRef, 'exercise_id' | 'fingerprint' | 'generator_version'>>();
  const prefs = new Set<string>();
  const sessions = new Set<string>();
  const items = new Set<string>();
  const learning = new Set<string>();
  const puzzles = new Set<string>();
  for (const m of ms) {
    if (m.entity === 'favorite') {
      const { exercise_id, fingerprint, generator_version } = m.data.exercise;
      favs.set(keyOf(m), { exercise_id, fingerprint, generator_version });
    } else if (m.entity === 'preference') prefs.add(m.data.key);
    else if (m.entity === 'personal_item') items.add(m.data.id);
    else if (m.entity === 'learning_item') learning.add(m.data.id);
    else if (m.entity === 'puzzle_snapshot') puzzles.add(m.data.id);
    else sessions.add(m.data.id);
  }
  const statements: D1PreparedStatement[] = [];
  if (favs.size > 0) statements.push(db.prepare(SELECT_FAVORITES).bind(JSON.stringify([...favs.values()])));
  if (prefs.size > 0) statements.push(db.prepare(SELECT_PREFERENCES).bind(JSON.stringify([...prefs])));
  if (sessions.size > 0) statements.push(db.prepare(SELECT_SESSIONS).bind(JSON.stringify([...sessions])));
  if (items.size > 0) statements.push(db.prepare(SELECT_ITEMS).bind(JSON.stringify([...items])));
  if (learning.size > 0) statements.push(db.prepare(SELECT_LEARNING).bind(JSON.stringify([...learning])));
  if (puzzles.size > 0) statements.push(db.prepare(SELECT_SNAPSHOTS).bind(JSON.stringify([...puzzles])));
  return {
    statements,
    rowsOf: (results: D1Result[]) => {
      const rows = new Map<string, Row | undefined>();
      let i = 0;
      if (favs.size > 0)
        for (const r of results[i++]!.results as unknown as FavoriteRow[]) rows.set(`f:${favoriteKey(r)}`, r);
      if (prefs.size > 0)
        for (const r of results[i++]!.results as unknown as PreferenceRow[]) rows.set(`p:${r.key}`, r);
      if (sessions.size > 0) for (const r of results[i++]!.results as unknown as SessionRow[]) rows.set(`s:${r.id}`, r);
      if (items.size > 0) for (const r of results[i++]!.results as unknown as ItemRow[]) rows.set(`i:${r.id}`, r);
      if (learning.size > 0) for (const r of results[i++]!.results as unknown as ItemRow[]) rows.set(`l:${r.id}`, r);
      if (puzzles.size > 0) for (const r of results[i++]!.results as unknown as SnapshotRow[]) rows.set(`z:${r.id}`, r);
      return rows;
    },
  };
}

function parseMeta(result: D1Result): Meta {
  const m = new Map((result.results as { key: string; value: number }[]).map((r) => [r.key, r.value]));
  const get = (k: string) => {
    const v = m.get(k);
    if (typeof v !== 'number' || !Number.isSafeInteger(v)) throw new Error(`meta.${k} missing or invalid`);
    return v;
  };
  return { rev: get('rev'), epoch: get('epoch'), horizonRev: get('horizon_rev'), horizonTime: get('horizon_time') };
}

/** (a.changed_at, a.device_id) > (b.changed_at, b.device_id), the order the SQL guard uses (binary text order). */
const newer = (a: { changed_at: number; device_id: string }, b: { changed_at: number; device_id: string }) =>
  a.changed_at > b.changed_at || (a.changed_at === b.changed_at && a.device_id > b.device_id);

/** The write statements of one push: the rev increment, the exercise references and favourites (one statement
 *  each) and one upsert per preference. Every planned mutation gets its own rev, in order, as before D-59. */
function writeStatements(db: D1Database, planned: SyncMutation[], deviceId: string): D1PreparedStatement[] {
  const n = planned.length;
  const refs: ExerciseRef[] = [];
  const favs: Record<string, unknown>[] = [];
  const prefs: D1PreparedStatement[] = [];
  const sessions: Record<string, unknown>[] = [];
  const items: Record<string, unknown>[] = [];
  const learningItems: Record<string, unknown>[] = [];
  const snapshots: Record<string, unknown>[] = [];
  planned.forEach((m, index) => {
    const i = index + 1;
    const deletedAt = m.op === 'delete' ? m.changed_at : null;
    if (m.entity === 'favorite') {
      const e = m.data.exercise;
      refs.push({
        kind: e.kind,
        exercise_id: e.exercise_id,
        fingerprint: e.fingerprint,
        generator_version: e.generator_version,
        dataset_version: e.dataset_version,
        seed: e.seed,
        category: e.category,
        difficulty: e.difficulty,
      });
      favs.push({
        exercise_id: e.exercise_id,
        fingerprint: e.fingerprint,
        generator_version: e.generator_version,
        id: m.id,
        changed_at: m.changed_at,
        deleted_at: deletedAt,
        i,
      });
    } else if (m.entity === 'personal_item' || m.entity === 'learning_item') {
      const item = {
        iid: m.data.id,
        kind: m.data.kind,
        body: m.data.body,
        id: m.id,
        changed_at: m.changed_at,
        deleted_at: deletedAt,
        i,
      };
      if (m.entity === 'personal_item') items.push(item);
      else learningItems.push({ ...item, base_rev: m.base_rev });
    } else if (m.entity === 'puzzle_snapshot') {
      snapshots.push({
        zid: m.data.id,
        activity: m.data.activity,
        ended: m.data.ended,
        base_rev: m.base_rev,
        body: m.data.body,
        id: m.id,
        changed_at: m.changed_at,
        deleted_at: deletedAt,
        i,
      });
    } else if (m.entity === 'practice_session') {
      const s = m.data;
      sessions.push({
        sid: s.id,
        activity: s.activity,
        mode: s.mode,
        status: s.status,
        started_at: s.started_at,
        body: s.body,
        id: m.id,
        changed_at: m.changed_at,
        deleted_at: deletedAt,
        i,
      });
    } else {
      // a tombstone keeps the column NOT NULL with the JSON value null
      const value = m.data.value ?? 'null';
      prefs.push(db.prepare(UPSERT_PREFERENCE).bind(m.data.key, value, deviceId, m.id, m.changed_at, deletedAt, n, i));
    }
  });
  const statements = [db.prepare(BUMP_REV).bind(n)];
  if (favs.length > 0)
    statements.push(
      db.prepare(INSERT_REFS).bind(JSON.stringify(refs)),
      db.prepare(UPSERT_FAVORITES).bind(JSON.stringify(favs), deviceId, n),
    );
  const learning = sessions.filter((x) => sessionTable(String(x.activity)) === 'learning_sessions');
  const puzzles = sessions.filter((x) => sessionTable(String(x.activity)) === 'puzzle_sessions');
  if (learning.length > 0) statements.push(db.prepare(UPSERT_SESSIONS).bind(JSON.stringify(learning), deviceId, n));
  if (puzzles.length > 0)
    statements.push(db.prepare(UPSERT_PUZZLE_SESSIONS).bind(JSON.stringify(puzzles), deviceId, n));
  if (items.length > 0) statements.push(db.prepare(UPSERT_ITEMS).bind(JSON.stringify(items), deviceId, n));
  if (learningItems.length > 0)
    statements.push(db.prepare(UPSERT_LEARNING).bind(JSON.stringify(learningItems), deviceId, n));
  if (snapshots.length > 0) statements.push(db.prepare(UPSERT_SNAPSHOTS).bind(JSON.stringify(snapshots), deviceId, n));
  return [...statements, ...prefs];
}

export async function push(db: D1Database, body: unknown, owner: OwnerCheck, now = Date.now()): Promise<Response> {
  const req = parsePush(body);
  const reads = targetReads(db, req.mutations);
  const out = await db.batch<Record<string, unknown>>([
    ...owner.statements,
    db.prepare("SELECT key, value FROM meta WHERE key IN ('rev', 'epoch', 'horizon_rev', 'horizon_time') LIMIT 4"),
    ...reads.statements,
  ]);
  owner.check(out); // 401 unless the session is live and current — before any other result is used
  const meta = parseMeta(out[2]!);
  const rows = reads.rowsOf(out.slice(3));
  if (meta.epoch !== req.epoch) return json({ epoch: meta.epoch, epoch_changed: true, results: [] });

  // Decide in order; a later mutation of the same record in this push sees the earlier one's planned row.
  const state = new Map<string, Row | undefined>(rows);
  const decided: (Result | { id: string; status: 'planned'; m: SyncMutation })[] = [];
  for (const m of req.mutations) {
    const k = keyOf(m);
    const row = state.get(k);
    if (row !== undefined && row.mutation_id === m.id) {
      decided.push({ id: m.id, status: 'duplicate', rev: row.rev });
      continue;
    }
    if (m.entity === 'puzzle_snapshot') {
      const verdict = snapshotVerdict(m, row as SnapshotRow | undefined);
      if (m.data.custom) decided.push({ id: m.id, status: 'rejected', reason: 'invalid_value' });
      else if (m.data.tooLarge) decided.push({ id: m.id, status: 'rejected', reason: 'too_large' });
      else if (verdict === 'unknown_base') decided.push({ id: m.id, status: 'rejected', reason: verdict });
      else if (verdict === 'apply') decided.push({ id: m.id, status: 'planned', m });
      else decided.push({ id: m.id, status: verdict, rev: row!.rev, current: toChange(m, row)! });
      continue;
    }
    const time = classifyChangedAt(m.changed_at, now, meta.horizonTime);
    if (time !== 'ok') {
      decided.push({ id: m.id, status: 'rejected', reason: time });
      continue;
    }
    if (m.entity === 'preference' && !preferenceValueAllowed(m.data)) {
      decided.push({ id: m.id, status: 'rejected', reason: 'invalid_value' });
      continue;
    }
    if (
      (m.entity === 'practice_session' || m.entity === 'personal_item' || m.entity === 'learning_item') &&
      m.data.tooLarge
    ) {
      decided.push({ id: m.id, status: 'rejected', reason: 'too_large' });
      continue;
    }
    if (row !== undefined && !replaces(m, row, req.device_id)) {
      decided.push({ id: m.id, status: 'superseded', rev: row.rev, current: toChange(m, row)! });
      continue;
    }
    decided.push({ id: m.id, status: 'planned', m });
    const plannedRow: Row = {
      changed_at: m.changed_at,
      device_id: req.device_id,
      mutation_id: m.id,
      rev: 0,
      deleted_at: m.op === 'delete' ? m.changed_at : null,
    };
    // a later mutation of the same session in this push must see how the planned one ended
    state.set(
      k,
      m.entity === 'practice_session'
        ? ({ ...plannedRow, status: m.data.status, rank: m.data.rank } as SessionRow)
        : plannedRow,
    );
  }

  const planned = decided.flatMap((d) => (d.status === 'planned' ? [d.m] : []));
  let after = new Map<string, Row | undefined>();
  if (planned.length > 0) {
    // one write batch = one transaction: either every applied mutation is stored with its rev, or none is; the
    // re-reads at its end see this transaction's own writes (and nothing in between)
    const writes = writeStatements(db, planned, req.device_id);
    const reread = targetReads(db, planned);
    const done = await db.batch<Record<string, unknown>>([...writes, ...reread.statements]);
    after = reread.rowsOf(done.slice(writes.length));
  }
  const results: Result[] = decided.map((d) => {
    if (d.status !== 'planned') return d;
    const row = after.get(keyOf(d.m));
    if (row !== undefined && row.mutation_id === d.id) return { id: d.id, status: 'applied', rev: row.rev };
    // a concurrent push (or a later mutation of this push) holds a newer value: report it like any superseded write
    if (row === undefined) throw new Error('row missing after write');
    const lost = d.m.entity === 'puzzle_snapshot' && row.deleted_at === null ? 'conflict' : 'superseded';
    return { id: d.id, status: lost, rev: row.rev, current: toChange(d.m, row)! };
  });
  return json({ epoch: meta.epoch, results });
}

// ---------- change feed

export async function changes(db: D1Database, q: ChangesQuery, owner: OwnerCheck): Promise<Response> {
  const snapshot = q.since === 0 || q.snapshot;
  const sessionLimit = Math.min(q.limit, CHANGES_SESSION_LIMIT);
  const snapshotLimit = Math.min(q.limit, CHANGES_SNAPSHOT_LIMIT);
  const learning = q.with.has('learning_item');
  const unfinished = q.with.has('puzzle_snapshot');
  const out = await db.batch<Record<string, unknown>>([
    ...owner.statements,
    db.prepare("SELECT key, value FROM meta WHERE key IN ('rev', 'epoch', 'horizon_rev') LIMIT 3"),
    db.prepare(snapshot ? FEED_FAVORITES_LIVE : FEED_FAVORITES).bind(q.since, q.limit),
    db.prepare(snapshot ? FEED_PREFERENCES_LIVE : FEED_PREFERENCES).bind(q.since, q.limit),
    db.prepare(snapshot ? FEED_SESSIONS_LIVE : FEED_SESSIONS).bind(q.since, sessionLimit),
    db.prepare(snapshot ? FEED_ITEMS_LIVE : FEED_ITEMS).bind(q.since, q.limit),
    db.prepare(snapshot ? FEED_PUZZLES_LIVE : FEED_PUZZLES).bind(q.since, sessionLimit),
    ...(learning ? [db.prepare(snapshot ? FEED_LEARNING_LIVE : FEED_LEARNING).bind(q.since, q.limit)] : []),
    ...(unfinished ? [db.prepare(snapshot ? FEED_SNAPSHOTS_LIVE : FEED_SNAPSHOTS).bind(q.since, snapshotLimit)] : []),
  ]);
  owner.check(out); // 401 unless the session is live and current — before any other result is used
  const [, , metaRows, favs, prefs, sess, its, puz, ...asked] = out;
  const meta = new Map((metaRows!.results as { key: string; value: number }[]).map((r) => [r.key, r.value]));
  const [rev, epoch, horizonRev] = [meta.get('rev'), meta.get('epoch'), meta.get('horizon_rev')];
  if (rev === undefined || epoch === undefined || horizonRev === undefined) throw new Error('meta missing');
  // a checkpoint below the pruning point may have missed deletions: the device must take a snapshot
  if (!snapshot && q.since < horizonRev) throw new ApiError('checkpoint_expired', 'take a snapshot (since=0)');
  const f = (favs!.results as unknown as FavoriteRow[]).map(favoriteChange);
  const p = (prefs!.results as unknown as PreferenceRow[]).map(preferenceChange);
  const s = (sess!.results as unknown as SessionRow[]).map(sessionChange);
  const it = (its!.results as unknown as ItemRow[]).map((r) => itemChange(r, 'personal_item'));
  const pz = (puz!.results as unknown as SessionRow[]).map(sessionChange);
  const le = learning
    ? (asked.shift()!.results as unknown as ItemRow[]).map((r) => itemChange(r, 'learning_item'))
    : [];
  const un = unfinished ? (asked.shift()!.results as unknown as SnapshotRow[]).map(snapshotChange) : [];
  // Each table contributed its own lowest revs. A table that filled its limit may have more rows above its last rev,
  // so the page stops there: everything returned is then the lowest overall and nothing in between is skipped.
  const full = [
    [f, q.limit],
    [p, q.limit],
    [s, sessionLimit],
    [it, q.limit],
    [pz, sessionLimit],
    [le, q.limit],
    [un, snapshotLimit],
  ] as const;
  let cut = Infinity;
  for (const [rows, lim] of full)
    if (rows.length === lim && rows.length > 0) cut = Math.min(cut, rows[rows.length - 1]!.rev);
  const merged = [...f, ...p, ...s, ...it, ...pz, ...le, ...un]
    .filter((c) => c.rev <= cut)
    .sort((a, b) => a.rev - b.rev);
  const page = merged.slice(0, q.limit);
  const more = merged.length > q.limit || cut !== Infinity;
  const next = page.length > 0 ? page[page.length - 1]!.rev : q.since;
  // `rev`, the newest revision at this moment: a snapshot has live rows only, so what is deleted while a device reads its
  // pages is missing in all of them; the device asks for the changes since the `rev` of the first page afterwards
  return json({ epoch, rev, changes: page, next, more, snapshot });
}
