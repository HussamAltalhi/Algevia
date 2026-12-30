// Release N (D-76): Performance Dashboard 3.0 calculations (learning/progress.ts). Hand-built sessions with known
// outcomes: every number below is counted by hand from the fixtures.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { achievements } from '../../src/learning/achievements.ts';
import { ALL_FILTERS } from '../../src/learning/metrics.ts';
import {
  accuracySplit,
  answeredRecords,
  coverage,
  learningCalendar,
  matchedSessions,
  periodSeries,
  periodStart,
  personalRecords,
  studySplit,
  testTrend,
} from '../../src/learning/progress.ts';
import type { LearningSession, MathAttempt, MathItem, PuzzleItem } from '../../src/learning/types.ts';
import {
  ended,
  leaveStatus,
  practiceUnfinished,
  puzzleUnfinished,
  unfinishedSessions,
} from '../../src/learning/continuity.ts';
import { resolveDistribution, validDistribution } from '../../src/learning/tests.ts';
import { testGroups, testSignature } from '../../src/learning/progress.ts';
import { progress } from '../../src/learning/daily.ts';
import { computeMetrics } from '../../src/learning/metrics.ts';
import { cleanLink } from '../../src/learning/notes.ts';
import { inSmartDomain } from '../../src/learning/adaptive.ts';
import type { TestConfig } from '../../src/learning/types.ts';

const D = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h).getTime();
const att = (outcome: MathAttempt['outcome'], hints = 0, revealed = false): MathAttempt => ({
  at: 0,
  answer: { kind: 'fields', values: [] } as unknown as MathAttempt['answer'],
  outcome,
  correctFields: outcome === 'correct' ? 1 : 0,
  totalFields: 1,
  hints,
  revealed,
});
let n = 0;
const item = (category: string, level: number, attempts: MathAttempt[], extra: Partial<MathItem> = {}): MathItem => ({
  kind: 'math',
  ref: {
    id: `X-${n++}`,
    category,
    subcategory: 's',
    difficulty: level as 1,
    fingerprint: 'f',
    generatorVersion: 'g',
    source: 'corpus',
  },
  points: 1,
  attempts,
  hints: attempts.some((a) => a.hints) ? 1 : 0,
  revealed: attempts.some((a) => a.revealed),
  activeMs: 30_000,
  ...extra,
});
const session = (over: Partial<LearningSession> & Pick<LearningSession, 'items' | 'startedAt'>): LearningSession => {
  // an answer is given during its session
  for (const i of over.items) if (i.kind === 'math') i.attempts = i.attempts.map((a) => ({ ...a, at: over.startedAt }));
  return {
    schema: 1,
    id: `S-${n++}`,
    activity: 'math',
    mode: 'practice',
    status: 'completed',
    updatedAt: over.startedAt,
    endedAt: over.startedAt,
    activeMs: 60_000,
    language: 'en',
    summary: { kind: 'math', percent: null, questions: over.items.length } as LearningSession['summary'],
    app: { datasetVersion: null, build: 't' },
    ...over,
  };
};

