// Synced entities enabled by CL-004: favourites and preferences (docs/cloud/OFFLINE_SYNC.md §4, §9;
// docs/cloud/API_DESIGN.md §4). Two kinds of checks:
//  - shape (validateEntityData): field names, types, sizes — a malformed payload rejects the whole push with 400;
//  - value rules (preferenceValueProblem): a well-formed preference whose value is outside the app's allowed range is
//    a per-mutation `rejected` result (reason `invalid_value`), so one odd value never blocks the rest of the outbox.
import { MAX_ITEM_BYTES, MAX_SESSION_BYTES, MAX_SNAPSHOT_BYTES } from './config.ts';
import { ApiError } from './http.ts';
import { isPlainObject, ULID, validateExerciseRef, type ExerciseRef } from './validate.ts';

/**
 * Settings keys the server accepts (the top-level keys of the app's Settings object). Which of them a device
 * actually syncs is the device's choice (docs/cloud/OFFLINE_SYNC.md §9): by default the "learning" group; the
 * "display" group (theme, density, scale, fonts) only after the owner opts in on that device.
 */
export const PREFERENCE_KEYS = [
  'language',
  'defaultQuantity',
  'defaultLevel',
  'answersVisible',
  'solutionsVisible',
  'shortcuts',
  'pdf',
  'theme',
  'density',
  'uiScale',
  'arabic',
  'english',
  'code',
  'math',
] as const;
export type PreferenceKey = (typeof PREFERENCE_KEYS)[number];

/** Largest stored preference value (JSON text), as in the `preferences.value` CHECK constraint. */
export const MAX_PREFERENCE_BYTES = 4096;

export interface FavoriteData {
  exercise: ExerciseRef;
}
export interface PreferenceData {
  key: PreferenceKey;
  /** JSON text of the value; null for a deletion. */
  value: string | null;
}

const bad = (path: string, rule: string): never => {
  throw new ApiError('invalid_request', `${path}: ${rule}`);
};

/** Natural key of a favourite on the wire and in the change feed. */
export const favoriteKey = (r: Pick<ExerciseRef, 'exercise_id' | 'fingerprint' | 'generator_version'>): string =>
  `${r.exercise_id}|${r.fingerprint}|${r.generator_version}`;

export function validateFavoriteData(data: Record<string, unknown>, path: string): FavoriteData {
  for (const k of Object.keys(data)) if (k !== 'exercise') bad(`${path}.${k}`, 'unknown field');
  if (!('exercise' in data)) bad(`${path}.exercise`, 'required');
  return { exercise: validateExerciseRef(data.exercise, `${path}.exercise`) };
}

export function validatePreferenceData(
  data: Record<string, unknown>,
  op: 'upsert' | 'delete',
  path: string,
): PreferenceData {
  const allowed = op === 'upsert' ? ['key', 'value'] : ['key'];
  for (const k of Object.keys(data)) if (!allowed.includes(k)) bad(`${path}.${k}`, 'unknown field');
  for (const k of allowed) if (!(k in data)) bad(`${path}.${k}`, 'required');
  const key = data.key;
  if (typeof key !== 'string' || !(PREFERENCE_KEYS as readonly string[]).includes(key))
    return bad(`${path}.key`, 'not an allowed preference key');
  if (op === 'delete') return { key: key as PreferenceKey, value: null };
  const text = JSON.stringify(data.value);
  if (text === undefined) return bad(`${path}.value`, 'must be a JSON value');
  if (new TextEncoder().encode(text).byteLength > MAX_PREFERENCE_BYTES)
    return bad(`${path}.value`, `larger than ${MAX_PREFERENCE_BYTES} bytes`);
  return { key: key as PreferenceKey, value: text };
}

// ---------- value rules (mirror app/frontend/src/settings/store.ts sanitizeSettings; a value the app would replace
// with a default is refused here so it never reaches another device)

const isNum = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const isInt = (v: unknown, lo: number, hi: number) => isNum(v, lo, hi) && Number.isInteger(v);
const FONT_ID = /^[a-z0-9-]{2,40}$/;
const isFont = (v: unknown) => typeof v === 'string' && FONT_ID.test(v);

function exactKeys(v: unknown, keys: string[]): v is Record<string, unknown> {
  if (!isPlainObject(v)) return false;
  const k = Object.keys(v);
  return k.length === keys.length && keys.every((x) => k.includes(x));
}

function typo(v: unknown, extra: string[] = []): boolean {
  if (!exactKeys(v, ['family', 'size', 'weight', 'lineHeight', ...extra])) return false;
  return isFont(v.family) && isNum(v.size, 10, 40) && isInt(v.weight, 100, 900) && isNum(v.lineHeight, 1, 3);
}

