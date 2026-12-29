// Algevia 4.0 Release X (D10, D-87): personal achievements, replayed from the history (docs/ASSESSMENT.md §32). Nothing is
// stored and nothing pops up: the same records give the same list with the same dates on every device. Each one stands
// for demonstrated understanding or finished work; opening pages, reading and revealed answers count for none.
import type { ConceptMap } from '../learn/graph.ts';
import { checkStates, KNOWN, testedBy, type CheckAnswer } from './concepts.ts';
import { CATEGORY_WINDOW, classify, evidence, type MasteryLevel } from './mastery.ts';
import { ALL_FILTERS, dayOf } from './metrics.ts';
import { answeredRecords, solvedAlone } from './progress.ts';
import { MASTERED_BOX, addDays, collectEvents, scheduleEntry, type ReviewEntry, type ReviewEvent } from './review.ts';
import { isCustom } from './custom.ts';
import type { LearningSession, PuzzleItem } from './types.ts';

export const RULES = {
  strongCategories: [1, 5, 15],
  mistakesMastered: [1, 10, 50],
  independentRun: [10, 25, 50],
  independentCorrect: [100, 500, 2000],
  hard: [10, 50, 200],
  tests: [1, 5, 20],
  remembered: [1, 10, 50],
  paths: [1, 3, 10],
  puzzles: [1, 25, 100],
} as const;
export type AchievementId = keyof typeof RULES;
/** A test counts with at least this many assessable questions and this score. */
export const TEST_QUESTIONS = 10;
export const TEST_PERCENT = 90;
/** Remembered: right without help, at least this many days after the previous answer to the same exercise. */
export const LONG_GAP = 14;

export interface Achievement {
  id: AchievementId;
  /** where it stands now */
  value: number;
  /** reached steps with the time of the answer that reached them */
  reached: { step: number; at: number }[];
  /** the next step; null when all are reached */
  next: number | null;
}
/** `moments`: the times at which the count went up by one, in any order. */
function steps(id: AchievementId, moments: number[], value = moments.length): Achievement {
  const at = [...moments].sort((a, b) => a - b);
  const reached = RULES[id].flatMap((step) => (at.length >= step ? [{ step, at: at[step - 1] }] : []));
  return { id, value, reached, next: RULES[id].find((s) => s > value) ?? null };
}

/** When these answers first gave such a level. The answers of a submitted test share one moment and count together. */
function firstLevel(l: readonly ReviewEvent[], ok: (level: MasteryLevel) => boolean): number | null {
  for (let i = 0; i < l.length; i++)
    if (
      l[i + 1]?.at !== l[i].at &&
      ok(classify(l.slice(Math.max(0, i + 1 - CATEGORY_WINDOW), i + 1), CATEGORY_WINDOW, 0).level)
    )
      return l[i].at;
  return null;
}
/** When each category was strong for the first time. */
function firstStrong(ev: ReviewEvent[]): number[] {
  const list = new Map<string, ReviewEvent[]>();
  for (const e of ev) (list.get(e.ref.category) ?? list.set(e.ref.category, []).get(e.ref.category)!).push(e);
  return [...list.values()].flatMap((l) => firstLevel(l, (x) => x === 'strong') ?? []);
}
/** When the questions of a lesson were first all in order: every question answered so far was right the last time. */
function firstChecked(answers: readonly CheckAnswer[], lesson: string): number | null {
  const own = answers.filter((a) => a.lesson === lesson).sort((a, b) => a.at - b.at);
  for (const { at } of own) if (!checkStates(own.filter((a) => a.at <= at)).get(lesson)!.missed.length) return at;
  return null;
}
/** When each mistake reached the box "mastered" for the first time. */
function firstMastered(bank: ReviewEntry[]): number[] {
  return bank.flatMap((e) => {
    if (!e.firstMistake || e.reviews.length < MASTERED_BOX) return [];
    const from = e.events.indexOf(e.firstMistake);
    for (let k = from + MASTERED_BOX; k < e.events.length; k++)
      if (scheduleEntry(e.key, e.events.slice(0, k + 1))!.box >= MASTERED_BOX) return [e.events[k].at];
    return [];
  });
}
/** When every concept of a path had been shown at least once (§24): by exercises, or by its lesson's questions. */
export function pathShownAt(
  path: readonly string[],
  m: ConceptMap,
  ev: ReviewEvent[],
  answers: readonly CheckAnswer[],
): number | null {
  const own = new Set(path);
  let last = 0;
  let any = false;
  for (const c of m.values()) {
    if (!c.lesson || !own.has(c.lesson)) continue;
    any = true;
    const at = c.tests?.length
      ? firstLevel(
          ev.filter((e) => testedBy(c.tests, e.ref)),
          (x) => KNOWN.includes(x),
        )
      : firstChecked(answers, c.lesson);
    if (at === null) return null;
    last = Math.max(last, at);
  }
  return any ? last : null;
}

