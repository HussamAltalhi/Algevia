// Release F (D-68): logic puzzles. Every generated puzzle must (1) satisfy the independent rule checker with its
// stored solution, (2) have exactly one solution by the engine's solver, and — for the small sizes — (3) exactly one
// solution by brute-force enumeration that shares no code with the engines' solvers.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { Difficulty } from '../../src/core/types.ts';
import { cageHolds, checkCages, solveCages, type CagesPuzzle } from '../../src/engines/logic/cages.ts';
import { checkCryptarithm, solveCryptarithm, type CryptarithmPuzzle } from '../../src/engines/logic/cryptarithm.ts';
import { checkFutoshiki, solveFutoshiki, type FutoshikiPuzzle } from '../../src/engines/logic/futoshiki.ts';
import { checkKakuro, runsOf, solveKakuro, type KakuroPuzzle } from '../../src/engines/logic/kakuro.ts';
import { checkMagic, solveMagic, type MagicPuzzle } from '../../src/engines/logic/magic.ts';
import { checkNonogram, clueOf, lineSolve, solveLine, type NonogramPuzzle } from '../../src/engines/logic/nonogram.ts';
import {
  cellsToFill,
  generateLogic,
  LOGIC_KINDS,
  type LogicPuzzle,
  type PrintableLogic,
} from '../../src/engines/logic/index.ts';
import { make } from './support/logic-context.ts';

const LEVELS: Difficulty[] = [1, 2, 3, 4, 5];
const SEEDS = ['a', 'b', 'c', 'd'];

function gen<T extends LogicPuzzle>(kind: T['kind'], level: Difficulty, seed: string): T {
  const p = generateLogic(kind, level, seed);
  expect(p, `${kind} L${level} ${seed}`).not.toBeNull();
  return p as T;
}

/** All Latin squares of order n (576 for n = 4), by plain enumeration. */
function latinSquares(n: number): number[][] {
  const out: number[][] = [];
  const g = new Array<number>(n * n).fill(0);
  const rec = (i: number) => {
    if (i === n * n) return void out.push(g.slice());
    const r = Math.floor(i / n);
    const c = i % n;
    for (let v = 1; v <= n; v++) {
      let ok = true;
      for (let k = 0; k < c && ok; k++) if (g[r * n + k] === v) ok = false;
      for (let k = 0; k < r && ok; k++) if (g[k * n + c] === v) ok = false;
      if (!ok) continue;
      g[i] = v;
      rec(i + 1);
    }
  };
  rec(0);
  return out;
}

/** Calls `visit` with every ordering of `xs` (Heap's algorithm, in place: no arrays kept). */
function eachPermutation(xs: number[], visit: (p: readonly number[]) => void): number {
  const a = xs.slice();
  const c = new Array<number>(a.length).fill(0);
  let n = 1;
  visit(a);
  for (let i = 0; i < a.length;) {
    if (c[i] < i) {
      const j = i % 2 === 0 ? 0 : c[i];
      [a[j], a[i]] = [a[i], a[j]];
      visit(a);
      n++;
      c[i]++;
      i = 0;
    } else c[i++] = 0;
  }
  return n;
}

