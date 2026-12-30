// Release A (D-63): the Mistake Bank and its spaced-repetition schedule (CL-008). Nothing here is stored: every entry
// and every due date is recomputed from the learning sessions (the evidence) and the owner's review marks (manual
// choices), so the same history gives the same schedule on every device, synchronised duplicates cannot double an
// entry (sessions are keyed by id) and historical attempts are never rewritten. Rules: docs/ASSESSMENT.md §11.
//
// Evidence — one review event per mathematics question answered:
//   practice: the FIRST check decides (as on the Performance Dashboard): incorrect → "incorrect"; correct with no hint
//             or solution shown before it → "correct"; correct after help → "assisted". A question only viewed, or
//             only revealed, gives no event (viewing a solution is not evidence of anything). Practice checks count
//             as soon as they are made (they never change afterwards), even if the tab was closed mid-session.
//   test:     only SUBMITTED tests; the submitted answer: correct → "correct", incorrect → "incorrect"; unanswered and
//             unassessable questions give no event.
// An exercise enters the bank with its first "incorrect" event (or when the owner flags it). Identity = exercise id +
// fingerprint (the same key the dashboard uses for unique exercises): a changed exercise is a different entry.
//
// Schedule — Leitner boxes replayed over the events in time order (calendar days, local time):
//   incorrect → box 0, one more lapse, due tomorrow;
//   assisted  → box unchanged, due tomorrow (help was needed: no evidence of recall);
//   correct   → if it comes before half of the current interval has passed it is too early to show retention: the
//               schedule is unchanged; otherwise box + 1 (max 6) and due after INTERVALS[box] days, × 0.75 for
//               levels 4–5 and × 0.5 after 3 or more lapses (rounded, at least 1 day).
//   status: box 0–2 "learning", 3–4 "reviewing", 5–6 "mastered" (still checked after 30 and 60 days).
// Owner marks override the computed schedule until the next event after them: "review on <day>", "flag" (due at
// once, shown as flagged) and "remove from review" (hidden until a new incorrect answer brings it back).
import { addDays, DAY, dayOf } from './metrics.ts';
import type { TypedAnswer } from './assess.ts';
import type { Difficulty } from '../core/types.ts';
import { isCustom } from './custom.ts';
import type { LearningSession, MathItem, MathRef, Mode, PuzzleItem, SessionOrigin } from './types.ts';

export { addDays, DAY };
/** Interval in days after reaching box 1..6 (index = box). */
export const INTERVALS = [1, 1, 3, 7, 14, 30, 60] as const;
export const MAX_BOX = 6;
export const MASTERED_BOX = 5;

export type EventResult = 'correct' | 'incorrect' | 'assisted';
export interface ReviewEvent {
  key: string;
  at: number;
  sessionId: string;
  mode: Mode;
  origin?: SessionOrigin['kind'];
  result: EventResult;
  /** the answer that was scored (practice: the first check; test: the submitted answer) */
  answer?: TypedAnswer;
  /** practice: incorrect checks made on this question in this session (test: 0 or 1) */
  wrongChecks: number;
  ref: MathRef;
}

export const exerciseKey = (ref: Pick<MathRef, 'id' | 'fingerprint'>) => `${ref.id}|${ref.fingerprint}`;

/** The review event a question gives, or null (see the rules above). */
export function itemEvent(s: LearningSession, it: MathItem): ReviewEvent | null {
  const base = { key: exerciseKey(it.ref), sessionId: s.id, mode: s.mode, ref: it.ref, origin: s.origin?.kind };
  if (s.mode === 'test') {
    if (s.status !== 'completed') return null;
    const f = it.final;
    if (!f || (f.outcome !== 'correct' && f.outcome !== 'incorrect')) return null;
    const result: EventResult = f.outcome === 'correct' ? 'correct' : 'incorrect';
    return { ...base, at: s.endedAt ?? f.at, result, answer: f.answer, wrongChecks: result === 'incorrect' ? 1 : 0 };
  }
  const first = it.attempts[0];
  if (!first || (first.outcome !== 'correct' && first.outcome !== 'incorrect')) return null;
  const wrongChecks = it.attempts.filter((a) => a.outcome === 'incorrect').length;
  const result: EventResult =
    first.outcome === 'incorrect' ? 'incorrect' : first.hints > 0 || first.revealed ? 'assisted' : 'correct';
  return { ...base, at: first.at, result, answer: first.answer, wrongChecks };
}

