// The daily puzzle pack (Algevia 4.0 Release Y, F07): the date alone decides, one result per puzzle, reasons that hold.
import { describe, expect, it } from 'vitest';
import {
  normalizePack,
  PACK_GROUPS,
  packAdvice,
  packCode,
  packDays,
  packOptionsOf,
  packOrigin,
  packPlan,
  packStatus,
  parsePack,
  type PackOptions,
} from '../../src/learning/pack.ts';
import { PUZZLE_KINDS, type LearningSession, type PuzzleItem } from '../../src/learning/types.ts';
import { isPlayKind } from '../../src/learning/puzzleplay.ts';
import { newSession } from '../../src/learning/record.ts';
import { summarize } from '../../src/learning/scoring.ts';
import { computeMetrics, ALL_FILTERS } from '../../src/learning/metrics.ts';
import { progress } from '../../src/learning/daily.ts';
import { translate } from '../../src/i18n/strings.ts';
import '../../src/i18n/puzzles.strings.ts';

const five: PackOptions = { size: 5, band: 'medium', language: 'en' };
const day = (n: number) => new Date(Date.UTC(2026, 11, 20 + n)).toISOString().slice(0, 10);

/** A synthetic session of a slot of a pack. */
function played(
  date: string,
  o: PackOptions,
  n: number,
  p: Partial<PuzzleItem> = {},
  status: LearningSession['status'] = 'completed',
  at = Date.UTC(2026, 11, 29, 10) + n * 1000,
): LearningSession {
  const slot = packPlan(date, o)[n];
  const item: PuzzleItem = {
    kind: slot.kind,
    ref: {
      id: `X-${n}`,
      fingerprint: 'F',
      generatorVersion: 'v',
      seed: slot.kind === 'sudoku' ? `${slot.seed}/0#3` : slot.seed,
      params: { level: slot.level },
    },
    total: 10,
    correct: 10,
    completed: true,
    hints: 0,
    revealed: false,
    activeMs: 60_000,
    ...p,
  };
  const s = { ...newSession(slot.kind, 'play', 'en', [item]), origin: packOrigin(date, o), status, startedAt: at };
  return Object.freeze({ ...s, id: `${date}-${n}-${status}-${at}`, updatedAt: at, summary: summarize(s) });
}