// practice day 1 (Mon 2026-11-02): C02 L1 first correct; C02 L2 wrong then right (retry); C02 L3 correct after a hint;
// CS03 L1 wrong; one unanswered question (no attempt)
const p1 = session({
  startedAt: D(2026, 11, 2),
  items: [
    item('C02', 1, [att('correct')]),
    item('C02', 2, [att('incorrect'), att('correct')]),
    item('C02', 3, [att('correct', 1)]),
    item('CS03', 1, [att('incorrect')]),
    item('C02', 1, []),
  ],
});
// a submitted test on day 3 (Wed), 2 questions: one right, one wrong — 50 %
const t1 = session({
  startedAt: D(2026, 11, 4),
  mode: 'test',
  items: [item('C02', 2, [], { final: att('correct') }), item('C02', 2, [], { final: att('incorrect') })],
  summary: { kind: 'math', percent: 50, questions: 2 } as LearningSession['summary'],
});
// its repeat on day 10: 100 %
const t2 = session({
  startedAt: D(2026, 11, 11),
  mode: 'test',
  repeatOf: t1.id,
  items: [item('C02', 2, [], { final: att('correct') }), item('C02', 2, [], { final: att('correct') })],
  summary: { kind: 'math', percent: 100, questions: 2 } as LearningSession['summary'],
});
// a test still running: never counted
const running = session({
  startedAt: D(2026, 11, 12),
  mode: 'test',
  status: 'active',
  items: [item('C02', 5, [], { final: att('correct') })],
});
// an abandoned practice: never counted
const abandoned = session({
  startedAt: D(2026, 11, 3),
  status: 'abandoned',
  items: [item('C04', 1, [att('correct')])],
});
const puzzle = (startedAt: number, activeMs: number, completed: boolean, hints = 0): LearningSession => {
  const it: PuzzleItem = {
    kind: 'kakuro',
    ref: { id: 'P', fingerprint: 'f', generatorVersion: 'g', seed: 's', params: { level: 2 } },
    total: 10,
    correct: completed ? 10 : 4,
    completed,
    hints,
    revealed: false,
    activeMs,
  };
  return session({
    startedAt,
    activity: 'kakuro',
    mode: 'play',
    activeMs,
    items: [it],
    summary: { kind: 'puzzle', total: 10, correct: 10, completed, assisted: hints > 0, percent: 100 },
  });
};
const z1 = puzzle(D(2026, 11, 3), 90_000, true);
const z2 = puzzle(D(2026, 11, 5), 50_000, true, 2); // faster, but helped: not a record
const z3 = puzzle(D(2026, 11, 6), 70_000, true);
const z4 = puzzle(D(2026, 11, 6), 20_000, false); // not completed
const ALL = [p1, t1, t2, running, abandoned, z1, z2, z3, z4, p1 /* a synced duplicate */];

const matched = matchedSessions(ALL, ALL_FILTERS);
const recs = answeredRecords(matched, ALL_FILTERS);

