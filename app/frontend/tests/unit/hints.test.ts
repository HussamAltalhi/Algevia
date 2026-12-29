// Release Y (F10, D-88): the staged hints of the cell puzzles. Every step an argument produces must agree with the
// solution, on boards reached in random order; the argument itself must not read the solution.
import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../../src/core/types.ts';
import { Rng } from '../../src/core/rng.ts';
import { checkCustom } from '../../src/engines/custom.ts';
import { calc, numberCells, type ArithCrossPuzzle } from '../../src/engines/logic/arithcross.ts';
import { arithHint, arithSteps } from '../../src/engines/logic/arithcross-hint.ts';
import type { CryptarithmPuzzle } from '../../src/engines/logic/cryptarithm.ts';
import { nextHint, steps, type HintPuzzle } from '../../src/engines/logic/hints.ts';
import type { LogicKind } from '../../src/engines/logic/index.ts';
import { translate } from '../../src/i18n/strings.ts';
import '../../src/i18n/puzzles.strings.ts';
import { modelOf } from '../../src/ui/logic/model.ts';
import { make } from './support/logic-context.ts';

const LEVELS: Difficulty[] = [1, 2, 3, 4, 5];
const KINDS = [
  'kakuro',
  'nonogram',
  'cages',
  'futoshiki',
  'magic',
  'cryptarithm',
  'numberpath',
  'consecutive',
  'mines',
  'logicgrid',
  'pattern',
] as const satisfies readonly LogicKind[];
/** The entries as the player sees them: solution, value of an open cell, cells to fill, cells at the start. */
function board(p: HintPuzzle) {
  const blank = p.kind === 'cryptarithm' ? -1 : p.kind === 'pattern' ? Number.MIN_SAFE_INTEGER : 0;
  const sol =
    p.kind === 'nonogram' || p.kind === 'mines' ? p.solution.map((v) => (v === 1 ? 1 : 2)) : p.solution.slice();
  const start = 'givens' in p ? p.givens.slice() : sol.map(() => blank);
  const editable = (i: number) =>
    p.kind === 'kakuro' ? !p.block[i] && !p.givens[i] : p.kind === 'mines' ? p.clues[i] < 0 : start[i] === blank;
  return { blank, sol, start, editable };
}
const rulesOf = (b: ReturnType<typeof board>) => ({
  editable: b.editable,
  entered: (v: number) => v !== b.blank,
  right: (i: number, v: number) => v === b.sol[i],
  expected: (i: number) => b.sol[i],
});