const RULES: Record<PreferenceKey, (v: unknown) => boolean> = {
  language: (v) => v === 'ar' || v === 'en',
  defaultQuantity: (v) => isInt(v, 1, 5000),
  defaultLevel: (v) => v === 'mixed' || isInt(v, 1, 5),
  answersVisible: (v) => typeof v === 'boolean',
  solutionsVisible: (v) => typeof v === 'boolean',
  shortcuts: (v) => typeof v === 'boolean',
  pdf: (v) =>
    exactKeys(v, ['arabicFont', 'englishFont', 'gridFont', 'clueSize', 'titleSize']) &&
    isFont(v.arabicFont) &&
    isFont(v.englishFont) &&
    isFont(v.gridFont) &&
    isNum(v.clueSize, 7, 16) &&
    isNum(v.titleSize, 10, 28),
  theme: (v) => v === 'light' || v === 'dark' || v === 'system',
  density: (v) => v === 'compact' || v === 'comfortable' || v === 'expanded',
  uiScale: (v) => isNum(v, 75, 150),
  arabic: (v) => typo(v),
  english: (v) => typo(v),
  code: (v) => typo(v, ['ligatures']) && typeof (v as Record<string, unknown>).ligatures === 'boolean',
  math: (v) =>
    exactKeys(v, ['scale', 'matrixStretch', 'spacing', 'align']) &&
    isNum(v.scale, 0.7, 2) &&
    isNum(v.matrixStretch, 1, 2) &&
    isNum(v.spacing, 0, 2) &&
    (v.align === 'start' || v.align === 'center'),
};

/** Whether a well-formed preference value is acceptable (true) — otherwise the mutation is `rejected`. */
export function preferenceValueAllowed(data: PreferenceData): boolean {
  if (data.value === null) return true;
  return RULES[data.key](JSON.parse(data.value) as unknown);
}

// ---------- learning sessions (D-62, owner feedback FB-07; migration 0005)
//
// The session document is opaque to the server apart from the fields it indexes or enforces: its id (the record key),
// activity, mode, status (a completed session is final) and start time. Everything else is the app's own format
// (src/learning/types.ts), stored verbatim as JSON text. A delete needs only those fields.

/** Release F (D-68): the logic puzzles, stored in puzzle_sessions (migration 0007), the others in learning_sessions.
 * Release L (D-74) adds puzzle groups B and C; the table's CHECK already allows any lower-case name, so no migration. */
export const PUZZLE_ACTIVITIES = [
  'kakuro',
  'nonogram',
  'cages',
  'futoshiki',
  'magic',
  'cryptarithm',
  'numberpath',
  'consecutive',
  'numsearch',
  'logicgrid',
  'pattern',
  'mines',
  'sliding',
  'memory',
  // Algevia 4.0 Release Y (D-88)
  'chess',
  'cryptogram',
  'anagram',
  'arithcross',
  'mental',
] as const;
export const SESSION_ACTIVITIES = ['math', 'sudoku', 'crossword', 'wordsearch', ...PUZZLE_ACTIVITIES] as const;
/** The table a session of this activity lives in. */
export const sessionTable = (activity: string): 'learning_sessions' | 'puzzle_sessions' =>
  (PUZZLE_ACTIVITIES as readonly string[]).includes(activity) ? 'puzzle_sessions' : 'learning_sessions';
export const SESSION_MODES = ['practice', 'test', 'play'] as const;
export const SESSION_STATUSES = ['active', 'completed', 'abandoned'] as const;

/** How far a session got (Release Z, D-89). An end is final, but it gives way to a better end of the same session: a puzzle
 *  that was only closed on one device can have been solved on another one.
 *  0 not completed · 1 completed; a puzzle that ended without a result · 2 its solution was shown, or a round was stopped ·
 *  3 solved. The app has the same function (app/frontend/src/learning/types.ts, endRank). */
export function endRank(status: unknown, mode: unknown, items: unknown): 0 | 1 | 2 | 3 {
  if (status !== 'completed') return 0;
  const it: unknown = mode === 'play' && Array.isArray(items) ? items[0] : null;
  if (!isPlainObject(it)) return 1;
  return it.completed === true ? 3 : it.revealed === true || typeof it.stopped === 'string' ? 2 : 1;
}

export interface SessionData {
  id: string;
  activity: (typeof SESSION_ACTIVITIES)[number];
  mode: (typeof SESSION_MODES)[number];
  status: (typeof SESSION_STATUSES)[number];
  rank: number;
  started_at: number;
  /** JSON text of the whole document; '{}' for a deletion. */
  body: string;
  /** larger than MAX_SESSION_BYTES: refused per mutation (`too_large`), never stored */
  tooLarge: boolean;
}

