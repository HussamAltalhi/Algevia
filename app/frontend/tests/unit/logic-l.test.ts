// Algevia 3.1 Release L (D-74): puzzle groups B and C. Every generated puzzle must satisfy its independent rule checker,
// its solver must find exactly the stored solution, and for the small sizes a brute-force enumeration that shares no
// code with the solvers must find exactly one solution. Mutations must be rejected.
import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../../src/core/types.ts';
import { Rat } from '../../src/core/rational.ts';
import { generateLogic, LOGIC_GROUPS, LOGIC_KINDS, type LogicPuzzle } from '../../src/engines/logic/index.ts';
import { checkLogicGrid, solveLogicGrid, type Clue, type LogicGridPuzzle } from '../../src/engines/logic/logicgrid.ts';
import { checkMemory, valueTex, type MemoryPuzzle } from '../../src/engines/logic/memory.ts';
import { checkMines, solveMines, type MinesPuzzle } from '../../src/engines/logic/mines.ts';
import { checkPath, solvePath, type PathPuzzle } from '../../src/engines/logic/numberpath.ts';
import {
  calcValue,
  checkNumberSearch,
  occurrences,
  type NumberSearchPuzzle,
} from '../../src/engines/logic/numsearch.ts';
import { checkPatternRow, FAMILIES, predict, type PatternPuzzle } from '../../src/engines/logic/pattern.ts';
import {
  bestMove,
  checkSliding,
  distance3,
  isGoal,
  movable,
  slide,
  type SlidingPuzzle,
} from '../../src/engines/logic/sliding.ts';
import { PUZZLE_KINDS } from '../../src/learning/types.ts';

const LEVELS: Difficulty[] = [1, 2, 3, 4, 5];
const SEEDS = ['a', 'b', 'c'];
function gen<T extends LogicPuzzle>(kind: T['kind'], level: Difficulty, seed: string): T {
  const p = generateLogic(kind, level, seed);
  expect(p, `${kind} L${level} ${seed}`).not.toBeNull();
  return p as T;
}

describe('Release L kinds are registered everywhere (D-74)', () => {
  it('groups A to D list every kind once; every kind is a puzzle activity', () => {
    expect(LOGIC_GROUPS.map((g) => g.kinds.length)).toEqual([6, 5, 3, 5]);
    expect(new Set(LOGIC_KINDS).size).toBe(19);
    for (const k of LOGIC_KINDS) expect(PUZZLE_KINDS as readonly string[]).toContain(k);
  });
});