/** Every review event of the history, oldest first (sessions counted once by id; abandoned sessions excluded). */
export function collectEvents(sessions: LearningSession[]): ReviewEvent[] {
  const seen = new Set<string>();
  const out: ReviewEvent[] = [];
  for (const s of sessions) {
    if (seen.has(s.id) || s.activity !== 'math' || s.status === 'abandoned') continue;
    seen.add(s.id);
    for (const it of s.items) {
      if (it.kind !== 'math') continue;
      const e = itemEvent(s, it);
      if (e) out.push(e);
    }
  }
  return out.sort((a, b) => a.at - b.at || (a.sessionId < b.sessionId ? -1 : a.sessionId > b.sessionId ? 1 : 0));
}

/** The days with at least one answered question or one completed puzzle (puzzles of the owner's own do not count). */
export function studyDays(sessions: LearningSession[]): Set<number> {
  const days = new Set(collectEvents(sessions).map((e) => dayOf(e.at)));
  for (const s of sessions)
    if (
      s.activity !== 'math' &&
      s.status !== 'abandoned' &&
      !isCustom(s) &&
      (s.items[0] as PuzzleItem | undefined)?.completed
    )
      days.add(dayOf(s.endedAt ?? s.updatedAt));
  return days;
}

// ------------------------------------------------------------------------------------------------ owner marks

export interface ReviewMark {
  key: string;
  ref: MathRef;
  /** flagged for (additional) review at this time; absent = not flagged */
  flaggedAt?: number;
  /** "review on this day" (local midnight), set at `at` */
  dueOverride?: { day: number; at: number };
  /** removed from the active review list at this time */
  removedAt?: number;
}
export const markId = (key: string) => `review:${key}`;

// ------------------------------------------------------------------------------------------------ schedule

export type ReviewStatus = 'learning' | 'reviewing' | 'mastered';
export interface ReviewEntry {
  key: string;
  ref: MathRef;
  /** the first incorrect event (absent for an entry that exists only because it was flagged) */
  firstMistake?: ReviewEvent;
  /** every event of this exercise, oldest first (including those before the first mistake) */
  events: ReviewEvent[];
  /** events after the first mistake (the reviews) */
  reviews: ReviewEvent[];
  /** incorrect events (scored outcomes) */
  mistakes: number;
  /** every incorrect check, including retries within a practice question */
  wrongChecks: number;
  lapses: number;
  box: number;
  intervalDays: number;
  /** local midnight of the day it is due */
  due: number;
  status: ReviewStatus;
  lastReviewedAt: number | null;
  flagged: boolean;
  removed: boolean;
  /** due date set by the owner (in force) */
  overridden: boolean;
  /** when the owner last set a day by hand, in force or not */
  setAt?: number;
  removedAt?: number;
}

export function intervalFor(box: number, lapses: number, difficulty: Difficulty | number): number {
  const base = INTERVALS[Math.min(MAX_BOX, Math.max(0, box))];
  const f = (difficulty >= 4 ? 0.75 : 1) * (lapses >= 3 ? 0.5 : 1);
  return Math.max(1, Math.round(base * f));
}

/** The state of one schedule; `due` is a local midnight. */
export interface Leitner {
  box: number;
  lapses: number;
  interval: number;
  due: number;
}
/** One event on the day `day` (rules above). Shared by the Mistake Bank and the flashcards (A06), whose events stay apart. */
export function advance(s: Leitner, result: EventResult, day: number, difficulty: Difficulty | number): Leitner {
  if (result === 'incorrect') return { box: 0, lapses: s.lapses + 1, interval: 1, due: addDays(day, 1) };
  if (result === 'assisted') return { ...s, due: addDays(day, 1) };
  // too early to show retention: before half of the current interval has passed
  if (day < addDays(s.due, -Math.floor(s.interval / 2))) return s;
  const box = Math.min(MAX_BOX, s.box + 1);
  const interval = intervalFor(box, s.lapses, difficulty);
  return { ...s, box, interval, due: addDays(day, interval) };
}

