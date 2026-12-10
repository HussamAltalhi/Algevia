// Synchronisation endpoints (CL-004): POST /v1/sync/push and GET /v1/sync/changes for the entities enabled so far —
// favourites and preferences (docs/cloud/API_DESIGN.md §4–5, docs/cloud/OFFLINE_SYNC.md §4–7).
//
// Push, per request: (1) the whole body is validated (400 before any D1 access beyond the owner check); (2) ONE read
// batch loads meta and every target row; (3) each mutation is decided in order, in memory: duplicate (the row was last
// written by this mutation id), rejected (future / older than the pruning horizon / value outside the app's rules),
// superseded (the row holds a newer (changed_at, device_id)) or applied; (4) ONE write batch — a single SQLite
// transaction — stores the applied ones, each preceded by a meta.rev increment and guarded so an older write can never
// overwrite a newer one even if another push raced in between; (5) ONE read batch re-reads the written rows: a row
// that carries the mutation's id was applied, any other outcome is reported as superseded with the current row.
// At most 3 D1 queries per push (each batch counts as one), never one per mutation.
//
// The change feed reads each synced table from its rev index, merges by rev and returns at most `limit` changes.
// `since=0` (and `snapshot=1` to continue one) is a snapshot: live rows only, never 410.
import { CURRENT_REV_SQL, nextRevStatement, type Meta } from './db.ts';
import {
  favoriteKey,
  preferenceValueAllowed,
  validateFavoriteData,
  validatePreferenceData,
  type FavoriteData,
  type PreferenceData,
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
export type SyncMutation = FavoriteMutation | PreferenceMutation;

export interface ParsedPush {
  device_id: string;
  epoch: number;
  mutations: SyncMutation[];
}

/** A server row as the client sees it: the same shape in push results (`current`) and in the change feed. */
export interface Change {
  rev: number;
  entity: 'favorite' | 'preference';
  key: string;
  deleted: boolean;
  changed_at: number;
  device_id: string;
  data?: { exercise: ExerciseRef } | { key: string; value: unknown };
}

export type Result =
  | { id: string; status: 'applied' | 'duplicate'; rev: number }
  | { id: string; status: 'superseded'; rev: number; current: Change }
  | { id: string; status: 'rejected'; reason: 'future' | 'too_old' | 'invalid_value' };

/** Structural validation plus each enabled entity's payload rules; throws 400/413 for a malformed request. */
export function parsePush(body: unknown): ParsedPush {
  const req = validatePushRequest(body);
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
    // validatePushRequest refuses every entity that is not enabled; this line is unreachable
    throw new ApiError('invalid_request', `mutations[${i}].entity: not enabled on this server`);
  });
  return { device_id: req.device_id, epoch: req.epoch, mutations };
}

// ---------- SQL (constant text; values only through bind)

const FAVORITE_COLUMNS =
  'f.rev, f.changed_at, f.device_id, f.mutation_id, f.deleted_at, r.kind, r.exercise_id, r.fingerprint, r.generator_version, r.dataset_version, r.seed, r.category, r.difficulty';
const SELECT_FAVORITE = `SELECT ${FAVORITE_COLUMNS} FROM favorites f JOIN exercise_refs r ON r.id = f.ref_id WHERE r.exercise_id = ?1 AND r.fingerprint = ?2 AND r.generator_version = ?3 LIMIT 1`;
const PREFERENCE_COLUMNS = 'rev, changed_at, device_id, mutation_id, deleted_at, key, value';
const SELECT_PREFERENCE = `SELECT ${PREFERENCE_COLUMNS} FROM preferences WHERE key = ?1 LIMIT 1`;

const INSERT_REF =
  'INSERT INTO exercise_refs (kind, exercise_id, fingerprint, generator_version, dataset_version, seed, category, difficulty) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) ON CONFLICT (exercise_id, fingerprint, generator_version) DO NOTHING';
// The guard compares the (changed_at, device_id) tuples, so a write that lost a race to a newer one changes nothing.
const UPSERT_FAVORITE = `INSERT INTO favorites (ref_id, device_id, mutation_id, changed_at, rev, deleted_at) VALUES ((SELECT id FROM exercise_refs WHERE exercise_id = ?1 AND fingerprint = ?2 AND generator_version = ?3), ?4, ?5, ?6, ${CURRENT_REV_SQL}, ?7) ON CONFLICT (ref_id) DO UPDATE SET device_id = excluded.device_id, mutation_id = excluded.mutation_id, changed_at = excluded.changed_at, rev = excluded.rev, deleted_at = excluded.deleted_at WHERE (excluded.changed_at, excluded.device_id) > (favorites.changed_at, favorites.device_id)`;
const UPSERT_PREFERENCE = `INSERT INTO preferences (key, value, device_id, mutation_id, changed_at, rev, deleted_at) VALUES (?1, ?2, ?3, ?4, ?5, ${CURRENT_REV_SQL}, ?6) ON CONFLICT (key) DO UPDATE SET value = excluded.value, device_id = excluded.device_id, mutation_id = excluded.mutation_id, changed_at = excluded.changed_at, rev = excluded.rev, deleted_at = excluded.deleted_at WHERE (excluded.changed_at, excluded.device_id) > (preferences.changed_at, preferences.device_id)`;

