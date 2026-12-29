// Import of an exported workspace (Algevia 4.0 Release Z, G02, D-89): the counterpart of exportWorkspace (workspace.ts). The
// file is untrusted: every item is rebuilt by the reader of its kind, and what that refuses is left out and counted. An
// import adds and updates, and deletes nothing: learning records are joined like those of two devices (itemmerge.ts), for
// everything else the later change stays.
import { canonical } from '../cloud/protocol.ts';
import { ImportError, safeParse } from '../data/io.ts';
import { readInput } from '../engines/custom.ts';
import { ALL_CATEGORIES } from '../engines/math/registry.ts';
import { BOOKMARK_KIND } from '../learn/bookmarks.ts';
import { CARD_KIND, LESSON_KIND, readCardReviews, readLessonRecord } from '../learn/records.ts';
import { readRef, refKey } from '../learn/refs.ts';
import { normalizeConfig, type SmartConfig } from './adaptive.ts';
import { CUSTOM_ITEM, MAX_TITLE, type CustomRecord } from './custom.ts';
import { GOALS_ID, normalizeGoals, type Goals } from './daily.ts';
import { readExam } from './exam.ts';
import { FEEDBACK_KIND, normalizeNote } from './feedback.ts';
import { joinItem } from './itemmerge.ts';
import { MARK_KIND } from './marks.ts';
import { MAX_NAME, NOTE_KIND, readNote } from './notes.ts';
import { normalizePack, PACK_ITEM, type PackOptions } from './pack.ts';
import { DIAGNOSTIC_KIND, readRun } from './placement.ts';
import { LEARNING_GOALS_ID, normalizeLearningGoals, normalizePlan, PLAN_ID } from './plan.ts';
import { exerciseKey, markId, type ReviewMark } from './review.ts';
import { readRevision, REVISION_KIND } from './revision.ts';
import { putItems, type PersonalItem } from './store.ts';
import { TEST_KINDS } from './tests.ts';
import { MAX_TEST_QUESTIONS, readMathRef, type MathRef, type TestConfig } from './types.ts';
import {
  COLLECTION_KIND,
  MAX_COLLECTION,
  SMART_ID,
  TEMPLATE_KIND,
  type Collection,
  type TestTemplate,
} from './workspace.ts';

const KNOWN = ALL_CATEGORIES.map((c) => c.id);
const time = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0;
const name = (x: unknown) => (typeof x === 'string' ? x.trim().slice(0, MAX_NAME) : '') || '—';
type Data = Record<string, unknown>;

