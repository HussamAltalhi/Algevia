// Algevia 4.0 Release X (D07, D-87): the exam simulator's clock, sections and results (docs/ASSESSMENT.md §30).
import { describe, expect, it } from 'vitest';
import {
  examError,
  examMinutes,
  examOf,
  examPhase,
  examUsedMs,
  readExam,
  sectionRanges,
  sectionResults,
} from '../../src/learning/exam.ts';
import { testSignature } from '../../src/learning/progress.ts';
import { summarize } from '../../src/learning/scoring.ts';
import { mergeTest, pace } from '../../src/learning/tests.ts';
import type { ExamSection, ExamSpec, LearningSession, MathItem, TestConfig } from '../../src/learning/types.ts';
import { day, exam, many } from './support/sessions.ts';

const MIN = 60_000;
const section = (quantity: number, minutes: number, title = ''): ExamSection => ({
  title,
  categories: ['C04'],
  level: 2,
  quantity,
  minutes,
});
const spec = (sections: ExamSection[], breakMin = 5, review: ExamSpec['review'] = 'section'): ExamSpec => ({
  title: 'T',
  instructions: '',
  sections,
  breakMin,
  review,
});
const none = { counts: [2, 2], ended: [], started: [] };
const T = day(0);
const at = (m: number) => T + m * MIN;

describe('D07 one exam open in two tabs', () => {
  const start = exam(
    many('q', 'C04', 'x', 2, 4, 4).map(([id, c, x, l]) => [id, c, x, l, 'blank']),
    T,
    {},
    { status: 'active', exam: { counts: [2, 2], ended: [null, null], started: [null, null], at: 0 } },
  );
  const write = (s: LearningSession, i: number, v: string): LearningSession => ({
    ...s,
    items: s.items.map((it, k) =>
      k === i ? ({ ...it, final: { ...(it as MathItem).final!, answer: { x: [v] } } } as MathItem) : it,
    ),
  });
  const words = (s: LearningSession) => s.items.map((it) => (it as MathItem).final!.answer.x[0]);
  const blank = words(start)[0];

  it('keeps the answers of both tabs; the last change of one question wins', () => {
    const stored = write(write(start, 0, 'a'), 1, 'a');
    const mine = write(write(start, 1, 'b'), 2, 'b');
    expect(words(mergeTest(stored, mine, new Set([1, 2])))).toEqual(['a', 'b', 'b', blank]);
  });
  it('a question that this tab never touched does not erase the stored answer', () => {
    expect(words(mergeTest(write(start, 3, 'a'), start, new Set()))).toEqual([blank, blank, blank, 'a']);
  });
  it('a section that was closed in one tab stays closed, and the first mark is kept', () => {
    const closed = { ...start, exam: { ...start.exam!, ended: [at(4), null], started: [null, at(5)] } };
    expect(mergeTest(closed, start, new Set()).exam).toEqual({ ...closed.exam, at: 0 });
    const later = { ...start, exam: { ...start.exam!, ended: [at(9), at(12)], at: 3 } };
    expect(mergeTest(closed, later, new Set()).exam).toEqual({
      counts: [2, 2],
      ended: [at(4), at(12)],
      started: [null, at(5)],
      at: 3,
    });
  });
  it('gives back the same object when nothing is taken over, and never mixes two tests', () => {
    expect(mergeTest(structuredClone(start), start, new Set())).toBe(start);
    expect(mergeTest({ ...write(start, 0, 'a'), id: 'other' }, start, new Set())).toBe(start);
  });
});

