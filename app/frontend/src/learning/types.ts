// FB-05–FB-09 (owner feedback, D-62): the learning-result model. One LearningSession holds everything needed to
// review it later — even after the app or the dataset changes: stable exercise references (id + fingerprint +
// generator/dataset version, or the seed of a generated exercise), the typed answers, per-attempt outcomes, timing
// and the computed summary. Exercise text, answers and worked solutions are NOT copied; they are re-read from the
// public corpus (or regenerated from the seed) and the fingerprint tells whether the exercise changed since.
// Puzzle sessions keep the parameters and seed that regenerate the puzzle, plus a compact snapshot where
// regeneration is not deterministic on its own (Sudoku batches).
import type { Difficulty } from '../core/types.ts';
import type { LogicKind } from '../engines/logic/common.ts';
import type { Outcome, TypedAnswer } from './assess.ts';

export const SESSION_SCHEMA = 1;
/** Release F (D-68) adds the logic puzzles (their results sync to puzzle_sessions, migration 0007). */
export type Activity = 'math' | 'sudoku' | 'crossword' | 'wordsearch' | LogicKind;
export const PUZZLE_KINDS = [
  'sudoku',
  'crossword',
  'wordsearch',
  'kakuro',
  'nonogram',
  'cages',
  'futoshiki',
  'magic',
  'cryptarithm',
  // Release L (D-74)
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
/** A result or an unfinished puzzle synchronised from a newer version of the app may name a kind this one does not know. */
export const isPuzzleKind = (k: string): k is (typeof PUZZLE_KINDS)[number] =>
  (PUZZLE_KINDS as readonly string[]).includes(k);
export type Mode = 'practice' | 'test' | 'play';
export type SessionStatus = 'active' | 'completed' | 'abandoned';

export interface MathRef {
  id: string;
  category: string;
  subcategory: string;
  difficulty: Difficulty;
  fingerprint: string;
  generatorVersion: string;
  source: 'corpus' | 'generated';
  /** generated exercises: the seed that regenerates them */
  seed?: string;
  /** corpus exercises: the dataset version they were read from */
  datasetVersion?: string;
}
/** A reference from outside (an imported file); null when a part is missing or has another form. */
export function readMathRef(x: unknown): MathRef | null {
  const o = x as Record<string, unknown> | null;
  if (!o || typeof o !== 'object') return null;
  const text = (k: string, max: number) => typeof o[k] === 'string' && o[k].length > 0 && o[k].length <= max;
  if (!['id', 'category', 'subcategory', 'fingerprint', 'generatorVersion'].every((k) => text(k, 80))) return null;
  if (!([1, 2, 3, 4, 5] as unknown[]).includes(o.difficulty)) return null;
  if (o.source !== 'corpus' && o.source !== 'generated') return null;
  return {
    id: o.id as string,
    category: o.category as string,
    subcategory: o.subcategory as string,
    difficulty: o.difficulty as Difficulty,
    fingerprint: o.fingerprint as string,
    generatorVersion: o.generatorVersion as string,
    source: o.source,
    ...(text('seed', 80) ? { seed: o.seed as string } : {}),
    ...(text('datasetVersion', 20) ? { datasetVersion: o.datasetVersion as string } : {}),
  };
}

export interface MathAttempt {
  at: number;
  answer: TypedAnswer;
  outcome: Outcome;
  correctFields: number;
  totalFields: number;
  /** hints (solution steps) shown before this attempt, cumulative */
  hints: number;
  /** the worked solution was shown before this attempt */
  revealed: boolean;
}

export interface MathItem {
  kind: 'math';
  ref: MathRef;
  /** 1 point per question (FB-06) */
  points: number;
  /** practice: every checked attempt, in order (capped at MAX_ATTEMPTS; `moreAttempts` counts the rest) */
  attempts: MathAttempt[];
  moreAttempts?: number;
  hints: number;
  revealed: boolean;
  /** test: the answer held when the test was submitted (also kept while it runs, for resuming) */
  final?: MathAttempt;
  activeMs: number;
  /** Release B: how sure the owner said they were — practice: before the first check; test: with the final answer.
   *  Optional, never part of the score (docs/ASSESSMENT.md §15). */
  confidence?: Confidence;
  /** Release B, tests: marked "review before submitting" (a navigation aid only; never part of the score) */
  marked?: boolean;
}

/** Release B (D-63): self-reported confidence. */
export type Confidence = 'sure' | 'unsure' | 'guess';
export const CONFIDENCES: readonly Confidence[] = ['sure', 'unsure', 'guess'];

export interface PuzzleRef {
  id: string;
  fingerprint: string;
  generatorVersion: string;
  seed: string;
  language?: 'ar' | 'en';
  /** generator parameters, enough to regenerate it (size, level/difficulty, theme, word count) */
  params: Record<string, string | number | null>;
  /** compact snapshot when the seed alone cannot regenerate it: Sudoku puzzle + solution digits */
  snapshot?: { puzzle: string; solution: string };
}

export interface PuzzleItem {
  kind: (typeof PUZZLE_KINDS)[number];
  ref: PuzzleRef;
  /** Sudoku: filled cells; crossword: words; word search: target words */
  total: number;
  correct: number;
  /** Release AA (D-90): how much of `total` is filled in, right or not. Shown while the puzzle can go on, because `correct`
   *  would tell what only "Check" may tell. Absent where every step is judged at once, and in older results */
  filled?: number;
  completed: boolean;
  hints: number;
  revealed: boolean;
  /** Sudoku: the player's digits, row-major ("0" = empty); crossword: letters per cell; word search: found word ids */
  progress?: string;
  activeMs: number;
  /** Release Y: the same puzzle had just been finished on this page and was started again, so its solution was known;
   *  or a round of mental arithmetic was started again, whose answers are shown one by one
   *  (docs/ASSESSMENT.md §33); absent in older results */
  again?: true;
  /** Release Y, mental arithmetic: why the round ended before its last question */
  stopped?: 'time' | 'player';
}

export type SessionItem = MathItem | PuzzleItem;

export interface MathSummary {
  kind: 'math';
  questions: number;
  /** questions that can be assessed automatically (the denominator of every score) */
  assessable: number;
  answered: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  unassessable: number;
  /** practice: correct on the first check with no hint or solution shown before it */
  firstAttemptCorrect: number;
  /** questions where a hint or the solution was used */
  assisted: number;
  /** practice: checks beyond the first per question */
  retries: number;
  earned: number;
  possible: number;
  /** earned / possible × 100, or null when nothing is assessable */
  percent: number | null;
}
export interface PuzzleSummary {
  kind: 'puzzle';
  total: number;
  correct: number;
  completed: boolean;
  assisted: boolean;
  /** correct / total × 100 — a completion rate, not a grade */
  percent: number | null;
}

/** Release B: standard test; diagnostic (two questions per category, levels 2 and 4, to place each category);
 *  speed drill (a short timed test whose report shows the pace). */
export type TestKind = 'standard' | 'diagnostic' | 'speed';

export interface TestConfig {
  categories: string[];
  level: Difficulty | 'mixed';
  quantity: number;
  source: 'corpus' | 'generate';
  seed: string;
  /** Release B: absent on every earlier test = 'standard' */
  kind?: TestKind;
  /** Release B: minutes on the clock from the start (wall time); absent or 0 = untimed */
  timeLimitMin?: number;
  /** Release N (D-76): questions per level 1–5 (sums to `quantity`; `level` is then 'mixed'); absent = by `level` */
  distribution?: number[];
  /** 4.0 Release X (D07, D-87): an exam with sections; `kind` stays standard and `categories` lists all of them, so an
   *  earlier version of the app shows it as an ordinary test */
  exam?: ExamSpec;
  /** 4.0 Release X (D01): the learning path a diagnostic was started for (shown in its report) */
  path?: string;
}
export interface ExamSection {
  title: string;
  categories: string[];
  level: Difficulty | 'mixed';
  quantity: number;
  /** 0 = untimed */
  minutes: number;
}
export interface ExamSpec {
  title: string;
  instructions: string;
  sections: ExamSection[];
  breakMin: number;
  /** section: move freely within the open section; forward: a question left behind stays closed */
  review: 'section' | 'forward';
}

/** Why an exercise was put into a Smart Practice, review or daily session (Release A, D-63); shown beside it. */
export type ReasonCode =
  | 'overdue'
  | 'dueToday'
  | 'flagged'
  | 'selected'
  | 'unpractised'
  | 'littleEvidence'
  | 'weak'
  | 'frontier'
  | 'retention'
  | 'balanced'
  | 'daily'
  /** 4.0 Release X: practice of one concept (nextsteps.ts) */
  | 'conceptWeak'
  | 'conceptLittle';
export interface Reason {
  code: ReasonCode;
  /** overdue: days; littleEvidence, conceptLittle: answers so far; weak, conceptWeak: accuracy %; the others: level */
  n?: number;
  level?: number;
}
/** Where a practice session came from (optional; absent for ordinary practice and for every session before 3.0). */
export interface SessionOrigin {
  /** 'pack' (Release Y): a puzzle of the daily puzzle pack */
  kind: 'smart' | 'review' | 'daily' | 'collection' | 'pack';
  /** daily challenge and puzzle pack: the local date it belongs to, YYYY-MM-DD */
  date?: string;
  /** puzzle pack: version and options (learning/pack.ts, packCode) */
  pack?: string;
  /** Release N (D-76), Smart Practice: the planned length in active minutes (a guide; it never ends the session) */
  minutes?: number;
  /** exercise id → reason */
  reasons?: Record<string, Reason>;
}

export interface LearningSession {
  schema: typeof SESSION_SCHEMA;
  id: string; // ULID
  activity: Activity;
  mode: Mode;
  status: SessionStatus;
  startedAt: number;
  updatedAt: number;
  endedAt: number | null;
  activeMs: number;
  language: 'ar' | 'en';
  /** test configuration (repeatable), or the practice page's selection */
  config?: TestConfig;
  /** the session this one repeats or retries, if any */
  repeatOf?: string;
  /** Release A: Smart Practice, mistake review or daily challenge */
  origin?: SessionOrigin;
  /** Release B, timed tests: 'timeUp' when the clock submitted it (absent = submitted by the owner) */
  endReason?: 'timeUp';
  /** 4.0 Release X, exams: questions per section, and when the learner ended a section or started one before its break was
   *  over (by section index; null = the clock decided) */
  exam?: {
    counts: number[];
    ended: (number | null)[];
    started: (number | null)[];
    /** the question on screen, so that a forward-only exam continues where it was left */
    at?: number;
  };
  /** Release N (D-76), practice: the batch on screen (at most MAX_RESUME exercises, in order), kept so a practice
   *  left before every exercise was tried stays 'active' (paused) and can be resumed; absent on earlier sessions */
  batch?: MathRef[];
  /** Release Z (G06, D-89), an unfinished puzzle that is also continued on other devices: bookkeeping of this device, never
   *  sent and dropped when the puzzle ends (docs/cloud/OFFLINE_SYNC.md §18). `line`: the account's revision this state was
   *  taken over from (0 = it began here); `times`: how much of `activeMs` other devices spent, by device; `added`: how
   *  much was added to it since then while the puzzle was here. */
  cloud?: { line: number; added: number; times: Record<string, number> };
  items: SessionItem[];
  summary: MathSummary | PuzzleSummary;
  app: { datasetVersion: string | null; build: string };
}

export const MAX_ATTEMPTS = 10;
export const MAX_TEST_QUESTIONS = 100;

/** How far a session got (Release Z, D-89). An end is final, but it gives way to a better end of the same session: a puzzle
 *  that was only closed on one device can have been solved on another one.
 *  0 not completed · 1 completed; a puzzle that ended without a result · 2 its solution was shown, or a round was stopped ·
 *  3 solved. The cloud service has the same function (cloud/worker/src/entities.ts, endRank). */
export function endRank(s: { status: unknown; mode?: unknown; items?: unknown }): 0 | 1 | 2 | 3 {
  if (s.status !== 'completed') return 0;
  const it =
    s.mode === 'play' && Array.isArray(s.items) ? (s.items[0] as Partial<PuzzleItem> | null | undefined) : null;
  if (!it) return 1;
  return it.completed ? 3 : it.revealed || it.stopped ? 2 : 1;
}

/** A puzzle that is not over yet. It leaves the device only with the owner's consent for unfinished puzzles (D-89). */
export const isOpenPuzzle = (s: Pick<LearningSession, 'mode' | 'status'>): boolean =>
  s.mode === 'play' && s.status === 'active';