describe('staged hints (F10)', () => {
  it.each(KINDS)('%s: every step agrees with the solution, on every board on the way', (kind) => {
    let told = 0;
    let all = 0;
    for (const level of LEVELS)
      for (let s = 0; s < 12; s++) {
        const p = make(kind, level, `hint${s}`) as HintPuzzle;
        const rng = new Rng(`order|${kind}|${level}|${s}`);
        const b = board(p);
        const vals = b.start.slice();
        for (;;) {
          const open = vals.flatMap((v, i) => (b.editable(i) && v === b.blank ? [i] : []));
          if (!open.length) break;
          const found = steps(p, vals);
          for (const x of found) {
            expect(open, `${p.id}: ${x.why.k}`).toContain(x.target);
            expect(x.value, `${p.id}: ${x.why.k} in cell ${x.target}`).toBe(b.sol[x.target]);
            expect(x.cells.length).toBeGreaterThan(0);
          }
          all++;
          if (found.length) told++;
          const i = found.length ? rng.pick(found).target : rng.pick(open);
          vals[i] = b.sol[i];
        }
      }
    // how often a reason exists: at least four boards in five for every kind
    expect(told / all, kind).toBeGreaterThan(0.8);
  });

  it('mines, two clues together: the reason says what is true of the two counts', () => {
    // counted here from the board: the second clue needs more mines than the first, or exactly as many
    const seen: Record<string, number> = { 'hint.minesTwo': 0, 'hint.minesSame': 0 };
    for (const level of LEVELS)
      for (let s = 0; s < 12; s++) {
        const p = make('mines', level, `two${s}`) as Extract<HintPuzzle, { kind: 'mines' }>;
        const { n } = p;
        const b = board(p);
        const vals = b.start.slice();
        const rng = new Rng(`two|${level}|${s}`);
        const around = (i: number, value: number) =>
          vals.flatMap((v, j) => {
            const far = Math.max(Math.abs(Math.floor(i / n) - Math.floor(j / n)), Math.abs((i % n) - (j % n)));
            return far === 1 && p.clues[j] < 0 && v === value ? [j] : [];
          });
        const need = (i: number) => p.clues[i] - around(i, 1).length;
        for (;;) {
          const open = vals.flatMap((v, i) => (b.editable(i) && v === b.blank ? [i] : []));
          if (!open.length) break;
          for (const x of steps(p, vals)) {
            if (!(x.why.k in seen)) continue;
            seen[x.why.k]++;
            const at = x.where.v as Record<string, number>;
            const first = (at.r - 1) * n + at.c - 1;
            const second = (at.r2 - 1) * n + at.c2 - 1;
            const alone = around(second, 0).filter((j) => !around(first, 0).includes(j)).length;
            expect(need(second) - need(first), p.id).toBe(alone);
            expect(x.why, p.id).toEqual(alone ? { k: 'hint.minesTwo', v: { n: alone } } : { k: 'hint.minesSame' });
          }
          const i = rng.pick(open);
          vals[i] = b.sol[i];
        }
      }
    for (const [k, count] of Object.entries(seen)) expect(count, k).toBeGreaterThan(20);
  });
  it('an argument never reads the solution', () => {
    for (const kind of KINDS.filter((k) => k !== 'pattern')) {
      const p = make(kind, 3, 'blind') as HintPuzzle;
      const b = board(p);
      const blind = { ...p, solution: p.solution.map(() => NaN) } as HintPuzzle;
      expect(steps(blind, b.start), kind).toEqual(steps(p, b.start));
    }
  });

  it('a wrong entry comes first; the chosen cell is preferred; a finished board has no hint', () => {
    const p = make('futoshiki', 2, 'order') as HintPuzzle & { kind: 'futoshiki' };
    const b = board(p);
    const open = b.start.flatMap((v, i) => (v ? [] : [i]));
    const wrong = b.start.slice();
    wrong[open[3]] = (b.sol[open[3]] % p.n) + 1;
    expect(nextHint(p, wrong, open[0], rulesOf(b))).toMatchObject({
      target: open[3],
      value: b.sol[open[3]],
      where: { k: 'hint.wrong' },
      why: null,
    });
    const targets = steps(p, b.start).map((x) => x.target);
    const last = targets.at(-1)!;
    expect(nextHint(p, b.start, last, rulesOf(b))!.target).toBe(last);
    expect(nextHint(p, b.sol, 0, rulesOf(b))).toBeNull();
  });

  it.each(KINDS)('%s: a game played with hints alone, by the rules of the page, ends solved', (kind) => {
    // "no short argument" is said only when the arguments really have nothing left to decide
    for (const level of LEVELS)
      for (let s = 0; s < 4; s++) {
        const p = make(kind, level, `alone${s}`) as HintPuzzle;
        const m = modelOf(p);
        const vals = m.initial.slice();
        for (let k = 0; !m.solved(vals); k++) {
          expect(k, p.id).toBeLessThanOrEqual(vals.length);
          const h = nextHint(p, vals, 0, m)!;
          expect(h, p.id).not.toBeNull();
          expect(vals[h.target], p.id).toBe(m.blank);
          expect(m.right(h.target, h.value), p.id).toBe(true);
          if (h.where.k === 'hint.noStep') {
            const more = steps(p, vals).filter((x) => m.editable(x.target) && !m.entered(vals[x.target]));
            expect(more, p.id).toEqual([]);
          }
          vals[h.target] = h.value;
        }
      }
  });

  /** All ways to fill the columns `from` … `last` (from the right, with the carry `into`) that agree with the entries:
   *  the carries into `last` before it is filled, and the digits of its letters that go with them. */
  function fillings(
    p: Pick<CryptarithmPuzzle, 'op' | 'terms'>,
    vals: readonly number[],
    last: number,
    from = 0,
    into = 0,
  ) {
    const [adds, total] =
      p.op === '+' ? [p.terms.slice(0, -1), p.terms.at(-1)!] : [[p.terms[1], p.terms[2]], p.terms[0]];
    const at = (x: number[], c: number) => x[x.length - 1 - c];
    const lead = new Set(p.terms.filter((x) => x.length > 1).map((x) => x[0]));
    const now = vals.slice();
    const carries = new Set<number>();
    const seen = new Map<number, Set<number>>();
    const width = Math.max(...p.terms.map((x) => x.length));
    const rec = (c: number, q: number, k: number): void => {
      const col = [...new Set([...adds, total].map((x) => at(x, c)).filter((x) => x !== undefined))];
      if (c === last && k === 0) carries.add(q);
      const id = col.slice(k).find((x) => now[x] < 0);
      if (id !== undefined) {
        for (let d = lead.has(id) ? 1 : 0; d <= 9; d++)
          if (!now.includes(d)) {
            now[id] = d;
            rec(c, q, k + 1);
            now[id] = -1;
          }
        return;
      }
      const s = adds.reduce((a, x) => a + (now[at(x, c)] ?? 0), q);
      if (s % 10 !== (now[at(total, c)] ?? 0)) return;
      if (c < last) return rec(c + 1, Math.floor(s / 10), 0);
      if (c === width - 1 && s > 9) return;
      for (const x of col) seen.set(x, (seen.get(x) ?? new Set()).add(now[x]));
    };
    rec(from, into, 0);
    return { carries, seen };
  }
  it('cryptarithms: "the carry is known" is said only when it is known', () => {
    let told = 0;
    for (const level of LEVELS)
      for (let s = 0; s < 14; s++) {
        const p = make('cryptarithm', level, `carry${s}`) as CryptarithmPuzzle;
        const rng = new Rng(`carry|${level}|${s}`);
        const vals = p.givens.slice();
        for (;;) {
          const open = vals.flatMap((v, i) => (v < 0 ? [i] : []));
          if (!open.length) break;
          for (const x of steps(p, vals)) {
            expect(['hint.column', 'hint.columnMore']).toContain(x.why.k);
            if (x.why.k !== 'hint.column') continue;
            told++;
            const c = Number(x.where.v!.n) - 1;
            const carries = [...fillings(p, vals, c).carries];
            expect(carries, `${p.id}, column ${c + 1}`).toHaveLength(1);
            // and with this carry the column by itself leaves one digit
            expect([...fillings(p, vals, c, c, carries[0]).seen.get(x.target)!], p.id).toEqual([x.value]);
          }
          const i = rng.pick(open);
          vals[i] = p.solution[i];
        }
      }
    expect(told).toBeGreaterThan(100);
  });

  it('own puzzles: a number of one letter may be 0, and every hint is right', () => {
    const r = checkCustom({ kind: 'cryptarithm', op: '+', words: ['A', 'B', 'CB', 'DD'], known: 'C=7' });
    expect(r.verdict).toBe('unique');
    const p = r.puzzle as CryptarithmPuzzle;
    expect(p.solution[p.letters!.indexOf('A')]).toBe(0);
    const m = modelOf(p);
    const vals = m.initial.slice();
    while (!m.solved(vals)) {
      for (const x of steps(p, vals)) expect(x.value, x.why.k).toBe(p.solution[x.target]);
      const h = nextHint(p, vals, 0, m)!;
      vals[h.target] = h.value;
      expect(h.value).toBe(p.solution[h.target]);
    }
  });

  it('every sentence exists in both languages with all its values', () => {
    for (const kind of KINDS)
      for (const level of LEVELS) {
        const p = make(kind, level, 'say') as HintPuzzle;
        for (const x of steps(p, board(p).start))
          for (const say of [x.where, x.why])
            for (const lang of ['ar', 'en'] as const) {
              const text = translate(lang, say.k, say.v);
              expect(text, say.k).not.toBe(say.k);
              expect(text, say.k).not.toMatch(/\{\w+\}/);
            }
      }
  });
});

