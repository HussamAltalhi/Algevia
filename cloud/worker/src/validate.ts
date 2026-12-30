// Request validation (docs/cloud/API_DESIGN.md §4–5, docs/cloud/DATABASE_DESIGN.md §7).
// Strict: unknown keys are rejected, every string and number is bounded, and error messages name the field path and
// the rule — never the submitted value. A malformed request is rejected whole (400); per-mutation decisions that
// need server state (missing parent, too old, future) are made later and reported as `rejected`.
import { CHANGES_DEFAULT_LIMIT, CHANGES_MAX_LIMIT, MAX_CLOCK_SKEW_MS, MAX_MUTATIONS } from './config.ts';
import { ApiError } from './http.ts';

export const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;
const EXERCISE_ID = /^[A-Z0-9-]{4,60}$/;
const FINGERPRINT = /^[0-9a-f]{8,64}$/;
const GENERATOR_VERSION = /^[A-Za-z0-9._@-]{3,40}$/;
const DATASET_VERSION = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/;
const CATEGORY = /^[A-Z0-9-]{2,12}$/;
const DIGITS = /^\d{1,16}$/;

/** Every entity the protocol knows; each is enabled by the phase that creates its table. */
export const ENTITIES = [
  'favorite',
  'preference',
  'practice_session',
  'personal_item',
  'attempt',
  'review_flag',
  'note',
  'collection',
  'collection_item',
  'goal',
  'learning_item',
  'puzzle_snapshot',
] as const;
export type Entity = (typeof ENTITIES)[number];
/** CL-004 enables favourites and preferences (migration 0003); D-62 (owner feedback FB-07) enables learning sessions
 * (migration 0005, table learning_sessions); Algevia 3.0 Release B (D-63) enables personal items (migration 0006,
 * table personal_items: review marks, goals, settings, collections, notes, test templates — one generic entity
 * instead of the separate CL-008/CL-010 entities, which stay disabled); Algevia 4.0 Release Z (D-89) enables learning
 * items and unfinished puzzles (migration 0008). */
export const ENABLED_ENTITIES: ReadonlySet<Entity> = new Set<Entity>([
  'favorite',
  'preference',
  'practice_session',
  'personal_item',
  'learning_item',
  'puzzle_snapshot',
]);
/** Entities a device receives only when it asks for them (`with=`): each has its own consent there, and an app from
 *  before Release Z would refuse a page that holds one. */
export const ASKED_ENTITIES = ['learning_item', 'puzzle_snapshot'] as const;
/** Entities whose changes name the revision they were made from. */
const BASED_ENTITIES: ReadonlySet<Entity> = new Set<Entity>(ASKED_ENTITIES);
export type AskedEntity = (typeof ASKED_ENTITIES)[number];

export interface ExerciseRef {
  kind: 'corpus' | 'generated';
  exercise_id: string;
  fingerprint: string;
  generator_version: string;
  dataset_version: string | null;
  seed: string | null;
  category: string;
  difficulty: number;
}

export interface Mutation {
  id: string;
  entity: Entity;
  op: 'upsert' | 'delete';
  changed_at: number;
  data: Record<string, unknown>;
  /** BASED_ENTITIES: the revision this change was made from (0: the device never had one) */
  base_rev: number | null;
}

export interface PushRequest {
  device_id: string;
  epoch: number;
  mutations: Mutation[];
}

export interface ChangesQuery {
  since: number;
  limit: number;
  /** Continue a snapshot (live rows only, no horizon check); `since=0` is always a snapshot. */
  snapshot: boolean;
  /** the entities of ASKED_ENTITIES this device wants */
  with: ReadonlySet<AskedEntity>;
}

const bad = (path: string, rule: string): never => {
  throw new ApiError('invalid_request', `${path}: ${rule}`);
};

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
}

function object(v: unknown, path: string, required: readonly string[], optional: readonly string[] = []) {
  if (!isPlainObject(v)) return bad(path, 'must be an object');
  for (const k of Object.keys(v))
    if (!required.includes(k) && !optional.includes(k)) bad(`${path}.${k}`, 'unknown field');
  for (const k of required) if (!(k in v)) bad(`${path}.${k}`, 'required');
  return v;
}

function string(v: unknown, path: string, re: RegExp): string {
  if (typeof v !== 'string') return bad(path, 'must be a string');
  if (!re.test(v)) return bad(path, 'invalid format');
  return v;
}

function int(v: unknown, path: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v)) return bad(path, 'must be an integer');
  if (v < min || v > max) return bad(path, `must be between ${min} and ${max}`);
  return v;
}