const FEED_FAVORITES = `SELECT ${FAVORITE_COLUMNS} FROM favorites f JOIN exercise_refs r ON r.id = f.ref_id WHERE f.rev > ?1 ORDER BY f.rev LIMIT ?2`;
const FEED_FAVORITES_LIVE = `SELECT ${FAVORITE_COLUMNS} FROM favorites f JOIN exercise_refs r ON r.id = f.ref_id WHERE f.rev > ?1 AND f.deleted_at IS NULL ORDER BY f.rev LIMIT ?2`;
const FEED_PREFERENCES = `SELECT ${PREFERENCE_COLUMNS} FROM preferences WHERE rev > ?1 ORDER BY rev LIMIT ?2`;
const FEED_PREFERENCES_LIVE = `SELECT ${PREFERENCE_COLUMNS} FROM preferences WHERE rev > ?1 AND deleted_at IS NULL ORDER BY rev LIMIT ?2`;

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

// ---------- push

const keyOf = (m: SyncMutation) => (m.entity === 'favorite' ? `f:${favoriteKey(m.data.exercise)}` : `p:${m.data.key}`);

function selectFor(db: D1Database, m: SyncMutation): D1PreparedStatement {
  if (m.entity === 'favorite') {
    const e = m.data.exercise;
    return db.prepare(SELECT_FAVORITE).bind(e.exercise_id, e.fingerprint, e.generator_version);
  }
  return db.prepare(SELECT_PREFERENCE).bind(m.data.key);
}

function toChange(m: SyncMutation, row: Row | undefined): Change | undefined {
  if (row === undefined) return undefined;
  return m.entity === 'favorite' ? favoriteChange(row as FavoriteRow) : preferenceChange(row as PreferenceRow);
}

/** Reads the current row of every distinct target (one batch = one D1 query). */
async function readTargets(db: D1Database, ms: SyncMutation[], withMeta: boolean) {
  const first = new Map<string, SyncMutation>();
  for (const m of ms) if (!first.has(keyOf(m))) first.set(keyOf(m), m);
  const keys = [...first.keys()];
  const statements = keys.map((k) => selectFor(db, first.get(k)!));
  if (withMeta)
    statements.unshift(
      db.prepare("SELECT key, value FROM meta WHERE key IN ('rev', 'epoch', 'horizon_rev', 'horizon_time') LIMIT 4"),
    );
  const out = await db.batch<Record<string, unknown>>(statements);
  const offset = withMeta ? 1 : 0;
  const rows = new Map<string, Row | undefined>();
  keys.forEach((k, i) => rows.set(k, out[i + offset]!.results[0] as Row | undefined));
  let meta: Meta | null = null;
  if (withMeta) {
    const m = new Map((out[0]!.results as { key: string; value: number }[]).map((r) => [r.key, r.value]));
    const get = (k: string) => {
      const v = m.get(k);
      if (typeof v !== 'number' || !Number.isSafeInteger(v)) throw new Error(`meta.${k} missing or invalid`);
      return v;
    };
    meta = { rev: get('rev'), epoch: get('epoch'), horizonRev: get('horizon_rev'), horizonTime: get('horizon_time') };
  }
  return { rows, meta };
}

/** (a.changed_at, a.device_id) > (b.changed_at, b.device_id), the order the SQL guard uses (binary text order). */
const newer = (a: { changed_at: number; device_id: string }, b: { changed_at: number; device_id: string }) =>
  a.changed_at > b.changed_at || (a.changed_at === b.changed_at && a.device_id > b.device_id);

