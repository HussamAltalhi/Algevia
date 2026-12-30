// O-09 / CL-004: the sync protocol as the browser sees it (docs/cloud/API_DESIGN.md §4–5, docs/cloud/OFFLINE_SYNC.md).
// Pure functions and types only — no storage, no network — so they are unit-tested directly.
import type { PlayRecord } from '../learning/store.ts';
import type { LearningSession } from '../learning/types.ts';
import type { FavRef, Settings } from '../settings/store.ts';

export const PUSH_LIMIT = 50; // mutations per push (the server's cap since D-59, for the 10 ms CPU limit)
/** D-62: a push stays under this many bytes of mutations (the server accepts 256 KiB per request). 64 KiB since D-89: of the
 *  10 ms of CPU that the Free plan allows, requests of 60–80 KB used 5–9 ms on Cloudflare (once 11.5), of 150 KB 8–14 ms. */
export const PUSH_BYTES = 64 * 1024;
/** D-62: largest learning session the server stores (cloud/worker MAX_SESSION_BYTES); larger ones stay local. */
export const MAX_SESSION_BYTES = 60 * 1024;
/** Release B (D-63): largest personal item the server stores (cloud/worker MAX_ITEM_BYTES); larger ones stay local. */
export const MAX_ITEM_BYTES = 32 * 1024;
/** Release Z (D-89): largest unfinished puzzle the server stores (cloud/worker MAX_SNAPSHOT_BYTES). */
export const MAX_SNAPSHOT_BYTES = 48 * 1024;
export const FEED_LIMIT = 200; // changes per page
export const TIMEOUT_MS = 10_000;
export const MASS_DELETE_LIMIT = 20; // more favourite removals in one change need the owner's confirmation
export const TRASH_DAYS = 30;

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

export type Entity =
  'favorite' | 'preference' | 'practice_session' | 'personal_item' | 'learning_item' | 'puzzle_snapshot';
/** A learning session document (src/learning/types.ts LearningSession), opaque to the sync layer. */
export type SessionDoc = { id: string; updatedAt: number; status: string } & Record<string, unknown>;
/** Release B (D-63): a personal item (src/learning/store.ts PersonalItem), opaque to the sync layer. */
export type ItemDoc = { id: string; kind: string; updatedAt: number; data?: unknown };
/** Item kinds the server accepts (cloud/worker ITEM_KINDS). */
export const ITEM_KINDS = ['review', 'pref', 'collection', 'note', 'test-template'] as const;
/** Release Z (D-89): learning progress and bookmarks, a category of its own (cloud/worker LEARNING_ITEM_KINDS). */
export const LEARNING_ITEM_KINDS = ['lesson', 'card', 'bookmark', 'diagnostic', 'revision'] as const;
export const ITEM_ID = /^[A-Za-z0-9:|._@-]{1,160}$/;
export type Op = 'upsert' | 'delete';

// Release Z (G06, D-89): an unfinished puzzle, or how it ended (docs/cloud/OFFLINE_SYNC.md §18)
export const PUZZLE_ENDS = ['completed', 'abandoned', 'deleted'] as const;
export type PuzzleEnd = (typeof PUZZLE_ENDS)[number];
export interface SnapshotDoc {
  id: string;
  activity: string;
  /** version of this document */
  format: number;
  session: LearningSession;
  /** null for the boards that are continued from the session's `progress` */
  play: PlayRecord | null;
  /** active time by device; together the session's `activeMs` */
  times: Record<string, number>;
}
export interface EndDoc {
  id: string;
  activity: string;
  ended: PuzzleEnd;
}

/** Wire data of a mutation (what the Worker validates). */
export type MutationData =
  | { exercise: ExerciseRef }
  | { key: string; value?: unknown }
  | { session: SessionDoc }
  | { item: ItemDoc }
  | { snapshot: SnapshotDoc | EndDoc };

