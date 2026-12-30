// Algevia 4.0 Release AA (D-90): one way to name a recorded session, and what a puzzle that can go on may tell about itself.
import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../../src/core/types.ts';
import { cellsToFill, type LogicKind } from '../../src/engines/logic/index.ts';
import { factsOf, progressKey } from '../../src/cloud/puzzle-rules.ts';
import { STRINGS, translate, type Lang } from '../../src/i18n/strings.ts';
import type { LearningSession, MathItem, PuzzleItem } from '../../src/learning/types.ts';

import { modelOf, type GridPuzzle } from '../../src/ui/logic/model.ts';
import {
  doneOf,
  isCs,
  puzzleEnd,
  sessionLine,
  sessionName,
  testLine,
  topicOf,
  type PuzzleEnd,
  type T,
} from '../../src/ui/sessionname.ts';
import { make } from './support/logic-context.ts';

const tr = (lang: Lang): T =>
  Object.assign((k: string, p?: Record<string, string | number>) => translate(lang, k, p), { lang });
const en = tr('en');
const ar = tr('ar');

const puzzle = (over: Partial<PuzzleItem> = {}, status: LearningSession['status'] = 'completed'): LearningSession =>
  ({
    id: '01JGE0000000000000000000AA',
    activity: over.kind ?? 'sudoku',
    mode: 'play',
    status,
    startedAt: Date.UTC(2026, 11, 30, 9, 5),
    activeMs: 60_000,
    updatedAt: 0,
    items: [
      {
        kind: 'sudoku',
        ref: { id: 'SDK-1', fingerprint: 'f', params: { difficulty: 3 } },
        total: 51,
        correct: 51,
        completed: true,
        hints: 0,
        revealed: false,
        activeMs: 60_000,
        ...over,
      },
    ],
    summary: { kind: 'puzzle', completed: over.completed ?? true, total: 51, correct: 51 },
  }) as unknown as LearningSession;
const math = (categories: string[], over: Partial<LearningSession> = {}): LearningSession =>
  ({
    id: '01JGE0000000000000000000AB',
    activity: 'math',
    mode: 'practice',
    status: 'completed',
    startedAt: Date.UTC(2026, 11, 30, 9, 5),
    activeMs: 60_000,
    updatedAt: 0,
    items: categories.map((category, i) => ({ kind: 'math', ref: { id: `${category}-${i}`, category } }) as MathItem),
    summary: { kind: 'math', answered: 5, correct: 4 },
    ...over,
  }) as unknown as LearningSession;

describe('how a puzzle ended', () => {
  const cases: [PuzzleEnd | null, Partial<PuzzleItem>, LearningSession['status']?][] = [
    ['alone', {}],
    ['helped', { hints: 1 }],
    ['helped', { hints: 1, again: true }],
    ['again', { again: true }],
    ['tries', { kind: 'chess', total: 2, correct: 1 }],
    ['alone', { kind: 'chess', total: 2, correct: 2 }],
    ['finished', { kind: 'mental', total: 10, correct: 7 }],
    ['time', { kind: 'mental', total: 10, correct: 7, completed: false, stopped: 'time' }],
    ['early', { kind: 'mental', total: 10, correct: 7, completed: false, stopped: 'player' }],
    ['shown', { completed: false, revealed: true, correct: 12 }],
    ['ended', { completed: false, correct: 12 }],
    [null, { completed: false, correct: 12 }, 'active'],
  ];
  it.each(cases)('%s: %j', (end, over, status) => {
    expect(puzzleEnd(puzzle(over, status))).toBe(end);
    if (end)
      for (const lang of ['en', 'ar'] as const)
        expect((STRINGS[lang] as Record<string, string>)[`session.end.${end}`]).toBeTruthy();
  });
});

