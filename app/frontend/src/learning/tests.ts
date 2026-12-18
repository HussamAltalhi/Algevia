// Algevia 3.0 Release B (D-63): the advanced test builder — test kinds, time limits, the diagnostic placement and
// the pace of a speed drill (docs/ASSESSMENT.md §15). Pure functions apart from loadTestExercises; scores are still
// computed only by scoring.ts, so nothing here changes how any test is graded.
import { Rng } from '../core/rng.ts';
import type { Difficulty, Exercise } from '../core/types.ts';
import { loadFromCorpus } from '../data/corpus.ts';
import { runInWorker } from '../workers/client.ts';
import { finalOutcome } from './scoring.ts';
import type { Confidence, LearningSession, MathItem, TestConfig, TestKind } from './types.ts';

export const TEST_KINDS: readonly TestKind[] = ['standard', 'diagnostic', 'speed'];
/** Minutes; 0 = untimed. */
export const TIME_LIMITS = [0, 5, 10, 15, 20, 30, 45, 60, 90, 120] as const;
/** Diagnostic: these levels in every chosen category (two questions per category). */
export const DIAGNOSTIC_LEVELS: readonly Difficulty[] = [2, 4];
/** Speed drill defaults (the owner can change both). */
export const SPEED_DEFAULTS = { quantity: 20, timeLimitMin: 5 } as const;

export const kindOf = (c: TestConfig | undefined): TestKind => c?.kind ?? 'standard';

/** When a timed test ends (wall clock from its start), or null when untimed. */
export function deadlineOf(s: Pick<LearningSession, 'startedAt' | 'config'>): number | null {
  const m = s.config?.timeLimitMin ?? 0;
  return m > 0 ? s.startedAt + m * 60_000 : null;
}

/** Milliseconds left (never below 0), or null when untimed. */
export function remainingMs(s: Pick<LearningSession, 'startedAt' | 'config'>, now: number): number | null {
  const d = deadlineOf(s);
  return d === null ? null : Math.max(0, d - now);
}

/** The number of questions a configuration produces. */
export function questionCount(c: TestConfig): number {
  if (kindOf(c) === 'diagnostic') return c.categories.length * DIAGNOSTIC_LEVELS.length;
  return Math.min(100, Math.max(1, c.quantity));
}

/**
 * Loads a test's exercises from its configuration: the verified corpus (or browser generation), shuffled by the
 * seed. A diagnostic takes one exercise per category and diagnostic level, in category order.
 */
export async function loadTestExercises(c: TestConfig): Promise<Exercise[]> {
  const cats = c.categories;
  if (!cats.length) return [];
  if (kindOf(c) === 'diagnostic') {
    const out: Exercise[] = [];
    for (const cat of cats)
      for (const level of DIAGNOSTIC_LEVELS) {
        const got =
          c.source === 'corpus'
            ? await loadFromCorpus(cat, level, 1, `${c.seed}|diag|${level}`)
            : (
                await runInWorker<{ exercises: Exercise[] }>({
                  type: 'math',
                  categoryId: cat,
                  difficulty: level,
                  quantity: 1,
                  seed: `${c.seed}|diag|${level}`,
                }).promise
              ).result.exercises;
        if (got[0]) out.push(got[0]);
      }
    return out;
  }
  const n = questionCount(c);
  if (c.source === 'corpus') {
    const per = Math.ceil(n / cats.length);
    const parts = await Promise.all(cats.map((cat) => loadFromCorpus(cat, c.level, per, c.seed)));
    return new Rng(`test|${c.seed}`).shuffle(parts.flat()).slice(0, n);
  }
  const job =
    cats.length > 1
      ? runInWorker<{ exercises: Exercise[] }>({
          type: 'mixed',
          categories: cats,
          difficulty: c.level,
          quantity: n,
          seed: c.seed,
        })
      : runInWorker<{ exercises: Exercise[] }>({
          type: 'math',
          categoryId: cats[0],
          difficulty: c.level,
          quantity: n,
          seed: c.seed,
        });
  return (await job.promise).result.exercises;
}

const mathItems = (s: LearningSession) => s.items.filter((i): i is MathItem => i.kind === 'math');