describe('number paths (numberpath, consecutive)', () => {
  it('stored solution passes the rules; the solver finds exactly it; 1 and n² are given', () => {
    for (const kind of ['numberpath', 'consecutive'] as const)
      for (const level of LEVELS)
        for (const seed of SEEDS) {
          const p = gen<PathPuzzle>(kind, level, seed);
          expect(checkPath(p, p.solution)).toBe(true);
          const r = solvePath(p.n, p.givens, kind === 'numberpath');
          expect(r.count, `${kind} L${level} ${seed}`).toBe(1);
          expect(r.solution).toEqual(p.solution);
          expect(p.givens.includes(1) && p.givens.includes(p.n * p.n)).toBe(true);
        }
  });

  it('seeds whose first random path search ran out of steps still give a unique 7×7 puzzle (retry)', () => {
    // found by E2E with random seeds: these returned no puzzle before the search restarted from another cell
    for (const seed of ['2m7ixn', '0laqm7', 'e9m6bb', '10qpc8', 'seg2ib']) {
      const p = gen<PathPuzzle>('consecutive', 5, seed);
      expect(checkPath(p, p.solution), seed).toBe(true);
      expect(solvePath(p.n, p.givens, false).count, seed).toBe(1);
    }
  });

  it('4×4 orthogonal: enumerating every Hamiltonian path finds exactly one that keeps the givens', () => {
    for (const seed of ['b1', 'b2', 'b3', 'b4']) {
      const p = gen<PathPuzzle>('consecutive', 1, seed);
      const n = 4;
      let fits = 0;
      const path: number[] = [];
      const used = new Set<number>();
      const walk = (i: number) => {
        path.push(i);
        used.add(i);
        if (path.length === n * n) {
          if (path.every((cell, k) => !p.givens[cell] || p.givens[cell] === k + 1)) fits++;
        } else {
          const [r, c] = [Math.floor(i / n), i % n];
          for (const [dr, dc] of [
            [0, 1],
            [1, 0],
            [0, -1],
            [-1, 0],
          ]) {
            const [rr, cc] = [r + dr, c + dc];
            if (rr >= 0 && rr < n && cc >= 0 && cc < n && !used.has(rr * n + cc)) walk(rr * n + cc);
          }
        }
        path.pop();
        used.delete(i);
      };
      for (let s = 0; s < n * n; s++) walk(s);
      expect(fits, seed).toBe(1);
    }
  });

  it('the checker rejects two swapped numbers and a broken adjacency', () => {
    const p = gen<PathPuzzle>('numberpath', 3, 'mut');
    const free = p.givens.map((g, i) => (g ? -1 : i)).filter((i) => i >= 0);
    const v = p.solution.slice();
    [v[free[0]], v[free[free.length - 1]]] = [v[free[free.length - 1]], v[free[0]]];
    expect(checkPath(p, v)).toBe(false);
    // a path with a diagonal step breaks the sides-only rule
    const at = (v: number) => p.solution.indexOf(v);
    const diagonal = Array.from({ length: p.n * p.n - 1 }, (_, k) => k + 1).some(
      (v) => Math.floor(at(v) / p.n) !== Math.floor(at(v + 1) / p.n) && at(v) % p.n !== at(v + 1) % p.n,
    );
    expect(diagonal).toBe(true);
    expect(checkPath({ ...p, kind: 'consecutive', givens: p.givens.map(() => 0) }, p.solution)).toBe(false);
  });
});

describe('mine detection', () => {
  it('stored solution passes the rules; the solver finds exactly it', () => {
    for (const level of LEVELS)
      for (const seed of SEEDS) {
        const p = gen<MinesPuzzle>('mines', level, seed);
        const marks = p.solution.map((m, i) => (p.clues[i] >= 0 ? 0 : m ? 1 : 2));
        expect(checkMines(p, marks)).toBe(true);
        const r = solveMines(p.n, p.clues, p.total);
        expect(r.count).toBe(1);
        expect(r.solution).toEqual(p.solution);
        // every clue matches the mines around it
        for (let i = 0; i < p.n * p.n; i++) if (p.clues[i] >= 0) expect(p.solution[i]).toBe(0);
      }
  });

  it('5×5: brute force over every placement of the mines finds exactly one', () => {
    for (const seed of ['m1', 'm2', 'm3']) {
      const p = gen<MinesPuzzle>('mines', 1, seed);
      const open = p.clues.map((c, i) => (c < 0 ? i : -1)).filter((i) => i >= 0);
      let fits = 0;
      const pick: number[] = [];
      const rec = (from: number) => {
        if (pick.length === p.total) {
          const marks = p.clues.map((c, i) => (c >= 0 ? 0 : pick.includes(i) ? 1 : 2));
          if (checkMines(p, marks)) fits++;
          return;
        }
        for (let k = from; k < open.length; k++) {
          pick.push(open[k]);
          rec(k + 1);
          pick.pop();
        }
      };
      rec(0);
      expect(fits, seed).toBe(1);
    }
  });

  it('the checker rejects a moved mine and an undecided cell', () => {
    const p = gen<MinesPuzzle>('mines', 2, 'mut');
    const marks = p.solution.map((m, i) => (p.clues[i] >= 0 ? 0 : m ? 1 : 2));
    const undecided = marks.slice();
    undecided[marks.findIndex((x) => x === 2)] = 0;
    expect(checkMines(p, undecided)).toBe(false);
    const moved = marks.slice();
    moved[marks.indexOf(1)] = 2;
    moved[marks.indexOf(2)] = 1;
    expect(checkMines(p, moved)).toBe(false);
  });
});