describe('Performance Dashboard 3.0 (Release N, D-76)', () => {
  it('counts each session once and never the running test, the abandoned session or unanswered questions', () => {
    expect(matched.filter((s) => s.id === p1.id)).toHaveLength(1);
    expect(matched.map((s) => s.id)).not.toContain(abandoned.id);
    // p1: 4 answered (the empty item is unanswered); t1: 2; t2: 2; the running test: 0
    expect(recs).toHaveLength(8);
    expect(recs.some((r) => r.session.id === running.id)).toBe(false);
  });

  it('splits first-attempt, final, independent and assisted accuracy with their denominators', () => {
    const s = accuracySplit(recs);
    // first attempt: p1 1 + (wrong) + 1 (hinted, still correct) + wrong; t1 1/2; t2 2/2 → 5 / 8
    expect(s.firstAttempt).toEqual({ correct: 5, n: 8, pct: 62.5 });
    // final: the C02 L2 retry ends correct → 6 / 8
    expect(s.final).toEqual({ correct: 6, n: 8, pct: 75 });
    // assisted: only the hinted question (1/1: below the evidence minimum, so no percentage)
    expect(s.assisted).toEqual({ correct: 1, n: 1, pct: null });
    expect(s.independent).toEqual({ correct: 4, n: 7, pct: 57.1 });
  });

  it('groups by ISO week and month; time per answer, mean level and study time per period', () => {
    expect(new Date(periodStart(D(2026, 11, 8), 'week')).getDate()).toBe(2); // Sunday 8 → Monday 2
    expect(new Date(periodStart(D(2026, 11, 20), 'month')).getDate()).toBe(1);
    const weeks = periodSeries(matched, recs, 'week');
    const first = weeks[0];
    expect(first.answered).toBe(6); // p1 4 + t1 2
    expect(first.accuracy.pct).toBe(50); // 3 / 6
    expect(first.msPerAnswer).toBe(30_000);
    expect(first.meanLevel).toBe(1.8); // (1+2+3+1+2+2)/6
    // study time: p1, t1, z1, z2, z3, z4 (60 + 60 + 90 + 50 + 70 + 20 s)
    expect(first.studyMs).toBe(350_000);
    expect(weeks.reduce((a, w) => a + w.answered, 0)).toBe(8);
    const months = periodSeries(matched, recs, 'month');
    expect(months).toHaveLength(1);
  });

  it('learning calendar: 26 whole weeks, Monday first, activity on the right days', () => {
    const cal = learningCalendar(matched, recs, D(2026, 11, 12));
    expect(cal).toHaveLength(26 * 7);
    expect(new Date(cal[0].day).getDay()).toBe(1);
    const day2 = cal.find((c) => c.day === new Date(2026, 10, 2).getTime())!;
    expect(day2.answered).toBe(4);
    expect(day2.studyMs).toBe(60_000);
  });

  it('keeps whole calendar days where the clock changes, also where midnight is skipped', () => {
    // a process of its own: the time zone of a running process is fixed
    const url = (f: string) => pathToFileURL(join(import.meta.dirname, '../../src/learning', f)).href;
    const code = `
      const { lastDays, dayOf } = await import('${url('metrics.ts')}');
      const { learningCalendar } = await import('${url('progress.ts')}');
      const wrong = [];
      for (const zone of ['Europe/Berlin', 'America/Havana', 'Africa/Cairo']) {
        process.env.TZ = zone;
        for (let i = 0; i < 365; i++) {
          const now = new Date(2026, 0, 1 + i, 13).getTime();
          const cal = learningCalendar([{ startedAt: now, activeMs: 9, items: [] }], [], now);
          const ok = lastDays(7, now).from === new Date(2026, 0, i - 5).getTime() &&
            cal.length === 182 && cal.every((d) => d.day === dayOf(d.day)) && cal.some((d) => d.studyMs === 9);
          if (!ok) wrong.push(zone + ' day ' + i);
        }
      }
      console.log(JSON.stringify(wrong));`;
    const out = execFileSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8' });
    expect(JSON.parse(out)).toEqual([]);
  });

  it('study time by domain and mode; coverage per domain', () => {
    const st = studySplit(matched);
    // p1: 4 of 5 questions mathematics by active time (each 30 s) → 48 s maths, 12 s CS
    expect(st.cs).toBe(12_000);
    expect(st.puzzles).toBe(230_000);
    expect(st.byMode.play).toBe(230_000);
    const cov = coverage(recs, [{ id: 'C02' }, { id: 'C04' }, { id: 'CS03' }, { id: 'CS04' }]);
    expect(cov[0]).toMatchObject({ domain: 'math', practised: 1, total: 2, unpractised: ['C04'] });
    expect(cov[0].levels.C02).toEqual([1, 2, 3]);
    expect(cov[1]).toMatchObject({ domain: 'cs', practised: 1, total: 2 });
  });

  it('under a filter: matching questions with their share of the time, whole tests only, no puzzles', () => {
    const under = (f: Partial<typeof ALL_FILTERS>) => {
      const filters = { ...ALL_FILTERS, ...f };
      const list = matchedSessions(ALL, filters);
      return { list, recs: answeredRecords(list, filters), metrics: computeMetrics(ALL, filters) };
    };
    // CS03 is one of five questions of p1 (each 30 s of 150 s): 12 of its 60 seconds
    const cs = under({ category: 'CS03' });
    expect(cs.list.map((s) => [s.id, s.items.length, s.activeMs])).toEqual([[p1.id, 1, 12_000]]);
    expect(studySplit(cs.list)).toMatchObject({ math: 0, cs: 12_000, puzzles: 0 });
    expect(cs.metrics).toMatchObject({ mathMs: 12_000, answered: 1, msPerQuestion: 12_000 });
    // level 2: one question of p1 and both tests whole
    const l2 = under({ difficulty: 2 });
    expect(l2.list.map((s) => s.activeMs)).toEqual([12_000, 60_000, 60_000]);
    expect(testTrend(l2.list).map((x) => x.pct)).toEqual([50, 100]);
    expect(l2.metrics.mathMs).toBe(132_000);
    // a category that was never practised has no time, no test and no record
    const none = under({ category: 'C04' });
    expect(none.list).toEqual([]);
    expect(none.metrics.mathMs).toBe(0);
    // a test with a question of another category is no test of this one
    const mixed = session({
      startedAt: D(2026, 11, 13),
      mode: 'test',
      items: [item('C02', 2, [], { final: att('correct') }), item('C04', 2, [], { final: att('correct') })],
      summary: { kind: 'math', percent: 100, questions: 2 } as LearningSession['summary'],
    });
    const part = matchedSessions([mixed], { ...ALL_FILTERS, category: 'C02' });
    expect(part.map((s) => [s.items.length, s.activeMs])).toEqual([[1, 30_000]]);
    expect(testTrend(part)).toEqual([]);
    expect(personalRecords(part, answeredRecords(part, ALL_FILTERS)).bestTest).toBeNull();
    expect(mixed.items).toHaveLength(2); // the stored session is untouched
    // practice records no time per question: the questions share it by their number
    const even = session({
      startedAt: D(2026, 11, 13),
      items: ['C02', 'C02', 'C02', 'CS03'].map((c) => item(c, 1, [att('correct')], { activeMs: 0 })),
    });
    expect(studySplit([even])).toMatchObject({ math: 45_000, cs: 15_000 });
    expect(computeMetrics([even], { ...ALL_FILTERS, domain: 'cs' }).mathMs).toBe(15_000);
  });

  it('strongest and needs practice: five answers without help or more, 70 % is the limit', () => {
    const answers = (category: string, right: number, wrong: number, hints = 0) => [
      ...Array.from({ length: right }, () => item(category, 1, [att('correct', hints)])),
      ...Array.from({ length: wrong }, () => item(category, 1, [att('incorrect', hints)])),
    ];
    const of = (...items: MathItem[][]) => {
      const m = computeMetrics([session({ startedAt: D(2026, 11, 2), items: items.flat() })], ALL_FILTERS);
      return [m.strongest, m.needsPractice].map((l) => l.map((b) => `${b.key} ${b.correct}/${b.answered}`));
    };
    // a single weak category was named "strongest"
    expect(of(answers('C07', 2, 5))).toEqual([[], ['C07 2/7']]);
    // six right answers, each typed after its solution was shown, prove nothing
    expect(of(answers('C04', 6, 0, 1))).toEqual([[], []]);
    expect(of(answers('C04', 6, 0, 1), answers('C04', 1, 4))).toEqual([[], ['C04 1/5']]);
    // two good categories are both strong: neither of them needs practice
    expect(of(answers('C02', 5, 0), answers('C04', 7, 3), answers('C05', 6, 4), answers('C06', 4, 0))).toEqual([
      ['C02 5/5', 'C04 7/10'],
      ['C05 6/10'],
    ]);
    const many = ['C01', 'C02', 'C03', 'C04'].flatMap((c, i) => answers(c, 10 - i, i));
    expect(of(many)[0]).toEqual(['C01 10/10', 'C02 9/10', 'C03 8/10']);
  });

  it('personal records: best submitted test, best day, streaks, run, fastest unassisted puzzle per kind and level', () => {
    const r = personalRecords(matched, recs, D(2026, 11, 12));
    expect(r.bestTest).toMatchObject({ pct: 100, questions: 2 });
    expect(r.bestDay).toMatchObject({ answered: 4 });
    // days with an answered question or a completed puzzle: 2, 3, 4, 5, 6 and 11 (a running test gives nothing yet)
    expect(r.longestStreak).toBe(5);
    expect(r.currentStreak).toBe(1);
    expect(personalRecords(matched, recs, D(2026, 11, 13)).currentStreak).toBe(0);
    // Home counts the same days (it said 0 where this page said 1)
    for (let d = 1; d <= 14; d++) {
      const now = D(2026, 11, d, 20);
      const until = ALL.filter((s) => s.startedAt <= now);
      const here = matchedSessions(until, ALL_FILTERS);
      expect(personalRecords(here, answeredRecords(here, ALL_FILTERS), now).currentStreak).toBe(
        progress(until, now).streak,
      );
    }
    expect(r.fastest).toEqual([expect.objectContaining({ kind: 'kakuro', level: '2', ms: 70_000 })]);
    expect(r.longestRun).toBe(2);
  });

  it('a chess task with a wrong try or a mental round with a wrong answer is no record and no achievement (D-88)', () => {
    const at = (kind: 'mental' | 'chess', ms: number, correct: number, options?: string): LearningSession => {
      const s = puzzle(D(2026, 11, 20), ms, true);
      const it = s.items[0] as PuzzleItem;
      return {
        ...s,
        activity: kind,
        items: [
          {
            ...it,
            kind,
            total: 3,
            correct,
            ref: { ...it.ref, params: { ...it.ref.params, kind, ...(options ? { options } : {}) } },
          },
        ],
      };
    };
    const all = [
      at('mental', 9_000, 1, 'asmd-20-0'), // fastest, but two answers were wrong
      at('mental', 40_000, 3, 'asmd-20-0'),
      at('mental', 30_000, 3, 'asmd-20-0'),
      at('mental', 12_000, 3, 'a-10-0'), // another exercise: only additions, half as many
      at('chess', 5_000, 2),
      at('chess', 25_000, 3),
    ];
    expect(personalRecords(all, [], D(2026, 11, 20)).fastest.map((f) => [f.kind, f.options, f.ms])).toEqual([
      ['chess', undefined, 25_000],
      ['mental', 'a-10-0', 12_000],
      ['mental', 'asmd-20-0', 30_000],
    ]);
    const puzzles = achievements({ sessions: all, bank: [], paths: [], answers: [], map: null }).find(
      (a) => a.id === 'puzzles',
    );
    expect(puzzles?.value).toBe(4);
  });

  it('a second attempt right after the first is no record and no achievement (D-88)', () => {
    const first = puzzle(D(2026, 11, 21), 80_000, true);
    const second = puzzle(D(2026, 11, 21), 6_000, true);
    const again = { ...second, items: [{ ...(second.items[0] as PuzzleItem), again: true as const }] };
    expect(personalRecords([first, again], [], D(2026, 11, 21)).fastest.map((f) => f.ms)).toEqual([80_000]);
    const solved = achievements({ sessions: [first, again], bank: [], paths: [], answers: [], map: null });
    expect(solved.find((a) => a.id === 'puzzles')?.value).toBe(1);
  });

  it('test history: submitted tests only, repeated tests linked with their change', () => {
    const tr = testTrend(matched);
    expect(tr.map((p) => p.pct)).toEqual([50, 100]);
    expect(tr[1].chain).toBe(t1.id);
    expect(tr[1].delta).toBe(50);
    expect(tr[0].delta).toBeNull();
  });
});