const statusOf = (box: number): ReviewStatus =>
  box >= MASTERED_BOX ? 'mastered' : box >= 3 ? 'reviewing' : 'learning';

/** Replay one exercise's events (oldest first) and apply its mark. Null when it is not in the bank. */
export function scheduleEntry(key: string, events: ReviewEvent[], mark?: ReviewMark): ReviewEntry | null {
  const start = events.findIndex((e) => e.result === 'incorrect');
  if (start < 0 && !mark?.flaggedAt) return null;
  const ref = (events[events.length - 1] ?? undefined)?.ref ?? mark!.ref;
  let s: Leitner = { box: 0, lapses: 0, interval: 1, due: dayOf(mark?.flaggedAt ?? 0) };
  let lastReviewedAt: number | null = null;
  const reviews: ReviewEvent[] = [];
  // the replay starts at the first mistake; an exercise that is only flagged starts at its flag (box 0, due that day)
  const entryEvent = start >= 0 ? events[start] : undefined;
  const replay = start >= 0 ? events.slice(start) : events.filter((e) => e.at > mark!.flaggedAt!);
  for (const e of replay) {
    const day = dayOf(e.at);
    if (e !== entryEvent) {
      reviews.push(e);
      lastReviewedAt = e.at;
    }
    s = advance(s, e.result, day, e.ref.difficulty);
  }
  const { box, lapses, interval, due: computed } = s;
  let due = computed;
  const lastEventAt = events.length ? events[events.length - 1].at : 0;
  const lastMistakeAt = start >= 0 ? Math.max(...events.filter((e) => e.result === 'incorrect').map((e) => e.at)) : 0;
  const flagged = !!mark?.flaggedAt;
  let overridden = false;
  if (mark?.flaggedAt && mark.flaggedAt > lastEventAt) due = Math.min(due, dayOf(mark.flaggedAt));
  if (mark?.dueOverride && mark.dueOverride.at > lastEventAt) {
    due = mark.dueOverride.day;
    overridden = true;
  }
  const removed =
    !!mark?.removedAt && mark.removedAt > lastMistakeAt && !(mark.flaggedAt && mark.flaggedAt > mark.removedAt);
  const mistakesList = events.filter((e) => e.result === 'incorrect');
  return {
    key,
    ref,
    firstMistake: entryEvent,
    events,
    reviews,
    mistakes: mistakesList.length,
    wrongChecks: events.reduce((n, e) => n + e.wrongChecks, 0),
    lapses,
    box,
    intervalDays: interval,
    due,
    status: statusOf(box),
    lastReviewedAt,
    flagged,
    removed,
    overridden,
    ...(mark?.dueOverride ? { setAt: mark.dueOverride.at } : {}),
    ...(removed ? { removedAt: mark!.removedAt } : {}),
  };
}

/** The whole bank: one entry per exercise with a mistake or a flag. */
export function buildBank(sessions: LearningSession[], marks: ReviewMark[]): ReviewEntry[] {
  const byKey = new Map<string, ReviewEvent[]>();
  for (const e of collectEvents(sessions)) {
    const l = byKey.get(e.key);
    if (l) l.push(e);
    else byKey.set(e.key, [e]);
  }
  const markOf = new Map(marks.map((m) => [m.key, m]));
  const keys = new Set([...byKey.keys(), ...marks.map((m) => m.key)]);
  const out: ReviewEntry[] = [];
  for (const k of keys) {
    const e = scheduleEntry(k, byKey.get(k) ?? [], markOf.get(k));
    if (e) out.push(e);
  }
  return out.sort((a, b) => a.due - b.due || (a.key < b.key ? -1 : 1));
}

export type DueState = 'overdue' | 'today' | 'upcoming';
export function dueState(e: Pick<ReviewEntry, 'due'>, now = Date.now()): DueState {
  const today = dayOf(now);
  return e.due < today ? 'overdue' : e.due === today ? 'today' : 'upcoming';
}
/** Whole days overdue (0 when due today or later). */
export const daysOverdue = (e: Pick<ReviewEntry, 'due'>, now = Date.now()) =>
  Math.max(0, Math.round((dayOf(now) - e.due) / DAY));