export interface AchievementInput {
  sessions: LearningSession[];
  bank: ReviewEntry[];
  answers: readonly CheckAnswer[];
  paths: readonly { id: string; lessons: string[] }[];
  /** null: the lessons are not available on this device, so the paths cannot be read */
  map: ConceptMap | null;
}
export function achievements(x: AchievementInput): Achievement[] {
  const seen = new Set<string>();
  const sessions = x.sessions.filter((s) => {
    if (seen.has(s.id) || s.status === 'abandoned') return false;
    seen.add(s.id);
    return true;
  });
  const events = collectEvents(sessions);
  const ev = evidence(events);

  const first = new Map<string, number>();
  const hard = new Map<string, number>();
  for (const e of ev) {
    if (e.result !== 'correct') continue;
    if (!first.has(e.key)) first.set(e.key, e.at);
    if (e.ref.difficulty >= 4 && !hard.has(e.key)) hard.set(e.key, e.at);
  }
  // the longest run of right answers without help, in the order and by the rule of the personal records (§18)
  let run = 0;
  let best = 0;
  const runs: number[] = [];
  for (const q of answeredRecords(sessions, ALL_FILTERS)) {
    run = q.correct && !q.assisted ? run + 1 : 0;
    if (run > best) {
      best = run;
      runs.push(q.item.attempts[0]?.at ?? q.session.endedAt ?? q.session.updatedAt);
    }
  }
  // any exercise, in the Mistake Bank or not: taking one out of the bank must not take the step away
  const before = new Map<string, number>();
  const remembered = events.flatMap((e) => {
    const last = before.get(e.key);
    before.set(e.key, e.at);
    return last !== undefined && e.result === 'correct' && dayOf(e.at) >= addDays(dayOf(last), LONG_GAP) ? [e.at] : [];
  });
  const tests = sessions.flatMap((s) => {
    const m = s.summary;
    return s.mode === 'test' &&
      s.status === 'completed' &&
      m.kind === 'math' &&
      m.assessable >= TEST_QUESTIONS &&
      m.percent !== null &&
      m.percent >= TEST_PERCENT
      ? [s.endedAt ?? s.updatedAt]
      : [];
  });
  const puzzles = sessions.flatMap((s) => {
    const it = s.activity === 'math' || isCustom(s) ? undefined : (s.items[0] as PuzzleItem | undefined);
    return it && solvedAlone(it) ? [s.endedAt ?? s.updatedAt] : [];
  });
  return [
    steps('strongCategories', firstStrong(ev)),
    ...(x.map
      ? [
          steps(
            'paths',
            x.paths.flatMap((p) => pathShownAt(p.lessons, x.map!, ev, x.answers) ?? []),
          ),
        ]
      : []),
    steps('mistakesMastered', firstMastered(x.bank)),
    steps('remembered', remembered),
    steps('independentRun', runs),
    steps('independentCorrect', [...first.values()]),
    steps('hard', [...hard.values()]),
    steps('tests', tests),
    steps('puzzles', puzzles),
  ];
}