// ---------- Release N: session continuity, test distributions, repeated tests, note links, Smart Practice subject

describe('session continuity (Release N, D-76)', () => {
  const a = item('C02', 1, [att('correct')]);
  const b = item('C02', 2, []);
  const batch = [a.ref, b.ref, { ...a.ref, id: 'X-other' }];
  const paused = session({ startedAt: D(2026, 11, 20), status: 'active', items: [a], batch });

  it('a practice left before every batch exercise was tried stays active (paused); a finished one completes', () => {
    expect(practiceUnfinished(paused)).toBe(true);
    expect(leaveStatus(paused)).toBe('active');
    const all = { ...paused, items: batch.map((r) => item(r.category, r.difficulty, [att('correct')], { ref: r })) };
    expect(practiceUnfinished(all)).toBe(false);
    expect(leaveStatus(all)).toBe('completed');
    // earlier sessions have no batch: completed as before
    expect(leaveStatus({ ...paused, batch: undefined })).toBe('completed');
  });

  it('only unsolved, unrevealed puzzles with stored progress are resumable', () => {
    const board = (over: Partial<PuzzleItem>, activity = 'kakuro') =>
      ({
        ...puzzle(D(2026, 11, 20), 1000, false),
        activity,
        status: 'active',
        items: [
          {
            kind: activity,
            ref: { id: 'P', fingerprint: 'f', generatorVersion: 'g', seed: 's', params: { level: 2 } },
            total: 9,
            correct: 3,
            completed: false,
            hints: 0,
            revealed: false,
            activeMs: 1000,
            progress: '0,1,2',
            ...over,
          },
        ],
      }) as LearningSession;
    expect(puzzleUnfinished(board({}))).toBe(true);
    expect(puzzleUnfinished(board({ completed: true }))).toBe(false);
    expect(puzzleUnfinished(board({ revealed: true }))).toBe(false);
    expect(puzzleUnfinished(board({ progress: undefined }))).toBe(false);
    // 3.5.1 (D-80): every puzzle type is resumable; the six with a play record are listed only when it is on the device
    expect(puzzleUnfinished(board({}, 'memory'))).toBe(true);
    expect(puzzleUnfinished(board({}, 'sudoku'))).toBe(true);
    const sudoku = { ...board({}, 'sudoku'), id: 'S1' };
    const kakuro = { ...board({}), id: 'K1' };
    expect(unfinishedSessions([sudoku, kakuro]).map((u) => u.session.id)).toEqual(['K1']);
    expect(
      unfinishedSessions([sudoku, kakuro], 6, new Set(['S1']))
        .map((u) => u.session.id)
        .sort(),
    ).toEqual(['K1', 'S1']);
    // a puzzle of these kinds recorded before 3.5.1 (no play record) is left as it was: not listed, not changed
    expect(unfinishedSessions([sudoku], 6, new Set())).toEqual([]);
  });

  it('lists tests and paused sessions once, newest first; End completes without inventing answers', () => {
    const test = session({ startedAt: D(2026, 11, 19), mode: 'test', status: 'active', items: [b] });
    const done = session({ startedAt: D(2026, 11, 21), items: [a] });
    const list = unfinishedSessions([test, paused, done, paused]);
    expect(list.map((u) => u.kind)).toEqual(['practice', 'test']);
    expect(list[0]).toMatchObject({ tried: 1, total: 3 });
    // Home lists learning and puzzles apart; the limit counts what is listed (Release Z)
    const p = puzzle(D(2026, 11, 25), 1000, false);
    const open = { ...(p.items[0] as PuzzleItem), kind: 'kakuro' as const, completed: false, progress: '0,1' };
    const board: LearningSession = { ...p, id: 'P1', activity: 'kakuro', status: 'active', items: [open] };
    const all = [board, test, paused];
    expect(unfinishedSessions(all, 1, undefined, ['test', 'practice']).map((u) => u.kind)).toEqual(['practice']);
    expect(unfinishedSessions(all, 1, undefined, ['puzzle']).map((u) => u.session.id)).toEqual(['P1']);
    expect(unfinishedSessions(all).map((u) => u.kind)).toEqual(['puzzle', 'practice', 'test']);
    const e = ended(paused, 5);
    expect(e).toMatchObject({ status: 'completed', endedAt: 5, id: paused.id });
    expect(e.items).toEqual(paused.items);
  });
});

