// FB-05/FB-06/FB-08 (owner feedback, D-62): answer assessment across every category, scoring rules, dashboard metric
// definitions and the active-time clock.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import type { Difficulty, Exercise } from '../../src/core/types.ts';
import { Rat } from '../../src/core/rational.ts';
import {
  answerSpec,
  assess,
  emptyAnswer,
  expectedAnswer,
  isBlank,
  normalizeNumber,
  parseNumber,
  type AnswerSpec,
  type TypedAnswer,
} from '../../src/learning/assess.ts';
import { addAttempt, newMathItem, setFinal } from '../../src/learning/record.ts';
import { finalOutcome, mathSummary, puzzleSummary, summarize } from '../../src/learning/scoring.ts';
import { ALL_FILTERS, computeMetrics, mentalAnswers, scoredOutcome, type Filters } from '../../src/learning/metrics.ts';
import { ActiveClock, IDLE_MS } from '../../src/learning/timer.ts';
import type { LearningSession, MathItem, PuzzleItem } from '../../src/learning/types.ts';

const ROOT = 'public/data/mathematics';
/** The first chunk of every category and level: 75 chunks, every answer shape of the corpus. */
function sample(): Exercise[] {
  const out: Exercise[] = [];
  for (const dir of readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory()))
    for (let l = 1; l <= 5; l++) {
      const chunk = JSON.parse(readFileSync(`${ROOT}/${dir.name}/level-${l}/part-001.json`, 'utf8')) as {
        exercises: Exercise[];
      };
      out.push(...chunk.exercises.slice(0, 40));
    }
  return out;
}
const EXERCISES = sample();

/** The same answer with the first field changed by +1 (still a valid number, so never "malformed"). */
function perturbed(a: TypedAnswer): TypedAnswer {
  const out = structuredClone(a);
  const k = Object.keys(out)[0];
  const v = parseNumber(out[k][0])!;
  out[k][0] = v.add(Rat.of(1)).toString();
  return out;
}

describe('assessment (FB-05)', () => {
  it('samples every one of the 15 categories', () => {
    expect(new Set(EXERCISES.map((e) => e.category)).size).toBe(15);
  });

  it('every sampled exercise is assessable; its own answer is correct and a changed answer is incorrect', () => {
    for (const ex of EXERCISES) {
      const spec = answerSpec(ex);
      expect(spec.assessable, ex.id).toBe(true);
      const s = spec as AnswerSpec;
      const right = expectedAnswer(s);
      expect(assess(s, right).outcome, ex.id).toBe('correct');
      expect(assess(s, perturbed(right)).outcome, ex.id).toBe('incorrect');
    }
  });

  it('equivalent forms are accepted: fractions, decimals, Arabic-Indic digits, Unicode minus', () => {
    const half = Rat.of(1, 2);
    for (const s of ['1/2', '2/4', '0.5', '.5', '٠٫٥', '١/٢', '۰.۵', ' 1/2 '])
      expect(parseNumber(s)?.eq(half), s).toBe(true);
    expect(parseNumber('−3')?.eq(Rat.of(-3))).toBe(true);
    expect(parseNumber('-6/-2')?.eq(Rat.of(3))).toBe(true);
    expect(parseNumber('12/2')?.eq(Rat.of(6))).toBe(true);
    expect(normalizeNumber('٣٫٥')).toBe('3.5');
  });

  it('no evaluation of expressions: anything but a plain number is malformed', () => {
    for (const s of ['1+1', '2*3', '1/0', '2e3', '1,5', 'Infinity', 'NaN', '0x10', 'alert(1)', '(1)', '1/2/3', '--1'])
      expect(parseNumber(s), s).toBeNull();
  });

  it('empty, partly filled and malformed answers are distinguished from incorrect ones', () => {
    const ex = EXERCISES.find((e) => (answerSpec(e) as AnswerSpec).parts?.some((p) => p.expected.length > 1))!;
    const s = answerSpec(ex) as AnswerSpec;
    const blank = emptyAnswer(s);
    expect(isBlank(blank)).toBe(true);
    expect(assess(s, blank).outcome).toBe('unanswered');
    const part = expectedAnswer(s);
    const k = Object.keys(part).find((x) => part[x].length > 1)!;
    expect(assess(s, { ...part, [k]: ['', ...part[k].slice(1)] }).outcome).toBe('incomplete');
    expect(assess(s, { ...part, [k]: ['x', ...part[k].slice(1)] }).outcome).toBe('malformed');
  });

  it('Gauss–Seidel approximations are checked to 4 decimals (tolerance 1e-4), the exact solution exactly', () => {
    const gs = EXERCISES.find((e) => e.category === 'C12')!;
    const s = answerSpec(gs) as AnswerSpec;
    const approx = s.parts.find((p) => p.id === 'approximation')!;
    expect(approx.expected.every((e) => e.kind === 'approx')).toBe(true);
    const right = expectedAnswer(s);
    const nudged = structuredClone(right);
    const v = parseNumber(nudged.approximation[0])!;
    nudged.approximation[0] = v.add(Rat.of(1, 20000)).toString(); // inside the tolerance
    expect(assess(s, nudged).outcome).toBe('correct');
    nudged.approximation[0] = v.add(Rat.of(1, 1000)).toString(); // outside
    expect(assess(s, nudged).outcome).toBe('incorrect');
  });

  it('assessment never changes the source exercise', () => {
    const ex = EXERCISES[0];
    const before = JSON.stringify(ex);
    const s = answerSpec(ex) as AnswerSpec;
    assess(s, expectedAnswer(s));
    addAttempt(newMathItem(ex, '2.1.0'), ex, expectedAnswer(s));
    expect(JSON.stringify(ex)).toBe(before);
  });
});

