// Algevia 4.0 Release X (D03, D-87): what to do next on a learning path (docs/ASSESSMENT.md §27). A pure function of the
// concept graph, the records and the day: no randomness and no score of its own. Every step carries the evidence that
// asked for it, in the order of the path, and nothing is locked: the learner may open any lesson at any time.
import type { ConceptMap } from '../learn/graph.ts';
import type { ConceptTest, GraphConcept } from '../learn/types.ts';
import { shown, type ConceptState } from './concepts.ts';
import { cellKey, MIN_OUTCOMES, type MasteryMap } from './mastery.ts';
import { dayOf } from './metrics.ts';
import type { LessonPlacement } from './placement.ts';

export type StepWhy =
  /** before the path: it builds on this and nothing is recorded about it */
  | { code: 'prerequisite' }
  /** the next lesson that is neither finished nor known */
  | { code: 'next' }
  /** the diagnostic: no right answer, or only the easier question */
  | { code: 'placed'; placement: 'start' | 'partly' }
  /** read, or known by the diagnostic, but no question of the lesson was answered */
  | { code: 'confirm' }
  /** a question of the lesson was answered wrongly last time */
  | { code: 'missed'; n: number }
  /** five or more independent answers, less than 70 % right */
  | { code: 'weak'; correct: number; n: number }
  /** fewer than five independent answers */
  | { code: 'little'; n: number };
export interface PracticeSpec {
  category: string;
  level: number;
  /** exercise types; null = every type of the category */
  types: string[] | null;
  n: number;
}
export interface NextStep {
  /** stable within a list: kind, lesson and concept */
  id: string;
  kind: 'lesson' | 'practice' | 'check';
  lesson: string;
  concept?: string;
  why: StepWhy;
  minutes: number;
  practice?: PracticeSpec;
}
export interface StepInput {
  /** lessons outside the path that it builds on (placement.ts lessonsBefore), then the path */
  before: readonly string[];
  path: readonly string[];
  map: ConceptMap;
  states: ReadonlyMap<string, ConceptState>;
  mastery: MasteryMap;
  finished: (lesson: string) => boolean;
  placement: ReadonlyMap<string, LessonPlacement>;
  lessonMinutes: (lesson: string) => number;
  minutesPerQuestion: number;
  now: number;
}
/** Estimated minutes of answering the questions of a lesson again. */
export const CHECK_MINUTES = 3;
/** Questions asked about a weak concept in one go. */
export const WEAK_QUESTIONS = 5;

const proficient = (m: MasteryMap, category: string, level: number) => {
  const l = m.cell.get(cellKey(category, level))?.level;
  return l === 'proficient' || l === 'strong';
};
/**
 * The exercises for a concept: the lowest level that is not proficient yet; for a concept that is not weak, a diagnostic
 * may start it higher (§15). When every level is proficient, the highest.
 */
export function practiceFor(
  tests: readonly ConceptTest[],
  m: MasteryMap,
  n: number,
  from: number | null = null,
): PracticeSpec {
  const cells = tests
    .flatMap(([category, , levels], i) => levels.map((level) => ({ category, level, i })))
    .sort((a, b) => a.level - b.level || a.i - b.i);
  const open = cells.filter((c) => !proficient(m, c.category, c.level));
  const pick = open.find((c) => c.level >= (from ?? 1)) ?? open[0] ?? cells[cells.length - 1];
  const types = tests.filter(([c, , l]) => c === pick.category && l.includes(pick.level)).map(([, t]) => t);
  return { category: pick.category, level: pick.level, types: types.includes('*') ? null : [...types].sort(), n };
}

/** Everything left to do until each concept of the path is shown by evidence, in order. */
export function nextSteps(x: StepInput): NextStep[] {
  const taught = new Map<string, GraphConcept[]>();
  for (const c of x.map.values()) if (c.lesson) taught.set(c.lesson, [...(taught.get(c.lesson) ?? []), c]);
  const today = dayOf(x.now);
  const now: NextStep[] = [];
  // a second try on the same day proves little: a topic found weak or missed today comes after the others
  const later: NextStep[] = [];
  for (const lesson of [...x.before, ...x.path]) {
    const concepts = taught.get(lesson) ?? [];
    const states = concepts.map((c) => x.states.get(c.id));
    const place = x.placement.get(lesson);
    const known = place?.placement === 'known';
    const outside = x.before.includes(lesson);
    const add = (s: Omit<NextStep, 'id' | 'lesson'>, wait = false) =>
      void (wait ? later : now).push({ id: `${s.kind}:${lesson}${s.concept ? `:${s.concept}` : ''}`, lesson, ...s });

    // a gap the diagnostic found before the path is worked on like the path itself
    const placed = place?.placement === 'start' || place?.placement === 'partly' ? place.placement : null;
    const read = { kind: 'lesson', minutes: x.lessonMinutes(lesson) } as const;
    if (!x.finished(lesson) && !known && !(states.length > 0 && states.every(shown))) {
      if (placed) add({ ...read, why: { code: 'placed', placement: placed } });
      else if (!outside) add({ ...read, why: { code: 'next' } });
      else if (states.every((s) => !s || s.status === 'none' || s.status === 'assumed'))
        add({ ...read, why: { code: 'prerequisite' } });
    }

    const missed = states.find((s) => s?.status === 'missed' && !s.exercises);
    if (missed)
      add(
        { kind: 'check', why: { code: 'missed', n: missed.checks!.missed.length }, minutes: CHECK_MINUTES },
        dayOf(missed.checks!.lastAt) === today,
      );
    else if (!outside && (x.finished(lesson) || known) && states.some((s) => s && !s.exercises && !s.checks))
      add({ kind: 'check', why: { code: 'confirm' }, minutes: CHECK_MINUTES });

    concepts.forEach((c, i) => {
      const s = states[i];
      if (!s?.exercises || shown(s)) return;
      const { n, correct, lastAt, level } = s.exercises;
      const weak = level === 'developing';
      // a prerequisite is only practised when it was found weak, or the diagnostic found a gap
      if (outside && !weak && !placed) return;
      const practice = practiceFor(
        c.tests!,
        x.mastery,
        weak ? WEAK_QUESTIONS : MIN_OUTCOMES - n,
        weak ? null : (place?.level ?? null),
      );
      add(
        {
          kind: 'practice',
          concept: c.id,
          why: weak ? { code: 'weak', correct, n } : { code: 'little', n },
          minutes: Math.max(1, Math.round(practice.n * x.minutesPerQuestion)),
          practice,
        },
        weak && lastAt !== null && dayOf(lastAt) === today,
      );
    });
  }
  return [...now, ...later];
}