describe('custom difficulty distributions (Release N, D-76)', () => {
  it('exact counts give the test size; percentages must add up to 100 and use largest remainder', () => {
    expect(resolveDistribution({ mode: 'counts', values: [2, 3, 0, 0, 5], quantity: 1 })).toEqual({
      counts: [2, 3, 0, 0, 5],
      quantity: 10,
    });
    expect(resolveDistribution({ mode: 'counts', values: [0, 0, 0, 0, 0], quantity: 10 })).toEqual({ error: 'empty' });
    expect(resolveDistribution({ mode: 'counts', values: [60, 50, 0, 0, 0], quantity: 10 })).toEqual({
      error: 'total',
    });
    expect(resolveDistribution({ mode: 'counts', values: [1.5, 0, 0, 0, 0], quantity: 10 })).toEqual({
      error: 'whole',
    });
    expect(resolveDistribution({ mode: 'percent', values: [50, 40, 0, 0, 0], quantity: 10 })).toEqual({
      error: 'percent',
    });
    // 7 questions: 33.3/33.3/33.4 % → 2.33, 2.33, 2.34 → 2, 2, 2 + one by largest remainder (level 3)
    expect(resolveDistribution({ mode: 'percent', values: [33, 33, 34, 0, 0], quantity: 7 })).toEqual({
      counts: [2, 2, 3, 0, 0],
      quantity: 7,
    });
    // every count sums to the quantity, and a level at 0 % never gets a question
    for (let q = 1; q <= 100; q++) {
      const r = resolveDistribution({ mode: 'percent', values: [10, 0, 45, 45, 0], quantity: q });
      expect('counts' in r && r.counts.reduce((x, y) => x + y, 0)).toBe(q);
      expect('counts' in r && r.counts[1] + r.counts[4]).toBe(0);
    }
  });

  it('a stored distribution is used only when it matches the test size', () => {
    const base: TestConfig = { categories: ['C01'], level: 'mixed', quantity: 5, source: 'corpus', seed: 's' };
    expect(validDistribution({ ...base, distribution: [1, 1, 1, 1, 1] })).toEqual([1, 1, 1, 1, 1]);
    expect(validDistribution({ ...base, distribution: [1, 1, 1, 1, 2] })).toBeNull();
    expect(validDistribution({ ...base, distribution: [5] })).toBeNull();
    expect(validDistribution({ ...base, kind: 'diagnostic', distribution: [1, 1, 1, 1, 1] })).toBeNull();
  });
});