function oneOf<T extends string>(v: unknown, list: readonly T[], path: string): T {
  if (typeof v !== 'string' || !(list as readonly string[]).includes(v)) return bad(path, 'unknown value');
  return v as T;
}

export function validateSessionData(data: Record<string, unknown>, op: 'upsert' | 'delete', path: string): SessionData {
  for (const k of Object.keys(data)) if (k !== 'session') bad(`${path}.${k}`, 'unknown field');
  const s = data.session;
  if (!isPlainObject(s)) return bad(`${path}.session`, 'must be an object');
  const p = `${path}.session`;
  if (typeof s.id !== 'string' || !ULID.test(s.id)) return bad(`${p}.id`, 'invalid format');
  const startedAt = s.startedAt;
  if (typeof startedAt !== 'number' || !Number.isSafeInteger(startedAt) || startedAt < 0)
    return bad(`${p}.startedAt`, 'must be a non-negative integer');
  const out: SessionData = {
    id: s.id,
    activity: oneOf(s.activity, SESSION_ACTIVITIES, `${p}.activity`),
    mode: oneOf(s.mode, SESSION_MODES, `${p}.mode`),
    status: oneOf(s.status, SESSION_STATUSES, `${p}.status`),
    rank: endRank(s.status, s.mode, s.items),
    started_at: startedAt,
    body: '{}',
    tooLarge: false,
  };
  // logic puzzles are only ever played (puzzle_sessions accepts mode 'play' alone, migration 0007)
  if (sessionTable(out.activity) === 'puzzle_sessions' && out.mode !== 'play') return bad(`${p}.mode`, 'must be play');
  if (op === 'delete') return out;
  const body = JSON.stringify(s);
  out.tooLarge = new TextEncoder().encode(body).byteLength > MAX_SESSION_BYTES;
  if (!out.tooLarge) out.body = body;
  return out;
}

// ---------- personal items (Algevia 3.0 Release B, D-63; migration 0006)
//
// One generic entity for the owner's hand-made records: review marks, goals and settings ("pref"), collections,
// notes and test templates. The document ({id, kind, updatedAt, data}) is opaque to the server apart from its id
// (the record key) and kind; it is stored verbatim as JSON text. Last writer wins; a deletion keeps only a tombstone.

export const ITEM_KINDS = ['review', 'pref', 'collection', 'note', 'test-template'] as const;
/** Algevia 4.0 Release Z (D-89): the same document under its own entity and consent, stored in learning_items (0008). */
export const LEARNING_ITEM_KINDS = ['lesson', 'card', 'bookmark', 'diagnostic', 'revision'] as const;
/** Item ids as the app makes them: "goals", "smart", "review:<exercise id>|<fingerprint>", "note:<ULID>", … */
const ITEM_ID = /^[A-Za-z0-9:|._@-]{1,160}$/;

export interface ItemData {
  id: string;
  kind: (typeof ITEM_KINDS)[number] | (typeof LEARNING_ITEM_KINDS)[number];
  /** JSON text of the whole document; '{}' for a deletion. */
  body: string;
  /** larger than MAX_ITEM_BYTES: refused per mutation (`too_large`), never stored */
  tooLarge: boolean;
}

export function validateItemData(
  data: Record<string, unknown>,
  op: 'upsert' | 'delete',
  path: string,
  kinds: readonly ItemData['kind'][] = ITEM_KINDS,
): ItemData {
  for (const k of Object.keys(data)) if (k !== 'item') bad(`${path}.${k}`, 'unknown field');
  const it = data.item;
  if (!isPlainObject(it)) return bad(`${path}.item`, 'must be an object');
  const p = `${path}.item`;
  if (typeof it.id !== 'string' || !ITEM_ID.test(it.id)) return bad(`${p}.id`, 'invalid format');
  const out: ItemData = { id: it.id, kind: oneOf(it.kind, kinds, `${p}.kind`), body: '{}', tooLarge: false };
  if (op === 'delete') return out;
  const updatedAt = it.updatedAt;
  if (typeof updatedAt !== 'number' || !Number.isSafeInteger(updatedAt) || updatedAt < 0)
    return bad(`${p}.updatedAt`, 'must be a non-negative integer');
  if (!('data' in it)) return bad(`${p}.data`, 'required');
  const body = JSON.stringify(it);
  out.tooLarge = new TextEncoder().encode(body).byteLength > MAX_ITEM_BYTES;
  if (!out.tooLarge) out.body = body;
  return out;
}