export function validateExerciseRef(v: unknown, path: string): ExerciseRef {
  const o = object(
    v,
    path,
    ['kind', 'exercise_id', 'fingerprint', 'generator_version', 'category', 'difficulty'],
    ['dataset_version', 'seed'],
  );
  const kind = o.kind;
  if (kind !== 'corpus' && kind !== 'generated') return bad(`${path}.kind`, 'unknown value');
  const ref: ExerciseRef = {
    kind,
    exercise_id: string(o.exercise_id, `${path}.exercise_id`, EXERCISE_ID),
    fingerprint: string(o.fingerprint, `${path}.fingerprint`, FINGERPRINT),
    generator_version: string(o.generator_version, `${path}.generator_version`, GENERATOR_VERSION),
    dataset_version:
      o.dataset_version === undefined || o.dataset_version === null
        ? null
        : string(o.dataset_version, `${path}.dataset_version`, DATASET_VERSION),
    seed: o.seed === undefined || o.seed === null ? null : string(o.seed, `${path}.seed`, /^[\x20-\x7e]{1,300}$/),
    category: string(o.category, `${path}.category`, CATEGORY),
    difficulty: int(o.difficulty, `${path}.difficulty`, 1, 5),
  };
  if (kind === 'corpus' && ref.dataset_version === null) bad(`${path}.dataset_version`, 'required for corpus');
  if (kind === 'generated' && ref.seed === null) bad(`${path}.seed`, 'required for generated');
  return ref;
}

export function validatePushRequest(body: unknown): PushRequest {
  const o = object(body, 'body', ['device_id', 'epoch', 'mutations']);
  const device_id = string(o.device_id, 'device_id', ULID);
  // 0 = a device that has not synced yet: the answer is always epoch_changed with the current epoch, nothing applied
  const epoch = int(o.epoch, 'epoch', 0, Number.MAX_SAFE_INTEGER);
  if (!Array.isArray(o.mutations)) return bad('mutations', 'must be an array');
  if (o.mutations.length > MAX_MUTATIONS)
    throw new ApiError('payload_too_large', `mutations: at most ${MAX_MUTATIONS} per request`);
  if (o.mutations.length === 0) bad('mutations', 'must not be empty');
  const seen = new Set<string>();
  const mutations = o.mutations.map((raw: unknown, i: number): Mutation => {
    const p = `mutations[${i}]`;
    const m = object(raw, p, ['id', 'entity', 'op', 'changed_at', 'data'], ['base_rev']);
    const id = string(m.id, `${p}.id`, ULID);
    if (seen.has(id)) bad(`${p}.id`, 'duplicate in this request');
    seen.add(id);
    const entity = m.entity;
    if (typeof entity !== 'string' || !(ENTITIES as readonly string[]).includes(entity))
      return bad(`${p}.entity`, 'unknown value');
    const op = m.op;
    if (op !== 'upsert' && op !== 'delete') return bad(`${p}.op`, 'unknown value');
    const changed_at = int(m.changed_at, `${p}.changed_at`, 0, Number.MAX_SAFE_INTEGER);
    if (!isPlainObject(m.data)) return bad(`${p}.data`, 'must be an object');
    let base_rev: number | null = null;
    const based = BASED_ENTITIES.has(entity as Entity);
    if (m.base_rev !== undefined) {
      if (!based) bad(`${p}.base_rev`, 'not for this entity');
      base_rev = int(m.base_rev, `${p}.base_rev`, 0, Number.MAX_SAFE_INTEGER);
    } else if (based) bad(`${p}.base_rev`, 'required');
    return { id, entity: entity as Entity, op, changed_at, data: m.data, base_rev };
  });
  // Structure first, so a malformed request is reported as such; then the phase rule.
  mutations.forEach((m, i) => {
    if (!ENABLED_ENTITIES.has(m.entity)) bad(`mutations[${i}].entity`, 'not enabled on this server');
  });
  return { device_id, epoch, mutations };
}

/** `?since=<rev>&limit=<n>[&snapshot=1][&with=<entity>,<entity>]`; each parameter at most once, nothing else. */
export function validateChangesQuery(params: URLSearchParams): ChangesQuery {
  const keys = [...params.keys()];
  for (const k of keys) if (!['since', 'limit', 'snapshot', 'with'].includes(k)) bad(k, 'unknown parameter');
  if (new Set(keys).size !== keys.length) bad('query', 'repeated parameter');
  const since = params.get('since');
  if (since === null) return bad('since', 'required');
  if (!DIGITS.test(since)) return bad('since', 'must be a non-negative integer');
  const snap = params.get('snapshot');
  if (snap !== null && snap !== '1') bad('snapshot', 'must be 1');
  const asked = params.get('with')?.split(',') ?? [];
  if (asked.some((e) => !(ASKED_ENTITIES as readonly string[]).includes(e)) || new Set(asked).size !== asked.length)
    bad('with', 'unknown or repeated entity');
  const limitRaw = params.get('limit');
  if (limitRaw !== null && !DIGITS.test(limitRaw)) return bad('limit', 'must be an integer');
  return {
    since: int(Number(since), 'since', 0, Number.MAX_SAFE_INTEGER),
    limit: limitRaw === null ? CHANGES_DEFAULT_LIMIT : int(Number(limitRaw), 'limit', 1, CHANGES_MAX_LIMIT),
    snapshot: snap === '1',
    with: new Set(asked as AskedEntity[]),
  };
}

/** Server-side time rule for a well-formed mutation (docs/cloud/OFFLINE_SYNC.md §4). */
export function classifyChangedAt(changedAt: number, now: number, horizonTime: number): 'ok' | 'future' | 'too_old' {
  if (changedAt > now + MAX_CLOCK_SKEW_MS) return 'future';
  if (horizonTime > 0 && changedAt < horizonTime) return 'too_old';
  return 'ok';
}
