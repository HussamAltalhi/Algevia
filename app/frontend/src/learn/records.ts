// Algevia 4.0 Release T (A03, A06): what this device remembers about lessons and flashcards, as personal items in
// algevia-results. Kinds "lesson" and "card" are not among the kinds the server accepts, so they stay on this device
// (synchronisation is Release Z, with its own consent). Neither is evidence of exercise mastery: mastery, accuracy and
// the Mistake Bank are computed from learning sessions, and nothing here writes a session.
import type { CheckAnswer } from '../learning/concepts.ts';
import { dayOf } from '../learning/metrics.ts';
import { advance, type EventResult, type Leitner } from '../learning/review.ts';
import { getItem, putItem, useItems, type PersonalItem } from '../learning/store.ts';

export const LESSON_KIND = 'lesson';
export const CARD_KIND = 'card';

// ------------------------------------------------------------------ lessons

export interface LessonRecord {
  /** first and latest opening */
  openedAt: number;
  lastAt: number;
  /** set by the learner: "I finished reading" */
  finishedAt?: number;
  /** the edition that was finished */
  version?: number;
  /** knowledge checks: the first answer, the number of tries and (Release X) the first answer of each later day */
  checks: Record<string, CheckRecord>;
}
export interface CheckRecord {
  ok: boolean;
  at: number;
  tries: number;
  again?: { ok: boolean; at: number }[];
}
/** Later days kept per question: the latest decides, so older ones may go. */
const MAX_AGAIN = 10;
const blank = (now: number): LessonRecord => ({ openedAt: now, lastAt: now, checks: {} });
/** Stored values are untrusted. */
export function readLessonRecord(x: unknown): LessonRecord | null {
  const o = x as Partial<LessonRecord> | null;
  const time = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
  if (!o || typeof o !== 'object' || !time(o.openedAt) || !time(o.lastAt)) return null;
  const answer = (c: unknown): c is { ok: boolean; at: number } => {
    const a = c as { ok?: unknown; at?: unknown } | null;
    return !!a && typeof a === 'object' && typeof a.ok === 'boolean' && time(a.at);
  };
  const checks = Object.entries(o.checks ?? {}).flatMap(([id, c]): [string, CheckRecord][] => {
    if (!answer(c) || typeof c.tries !== 'number') return [];
    const again = Array.isArray(c.again) ? c.again.filter(answer) : [];
    return [[id, { ok: c.ok, at: c.at, tries: c.tries, ...(again.length ? { again } : {}) }]];
  });
  return {
    openedAt: o.openedAt,
    lastAt: o.lastAt,
    ...(time(o.finishedAt) ? { finishedAt: o.finishedAt } : {}),
    ...(typeof o.version === 'number' ? { version: o.version } : {}),
    checks: Object.fromEntries(checks),
  };
}
// changes to one lesson follow each other, so that a check answered while the opening is saved is not lost
let queue: Promise<unknown> = Promise.resolve();
function change(lesson: string, f: (r: LessonRecord) => LessonRecord, now: number): Promise<void> {
  const next = queue.then(async () => {
    const id = `${LESSON_KIND}:${lesson}`;
    const r = readLessonRecord((await getItem(id))?.data) ?? blank(now);
    await putItem({ id, kind: LESSON_KIND, updatedAt: now, data: f(r) });
  });
  queue = next.catch(() => {});
  return next;
}
export const openedLesson = (id: string, now = Date.now()) => change(id, (r) => ({ ...r, lastAt: now }), now);
export const finishLesson = (id: string, version: number | null, now = Date.now()) =>
  change(
    id,
    ({ openedAt, lastAt, checks }) => ({
      openedAt,
      lastAt,
      checks,
      ...(version === null ? {} : { finishedAt: now, version }),
    }),
    now,
  );
export const answeredCheck = (id: string, check: string, ok: boolean, now = Date.now()) =>
  change(
    id,
    (r) => {
      const c = r.checks[check];
      if (!c) return { ...r, checks: { ...r.checks, [check]: { ok, at: now, tries: 1 } } };
      const last = c.again?.at(-1) ?? c;
      const again = dayOf(last.at) === dayOf(now) ? c.again : [...(c.again ?? []), { ok, at: now }].slice(-MAX_AGAIN);
      return {
        ...r,
        checks: { ...r.checks, [check]: { ...c, tries: c.tries + 1, ...(again ? { again } : {}) } },
      };
    },
    now,
  );