describe('the name of a session', () => {
  it('says the subject, what it practised and how it went', () => {
    expect(sessionName(en, math(['C07', 'C08']))).toBe('Mathematics · Practice');
    expect(sessionName(ar, math(['CS01']))).toMatch(/^علوم الحاسوب · /);
    expect(sessionName(en, math(['C07', 'CS01']))).toMatch(/^Mathematics and Computer Science · /);
    expect(isCs(math(['CS01', 'CS12']))).toBe(true);
    expect(isCs(math(['CS01', 'C01']))).toBe(false);
    expect(isCs(math([]))).toBe(false);
    const exam = math(['C07'], { mode: 'test', config: { exam: { title: 'Midterm' } } } as Partial<LearningSession>);
    expect(sessionName(en, exam)).toBe('Mathematics · Exam');
    expect(topicOf(en, exam)).toBe('Midterm');
    expect(topicOf(en, math(['C01', 'C02', 'C03', 'C04']))).toMatch(/, .+ and 2 more$/);
    expect(topicOf(ar, math(['C01', 'C02', 'C03']))).toMatch(/، .+ و1 غيرها$/);
    expect(sessionLine(en, math(['C07']))).toMatch(/^Mathematics · Practice · .+ · 4 of 5 answered correct · /);
    expect(sessionLine(en, puzzle({ hints: 2 }))).toMatch(/^Sudoku · L3 · .+ · Solved with help · /);
    expect(sessionLine(ar, puzzle())).toMatch(/^سودوكو · .+ · محلول دون مساعدة · /);
  });
  it('an unfinished test says which one it is, how far, and until when it can be answered', () => {
    const start = Date.UTC(2026, 11, 30, 9, 5);
    const min = 60_000;
    const run = (config: object, over: object = {}) =>
      math(['C07', 'C07', 'C07'], {
        mode: 'test',
        status: 'active',
        updatedAt: start + 2 * min,
        config: { categories: ['C07'], level: 2, quantity: 3, ...config },
        ...over,
      } as Partial<LearningSession>);
    const at = (minutes: number) =>
      new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(
        start + minutes * min,
      );
    const line = (s: LearningSession, minutes: number) => testLine(en, s, 1, start + minutes * min);
    const name = topicOf(en, math(['C07']));
    expect(line(run({}), 500)).toBe(`Unfinished test: ${name} · answered 1 of 3 · ${at(2)}`);
    expect(line(run({ timeLimitMin: 20 }), 5)).toBe(
      `Unfinished test: ${name} · answered 1 of 3 · open until ${at(20)}`,
    );
    expect(line(run({ timeLimitMin: 20 }), 21)).toContain(' · the time is up');
    // an exam of two sections of ten minutes with a break of five between them
    const section = { title: '', categories: ['C07'], level: 2, quantity: 1, minutes: 10 };
    const exam = run(
      {
        exam: {
          title: 'Midterm',
          instructions: '',
          sections: [{ ...section, quantity: 2 }, section],
          breakMin: 5,
          review: 'section',
        },
      },
      { exam: { counts: [2, 1], ended: [], started: [] } },
    );
    expect(line(exam, 4)).toBe(`Unfinished exam: Midterm · answered 1 of 3 · open until ${at(10)}`);
    expect(line(exam, 12)).toContain(` · break until ${at(15)}`);
    expect(line(exam, 16)).toContain(` · open until ${at(25)}`);
    expect(line(exam, 26)).toContain(' · the time is up');
    expect(testLine(ar, exam, 1, start)).toMatch(/^امتحان غير مكتمل: Midterm · أُجيب عن 1 من 3 · متاح حتى /);
  });
  it('a paused batch counts with everything it holds, not only with what was tried', () => {
    const s = math(['CS01'], {
      batch: [
        { id: 'a', category: 'CS01' },
        { id: 'b', category: 'C01' },
      ],
    } as Partial<LearningSession>);
    expect(isCs(s)).toBe(false);
  });
});

describe('a puzzle that can go on tells how much is filled in, not how much is right', () => {
  it('in its line, on its card and beside another version', () => {
    const open = puzzle({ completed: false, correct: 12, filled: 20 }, 'active');
    expect(doneOf(open)).toBe(20);
    expect(factsOf(open).done).toBe(20);
    // where every step is judged at once, and in results of older versions
    expect(doneOf(puzzle({ completed: false, correct: 12 }, 'active'))).toBe(12);
    // the attempt is over: now the right ones count
    expect(doneOf(puzzle({ completed: false, revealed: true, correct: 12, filled: 20 }))).toBe(12);
  });
  it('is no progress of its own for the synchronisation: older versions do not record it', () => {
    const open = puzzle({ completed: false, correct: 12, filled: 20 }, 'active');
    const older = puzzle({ completed: false, correct: 12 }, 'active');
    expect(progressKey({ session: open, play: null })).toBe(progressKey({ session: older, play: null }));
  });
  const KINDS = [
    'kakuro', 'nonogram', 'cages', 'futoshiki', 'magic', 'cryptarithm', 'numberpath', 'consecutive', 'mines',
    'logicgrid', 'pattern',
  ] as const satisfies readonly LogicKind[]; // prettier-ignore
  it.each(KINDS)('%s: counts entries, right or not', (kind) => {
    for (const level of [1, 3, 5] as Difficulty[]) {
      const p = make(kind, level, 'filled') as GridPuzzle;
      const m = modelOf(p);
      const total = cellsToFill(p);
      expect(m.filled(m.initial), 'at the start').toBe(0);
      const done = m.initial.map((v, i) => (m.editable(i) ? m.expected(i) : v));
      expect(m.solved(done)).toBe(true);
      expect(m.filled(done), 'solved').toBe(total);
      expect(m.correct(done)).toBe(total);
      // one wrong entry counts as filled in and not as right
      const i = m.initial.findIndex((_, k) => m.editable(k) && m.expected(k) !== 1);
      const one = m.initial.slice();
      one[i] = 1;
      expect(m.right(i, 1)).toBe(false);
      expect(m.filled(one)).toBe(1);
      expect(m.correct(one)).toBe(0);
    }
  });
});