describe('the plan of a day', () => {
  it('is the same for the same date and options, and different on the next day', () => {
    expect(packPlan('2026-12-29', five)).toEqual(packPlan('2026-12-29', { ...five }));
    expect(packPlan('2026-12-29', five).map((s) => s.kind)).not.toEqual(
      packPlan('2026-12-30', five).map((s) => s.kind),
    );
  });
  it('is fixed for good: the pack of 29 December 2026', () => {
    // a change here changes packs that were already played: use a new PACK_VERSION instead
    expect(packPlan('2026-12-29', five)).toEqual([
      { n: 0, kind: 'kakuro', level: 2, seed: 'pack1-20261229-1' },
      { n: 1, kind: 'crossword', level: 3, seed: 'pack1-20261229-2' },
      { n: 2, kind: 'nonogram', level: 3, seed: 'pack1-20261229-3' },
      { n: 3, kind: 'numberpath', level: 2, seed: 'pack1-20261229-4' },
      { n: 4, kind: 'chess', level: 3, seed: 'pack1-20261229-5' },
    ]);
  });
  it('covers every puzzle type: within 5 days in packs of five, within 9 days in packs of three', () => {
    expect([...PACK_GROUPS.flat()].sort()).toEqual([...PUZZLE_KINDS].sort());
    for (const [size, days] of [
      [5, 5],
      [3, 9],
    ] as const)
      for (let start = 0; start < 400; start++) {
        const seen = new Set(
          Array.from({ length: days }, (_, k) => packPlan(day(start + k), { ...five, size }).map((s) => s.kind)).flat(),
        );
        expect(seen.size, `${size}: ${day(start)}`).toBe(PUZZLE_KINDS.length);
      }
  });
  it('gives every type of a group the same number of turns, and none on two days in a row', () => {
    for (const size of [3, 5] as const) {
      const plans = Array.from({ length: 1200 }, (_, k) => packPlan(day(k), { ...five, size }).map((s) => s.kind));
      for (const group of PACK_GROUPS) {
        const turns = group.map((kind) => plans.filter((p) => p.includes(kind)).length);
        expect(Math.max(...turns) - Math.min(...turns), `${size}: ${group.join()}`).toBeLessThanOrEqual(1);
      }
      plans.forEach(
        (p, i) =>
          i &&
          expect(
            p.filter((kind) => plans[i - 1].includes(kind)),
            day(i),
          ).toEqual([]),
      );
    }
  });
  it('never repeats a type in a pack; a pack of three takes three groups', () => {
    for (let k = 0; k < 60; k++)
      for (const size of [3, 5] as const) {
        const kinds = packPlan(day(k), { ...five, size }).map((s) => s.kind);
        expect(kinds).toHaveLength(size);
        expect(new Set(kinds).size).toBe(size);
      }
  });
  it('uses seeds that an address accepts', () => {
    for (const s of packPlan('2026-01-05', five)) expect(s.seed).toMatch(/^[0-9A-Za-z_-]{1,24}$/);
  });
  it('reads its own code back and refuses anything else', () => {
    for (const size of [3, 5] as const)
      for (const band of ['easy', 'medium', 'hard'] as const) {
        const o: PackOptions = { size, band, language: 'ar' };
        expect(parsePack(packCode(o))).toEqual(o);
      }
    for (const bad of [undefined, '', '2/5/medium/ar', '1/4/medium/ar', '1/5/worst/ar', '1/5/medium/fr'])
      expect(parsePack(bad), String(bad)).toBeNull();
    expect(normalizePack(undefined, 'ar')).toEqual({ size: 5, band: 'medium', language: 'ar' });
  });
});

