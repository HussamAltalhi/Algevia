// Algevia 4.0 Release X (D04, D-87): what the records show about each concept. Two scales that are never combined
// (docs/ASSESSMENT.md §24):
//   exercises  the independent outcomes of §12 (one per exercise per day, at most the last 30) of the exercise types that
//              test the concept, classified by the same rule as a category
//   checks     the knowledge questions of its lesson: the first answer of a day counts, the latest such answer decides
// Reading a lesson, opening it or seeing an answer is shown as reading, never as mastery.
import type { ConceptTest, GraphConcept } from '../learn/types.ts';
import { CATEGORY_WINDOW, classify, evidence, type Mastery } from './mastery.ts';
import { dayOf } from './metrics.ts';
import type { ReviewEvent } from './review.ts';
import type { MathRef } from './types.ts';

/** One answer to a knowledge question of a lesson: in the lesson, in a diagnostic or in a revision session. */
export interface CheckAnswer {
  lesson: string;
  check: string;
  ok: boolean;
  at: number;
}
export interface CheckState {
  /** questions of the lesson with an answer that counts */
  asked: number;
  right: number;
  /** questions whose latest answer was wrong */
  missed: string[];
  lastAt: number;
}

/** The answers that count: the first of each day to each question, oldest first. */
export function firstOfDay(answers: readonly CheckAnswer[]): CheckAnswer[] {
  const seen = new Set<string>();
  return [...answers]
    .sort((a, b) => a.at - b.at)
    .filter((a) => {
      const k = `${a.lesson}|${a.check}|${dayOf(a.at)}`;
      return !seen.has(k) && !!seen.add(k);
    });
}
/** The answer in force for every question, per lesson: of those that count, the latest day decides. */
export function checkStates(answers: readonly CheckAnswer[]): Map<string, CheckState> {
  const latest = new Map<string, CheckAnswer>();
  for (const a of firstOfDay(answers)) latest.set(`${a.lesson}|${a.check}`, a);
  const out = new Map<string, CheckState>();
  for (const a of latest.values()) {
    const s = out.get(a.lesson) ?? { asked: 0, right: 0, missed: [], lastAt: 0 };
    s.asked++;
    if (a.ok) s.right++;
    else s.missed.push(a.check);
    s.lastAt = Math.max(s.lastAt, a.at);
    out.set(a.lesson, s);
  }
  return out;
}

export const testedBy = (list: readonly ConceptTest[] | undefined, r: Pick<MathRef, 'category' | 'subcategory'>) =>
  !!list?.some(([c, t]) => c === r.category && (t === '*' || t === r.subcategory));

/**
 * The strongest statement the records support:
 *   strong · proficient · developing   five or more independent answers to its exercises (§12)
 *   missed · checked                   its lesson's questions: one was answered wrongly last time · all were right
 *   insufficient                       one to four independent answers
 *   read · assumed · none              read only · school knowledge without a lesson · nothing recorded
 */
export type ConceptStatus =
  'strong' | 'proficient' | 'developing' | 'missed' | 'checked' | 'insufficient' | 'read' | 'assumed' | 'none';
export const STATUSES: readonly ConceptStatus[] = [
  'strong',
  'proficient',
  'developing',
  'missed',
  'checked',
  'insufficient',
  'read',
  'assumed',
  'none',
];
export interface ConceptState {
  id: string;
  /** null: no exercise tests it */
  exercises: (Mastery & { levels: number[] }) | null;
  checks: CheckState | null;
  read: boolean;
  status: ConceptStatus;
}
export const KNOWN: readonly string[] = ['strong', 'proficient'];

/** The mastery of a concept from the exercises that test it; null when none does. */
export function conceptMastery(events: ReviewEvent[]): (c: GraphConcept) => ConceptState['exercises'] {
  // the position keeps the order of the history: the answers of one test share a time, and §12 cuts its window in that order
  const byCategory = new Map<string, { e: ReviewEvent; i: number }[]>();
  evidence(events).forEach((e, i) => {
    const c = e.ref.category;
    (byCategory.get(c) ?? byCategory.set(c, []).get(c)!).push({ e, i });
  });
  const assisted = events.filter((e) => e.result === 'assisted');
  return (c) => {
    if (!c.tests?.length) return null;
    const own = [...new Set(c.tests.map(([k]) => k))]
      .flatMap((k) => byCategory.get(k) ?? [])
      .filter(({ e }) => testedBy(c.tests, e.ref))
      .sort((a, b) => a.i - b.i)
      .map(({ e }) => e);
    const helped = assisted.filter((e) => testedBy(c.tests, e.ref)).length;
    return {
      ...classify(own, CATEGORY_WINDOW, helped),
      levels: [...new Set(own.slice(-CATEGORY_WINDOW).map((e) => e.ref.difficulty as number))].sort((a, b) => a - b),
    };
  };
}
export function conceptStates(
  concepts: Iterable<GraphConcept>,
  events: ReviewEvent[],
  checks: ReadonlyMap<string, CheckState>,
  read: (lesson: string) => boolean,
): Map<string, ConceptState> {
  const mastery = conceptMastery(events);
  const out = new Map<string, ConceptState>();
  for (const c of concepts) {
    const exercises = mastery(c);
    const k = (c.lesson && checks.get(c.lesson)) || null;
    const wasRead = !!c.lesson && read(c.lesson);
    const m = exercises?.level;
    const status: ConceptStatus =
      m === 'strong' || m === 'proficient' || m === 'developing'
        ? m
        : k?.missed.length
          ? 'missed'
          : k
            ? 'checked'
            : m === 'insufficient'
              ? 'insufficient'
              : wasRead
                ? 'read'
                : c.assumed
                  ? 'assumed'
                  : 'none';
    out.set(c.id, { id: c.id, exercises, checks: k, read: wasRead, status });
  }
  return out;
}

// ------------------------------------------------------------------ what counts as understood

/** Exercises test it: proficient or strong. No exercise tests it: the questions of its lesson were all right. */
export const shown = (s: ConceptState | undefined): boolean =>
  !!s && (s.exercises ? KNOWN.includes(s.status) : s.status === 'checked');
/** The columns of the overview (Performance, Home): each concept stands in exactly one. */
export const GROUPS = ['shown', 'weak', 'little', 'read', 'none'] as const;
export type Group = (typeof GROUPS)[number];
export function groupOf(s: ConceptState): Group {
  if (shown(s)) return 'shown';
  if (s.status === 'developing' || s.status === 'missed') return 'weak';
  if (s.status === 'insufficient' || s.status === 'checked') return 'little';
  return s.status === 'read' ? 'read' : 'none';
}
export function countGroups(ids: Iterable<string>, states: ReadonlyMap<string, ConceptState>): Record<Group, number> {
  const n: Record<Group, number> = { shown: 0, weak: 0, little: 0, read: 0, none: 0 };
  for (const id of ids) n[groupOf(states.get(id)!)]++;
  return n;
}
/** A lesson counts as understood when every concept it teaches is shown. Finishing the reading does not count. */
export const understood = (taught: readonly (ConceptState | undefined)[]): boolean =>
  taught.length > 0 && taught.every(shown);