describe('logic puzzles: determinism, rules and uniqueness (Release F, D-68)', () => {
  it('the same kind, level and seed give the same puzzle; ids carry the kind and level', () => {
    for (const kind of LOGIC_KINDS)
      for (const level of LEVELS) {
        const a = make(kind, level, 'same');
        const b = make(kind, level, 'same');
        expect(a.fingerprint).toBe(b.fingerprint);
        expect(a.id).toMatch(new RegExp(`^[A-Z]{3}-L${level}-[0-9A-F]{8}$`));
        expect(cellsToFill(a)).toBeGreaterThan(0);
      }
  });

  it('different seeds give different puzzles', () => {
    for (const kind of LOGIC_KINDS) {
      const prints = new Set(['s1', 's2', 's3', 's4', 's5', 's6'].map((s) => make(kind, 3, s).fingerprint));
      expect(prints.size, kind).toBeGreaterThanOrEqual(5);
    }
  });

  it('Futoshiki: stored solution passes the rules, the solver finds exactly it', () => {
    for (const level of LEVELS)
      for (const seed of SEEDS) {
        const p = gen<FutoshikiPuzzle>('futoshiki', level, seed);
        expect(checkFutoshiki(p, p.solution)).toBe(true);
        const r = solveFutoshiki(p.n, p.givens, p.rel);
        expect(r.count).toBe(1);
        expect(r.solution).toEqual(p.solution);
        for (const [a, b] of p.rel) expect(Math.abs(a - b) === 1 || Math.abs(a - b) === p.n).toBe(true);
      }
  });

  it('Futoshiki 4×4: brute force over all 576 Latin squares finds exactly one solution', () => {
    const all = latinSquares(4);
    expect(all.length).toBe(576);
    for (const seed of SEEDS) {
      const p = gen<FutoshikiPuzzle>('futoshiki', 1, seed);
      expect(all.filter((g) => checkFutoshiki(p, g)).length).toBe(1);
    }
  });

  it('arithmetic cages: cages tile the grid, connected, operations valid; unique by the solver', () => {
    for (const level of LEVELS)
      for (const seed of SEEDS) {
        const p = gen<CagesPuzzle>('cages', level, seed);
        const cells = p.cages.flatMap((c) => c.cells).sort((a, b) => a - b);
        expect(cells).toEqual(Array.from({ length: p.n * p.n }, (_, i) => i));
        for (const c of p.cages) {
          if (c.op === '-' || c.op === '÷') expect(c.cells.length).toBe(2);
          if (c.op === '=') expect(c.cells.length).toBe(1);
          if (level === 1) expect(['+', '-', '=']).toContain(c.op);
          // connected: grow from the first cell through orthogonal neighbours inside the cage
          const seen = new Set([c.cells[0]]);
          for (let grew = true; grew;) {
            grew = false;
            for (const x of c.cells)
              if (
                !seen.has(x) &&
                [...seen].some(
                  (y) =>
                    Math.abs(x - y) === p.n || (Math.abs(x - y) === 1 && Math.floor(x / p.n) === Math.floor(y / p.n)),
                )
              ) {
                seen.add(x);
                grew = true;
              }
          }
          expect(seen.size).toBe(c.cells.length);
        }
        expect(checkCages(p, p.solution)).toBe(true);
        const r = solveCages(p.n, p.cages);
        expect(r.count).toBe(1);
        expect(r.solution).toEqual(p.solution);
      }
  });

  it('arithmetic cages 4×4: brute force over all Latin squares finds exactly one solution', () => {
    const all = latinSquares(4);
    for (const level of [1, 2] as const)
      for (const seed of SEEDS) {
        const p = gen<CagesPuzzle>('cages', level, seed);
        expect(all.filter((g) => checkCages(p, g)).length).toBe(1);
      }
  });

  it('cage arithmetic: each operation by its definition', () => {
    expect(cageHolds('+', 9, [2, 3, 4])).toBe(true);
    expect(cageHolds('×', 24, [2, 3, 4])).toBe(true);
    expect(cageHolds('-', 2, [1, 3])).toBe(true);
    expect(cageHolds('-', 2, [3, 1])).toBe(true);
    expect(cageHolds('÷', 3, [2, 6])).toBe(true);
    expect(cageHolds('÷', 3, [6, 2])).toBe(true);
    expect(cageHolds('÷', 2, [3, 5])).toBe(false);
    expect(cageHolds('-', 1, [1, 2, 3])).toBe(false);
    expect(cageHolds('=', 4, [4])).toBe(true);
  });

  it('magic squares: every line sums to the constant; unique by the solver', () => {
    for (const level of LEVELS)
      for (const seed of SEEDS) {
        const p = gen<MagicPuzzle>('magic', level, seed);
        expect(p.magic * p.n).toBe(p.values.reduce((a, b) => a + b, 0));
        expect(checkMagic(p, p.solution)).toBe(true);
        const r = solveMagic(p.n, p.values, p.magic, p.givens);
        expect(r.count).toBe(1);
        expect(r.solution).toEqual(p.solution);
      }
  });

  it('magic squares 3×3: brute force over all 9! arrangements finds exactly one completion', () => {
    for (const seed of ['a', 'b']) {
      const p = gen<MagicPuzzle>('magic', 2, seed);
      let found = 0;
      const total = eachPermutation(p.values, (g) => {
        if (checkMagic(p, g)) found++;
      });
      expect(total).toBe(362880);
      expect(found).toBe(1);
    }
  });

  it('cryptarithms: distinct digits, no leading zero, true equation; unique by the solver', () => {
    for (const level of LEVELS)
      for (const seed of SEEDS) {
        const p = gen<CryptarithmPuzzle>('cryptarithm', level, seed);
        expect(new Set(p.solution).size).toBe(p.solution.length);
        expect(checkCryptarithm(p, p.solution)).toBe(true);
        const r = solveCryptarithm(p);
        expect(r.count).toBe(1);
        expect(r.solutions[0]).toEqual(p.solution);
        expect(new Set(p.pool).size).toBe(p.pool.length);
        expect(p.givens.filter((g) => g >= 0).length).toBeLessThan(p.solution.length);
      }
  });

  it('cryptarithms: brute force over every assignment of distinct digits finds exactly one', () => {
    for (const level of [1, 2] as const)
      for (const seed of ['a', 'b']) {
        const p = gen<CryptarithmPuzzle>('cryptarithm', level, seed);
        const k = p.solution.length;
        let count = 0;
        const d = new Array<number>(k);
        const used = new Array<boolean>(10).fill(false);
        const rec = (i: number) => {
          if (i === k) {
            if (checkCryptarithm(p, d)) count++;
            return;
          }
          for (let v = 0; v <= 9; v++) {
            if (used[v]) continue;
            used[v] = true;
            d[i] = v;
            rec(i + 1);
            used[v] = false;
          }
        };
        rec(0);
        expect(count).toBe(1);
      }
  });

  it('Kakuro: runs of at least two cells, sums and digits valid; unique by the solver', () => {
    for (const level of LEVELS)
      for (const seed of SEEDS) {
        const p = gen<KakuroPuzzle>('kakuro', level, seed);
        const { across, down } = runsOf(p.size, p.block);
        for (const r of [...across, ...down]) {
          expect(r.cells.length).toBeGreaterThanOrEqual(2);
          expect(r.cells.length).toBeLessThanOrEqual(9);
        }
        // every white cell is in exactly one horizontal and one vertical run
        for (let i = 0; i < p.size * p.size; i++)
          if (!p.block[i]) {
            expect(across.filter((r) => r.cells.includes(i)).length).toBe(1);
            expect(down.filter((r) => r.cells.includes(i)).length).toBe(1);
          }
        expect(checkKakuro(p, p.solution)).toBe(true);
        const r = solveKakuro(p);
        expect(r.complete).toBe(true);
        expect(r.count).toBe(1);
        expect(r.solutions[0]).toEqual(p.solution);
      }
  });

  it('Kakuro small grids: an independent backtracking count (run sums and repeats only) finds exactly one solution', () => {
    for (const seed of SEEDS) {
      const p = gen<KakuroPuzzle>('kakuro', 1, seed);
      const whites = p.block.flatMap((b, i) => (b ? [] : [i]));
      const g = p.givens.slice();
      let count = 0;
      const rec = (k: number) => {
        if (count > 1) return;
        if (k === whites.length) {
          if (checkKakuro(p, g)) count++;
          return;
        }
        const i = whites[k];
        const r = Math.floor(i / p.size);
        const c = i % p.size;
        const S = p.size;
        // row-major order: every cell to the left and above in the same runs already has a digit
        const fits = (v: number) => {
          let sum = v;
          let x = c - 1;
          for (; !p.block[r * S + x]; x--) {
            if (g[r * S + x] === v) return false;
            sum += g[r * S + x];
          }
          const across = p.across[r * S + x];
          const lastAcross = c + 1 === S || p.block[i + 1];
          if (sum > across || (lastAcross && sum !== across)) return false;
          sum = v;
          let y = r - 1;
          for (; !p.block[y * S + c]; y--) {
            if (g[y * S + c] === v) return false;
            sum += g[y * S + c];
          }
          const down = p.down[y * S + c];
          const lastDown = r + 1 === S || p.block[i + S];
          return sum <= down && (!lastDown || sum === down);
        };
        for (const v of p.givens[i] ? [p.givens[i]] : [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
          if (!fits(v)) continue;
          g[i] = v;
          rec(k + 1);
          g[i] = p.givens[i];
        }
      };
      rec(0);
      expect(count).toBe(1);
    }
  });

  it('Kakuro: a search budget reports an unproven count instead of running on', () => {
    const p = gen<KakuroPuzzle>('kakuro', 3, 'a');
    const r = solveKakuro({ ...p, givens: p.givens.map(() => 0) }, 2, 3);
    expect(r.complete).toBe(false);
  });

  it('nonograms: line logic alone determines the stored picture (so it is unique); clues match', () => {
    for (const level of LEVELS)
      for (const seed of SEEDS) {
        const p = gen<NonogramPuzzle>('nonogram', level, seed);
        expect(checkNonogram(p, p.solution)).toBe(true);
        expect(lineSolve(p.n, p.rowClues, p.colClues)).toEqual(p.solution);
      }
  });

  it('nonograms 5×5: brute force over every row arrangement finds exactly one picture', () => {
    for (const seed of SEEDS) {
      const p = gen<NonogramPuzzle>('nonogram', 1, seed);
      const rowsFor = (clue: number[]) =>
        Array.from({ length: 32 }, (_, m) => Array.from({ length: 5 }, (_, x) => (m >> x) & 1)).filter(
          (line) => JSON.stringify(clueOf(line)) === JSON.stringify(clue),
        );
      const options = p.rowClues.map(rowsFor);
      let count = 0;
      const rec = (r: number, acc: number[]) => {
        if (r === 5) {
          if (checkNonogram(p, acc)) count++;
          return;
        }
        for (const line of options[r]) rec(r + 1, [...acc, ...line]);
      };
      rec(0, []);
      expect(count).toBe(1);
    }
  });

  it('nonogram line logic equals brute-force enumeration of every line', () => {
    fc.assert(
      fc.property(
        fc
          .integer({ min: 1, max: 10 })
          .chain((n) =>
            fc.tuple(
              fc.array(fc.integer({ min: 0, max: 1 }), { minLength: n, maxLength: n }),
              fc.array(fc.integer({ min: -1, max: 1 }), { minLength: n, maxLength: n }),
            ),
          ),
        ([truth, known]) => {
          const n = truth.length;
          const runs = clueOf(truth);
          // known cells: random cells, sometimes contradicting the picture
          const cells = known.map((k, i) => (k < 0 ? -1 : k === 1 ? truth[i] : 1 - truth[i]));
          const fits: number[][] = [];
          for (let m = 0; m < 1 << n; m++) {
            const line = Array.from({ length: n }, (_, x) => (m >> x) & 1);
            if (
              JSON.stringify(clueOf(line)) === JSON.stringify(runs) &&
              line.every((v, i) => cells[i] < 0 || cells[i] === v)
            )
              fits.push(line);
          }
          const res = solveLine(cells, runs);
          if (fits.length === 0) return res === null;
          if (!res) return false;
          return res.every((v, i) => {
            const all1 = fits.every((f) => f[i] === 1);
            const all0 = fits.every((f) => f[i] === 0);
            return v === (all1 ? 1 : all0 ? 0 : -1);
          });
        },
      ),
      { numRuns: 400 },
    );
  });

  it('every checker rejects a solution with one value changed', () => {
    // the group A puzzles (the Release L checkers have their own tests in logic-l.test.ts)
    const GROUP_A = ['kakuro', 'nonogram', 'cages', 'futoshiki', 'magic', 'cryptarithm'] as const;
    for (const kind of GROUP_A) {
      const p = generateLogic(kind, 2, 'mut') as Extract<PrintableLogic, { kind: (typeof GROUP_A)[number] }>;
      const sol = p.solution.slice();
      const i = sol.findIndex((v, k) => v > 0 && (p.kind !== 'kakuro' || !p.block[k]));
      if (p.kind === 'nonogram') sol[i] = 1 - sol[i];
      else if (p.kind === 'cryptarithm') {
        // swap two letters' digits
        const j = (i + 1) % sol.length;
        [sol[i], sol[j]] = [sol[j], sol[i]];
      } else {
        const max = p.kind === 'magic' ? Math.max(...p.values) : p.kind === 'kakuro' ? 9 : p.n;
        sol[i] = sol[i] === max ? sol[i] - 1 : sol[i] + 1;
      }
      const ok =
        p.kind === 'kakuro'
          ? checkKakuro(p, sol)
          : p.kind === 'nonogram'
            ? checkNonogram(p, sol)
            : p.kind === 'cages'
              ? checkCages(p, sol)
              : p.kind === 'futoshiki'
                ? checkFutoshiki(p, sol)
                : p.kind === 'magic'
                  ? checkMagic(p, sol)
                  : checkCryptarithm(p, sol);
      expect(ok, kind).toBe(false);
    }
  });
});