export type LessonRecords = Map<string, LessonRecord>;
export const lessonRecords = (items: PersonalItem[]): LessonRecords =>
  new Map(
    items.flatMap((i) => {
      const r = i.id.startsWith(`${LESSON_KIND}:`) ? readLessonRecord(i.data) : null;
      return r ? [[i.id.slice(LESSON_KIND.length + 1), r] as const] : [];
    }),
  );
/** Null while loading. */
export function useLessonRecords(): LessonRecords | null {
  const items = useItems(LESSON_KIND);
  return items && lessonRecords(items);
}
/** Every counted answer to the questions of the lessons (learning/concepts.ts decides which one is in force). */
export const lessonAnswers = (records: LessonRecords): CheckAnswer[] =>
  [...records].flatMap(([lesson, r]) =>
    Object.entries(r.checks).flatMap(([check, c]) =>
      [c, ...(c.again ?? [])].map(({ ok, at }) => ({ lesson, check, ok, at })),
    ),
  );

// ------------------------------------------------------------------ flashcards

/** again = not known, hard = known with effort, good = known */
export type Grade = 'again' | 'hard' | 'good';
export const GRADES: readonly Grade[] = ['again', 'hard', 'good'];
const RESULT: Record<Grade, EventResult> = { again: 'incorrect', hard: 'assisted', good: 'correct' };
export interface CardReview {
  at: number;
  g: Grade;
}
export interface CardState extends Leitner {
  reviews: number;
  lastAt: number | null;
}
/** The schedule of one card, replayed from its reviews: the same reviews give the same dates on every device. */
export function cardState(reviews: readonly CardReview[]): CardState | null {
  if (!reviews.length) return null;
  const list = [...reviews].sort((a, b) => a.at - b.at);
  // a new card is due on the day it is first seen
  let s: Leitner = { box: 0, lapses: 0, interval: 1, due: dayOf(list[0].at) };
  for (const r of list) s = advance(s, RESULT[r.g], dayOf(r.at), 1);
  return { ...s, reviews: list.length, lastAt: list[list.length - 1].at };
}
export function readCardReviews(x: unknown): CardReview[] {
  const l = (x as { reviews?: unknown } | null)?.reviews;
  return Array.isArray(l)
    ? l.filter(
        (r): r is CardReview =>
          !!r && typeof r.at === 'number' && Number.isFinite(r.at) && (GRADES as readonly unknown[]).includes(r.g),
      )
    : [];
}
export type CardRecords = Map<string, CardReview[]>;
export const cardRecords = (items: PersonalItem[]): CardRecords =>
  new Map(items.map((i) => [i.id.slice(CARD_KIND.length + 1), readCardReviews(i.data)]));
export function useCardRecords(): CardRecords | null {
  const items = useItems(CARD_KIND);
  return items && cardRecords(items);
}
export function reviewCard(card: string, g: Grade, now = Date.now()): Promise<void> {
  const next = queue.then(async () => {
    const id = `${CARD_KIND}:${card}`;
    const reviews = [...readCardReviews((await getItem(id))?.data), { at: now, g }];
    await putItem({ id, kind: CARD_KIND, updatedAt: now, data: { reviews } });
  });
  queue = next.catch(() => {});
  return next;
}
/** Today's cards: due ones first (longest overdue first), then up to `fresh` cards never seen, in their given order. */
export function cardQueue(ids: readonly string[], records: CardRecords, now: number, fresh = 10): string[] {
  const today = dayOf(now);
  const due: [string, number][] = [];
  const unseen: string[] = [];
  let startedToday = 0;
  for (const id of ids) {
    const r = records.get(id) ?? [];
    const s = cardState(r);
    if (!s) unseen.push(id);
    else {
      if (dayOf(Math.min(...r.map((x) => x.at))) === today) startedToday++;
      if (s.due <= today) due.push([id, s.due]);
    }
  }
  due.sort((a, b) => a[1] - b[1]);
  return [...due.map(([id]) => id), ...unseen.slice(0, Math.max(0, fresh - startedToday))];
}
