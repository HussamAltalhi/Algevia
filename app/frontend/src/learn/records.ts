// Algevia 4.0 Release T (A03, A06): what this device remembers about lessons and flashcards, as personal items in
// algevia-results. They leave the device only with the owner's choice "lesson progress and bookmarks" (Release Z, D-89;
// joined with the records of other devices by learning/itemmerge.ts). Neither is evidence of exercise mastery: mastery,
// accuracy and the Mistake Bank are computed from learning sessions, and nothing here writes a session.
import { useMemo } from 'react';
import type { CheckAnswer } from '../learning/concepts.ts';
import { dayOf } from '../learning/metrics.ts';
import { advance, type EventResult, type Leitner } from '../learning/review.ts';
import { changeItem, useItems, type PersonalItem } from '../learning/store.ts';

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
  /** Release Z: when that mark was last set or taken back */
  markedAt?: number;
  /** Release Z (G04): the part of the lesson where reading stopped, and the learning path it was last opened from */
  place?: { part: string; at: number };
  path?: { id: string; at: number };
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
export const MAX_AGAIN = 10;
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
  const { place, path } = o;
  return {
    openedAt: o.openedAt,
    lastAt: o.lastAt,
    ...(time(o.finishedAt) ? { finishedAt: o.finishedAt } : {}),
    ...(typeof o.version === 'number' ? { version: o.version } : {}),
    ...(time(o.markedAt) ? { markedAt: o.markedAt } : {}),
    ...(place && typeof place.part === 'string' && time(place.at)
      ? { place: { part: place.part.slice(0, 60), at: place.at } }
      : {}),
    ...(path && typeof path.id === 'string' && time(path.at)
      ? { path: { id: path.id.slice(0, 60), at: path.at } }
      : {}),
    checks: Object.fromEntries(checks),
  };
}
// read and written in one transaction, so that a check answered while the opening is saved is not lost
const change = (lesson: string, f: (r: LessonRecord) => LessonRecord, now: number): Promise<unknown> =>
  changeItem(`${LESSON_KIND}:${lesson}`, LESSON_KIND, (data) => f(readLessonRecord(data) ?? blank(now)), { at: now });
export const openedLesson = (id: string, now = Date.now(), path?: string) =>
  change(id, (r) => ({ ...r, lastAt: now, ...(path ? { path: { id: path, at: now } } : {}) }), now);
/** Reading stopped, or goes on, at this part (ui/learn/reading.ts). */
export const readingAt = (id: string, part: string, now = Date.now()) =>
  change(id, (r) => ({ ...r, lastAt: now, place: { part, at: now } }), now);
export const finishLesson = (id: string, version: number | null, now = Date.now()) =>
  change(
    id,
    (r) => {
      const next: LessonRecord = { ...r, markedAt: now };
      delete next.finishedAt;
      delete next.version;
      return version === null ? next : { ...next, finishedAt: now, version };
    },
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
  return useMemo(() => items && lessonRecords(items), [items]);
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
  return useMemo(() => items && cardRecords(items), [items]);
}
export const reviewCard = (card: string, g: Grade, now = Date.now()): Promise<unknown> =>
  changeItem(`${CARD_KIND}:${card}`, CARD_KIND, (data) => ({ reviews: [...readCardReviews(data), { at: now, g }] }), {
    at: now,
  });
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