describe('repeated tests side by side (Release N, D-76)', () => {
  const cfg: TestConfig = { categories: ['C02'], level: 2, quantity: 2, source: 'corpus', seed: 'a' };
  const run = (at: number, outs: ('correct' | 'incorrect' | 'unanswered')[], pct: number, seed: string) =>
    session({
      startedAt: at,
      mode: 'test',
      config: { ...cfg, seed },
      items: outs.map((o) => item('C02', 2, [], o === 'unanswered' ? {} : { final: att(o) })),
      summary: { kind: 'math', percent: pct, questions: outs.length } as LearningSession['summary'],
    });
  it('groups the same test (seed aside), counts answered and correct, and the change between runs', () => {
    const r1 = run(D(2026, 11, 1), ['correct', 'unanswered'], 50, 'x');
    const r2 = run(D(2026, 11, 8), ['correct', 'correct'], 100, 'y');
    const other = session({
      startedAt: D(2026, 11, 9),
      mode: 'test',
      config: { ...cfg, quantity: 3 },
      items: [item('C02', 2, [], { final: att('correct') })],
      summary: { kind: 'math', percent: 100, questions: 1 } as LearningSession['summary'],
    });
    const g = testGroups([r1, r2, other, r1]);
    expect(g).toHaveLength(2);
    const same = g.find((x) => x.runs.length === 2)!;
    expect(same.key).toBe(testSignature(cfg));
    expect(same.runs[0]).toMatchObject({ pct: 50, correct: 1, answered: 1, accuracy: 100, delta: null, meanLevel: 2 });
    expect(same.runs[1]).toMatchObject({ pct: 100, correct: 2, answered: 2, delta: 50 });
    expect(testSignature({ ...cfg, distribution: [0, 2, 0, 0, 0], level: 'mixed' })).not.toBe(testSignature(cfg));
  });
});