// ---------- unfinished puzzles (Algevia 4.0 Release Z, G06, D-89; migration 0008)
//
// The document ({id, activity, format, session, play, times}) is the app's own format. The server checks what it can enforce
// without knowing the puzzles: the parts belong to one session and one puzzle type, the session is still active, the active
// time is given by device, and the size. Whether the board is legal is checked by the device that takes it over (app: checkPlay).

export const SNAPSHOT_ENDS = ['completed', 'abandoned', 'deleted'] as const;

export interface SnapshotData {
  id: string;
  activity: string;
  /** a deletion: how the puzzle ended */
  ended: (typeof SNAPSHOT_ENDS)[number] | null;
  /** JSON text of the whole document; '{}' for a deletion. */
  body: string;
  /** larger than MAX_SNAPSHOT_BYTES: refused per mutation (`too_large`), never stored */
  tooLarge: boolean;
  /** a puzzle of the owner's own (D-88): refused per mutation (`invalid_value`), it stays on its device */
  custom: boolean;
}

const positive = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 1 && v <= 99;
/** Devices that spent time on one unfinished puzzle. */
const MAX_TIMES = 32;

export function validateSnapshotData(
  data: Record<string, unknown>,
  op: 'upsert' | 'delete',
  path: string,
): SnapshotData {
  for (const k of Object.keys(data)) if (k !== 'snapshot') bad(`${path}.${k}`, 'unknown field');
  const s = data.snapshot;
  if (!isPlainObject(s)) return bad(`${path}.snapshot`, 'must be an object');
  const p = `${path}.snapshot`;
  const fields =
    op === 'upsert' ? ['id', 'activity', 'format', 'session', 'play', 'times'] : ['id', 'activity', 'ended'];
  for (const k of Object.keys(s)) if (!fields.includes(k)) bad(`${p}.${k}`, 'unknown field');
  for (const k of fields) if (!(k in s)) bad(`${p}.${k}`, 'required');
  if (typeof s.id !== 'string' || !ULID.test(s.id)) return bad(`${p}.id`, 'invalid format');
  const activity = oneOf(s.activity, SESSION_ACTIVITIES, `${p}.activity`);
  if (activity === 'math') return bad(`${p}.activity`, 'must be a puzzle');
  const out: SnapshotData = { id: s.id, activity, ended: null, body: '{}', tooLarge: false, custom: false };
  if (op === 'delete') return { ...out, ended: oneOf(s.ended, SNAPSHOT_ENDS, `${p}.ended`) };
  if (!positive(s.format)) bad(`${p}.format`, 'must be an integer from 1 to 99');
  const e = s.session;
  if (!isPlainObject(e)) return bad(`${p}.session`, 'must be an object');
  if (e.id !== s.id || e.activity !== activity || e.mode !== 'play') bad(`${p}.session`, 'is not this puzzle');
  if (e.status !== 'active') bad(`${p}.session.status`, 'must be active');
  for (const k of ['startedAt', 'updatedAt', 'activeMs']) {
    const v = e[k];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) bad(`${p}.session.${k}`, 'must be a time');
  }
  const item: unknown = Array.isArray(e.items) && e.items.length === 1 ? e.items[0] : null;
  if (!isPlainObject(item) || item.kind !== activity || !isPlainObject(item.ref))
    return bad(`${p}.session.items`, 'must hold this puzzle');
  const play = s.play;
  if (play !== null) {
    if (!isPlainObject(play)) return bad(`${p}.play`, 'must be an object or null');
    if (play.id !== s.id || play.kind !== activity) bad(`${p}.play`, 'is not this puzzle');
    if (!positive(play.schema)) bad(`${p}.play.schema`, 'must be an integer from 1 to 99');
    if (!isPlainObject(play.puzzle) || !isPlainObject(play.state)) bad(`${p}.play`, 'must hold a puzzle and a state');
  }
  const times = isPlainObject(s.times) ? Object.entries(s.times) : [];
  if (times.length < 1 || times.length > MAX_TIMES) return bad(`${p}.times`, 'must hold the time of 1 to 32 devices');
  for (const [device, ms] of times)
    if (!ULID.test(device) || typeof ms !== 'number' || !Number.isSafeInteger(ms) || ms < 0)
      bad(`${p}.times`, 'must give a time for a device');
  const params = item.ref.params;
  out.custom = isPlainObject(params) && params.custom != null;
  const body = JSON.stringify(s);
  out.tooLarge = new TextEncoder().encode(body).byteLength > MAX_SNAPSHOT_BYTES;
  if (!out.tooLarge) out.body = body;
  return out;
}