describe('arithmetic crossword hints (F10)', () => {
  /** What an equation allows in `cell`, counted here in a plain way: every pair of free numbers in the open places. */
  function allowed(p: ArithCrossPuzzle, vals: readonly number[], eq: number, cell: number): number[] {
    const cells = numberCells(p.eqs[eq], p.cols);
    const free = p.bank.slice();
    vals.forEach((v, i) => {
      if (v && !p.givens[i]) free.splice(free.indexOf(v), 1);
    });
    const found = new Set<number>();
    const rec = (k: number, now: number[], rest: number[]): void => {
      if (k === 3) {
        if (calc(now[0], p.eqs[eq].op, now[1]) === now[2]) found.add(now[cells.indexOf(cell)]);
        return;
      }
      if (vals[cells[k]]) return rec(k + 1, [...now, vals[cells[k]]], rest);
      rest.forEach((v, j) => {
        if (rest.indexOf(v) === j)
          rec(
            k + 1,
            [...now, v],
            rest.filter((_, x) => x !== j),
          );
      });
    };
    rec(0, [], free);
    return [...found];
  }
  it('every step is right and its reason is true, on every board on the way', () => {
    const told: Record<string, number> = {};
    let boards = 0;
    for (const level of LEVELS)
      for (let s = 0; s < 14; s++) {
        const p = make('arithcross', level, `hint${s}`) as ArithCrossPuzzle;
        const rng = new Rng(`arc|${level}|${s}`);
        const vals = p.givens.slice();
        const open = () => p.solution.flatMap((v, i) => (v && !vals[i] ? [i] : []));
        while (open().length) {
          boards++;
          const found = arithSteps(p, vals);
          for (const x of found) {
            told[x.why] = (told[x.why] ?? 0) + 1;
            expect(open(), p.id).toContain(x.cell);
            expect(x.value, `${p.id}: ${x.why}`).toBe(p.solution[x.cell]);
            const missing = numberCells(p.eqs[x.eqs[0]], p.cols).filter((i) => !vals[i]).length;
            if (x.why === 'last') expect(missing, p.id).toBe(1);
            if (x.why === 'one') expect(missing, p.id).toBeGreaterThan(1);
            const sets = x.eqs.map((k) => allowed(p, vals, k, x.cell));
            if (x.why === 'last' || x.why === 'one') expect(sets, p.id).toEqual([[x.value]]);
            if (x.why === 'both')
              expect(
                sets[0].filter((v) => sets[1].includes(v)),
                p.id,
              ).toEqual([x.value]);
          }
          const h = arithHint(p, vals, -1)!;
          if (h.why === 'none') told.none = (told.none ?? 0) + 1;
          // on the way by the hint itself or by any other cell
          const i = rng.int(0, 1) ? h.cell : rng.pick(open());
          vals[i] = p.solution[i];
        }
        expect(arithHint(p, vals, -1)).toBeNull();
      }
    for (const why of ['last', 'one', 'both', 'more']) expect(told[why], why).toBeGreaterThan(5);
    // a number without a reason is the exception
    expect((told.none ?? 0) / boards).toBeLessThan(0.03);
  });
  it('a wrong entry is named first, and nothing else is claimed while it stands', () => {
    for (const level of LEVELS)
      for (let s = 0; s < 14; s++) {
        const p = make('arithcross', level, `ah${s}`) as ArithCrossPuzzle;
        const rng = new Rng(`bad|${level}|${s}`);
        const cells = p.solution.flatMap((v, i) => (v && !p.givens[i] ? [i] : []));
        const at = rng.pick(cells);
        const other = p.bank.filter((v) => v !== p.solution[at]);
        const vals = p.givens.slice();
        for (const i of cells) if (i !== at && rng.int(0, 1)) vals[i] = p.solution[i];
        vals[at] = rng.pick(other);
        const h = arithHint(p, vals, cells[0])!;
        expect(h, p.id).toMatchObject({ cell: at, value: p.solution[at], why: 'wrong' });
        expect(h.eqs.every((k) => numberCells(p.eqs[k], p.cols).includes(at))).toBe(true);
      }
  });
  it('an argument never reads the solution', () => {
    for (const level of LEVELS) {
      const p = make('arithcross', level, 'blind') as ArithCrossPuzzle;
      expect(arithSteps({ ...p, solution: [] } as ArithCrossPuzzle, p.givens)).toEqual(arithSteps(p, p.givens));
    }
  });
});