function readCollection(x: Data): Collection | null {
  if (!Array.isArray(x.refs)) return null;
  const refs = new Map(x.refs.flatMap((r) => readMathRef(r) ?? []).map((r): [string, MathRef] => [exerciseKey(r), r]));
  return {
    name: name(x.name),
    refs: [...refs.values()].slice(0, MAX_COLLECTION),
    createdAt: time(x.createdAt) ? x.createdAt : 0,
  };
}
function readTemplate(x: Data): TestTemplate | null {
  const c = x.config as Partial<TestConfig> | null | undefined;
  if (!c || typeof c !== 'object') return null;
  const whole = (v: unknown, min: number, max: number): v is number =>
    typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
  const categories = Array.isArray(c.categories) ? c.categories.filter((k) => KNOWN.includes(k)) : [];
  if (!categories.length || !whole(c.quantity, 1, MAX_TEST_QUESTIONS)) return null;
  const exam = readExam(c.exam, KNOWN);
  return {
    name: name(x.name),
    config: {
      categories,
      level: whole(c.level, 1, 5) ? c.level : 'mixed',
      quantity: c.quantity,
      source: c.source === 'generate' ? 'generate' : 'corpus',
      ...(c.kind && TEST_KINDS.includes(c.kind) ? { kind: c.kind } : {}),
      ...(whole(c.timeLimitMin, 1, 600) ? { timeLimitMin: c.timeLimitMin } : {}),
      ...(Array.isArray(c.distribution) &&
      c.distribution.length === 5 &&
      c.distribution.every((n) => whole(n, 0, MAX_TEST_QUESTIONS))
        ? { distribution: c.distribution }
        : {}),
      ...(exam ? { exam } : {}),
      ...(typeof c.path === 'string' ? { path: c.path.slice(0, 60) } : {}),
    },
    createdAt: time(x.createdAt) ? x.createdAt : 0,
  };
}
function readMark(x: Data): ReviewMark | null {
  const ref = readMathRef(x.ref);
  if (!ref) return null;
  const due = x.dueOverride as { day?: unknown; at?: unknown } | undefined;
  const mark: ReviewMark = {
    key: exerciseKey(ref),
    ref,
    ...(time(x.flaggedAt) ? { flaggedAt: x.flaggedAt } : {}),
    ...(due && time(due.day) && time(due.at) ? { dueOverride: { day: due.day, at: due.at } } : {}),
    ...(time(x.removedAt) ? { removedAt: x.removedAt } : {}),
  };
  return mark.flaggedAt || mark.dueOverride || mark.removedAt ? mark : null;
}
/** An own puzzle arrives as a draft: its solution is proved again before it can be played. */
function readCustom(x: Data): CustomRecord | null {
  const input = readInput(x.input);
  const title = typeof x.title === 'string' ? x.title.slice(0, MAX_TITLE) : '';
  return input && { title, createdAt: time(x.createdAt) ? x.createdAt : 0, input, ready: false };
}
const PREFERENCES: Record<string, (x: unknown) => unknown> = {
  [GOALS_ID]: (x) => normalizeGoals(x as Partial<Goals>),
  [SMART_ID]: (x) => normalizeConfig(x as Partial<SmartConfig>, KNOWN),
  [PLAN_ID]: normalizePlan,
  [LEARNING_GOALS_ID]: normalizeLearningGoals,
  [PACK_ITEM]: (x) => normalizePack(x as Partial<PackOptions>, (x as Partial<PackOptions>).language ?? 'en'),
};
/** What an identifier of a kind looks like after "<kind>:", and the reader of its data. */
const own = (prefix: string) => (id: string) => id.startsWith(`${prefix}:`) && id.length > prefix.length + 1;
const READERS: Record<string, { id: (id: string, data: unknown) => boolean; read: (x: Data, id: string) => unknown }> =
  {
    [NOTE_KIND]: { id: own('note'), read: readNote },
    [COLLECTION_KIND]: { id: own('collection'), read: readCollection },
    [TEMPLATE_KIND]: { id: own('template'), read: readTemplate },
    [MARK_KIND]: { id: (id, d) => id === markId((d as ReviewMark).key), read: readMark },
    pref: { id: (id) => id in PREFERENCES, read: (x, id) => PREFERENCES[id]?.(x) ?? null },
    [BOOKMARK_KIND]: { id: (id, d) => id === `${BOOKMARK_KIND}:${refKey(readRef(d)!)}`, read: readRef },
    [LESSON_KIND]: { id: own(LESSON_KIND), read: readLessonRecord },
    [CARD_KIND]: {
      id: own(CARD_KIND),
      read: (x) => (readCardReviews(x).length ? { reviews: readCardReviews(x) } : null),
    },
    [DIAGNOSTIC_KIND]: { id: own(DIAGNOSTIC_KIND), read: readRun },
    [REVISION_KIND]: { id: own(REVISION_KIND), read: readRevision },
    [FEEDBACK_KIND]: { id: own(FEEDBACK_KIND), read: (x) => normalizeNote(x) },
    [CUSTOM_ITEM]: { id: own(CUSTOM_ITEM), read: readCustom },
  };
/** In the order in which the page lists them. */
export const TRANSFER_KINDS = Object.keys(READERS);