// ------------------------------------------------------------------------------------------------ scoring

const ex0 = EXERCISES[0];
const spec0 = answerSpec(ex0) as AnswerSpec;
const RIGHT = expectedAnswer(spec0);
const WRONG = perturbed(RIGHT);
const item = (over: Partial<MathItem> = {}): MathItem => ({ ...newMathItem(ex0, '2.1.0'), ...over });
const practice = (it: MathItem, ...answers: TypedAnswer[]) => answers.reduce((x, a) => addAttempt(x, ex0, a).item, it);

describe('scoring (FB-06)', () => {
  it('test: 1 point per question; unanswered counted separately; percent = earned / possible', () => {
    const items = [
      setFinal(item(), ex0, RIGHT),
      setFinal(item(), ex0, WRONG),
      setFinal(item(), ex0, emptyAnswer(spec0)),
      item(), // never visited
    ];
    const s = mathSummary(items, 'test');
    expect(s).toMatchObject({
      questions: 4,
      correct: 1,
      incorrect: 1,
      unanswered: 2,
      answered: 2,
      earned: 1,
      possible: 4,
    });
    expect(s.percent).toBe(25);
  });

  it('practice: retries never overwrite the first attempt; first-attempt and final correctness are distinct', () => {
    const it1 = practice(item(), WRONG, RIGHT);
    expect(it1.attempts.map((a) => a.outcome)).toEqual(['incorrect', 'correct']);
    expect(finalOutcome(it1, 'practice')).toBe('correct');
    expect(scoredOutcome(it1, 'practice')).toBe('incorrect');
    const s = mathSummary([it1, practice(item(), RIGHT)], 'practice');
    expect(s).toMatchObject({ correct: 2, firstAttemptCorrect: 1, retries: 1 });
  });

  it('a check after a hint or the solution is assisted and never first-attempt correct', () => {
    const hinted = practice(item({ hints: 1 }), RIGHT);
    expect(hinted.attempts[0].hints).toBe(1);
    const s = mathSummary([hinted], 'practice');
    expect(s.assisted).toBe(1);
    expect(s.firstAttemptCorrect).toBe(0);
  });

  it('attempts are capped at 10 stored; the rest are counted', () => {
    let it1 = item();
    for (let i = 0; i < 13; i++) it1 = addAttempt(it1, ex0, WRONG).item;
    expect(it1.attempts.length).toBe(10);
    expect(it1.moreAttempts).toBe(3);
    expect(mathSummary([it1], 'practice').retries).toBe(12);
  });

  it('puzzles report a completion rate, never a grade', () => {
    const p: PuzzleItem = {
      kind: 'wordsearch',
      ref: { id: 'WS', fingerprint: 'f', generatorVersion: 'v', seed: 's', params: {} },
      total: 8,
      correct: 6,
      completed: false,
      hints: 1,
      revealed: false,
      activeMs: 0,
    };
    expect(puzzleSummary(p)).toEqual({
      kind: 'puzzle',
      total: 8,
      correct: 6,
      completed: false,
      assisted: true,
      percent: 75,
    });
    expect(summarize({ mode: 'play', items: [p] }).kind).toBe('puzzle');
  });
});