function writeStatements(db: D1Database, m: SyncMutation, deviceId: string): D1PreparedStatement[] {
  const deletedAt = m.op === 'delete' ? m.changed_at : null;
  if (m.entity === 'favorite') {
    const e = m.data.exercise;
    return [
      nextRevStatement(db),
      db
        .prepare(INSERT_REF)
        .bind(
          e.kind,
          e.exercise_id,
          e.fingerprint,
          e.generator_version,
          e.dataset_version,
          e.seed,
          e.category,
          e.difficulty,
        ),
      db
        .prepare(UPSERT_FAVORITE)
        .bind(e.exercise_id, e.fingerprint, e.generator_version, deviceId, m.id, m.changed_at, deletedAt),
    ];
  }
  // a tombstone keeps the column NOT NULL with the JSON value null
  const value = m.data.value ?? 'null';
  return [
    nextRevStatement(db),
    db.prepare(UPSERT_PREFERENCE).bind(m.data.key, value, deviceId, m.id, m.changed_at, deletedAt),
  ];
}

export async function push(db: D1Database, body: unknown, now = Date.now()): Promise<Response> {
  const req = parsePush(body);
  const { rows, meta } = await readTargets(db, req.mutations, true);
  if (meta!.epoch !== req.epoch) return json({ epoch: meta!.epoch, epoch_changed: true, results: [] });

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
    const time = classifyChangedAt(m.changed_at, now, meta!.horizonTime);
    if (time !== 'ok') {
      decided.push({ id: m.id, status: 'rejected', reason: time });
      continue;
    }
    if (m.entity === 'preference' && !preferenceValueAllowed(m.data)) {
      decided.push({ id: m.id, status: 'rejected', reason: 'invalid_value' });
      continue;
    }
    const incoming = { changed_at: m.changed_at, device_id: req.device_id };
    if (row !== undefined && !newer(incoming, row)) {
      decided.push({ id: m.id, status: 'superseded', rev: row.rev, current: toChange(m, row)! });
      continue;
    }
    decided.push({ id: m.id, status: 'planned', m });
    state.set(k, { ...incoming, mutation_id: m.id, rev: 0, deleted_at: m.op === 'delete' ? m.changed_at : null });
  }

  const planned = decided.flatMap((d) => (d.status === 'planned' ? [d.m] : []));
  let after = new Map<string, Row | undefined>();
  if (planned.length > 0) {
    // one write batch = one transaction: either every applied mutation is stored with its rev, or none is
    await db.batch(planned.flatMap((m) => writeStatements(db, m, req.device_id)));
    after = (await readTargets(db, planned, false)).rows;
  }
  const results: Result[] = decided.map((d) => {
    if (d.status !== 'planned') return d;
    const row = after.get(keyOf(d.m));
    if (row !== undefined && row.mutation_id === d.id) return { id: d.id, status: 'applied', rev: row.rev };
    // a concurrent push (or a later mutation of this push) holds a newer value: report it like any superseded write
    if (row === undefined) throw new Error('row missing after write');
    return { id: d.id, status: 'superseded', rev: row.rev, current: toChange(d.m, row)! };
  });
  return json({ epoch: meta!.epoch, results });
}

// ---------- change feed

export async function changes(db: D1Database, q: ChangesQuery): Promise<Response> {
  const snapshot = q.since === 0 || q.snapshot;
  const [metaRows, favs, prefs] = await db.batch<Record<string, unknown>>([
    db.prepare("SELECT key, value FROM meta WHERE key IN ('epoch', 'horizon_rev') LIMIT 2"),
    db.prepare(snapshot ? FEED_FAVORITES_LIVE : FEED_FAVORITES).bind(q.since, q.limit),
    db.prepare(snapshot ? FEED_PREFERENCES_LIVE : FEED_PREFERENCES).bind(q.since, q.limit),
  ]);
  const meta = new Map((metaRows!.results as { key: string; value: number }[]).map((r) => [r.key, r.value]));
  const epoch = meta.get('epoch');
  const horizonRev = meta.get('horizon_rev');
  if (typeof epoch !== 'number' || typeof horizonRev !== 'number') throw new Error('meta missing');
  // a checkpoint below the pruning point may have missed deletions: the device must take a snapshot
  if (!snapshot && q.since < horizonRev) throw new ApiError('checkpoint_expired', 'take a snapshot (since=0)');
  const f = (favs!.results as unknown as FavoriteRow[]).map(favoriteChange);
  const p = (prefs!.results as unknown as PreferenceRow[]).map(preferenceChange);
  const merged = [...f, ...p].sort((a, b) => a.rev - b.rev);
  const page = merged.slice(0, q.limit);
  // each table contributed its own lowest revs, so the first `limit` of the merge are the lowest overall
  const more = merged.length > q.limit || f.length === q.limit || p.length === q.limit;
  const next = page.length > 0 ? page[page.length - 1]!.rev : q.since;
  return json({ epoch, changes: page, next, more, snapshot });
}