export interface WireMutation {
  id: string;
  entity: Entity;
  op: Op;
  changed_at: number;
  /** unfinished puzzles and learning progress: the revision this state continues (0: the account does not have it yet) */
  base_rev?: number;
  data: MutationData;
}

/** A server row: in push results (`current`) and in the change feed. */
export interface Change {
  rev: number;
  entity: Entity;
  key: string;
  deleted: boolean;
  changed_at: number;
  device_id: string;
  /** learning sessions arrive as the stored JSON text (D-62) */
  data?:
    | { exercise: ExerciseRef }
    | { key: string; value: unknown }
    | { session_json: string }
    | { item_json: string }
    | { snapshot_json: string }
    /** a puzzle that ended: how, and the revision the ender knew */
    | { ended: PuzzleEnd; base_rev: number };
}

export type PushResult =
  | { id: string; status: 'applied' | 'duplicate'; rev: number }
  /** conflict: an unfinished puzzle that continues another revision than the account's; nothing was written */
  | { id: string; status: 'superseded' | 'conflict'; rev: number; current: Change }
  | { id: string; status: 'rejected'; reason: string };

export interface PushResponse {
  epoch: number;
  epoch_changed?: boolean;
  results: PushResult[];
}
export interface ChangesResponse {
  epoch: number;
  /** the newest revision of the account when it answered (missing from a Worker before Release Z) */
  rev?: number;
  changes: Change[];
  next: number;
  more: boolean;
}

// ---------- preferences (docs/cloud/OFFLINE_SYNC.md §9)

/** Synced by default once the owner turns sync on: learning choices that should follow the owner. */
export const LEARNING_KEYS = [
  'language',
  'defaultQuantity',
  'defaultLevel',
  'answersVisible',
  'solutionsVisible',
  'shortcuts',
  'pdf',
] as const;
/**
 * Screen and font choices: device-only unless the owner ticks "also sync display and fonts" on this device. The
 * Arabic, English, code and math blocks are separate keys, so each keeps its own value (and its own last writer).
 */
export const DISPLAY_KEYS = ['theme', 'density', 'uiScale', 'arabic', 'english', 'code', 'math'] as const;
export type PrefKey = (typeof LEARNING_KEYS)[number] | (typeof DISPLAY_KEYS)[number];
export const syncedKeys = (display: boolean): PrefKey[] => [...LEARNING_KEYS, ...(display ? DISPLAY_KEYS : [])];

/** Stable JSON (sorted object keys) so equal settings always compare equal. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v !== null && typeof v === 'object')
    return `{${Object.keys(v)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  return JSON.stringify(v) ?? 'null';
}

export const prefValue = (s: Settings, k: PrefKey): unknown => s[k];

// ---------- favourites

/** Local record id ("favorite:<exercise id>" / "preference:<key>"). */
export const recordId = (entity: Entity, localKey: string) => `${entity}:${localKey}`;
/** The server's natural key of a favourite. */
export const favoriteServerKey = (e: Pick<ExerciseRef, 'exercise_id' | 'fingerprint' | 'generator_version'>) =>
  `${e.exercise_id}|${e.fingerprint}|${e.generator_version}`;

/** The app's favourite (LocalStorage shape) for a server reference; generated exercises keep seed and level. */
export function favFromRef(e: ExerciseRef): FavRef {
  return e.kind === 'generated' && e.seed
    ? { id: e.exercise_id, category: e.category, kind: 'math', seed: e.seed, difficulty: e.difficulty }
    : { id: e.exercise_id, category: e.category, kind: 'math' };
}

// ---------- retry policy (docs/cloud/OFFLINE_SYNC.md §6)

/** Delay before retry n (0-based): 2 s × 2ⁿ with ±20 % jitter, at most 15 minutes. `rand` ∈ [0, 1). */
export function backoff(n: number, rand: number): number {
  const base = Math.min(2_000 * 2 ** Math.min(n, 20), 15 * 60_000);
  return Math.round(Math.min(base * (0.8 + 0.4 * rand), 15 * 60_000));
}