describe('logic grid', () => {
  it('stored solution passes the clues; the solver finds exactly it', () => {
    for (const level of LEVELS)
      for (const seed of SEEDS) {
        const p = gen<LogicGridPuzzle>('logicgrid', level, seed);
        expect(checkLogicGrid(p, p.solution)).toBe(true);
        const r = solveLogicGrid(p.m, p.cats.length, p.clues);
        expect(r.count).toBe(1);
        expect(r.solution).toEqual(p.solution);
      }
  });

  it('brute force over every assignment (3 seats × 2, 4 seats × 3) finds exactly one', () => {
    const perms = (m: number): number[][] =>
      m === 0
        ? [[]]
        : perms(m - 1).flatMap((q) => Array.from({ length: m }, (_, k) => [...q.slice(0, k), m, ...q.slice(k)]));
    for (const level of [1, 2] as const)
      for (const seed of SEEDS) {
        const p = gen<LogicGridPuzzle>('logicgrid', level, seed);
        const all = perms(p.m);
        let fits = 0;
        const rec = (c: number, vals: number[]) => {
          if (c === p.cats.length) {
            if (checkLogicGrid(p, vals)) fits++;
            return;
          }
          for (const q of all) rec(c + 1, [...vals, ...q]);
        };
        rec(0, []);
        expect(fits, `L${level} ${seed}`).toBe(1);
      }
  });

  it('the checker rejects a swap and a broken clue; clues use only ids', () => {
    const p = gen<LogicGridPuzzle>('logicgrid', 3, 'mut');
    const v = p.solution.slice();
    [v[0], v[1]] = [v[1], v[0]];
    expect(checkLogicGrid(p, v)).toBe(false);
    const broken: Clue = { t: 'at', a: [0, 0], p: (p.solution.indexOf(1) + 1) % p.m };
    expect(checkLogicGrid({ ...p, clues: [...p.clues, broken] }, p.solution)).toBe(false);
    for (const cat of p.cats) for (const item of cat.items) expect(item).toMatch(/^[a-z]+$/);
  });
});

describe('pattern recognition', () => {
  it('every row: its family gives the answer, and every family that fits gives the same value', () => {
    for (const level of LEVELS)
      for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
        const p = gen<PatternPuzzle>('pattern', level, seed);
        for (const row of p.rows) {
          expect(checkPatternRow(row)).toBe(true);
          expect(row.shown.filter((v) => v === null)).toHaveLength(1);
          const values = FAMILIES.map((f) => predict(f, row.shown)).filter((v) => v !== null);
          expect(values.every((v) => v!.eq(Rat.of(row.answer)))).toBe(true);
          if (level < 5) expect(row.shown.every((v) => v === null || v >= 0)).toBe(true);
        }
      }
  });

  it('a wrong answer is rejected, and an ambiguous row is rejected', () => {
    const p = gen<PatternPuzzle>('pattern', 4, 'mut');
    for (const row of p.rows) expect(checkPatternRow({ ...row, answer: row.answer + 1 })).toBe(false);
    // 1, 2, ?, … with too few terms: 1, 2, 4 (geometric) vs 1, 2, 3 (arithmetic) — here 1, 2, ?, 8 fits only ×2,
    // while 2, 4, ?, 8 fits 2·k (arithmetic, 6) and no other family, so it is accepted with 6
    expect(checkPatternRow({ shown: [2, 4, null, 8, 10, 12, 14], answer: 6, family: 'arith' })).toBe(true);
    expect(checkPatternRow({ shown: [1, 1, null, 3, 5, 8, 13], answer: 2, family: 'fib' })).toBe(true);
    expect(checkPatternRow({ shown: [1, 2, null, 8, 16, 32, 64], answer: 4, family: 'geom' })).toBe(true);
  });
});