describe('the state of a pack', () => {
  const date = '2026-12-26'; // the day of the Sudoku
  const o = five;
  const plan = packPlan(date, o);
  it('finds its results by origin, type and seed, also for a Sudoku from a batch', () => {
    const n = 0;
    const sudokuDay = Array.from({ length: 5 }, (_, k) => day(k)).find((d) => packPlan(d, o)[0].kind === 'sudoku')!;
    const st = packStatus([played(sudokuDay, o, n)], sudokuDay, packPlan(sudokuDay, o));
    expect(st.map((p) => p.state)).toEqual(['done', 'open', 'open', 'open', 'open']);
  });
  it('tells paused from finished; an abandoned attempt leaves the place open', () => {
    const list = [
      played(date, o, 0, { completed: false, correct: 3 }, 'active'),
      played(date, o, 1),
      played(date, o, 2, {}, 'abandoned'),
    ];
    expect(packStatus(list, date, plan).map((p) => p.state)).toEqual(['paused', 'done', 'open', 'open', 'open']);
  });
  it('offers the last seven days with today at the end, at any hour of the day', () => {
    for (const [h, m] of [
      [0, 0],
      [0, 1],
      [11, 59],
      [12, 1],
      [15, 30],
      [23, 59],
    ]) {
      const days = packDays(new Date(2026, 11, 29, h, m).getTime(), 7);
      expect(days, `${h}:${m}`).toEqual(['23', '24', '25', '26', '27', '28', '29'].map((d) => `2026-12-${d}`));
    }
    expect(packDays(new Date(2027, 0, 1, 18).getTime(), 3)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
  });
  it('is finished by a solution, by showing it, or by the end of a round; not by an attempt that was only ended', () => {
    const date = '2026-12-29';
    const plan = packPlan(date, five);
    const at = (p: Partial<PuzzleItem>, more: LearningSession[] = []) =>
      packStatus([played(date, five, 0, p), ...more], date, plan)[0];
    expect(at({}).state).toBe('done');
    expect(at({ completed: false, revealed: true, correct: 2 }).state).toBe('done');
    // "End" or "Restart" in the workspace: the attempt stands in the history, and the puzzle can be played again
    const over = { completed: false, revealed: false, correct: 0 };
    expect(at(over).state).toBe('open');
    const again = played(date, five, 0, { ...over, correct: 4 }, 'active', Date.UTC(2026, 11, 29, 12));
    expect(at(over, [again])).toMatchObject({ state: 'paused', session: { id: again.id } });
    const solved = played(date, five, 0, {}, 'completed', Date.UTC(2026, 11, 29, 13));
    expect(at(over, [again, solved])).toMatchObject({ state: 'done', session: { id: solved.id } });
    // a round of mental arithmetic can end without every answer: stopped or out of time, that is its result
    const men = Array.from({ length: 9 }, (_, k) => day(k)).find((d) => packPlan(d, five)[3].kind === 'mental')!;
    const round = (p: Partial<PuzzleItem>, hour = 10) =>
      played(
        men,
        five,
        3,
        { completed: false, correct: 8, total: 20, ...p },
        'completed',
        Date.UTC(2026, 11, 29, hour),
      );
    const place = (...s: LearningSession[]) => packStatus(s, men, packPlan(men, five))[3];
    expect([place(round({ stopped: 'player' })).state, place(round({ stopped: 'time' })).state]).toEqual([
      'done',
      'done',
    ]);
    // started again from the workspace after three answers: the new round is the result, not the one that was ended
    const cut = round({ correct: 0, progress: '1,2,3' });
    expect(place(cut).state).toBe('open');
    const whole = round({ completed: true, correct: 20, again: true }, 11);
    expect(place(cut, whole)).toMatchObject({ state: 'done', session: { id: whole.id } });
  });
  it('says when a paused puzzle was begun on another device, whose board is not here', () => {
    const date = '2026-12-29';
    const plan = packPlan(date, five); // place 1: a crossword or word puzzle, place 0: a number board
    const word = plan.findIndex((x) => isPlayKind(x.kind));
    const grid = plan.findIndex((x) => !isPlayKind(x.kind));
    const open = { completed: false, correct: 1 };
    const s = [played(date, five, word, open, 'active'), played(date, five, grid, open, 'active')];
    const state = (play?: ReadonlySet<string>) => packStatus(s, date, plan, play).map((p) => p.state);
    expect(state(new Set())[word]).toBe('away');
    expect(state(new Set([s[0].id]))[word]).toBe('paused');
    // a number board is restored from its session, wherever that came from
    expect(state(new Set())[grid]).toBe('paused');
    // the attempt that can be continued here is the one to offer
    const here = played(date, five, word, open, 'active', Date.UTC(2026, 11, 29, 9));
    expect(packStatus([...s, here], date, plan, new Set([here.id]))[word]).toMatchObject({
      state: 'paused',
      session: { id: here.id },
    });
  });
  it('does not take the same puzzle played elsewhere, or the pack of another day', () => {
    const elsewhere = { ...played(date, o, 0), origin: undefined };
    const other = { ...played(date, o, 1), origin: packOrigin('2026-12-25', o) };
    expect(packStatus([elsewhere, other], date, plan).every((p) => p.state === 'open')).toBe(true);
  });
  it('shows the first finished attempt when two devices finished the same puzzle', () => {
    const first = played(date, o, 0, { correct: 7 }, 'completed', 1000);
    const second = played(date, o, 0, { correct: 10 }, 'completed', 2000);
    expect(packStatus([second, first], date, plan)[0].item!.correct).toBe(7);
  });
  it('keeps the choices the day was started with', () => {
    const hard: PackOptions = { size: 3, band: 'hard', language: 'ar' };
    expect(packOptionsOf([], date)).toBeNull();
    expect(
      packOptionsOf([played(date, o, 1, {}, 'completed', 9000), played(date, hard, 0, {}, 'active', 5000)], date),
    ).toEqual(hard);
    expect(packOptionsOf([played(date, hard, 0, {}, 'abandoned')], date)).toBeNull();
  });
});

describe('the suggestion after a pack', () => {
  const date = '2026-12-29';
  const plan = packPlan(date, five);
  const status = (p: Partial<PuzzleItem>[]) =>
    packStatus(
      p.map((x, n) => played(date, five, n, x)),
      date,
      plan,
    );
  it('waits until the pack is finished', () => {
    expect(packAdvice(status([{}, {}]))).toBeNull();
    expect(packAdvice([])).toBeNull();
  });
  it('names the puzzle that went least well, one level lower', () => {
    const a = packAdvice(
      status([
        {},
        { completed: false, revealed: true, correct: 4 },
        { completed: false, revealed: true, correct: 1 },
        { hints: 9 },
        {},
      ]),
    );
    expect(a).toEqual({ kind: plan[2].kind, level: plan[2].level - 1, reason: 'unsolved' });
  });
  it('otherwise names the one with the most hints', () => {
    expect(packAdvice(status([{ hints: 1 }, {}, {}, { hints: 4 }, {}]))).toEqual({
      kind: plan[3].kind,
      level: plan[3].level - 1,
      reason: 'assisted',
    });
  });
  it('goes one level up when everything was solved without help', () => {
    expect(packAdvice(status([{}, {}, {}, {}, {}]))).toEqual({ kind: plan[1].kind, level: 4, reason: 'stepUp' });
  });
  it('stays within levels 1 to 5', () => {
    const o: PackOptions = { size: 5, band: 'easy', language: 'en' };
    const p = packPlan(date, o);
    const st = packStatus(
      [0, 1, 2, 3, 4].map((n) => played(date, o, n, n === 0 ? { hints: 3 } : {})),
      date,
      p,
    );
    // the text for the limit is chosen, because "one level lower" would not be true
    expect(packAdvice(st)).toEqual({ kind: p[0].kind, level: 1, reason: 'assisted', limit: true });
    const failed = packStatus(
      [0, 1, 2, 3, 4].map((n) => played(date, o, n, n === 0 ? { completed: false, revealed: true, correct: 0 } : {})),
      date,
      p,
    );
    expect(packAdvice(failed)).toEqual({ kind: p[0].kind, level: 1, reason: 'unsolved', limit: true });
    const h: PackOptions = { size: 5, band: 'hard', language: 'en' };
    const hard = packPlan(date, h);
    const top = packStatus(
      [0, 1, 2, 3, 4].map((n) => played(date, h, n)),
      date,
      hard,
    );
    const best = hard.find((x) => x.level === 5)!;
    expect(packAdvice(top)).toEqual({ kind: best.kind, level: 5, reason: 'stepUp', limit: true });
  });
  it('says "one level lower" or "higher" only where the level really changes', () => {
    for (const lang of ['en', 'ar'] as const)
      for (const reason of ['unsolved', 'assisted', 'stepUp'])
        for (const end of ['', '.limit']) {
          const text = translate(lang, `pack.advice.${reason}${end}`, { kind: 'X', n: 1 });
          expect(text).not.toContain('pack.advice');
          expect(/one level (lower|higher)|بمستوى واحد/.test(text), text).toBe(end === '');
        }
  });
});

describe('a pack in the statistics', () => {
  it('counts each puzzle once, like any other puzzle', () => {
    const list = [0, 1, 2].map((n) => played('2026-12-29', five, n));
    const m = computeMetrics([...list, list[0]], ALL_FILTERS);
    expect(m.puzzles.kakuro.played).toBe(1);
    expect(Object.values(m.puzzles).reduce((n, p) => n + p.played, 0)).toBe(3);
    expect(progress(list, Date.UTC(2026, 11, 29, 12)).activeToday).toBe(true);
  });
});