/** Seconds from a Retry-After header (delta-seconds only), bounded to 1 s … 1 h; null when absent or malformed. */
export function retryAfterMs(header: string | null): number | null {
  if (header === null || !/^\d{1,6}$/.test(header.trim())) return null;
  return Math.min(Math.max(Number(header.trim()), 1), 3600) * 1000;
}

// ---------- response checks (the server is trusted for authority, not for shape)

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;

export function isExerciseRef(v: unknown): v is ExerciseRef {
  if (!isObj(v)) return false;
  return (
    (v.kind === 'corpus' || v.kind === 'generated') &&
    typeof v.exercise_id === 'string' &&
    /^[A-Z0-9-]{4,60}$/.test(v.exercise_id) &&
    typeof v.fingerprint === 'string' &&
    /^[0-9a-f]{8,64}$/.test(v.fingerprint) &&
    typeof v.generator_version === 'string' &&
    typeof v.category === 'string' &&
    /^[A-Z0-9-]{2,12}$/.test(v.category) &&
    isInt(v.difficulty) &&
    (v.difficulty as number) >= 1 &&
    (v.difficulty as number) <= 5 &&
    (v.dataset_version === null || typeof v.dataset_version === 'string') &&
    (v.seed === null || typeof v.seed === 'string')
  );
}

export function isChange(v: unknown): v is Change {
  if (!isObj(v)) return false;
  if (!isInt(v.rev) || !isInt(v.changed_at) || typeof v.deleted !== 'boolean' || typeof v.key !== 'string')
    return false;
  if (typeof v.device_id !== 'string' || !ULID.test(v.device_id)) return false;
  if (v.entity === 'favorite') return isObj(v.data) && isExerciseRef(v.data.exercise);
  if (v.entity === 'preference')
    return v.deleted ? true : isObj(v.data) && typeof v.data.key === 'string' && v.data.key === v.key;
  if (v.entity === 'practice_session')
    return (
      ULID.test(v.key) &&
      (v.deleted ||
        (isObj(v.data) && typeof v.data.session_json === 'string' && v.data.session_json.length <= MAX_SESSION_BYTES))
    );
  if (v.entity === 'personal_item' || v.entity === 'learning_item')
    return (
      ITEM_ID.test(v.key) &&
      (v.deleted ||
        (isObj(v.data) && typeof v.data.item_json === 'string' && v.data.item_json.length <= MAX_ITEM_BYTES))
    );
  if (v.entity === 'puzzle_snapshot')
    return (
      ULID.test(v.key) &&
      isObj(v.data) &&
      (v.deleted
        ? (PUZZLE_ENDS as readonly unknown[]).includes(v.data.ended) && isInt(v.data.base_rev)
        : typeof v.data.snapshot_json === 'string' && v.data.snapshot_json.length <= MAX_SNAPSHOT_BYTES)
    );
  return false;
}

export function isPushResponse(v: unknown): v is PushResponse {
  if (!isObj(v) || !isInt(v.epoch) || !Array.isArray(v.results)) return false;
  return v.results.every(
    (r) =>
      isObj(r) &&
      typeof r.id === 'string' &&
      (((r.status === 'applied' || r.status === 'duplicate') && isInt(r.rev)) ||
        ((r.status === 'superseded' || r.status === 'conflict') && isInt(r.rev) && isChange(r.current)) ||
        (r.status === 'rejected' && typeof r.reason === 'string')),
  );
}

export function isChangesResponse(v: unknown): v is ChangesResponse {
  return (
    isObj(v) &&
    isInt(v.epoch) &&
    (v.rev === undefined || isInt(v.rev)) &&
    isInt(v.next) &&
    typeof v.more === 'boolean' &&
    Array.isArray(v.changes) &&
    v.changes.every(isChange)
  );
}