export interface Pace {
  /** questions with an answer held at submission */
  answered: number;
  /** answered questions per minute of time used (null when no time was recorded) */
  perMinute: number | null;
  /** average seconds per answered question */
  secondsPerAnswer: number | null;
  /** time used: wall time for a timed test (start → end, capped at the limit), else active time */
  usedMs: number;
}

/** The pace of a completed test: how much was answered in the time used. */
export function pace(s: LearningSession): Pace {
  const answered = mathItems(s).filter((i) => finalOutcome(i, 'test') !== 'unanswered').length;
  const d = deadlineOf(s);
  const usedMs = d !== null && s.endedAt !== null ? Math.min(s.endedAt, d) - s.startedAt : Math.max(0, s.activeMs);
  const minutes = usedMs / 60_000;
  return {
    answered,
    usedMs,
    perMinute: minutes > 0 ? Math.round((answered / minutes) * 10) / 10 : null,
    secondsPerAnswer: answered > 0 && usedMs > 0 ? Math.round(usedMs / 1000 / answered) : null,
  };
}

export type Placement = 'notYet' | 'level2' | 'level4';
export interface DiagnosticRow {
  category: string;
  /** outcome per diagnostic level */
  results: { level: number; outcome: ReturnType<typeof finalOutcome> }[];
  placement: Placement;
  /** where to continue practising in this category */
  suggestedLevel: Difficulty;
}

/**
 * Diagnostic placement per category. Level 4 correct → placed at 4 (continue at 5); level 2 correct only → placed
 * at 2 (continue at 3); otherwise not placed yet (continue at 1). A correct level-4 answer counts even when level 2
 * was missed (one slip), because the harder question was solved independently.
 */
export function diagnosticReport(s: LearningSession): DiagnosticRow[] {
  const by = new Map<string, DiagnosticRow>();
  for (const it of mathItems(s)) {
    const row = by.get(it.ref.category) ?? {
      category: it.ref.category,
      results: [],
      placement: 'notYet' as Placement,
      suggestedLevel: 1 as Difficulty,
    };
    row.results.push({ level: it.ref.difficulty, outcome: finalOutcome(it, 'test') });
    by.set(it.ref.category, row);
  }
  for (const row of by.values()) {
    const ok = (lv: number) => row.results.some((r) => r.level === lv && r.outcome === 'correct');
    if (ok(4)) {
      row.placement = 'level4';
      row.suggestedLevel = 5;
    } else if (ok(2)) {
      row.placement = 'level2';
      row.suggestedLevel = 3;
    } else {
      row.placement = 'notYet';
      row.suggestedLevel = 1;
    }
    row.results.sort((a, b) => a.level - b.level);
  }
  return [...by.values()];
}

export interface CalibrationRow {
  confidence: Confidence;
  /** assessed answers given with this confidence */
  n: number;
  correct: number;
  /** correct / n × 100, or null when n = 0 */
  percent: number | null;
}

/**
 * Confidence calibration over sessions: for each confidence level, how many of those answers were correct. Practice
 * uses the first check (the moment the confidence was given); tests use the submitted answer. Unanswered and
 * unassessable questions, and answers without a confidence, are left out.
 */
export function calibration(sessions: LearningSession[]): CalibrationRow[] {
  const rows = new Map<Confidence, CalibrationRow>(
    (['sure', 'unsure', 'guess'] as Confidence[]).map((c) => [c, { confidence: c, n: 0, correct: 0, percent: null }]),
  );
  for (const s of sessions) {
    if (s.activity !== 'math' || s.status === 'abandoned') continue;
    if (s.mode === 'test' && s.status !== 'completed') continue;
    for (const it of mathItems(s)) {
      if (!it.confidence) continue;
      const o = s.mode === 'test' ? finalOutcome(it, 'test') : it.attempts[0]?.outcome;
      if (o !== 'correct' && o !== 'incorrect') continue;
      const r = rows.get(it.confidence)!;
      r.n++;
      if (o === 'correct') r.correct++;
    }
  }
  for (const r of rows.values()) r.percent = r.n ? Math.round((r.correct / r.n) * 100) : null;
  return [...rows.values()];
}