// ------------------------------------------------------------------------------------------------ metrics

let n = 0;
function session(over: Partial<LearningSession> & Pick<LearningSession, 'items' | 'mode'>): LearningSession {
  const base: LearningSession = {
    schema: 1,
    id: `S${++n}`,
    activity: 'math',
    status: 'completed',
    startedAt: Date.UTC(2026, 11, 1, 10),
    updatedAt: Date.UTC(2026, 11, 1, 10),
    endedAt: Date.UTC(2026, 11, 1, 11),
    activeMs: 60_000,
    language: 'en',
    app: { datasetVersion: '2.1.0', build: 'test' },
    summary: mathSummary([], 'practice'),
    ...over,
  };
  return { ...base, summary: summarize(base) };
}

describe('dashboard metrics (FB-08)', () => {
  const test = session({
    mode: 'test',
    items: [setFinal(item(), ex0, RIGHT), setFinal(item(), ex0, WRONG), item()],
  });
  const prac = session({
    mode: 'practice',
    items: [practice(item(), WRONG, RIGHT), practice(item({ hints: 2 }), RIGHT)],
  });
  const puzzle = session({
    activity: 'wordsearch',
    mode: 'play',
    items: [
      {
        kind: 'wordsearch',
        ref: { id: 'WS', fingerprint: 'f', generatorVersion: 'v', seed: 's', language: 'ar', params: {} },
        total: 8,
        correct: 8,
        completed: true,
        hints: 0,
        revealed: false,
        activeMs: 30_000,
      },
    ],
    activeMs: 30_000,
  });
  const abandoned = session({ mode: 'test', status: 'abandoned', items: [setFinal(item(), ex0, RIGHT)] });
  const all = [test, prac, puzzle, abandoned, test /* a duplicate copy is counted once */];

  it('accuracy = correct / answered; unanswered excluded; practice scores the first check', () => {
    const m = computeMetrics(all, ALL_FILTERS);
    // test: correct, incorrect, unanswered; practice: incorrect (first check), correct (first check, assisted)
    expect(m).toMatchObject({ sessions: 3, questions: 5, answered: 4, correct: 2, incorrect: 2, unanswered: 1 });
    expect(m.accuracy).toBe(50);
    expect(m.correctedAfterRetry).toBe(1);
    expect(m.assisted).toBe(1);
    expect(m.attempts).toBe(2 + 3);
  });

  it('test scores: average and best of completed tests; abandoned tests are ignored', () => {
    const m = computeMetrics(all, ALL_FILTERS);
    expect(m.testsCompleted).toBe(1);
    expect(m.averageScore).toBeCloseTo(33.3, 1);
    expect(m.bestScore).toBeCloseTo(33.3, 1);
  });

  it('puzzles are kept apart from mathematics accuracy', () => {
    const m = computeMetrics(all, ALL_FILTERS);
    expect(m.puzzles.wordsearch).toEqual({ played: 1, completed: 1, assisted: 0, avgPercent: 100 });
    const onlyPuzzles = computeMetrics(all, { ...ALL_FILTERS, activity: 'wordsearch' });
    expect(onlyPuzzles.answered).toBe(0);
    expect(onlyPuzzles.accuracy).toBeNull();
  });

  it('logic puzzles (Release F) have their own rows; a kind from a newer app version is skipped, not a crash', () => {
    const logic = (kind: string) =>
      session({
        activity: kind as 'kakuro',
        mode: 'play',
        status: 'completed',
        items: [{ ...(puzzle.items[0] as PuzzleItem), kind: kind as 'kakuro', correct: 3, total: 4, completed: false }],
      });
    const m = computeMetrics([...all, logic('kakuro'), logic('hidato')], ALL_FILTERS);
    expect(m.puzzles.kakuro).toEqual({ played: 1, completed: 0, assisted: 0, avgPercent: 75 });
    expect(m.puzzles.nonogram.played).toBe(0);
    expect(m.puzzles.wordsearch.played).toBe(1);
    expect(m.answered).toBe(4); // puzzles never enter mathematics accuracy
  });

  it('mental arithmetic (Release Y): accuracy of the answers given and time per answer, two figures of their own', () => {
    const round = (progress: string | undefined, correct: number, activeMs: number, at = 0) =>
      session({
        activity: 'mental',
        mode: 'play',
        status: 'completed',
        activeMs,
        ...(at ? { startedAt: at } : {}),
        items: [{ ...(puzzle.items[0] as PuzzleItem), kind: 'mental', total: 20, correct, completed: false, progress }],
      });
    // one minute, eight answers, all right; then four answers with one wrong; then a round without an answer
    const rounds = [round('7,12,5,9,20,3,8,11', 8, 60_000), round('4,5,6,7', 3, 30_000), round(undefined, 0, 50_000)];
    expect(rounds.map((s) => mentalAnswers(s.items[0] as PuzzleItem))).toEqual([8, 4, 0]);
    const m = computeMetrics([...all, ...rounds], ALL_FILTERS);
    // 11 of 12 = 91.7 %, 90 s / 12 = 7.5 s; the progress of the table is another number: (40 + 15 + 0) / 3
    expect(m.mental).toEqual({ answered: 12, correct: 11, accuracy: 91.7, msPerAnswer: 7_500 });
    expect(m.puzzles.mental.avgPercent).toBe(18.3);
    expect(m.accuracy).toBe(computeMetrics(all, ALL_FILTERS).accuracy); // never mixed with mathematics
    // too few answers: the counts are shown, no rate
    expect(computeMetrics([rounds[1]], ALL_FILTERS).mental).toMatchObject({ answered: 4, correct: 3, accuracy: null });
    expect(computeMetrics(all, ALL_FILTERS).mental).toMatchObject({ answered: 0, accuracy: null, msPerAnswer: null });
  });

  it('filters: date range, mode and language', () => {
    expect(computeMetrics(all, { ...ALL_FILTERS, mode: 'test' }).sessions).toBe(1);
    expect(computeMetrics(all, { ...ALL_FILTERS, from: Date.UTC(2027, 0, 1), to: null }).sessions).toBe(0);
    expect(computeMetrics(all, { ...ALL_FILTERS, language: 'en' }).puzzles.wordsearch.played).toBe(0);
    expect(computeMetrics(all, { ...ALL_FILTERS, language: 'ar' }).puzzles.wordsearch.played).toBe(1);
  });

  it('a test counts under a filter only when all its questions match it (Release AA, D-90)', () => {
    const about = (category: string, difficulty: Difficulty) => {
      const it = setFinal(item(), ex0, RIGHT);
      return { ...it, ref: { ...it.ref, category, difficulty } };
    };
    const whole = session({ mode: 'test', items: [about('C04', 1), about('C04', 1)] });
    const mixed = session({ mode: 'test', items: [about('C04', 1), about('C05', 2)] });
    const tests = (f: Partial<Filters>) => computeMetrics([whole, mixed], { ...ALL_FILTERS, ...f }).testsCompleted;
    expect([tests({}), tests({ category: 'C04' }), tests({ category: 'C05' })]).toEqual([2, 1, 0]);
    expect([tests({ difficulty: 1 }), tests({ difficulty: 2 }), tests({ domain: 'math' })]).toEqual([1, 0, 2]);
  });

  it('a test still in progress is not graded: its answers count only after submission', () => {
    const running = session({ mode: 'test', status: 'active', items: [setFinal(item(), ex0, RIGHT), item()] });
    const m = computeMetrics([running], ALL_FILTERS);
    expect(m).toMatchObject({ questions: 0, answered: 0, correct: 0, unanswered: 0, testsCompleted: 0 });
    expect(m.studyMs).toBe(running.activeMs); // the time spent is still study time
  });

  it('unique solved counts each exercise once however often it was solved', () => {
    const m = computeMetrics(all, ALL_FILTERS);
    expect(m.uniqueSolved).toBe(1); // every sample item is the same exercise
  });

  it('no data gives empty metrics, not zero percentages', () => {
    const m = computeMetrics([], ALL_FILTERS);
    expect(m.accuracy).toBeNull();
    expect(m.averageScore).toBeNull();
    expect(m.msPerQuestion).toBeNull();
  });
});

// ------------------------------------------------------------------------------------------------ timer

describe('active time (FB-06)', () => {
  it('counts only visible time within IDLE_MS of the last interaction', () => {
    let t = 0;
    const c = new ActiveClock(() => t);
    t = 30_000;
    c.input();
    expect(c.ms()).toBe(30_000);
    t += IDLE_MS + 600_000; // left the device for 10 minutes
    expect(c.ms()).toBe(30_000 + IDLE_MS);
    c.input();
    t += 10_000;
    c.tick(false); // hidden for these 10 s
    expect(c.ms()).toBe(30_000 + IDLE_MS);
    c.reset(5000);
    expect(c.ms()).toBe(5000);
  });
});