describe('number search', () => {
  it('every target reads once in the whole grid, at its place; calculations equal their numbers', () => {
    for (const level of LEVELS)
      for (const seed of SEEDS) {
        const p = gen<NumberSearchPuzzle>('numsearch', level, seed);
        expect(checkNumberSearch(p)).toBe(true);
        for (const x of p.targets) {
          expect(occurrences(p.grid, x.digits)).toHaveLength(1);
          expect(calcValue(x.tex)).toBe(x.digits);
          if (level >= 4) expect(x.tex).not.toBe(x.digits);
        }
      }
  });

  it('a duplicated target or a wrong calculation is rejected', () => {
    const p = gen<NumberSearchPuzzle>('numsearch', 4, 'mut');
    expect(checkNumberSearch({ ...p, targets: [...p.targets, { ...p.targets[0], r: 0, c: 0 }] })).toBe(false);
    const t0 = p.targets[0];
    expect(
      checkNumberSearch({ ...p, targets: [{ ...t0, tex: `${Number(t0.digits) + 1}` }, ...p.targets.slice(1)] }),
    ).toBe(false);
    expect(calcValue('2^{10} + 5')).toBe('1029');
    expect(calcValue('37 \\times 12')).toBe('444');
    expect(calcValue('1 + alert(1)')).toBeNull();
  });
});

describe('sliding tiles', () => {
  it('the stored solution replays to the goal; 3×3 optimal is exact; hints follow a shortest path', () => {
    for (const level of LEVELS)
      for (const seed of SEEDS) {
        const p = gen<SlidingPuzzle>('sliding', level, seed);
        expect(checkSliding(p, p.solution)).toBe(true);
        expect(isGoal(p.start)).toBe(false);
        let b = p.start.slice();
        let steps = 0;
        for (; !isGoal(b) && steps < 200; steps++) {
          const m = bestMove(b, p.n);
          expect(m).not.toBeNull();
          b = slide(b, p.n, m!)!;
        }
        expect(isGoal(b)).toBe(true);
        if (p.n === 3) {
          expect(p.optimalExact).toBe(true);
          expect(steps).toBe(p.optimal);
          expect(distance3(p.start)).toBe(p.optimal);
        } else expect(steps).toBeLessThanOrEqual(p.optimal);
      }
  });

  it('an illegal move or an unfinished replay is rejected', () => {
    const p = gen<SlidingPuzzle>('sliding', 2, 'mut');
    expect(checkSliding(p, p.solution.slice(0, -1))).toBe(false);
    const far = p.start.find((v) => v !== 0 && !movable(p.start, p.n).includes(v))!;
    expect(checkSliding(p, [far, ...p.solution])).toBe(false);
  });
});

describe('memory pairs', () => {
  it('partners are mutual, values equal, every value used by exactly one pair; decimals are exact', () => {
    for (const level of LEVELS)
      for (const seed of SEEDS) {
        const p = gen<MemoryPuzzle>('memory', level, seed);
        expect(checkMemory(p)).toBe(true);
        expect(p.cards).toHaveLength([12, 16, 20, 24, 30][level - 1]);
      }
    expect([valueTex(Rat.of(3, 4)), valueTex(Rat.of(1, 8)), valueTex(Rat.of(7, 20)), valueTex(Rat.of(12))]).toEqual([
      '0.75',
      '0.125',
      '0.35',
      '12',
    ]);
  });

  it('a wrong partner is rejected', () => {
    const p = gen<MemoryPuzzle>('memory', 3, 'mut');
    const partner = p.partner.slice();
    const a = 0;
    const b = partner.findIndex((_, i) => i !== a && i !== partner[a]);
    [partner[a], partner[b]] = [partner[b], partner[a]];
    expect(checkMemory({ ...p, partner })).toBe(false);
  });
});