describe('D07 exam clock', () => {
  const two = spec([section(2, 10), section(2, 20)]);
  it('section 1, break, section 2, over: by the clock alone', () => {
    expect(examPhase(two, none, T, at(0))).toEqual({ phase: 'section', section: 0, startedAt: T, deadline: at(10) });
    expect(examPhase(two, none, T, at(10) - 1)).toMatchObject({ phase: 'section', section: 0 });
    expect(examPhase(two, none, T, at(10))).toEqual({ phase: 'break', next: 1, endedAt: at(10), until: at(15) });
    expect(examPhase(two, none, T, at(15))).toEqual({
      phase: 'section',
      section: 1,
      startedAt: at(15),
      deadline: at(35),
    });
    expect(examPhase(two, none, T, at(35))).toEqual({ phase: 'over', endedAt: at(35), timeUp: true });
    // the app was closed for a day: the same end
    expect(examPhase(two, none, T, day(1))).toEqual({ phase: 'over', endedAt: at(35), timeUp: true });
  });
  it('the learner ends a section or a break early; an ended section never reopens', () => {
    const marks = { counts: [2, 2], ended: [at(4)], started: [null, at(6)] };
    expect(examPhase(two, { ...marks, started: [] }, T, at(5))).toEqual({
      phase: 'break',
      next: 1,
      endedAt: at(4),
      until: at(9),
    });
    expect(examPhase(two, marks, T, at(6))).toEqual({
      phase: 'section',
      section: 1,
      startedAt: at(6),
      deadline: at(26),
    });
    const ended = { ...marks, ended: [at(4), at(12)] };
    expect(examPhase(two, ended, T, at(12))).toEqual({ phase: 'over', endedAt: at(12), timeUp: false });
  });
  it('a mark after the deadline cannot lengthen a section', () => {
    expect(examPhase(two, { counts: [2, 2], ended: [at(11)], started: [] }, T, at(11))).toMatchObject({
      phase: 'break',
      endedAt: at(10),
    });
  });
  it('a clock that is set back reopens nothing', () => {
    const marks = { counts: [2, 2], ended: [at(4)], started: [null, at(5)] };
    expect(examPhase(two, marks, T, at(3))).toMatchObject({ phase: 'section', section: 1, startedAt: at(5) });
    expect(examPhase(two, { ...marks, started: [] }, T, at(3))).toMatchObject({ phase: 'break', next: 1 });
    expect(examPhase(two, { ...marks, ended: [at(4), at(9)] }, T, at(3))).toMatchObject({
      phase: 'over',
      endedAt: at(9),
    });
  });
  it('without a break the next section opens at once; an untimed section waits for the learner', () => {
    const x = spec([section(1, 0), section(1, 5)], 0);
    expect(examPhase(x, none, T, day(30))).toEqual({ phase: 'section', section: 0, startedAt: T, deadline: null });
    expect(examPhase(x, { counts: [1, 1], ended: [at(3)], started: [] }, T, at(3))).toEqual({
      phase: 'section',
      section: 1,
      startedAt: at(3),
      deadline: at(8),
    });
    expect([examMinutes(x), examMinutes(two)]).toEqual([0, 35]);
  });
  it('at every minute exactly one phase holds, and time never goes back', () => {
    const three = spec([section(1, 7), section(1, 3), section(1, 11)], 1);
    const order = Array.from({ length: 30 }, (_, m) => {
      const p = examPhase(three, { counts: [1, 1, 1], ended: [], started: [] }, T, at(m));
      return p.phase === 'section' ? p.section * 2 : p.phase === 'break' ? p.next * 2 - 1 : 5;
    });
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // 7 + 1 + 3 + 1 + 11 = 23 minutes
    expect(order.filter((x) => x === 5).length).toBe(30 - 23);
  });
});