/** Active entries due today or earlier, most overdue first, then flagged, then the most lapses. */
export function dueEntries(bank: ReviewEntry[], now = Date.now()): ReviewEntry[] {
  return bank
    .filter((e) => !e.removed && dueState(e, now) !== 'upcoming')
    .sort(
      (a, b) =>
        a.due - b.due || Number(b.flagged) - Number(a.flagged) || b.lapses - a.lapses || (a.key < b.key ? -1 : 1),
    );
}

export interface QueueCounts {
  overdue: number;
  today: number;
  upcoming: number;
  mastered: number;
  active: number;
  removed: number;
}
export function queueCounts(bank: ReviewEntry[], now = Date.now()): QueueCounts {
  const c: QueueCounts = { overdue: 0, today: 0, upcoming: 0, mastered: 0, active: 0, removed: 0 };
  for (const e of bank) {
    if (e.removed) {
      c.removed++;
      continue;
    }
    c.active++;
    c[dueState(e, now)]++;
    if (e.status === 'mastered') c.mastered++;
  }
  return c;
}

/** The reviews that are not due yet: the first day with one, and how many come within the next `days` days. */
export function comingReviews(bank: ReviewEntry[], now = Date.now(), days = 7): { next: number | null; week: number } {
  const later = bank.filter((e) => !e.removed && dueState(e, now) === 'upcoming').map((e) => e.due);
  const last = addDays(dayOf(now), days);
  return { next: later.length ? Math.min(...later) : null, week: later.filter((d) => d <= last).length };
}

/** Reviews completed (events after an exercise entered the bank), newest first. */
export function completedReviews(bank: ReviewEntry[], since = 0): { entry: ReviewEntry; event: ReviewEvent }[] {
  return bank
    .flatMap((entry) => entry.reviews.filter((e) => e.at >= since).map((event) => ({ entry, event })))
    .sort((a, b) => b.event.at - a.event.at);
}

// ------------------------------------------------------------------------------------------------ review completion (4.0)

export interface ReviewCompletion {
  /** reviews whose day lies in the period: scheduled = onTime + late + open */
  scheduled: number;
  /** answered on the day or, when that already moved the schedule, before it */
  onTime: number;
  late: number;
  /** the day has passed (or the period ended today) and the exercise is still unanswered */
  open: number;
}
/**
 * How the scheduled reviews of a period were done (Release X, docs/ASSESSMENT.md §31). The schedule is replayed with the
 * rules of `advance`; each review counts in the period of the day it was due. Reviews due today that are still possible
 * are not counted, nor is the answer to a day the owner set by hand, nor anything after an exercise left the bank.
 */
export function reviewCompletion(bank: ReviewEntry[], from: number, to: number, now = Date.now()): ReviewCompletion {
  const c: ReviewCompletion = { scheduled: 0, onTime: 0, late: 0, open: 0 };
  const today = dayOf(now);
  const count = (due: number, k: 'onTime' | 'late' | 'open') => {
    if (due < from || due >= to) return;
    c.scheduled++;
    c[k]++;
  };
  for (const e of bank) {
    if (!e.firstMistake) continue;
    let s: Leitner = { box: 0, lapses: 0, interval: 1, due: dayOf(e.firstMistake.at) };
    s = advance(s, e.firstMistake.result, dayOf(e.firstMistake.at), e.firstMistake.ref.difficulty);
    let before = e.firstMistake.at;
    for (const r of e.reviews) {
      const day = dayOf(r.at);
      const next = advance(s, r.result, day, r.ref.difficulty);
      const byHand = e.setAt !== undefined && e.setAt > before && e.setAt <= r.at;
      before = r.at;
      if (e.removedAt !== undefined && r.at > e.removedAt) break;
      if (byHand) {
        s = next;
        continue;
      }
      if (day >= s.due) count(s.due, day === s.due ? 'onTime' : 'late');
      else if (next.due !== s.due) count(s.due, 'onTime');
      s = next;
    }
    if (!e.removed && !e.overridden && s.due < today) count(s.due, 'open');
  }
  return c;
}