export interface TransferFile {
  items: PersonalItem[];
  /** entries that no reader accepted, and the earlier ones of an identifier that stands more than once */
  refused: number;
}
const MAX_ITEMS = 20_000;
export function readWorkspace(text: string, now = Date.now()): TransferFile {
  let file: { format?: unknown; version?: unknown; items?: unknown };
  try {
    file = safeParse(text) as typeof file;
  } catch {
    throw new ImportError('format', 'not JSON');
  }
  if (!file || file.format !== 'algevia-workspace' || !Array.isArray(file.items))
    throw new ImportError('format', 'not an exported workspace');
  if (file.version !== 1)
    throw new ImportError('schemaVersion', 'a file of a newer version', { v: String(file.version).slice(0, 20) });
  if (file.items.length > MAX_ITEMS) throw new ImportError('tooMany', String(file.items.length), { n: MAX_ITEMS });
  const items = new Map<string, PersonalItem>();
  let refused = 0;
  for (const x of file.items as (Partial<PersonalItem> | null)[]) {
    const reader = x && typeof x.kind === 'string' && Object.hasOwn(READERS, x.kind) ? READERS[x.kind] : undefined;
    let data: unknown = null;
    if (reader && typeof x!.id === 'string' && /^[A-Za-z0-9:|._@-]{1,160}$/.test(x!.id) && time(x!.updatedAt))
      try {
        const got = x!.data && typeof x!.data === 'object' ? reader.read(x!.data as Data, x!.id) : null;
        if (got && reader.id(x!.id, got)) data = got;
      } catch {
        data = null; // a reader that meets something no version wrote
      }
    const twin = data ? items.get(x!.id!) : undefined;
    if (!data || twin) refused++;
    // a time in the future would win against every later change
    const updatedAt = Math.min(x?.updatedAt ?? 0, now);
    if (data && (!twin || twin.updatedAt < updatedAt)) items.set(x!.id!, { id: x!.id!, kind: x!.kind!, updatedAt, data }); // prettier-ignore
  }
  return { items: [...items.values()], refused };
}

export type Fate = 'new' | 'updated' | 'same' | 'older';
export interface TransferPlan {
  /** what an import writes */
  put: PersonalItem[];
  /** by kind */
  counts: Partial<Record<string, Record<Fate, number>>>;
}
const JOINED: readonly string[] = [LESSON_KIND, CARD_KIND, DIAGNOSTIC_KIND, REVISION_KIND];
const same = (a: PersonalItem, b: PersonalItem) =>
  a.kind === CUSTOM_ITEM
    ? canonical((a.data as CustomRecord).input) === canonical((b.data as CustomRecord).input)
    : canonical(a.data) === canonical(b.data);
export function planTransfer(file: readonly PersonalItem[], here: readonly PersonalItem[]): TransferPlan {
  const known = new Map(here.map((i) => [i.id, i]));
  const plan: TransferPlan = { put: [], counts: {} };
  for (const x of file) {
    const mine = known.get(x.id);
    let fate: Fate = 'new';
    let next = x;
    if (mine && mine.kind === x.kind) {
      if (JOINED.includes(x.kind)) next = joinItem(mine, x);
      fate = same(next, mine) ? 'same' : JOINED.includes(x.kind) || x.updatedAt > mine.updatedAt ? 'updated' : 'older';
    } else if (mine) fate = 'older';
    if (fate === 'new' || fate === 'updated') plan.put.push(next);
    (plan.counts[x.kind] ??= { new: 0, updated: 0, same: 0, older: 0 })[fate]++;
  }
  return plan;
}
/** Plans again with what is stored now, so that nothing changed since the preview is lost. Throws when it cannot be stored. */
export async function applyTransfer(file: readonly PersonalItem[]): Promise<TransferPlan> {
  let plan!: TransferPlan;
  await putItems((here) => (plan = planTransfer(file, here)).put);
  return plan;
}