describe('D07 exam results', () => {
  const config = { exam: spec([section(3, 10, 'A'), section(2, 10, 'B')], 5) };
  const qs = [
    ...many('a', 'C04', 'x', 2, 3, 2),
    ['b1', 'C07', 'y', 2, 'ok'],
    ['b2', 'C07', 'y', 2, 'blank'],
  ] as Parameters<typeof exam>[0];
  const s = exam(qs, T, config, { endedAt: at(20), exam: { counts: [3, 2], ended: [at(6)], started: [null, at(8)] } });
  it('the sections add up to the score of the test', () => {
    expect(sectionRanges([3, 2])).toEqual([
      [0, 3],
      [3, 5],
    ]);
    const r = sectionResults(s);
    expect(r).toEqual([
      { title: 'A', questions: 3, correct: 2, incorrect: 1, unanswered: 0, assessable: 3, percent: 66.7 },
      { title: 'B', questions: 2, correct: 1, incorrect: 0, unanswered: 1, assessable: 2, percent: 50 },
    ]);
    const total = summarize(s);
    expect(total).toMatchObject({ correct: 3, assessable: 5, percent: 60 });
    expect(sectionResults(exam(qs, T))).toEqual([]);
  });
  it('working time leaves the breaks out: section 1 for 6 minutes, section 2 from minute 8, capped at 10', () => {
    expect(examUsedMs(s)).toBe(16 * MIN);
    expect(pace(s)).toMatchObject({ usedMs: 16 * MIN, answered: 4, perMinute: 0.3 });
    expect(examUsedMs(exam(qs, T))).toBeNull();
  });
  it('without a limit nobody knows how long a section was worked on: the active time counts', () => {
    // left open for a day; five questions with one minute of active time each
    const open = { exam: spec([section(3, 0, 'A'), section(2, 10, 'B')], 5) };
    const long = exam(qs, T, open, {
      endedAt: day(1),
      exam: { counts: [3, 2], ended: [day(1) - 5 * MIN], started: [null, day(1) - 4 * MIN] },
    });
    expect(examUsedMs(long)).toBeNull();
    expect(pace(long)).toMatchObject({ usedMs: 5 * MIN, secondsPerAnswer: 75 });
  });
  it('an exam whose stored parts do not fit its questions is read as an ordinary test', () => {
    expect(examOf(s)?.marks.counts).toEqual([3, 2]);
    const bad: unknown[] = [undefined, {}, { counts: [5] }, { counts: [3, 3] }, { counts: [5, 0] }, { counts: 'x' }];
    for (const x of bad) {
      const broken = { ...s, exam: x } as typeof s;
      expect([examOf(broken), sectionResults(broken), examUsedMs(broken)]).toEqual([null, [], null]);
    }
    const marks = examOf({ ...s, exam: { counts: [3, 2], ended: ['x'] } } as unknown as typeof s)!.marks;
    expect(marks).toEqual({ counts: [3, 2], ended: [null], started: [] });
  });
  it('is grouped only with the same exam', () => {
    const c = (e?: ExamSpec) =>
      ({
        categories: ['C04'],
        level: 'mixed',
        quantity: 5,
        source: 'corpus',
        seed: '1',
        ...(e ? { exam: e } : {}),
      }) as TestConfig;
    const a = testSignature(c(config.exam));
    expect(testSignature(c({} as ExamSpec))).toBe(testSignature({ ...c(config.exam), exam: undefined })); // damaged
    expect(testSignature(c({ ...config.exam, title: 'other', instructions: 'x' }))).toBe(a);
    for (const e of [undefined, { ...config.exam, breakMin: 1 }, { ...config.exam, review: 'forward' as const }])
      expect(testSignature(c(e))).not.toBe(a);
  });
});

describe('D07 exam settings', () => {
  it('explains what is missing', () => {
    expect(examError(spec([]))).toBe('sections');
    expect(examError(spec([{ ...section(3, 5), categories: [] }]))).toBe('categories');
    expect(examError(spec([section(0, 5)]))).toBe('quantity');
    expect(examError(spec([section(60, 5), section(41, 5)]))).toBe('total');
    expect(examError(spec([section(60, 5), section(40, 5)]))).toBeNull();
  });
  it('reads stored settings defensively', () => {
    const good = spec([section(2, 10)]);
    expect(readExam(JSON.parse(JSON.stringify(good)), ['C04'])).toEqual(good);
    expect(readExam(good, ['C07'])).toBeNull();
    for (const x of [null, {}, { sections: [null] }, { sections: 'x' }]) expect(readExam(x, ['C04'])).toBeNull();
    expect(readExam({ ...good, breakMin: 7, sections: [{ ...section(2, 13), level: 9 }] }, ['C04'])).toMatchObject({
      breakMin: 0,
      sections: [{ minutes: 0, level: 'mixed' }],
    });
  });
});