describe('note links and Smart Practice subject (Release N, D-76)', () => {
  it('keeps only well-formed links', () => {
    expect(cleanLink({ type: 'category', id: 'C04' })).toEqual({ type: 'category', id: 'C04' });
    expect(cleanLink({ type: 'puzzle', kind: 'kakuro', level: 3, seed: 'ab_1' })).toEqual({
      type: 'puzzle',
      kind: 'kakuro',
      level: 3,
      seed: 'ab_1',
    });
    // Release Y: the language of the words and the options of a round belong to the puzzle; anything else is dropped
    const words = { type: 'puzzle', kind: 'cryptogram', level: 2, seed: 'a', lang: 'ar' };
    expect(cleanLink(words)).toEqual(words);
    const round = { type: 'puzzle', kind: 'mental', level: 1, seed: 'b', opts: 'as-10-1' };
    expect(cleanLink({ ...round, more: 1 })).toEqual(round);
    expect(cleanLink({ ...round, lang: 'fr', opts: '<b>' })).toEqual({
      type: 'puzzle',
      kind: 'mental',
      level: 1,
      seed: 'b',
    });
    expect(cleanLink({ type: 'puzzle', kind: 'kakuro', level: 9, seed: 'x' })).toBeUndefined();
    expect(cleanLink({ type: 'puzzle', kind: 'kakuro', level: 2, seed: '<b>' })).toBeUndefined();
    expect(cleanLink({ type: 'session', id: 'S1' })).toBeUndefined();
    expect(cleanLink({ type: 'url', href: 'https://x' })).toBeUndefined();
    expect(cleanLink('C04')).toBeUndefined();
  });
  it('the subject filter separates mathematics from Computer Science', () => {
    expect(inSmartDomain('math', 'C04')).toBe(true);
    expect(inSmartDomain('math', 'CS03')).toBe(false);
    expect(inSmartDomain('cs', 'CS12')).toBe(true);
    expect(inSmartDomain('all', 'CS12') && inSmartDomain('all', 'C21')).toBe(true);
  });
});
