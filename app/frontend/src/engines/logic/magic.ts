// Magic squares (Release F, D-68): place each listed number once so that every row, every column and both main
// diagonals have the same sum (the magic constant, shown). Generation: a random magic square found by a randomised
// search, then givens are removed in random order while the completion stays unique; lower levels keep extra
// givens. Levels: L1 3×3 (1–9) with extra givens, L2 3×3 minimal, L3 4×4 (1–16) with extra givens, L4 4×4 with
// fewer, L5 4×4 minimal with the numbers of an arithmetic sequence a, a + d, … instead of 1–16.
import { Rng } from '../../core/rng.ts';
import type { Difficulty } from '../../core/types.ts';
import { identity, type LogicBase } from './common.ts';

export const MAGIC_VERSION = 'magic@1.0.0';
const SIZE: Record<Difficulty, number> = { 1: 3, 2: 3, 3: 4, 4: 4, 5: 4 };
const KEEP: Record<Difficulty, number> = { 1: 2, 2: 0, 3: 3, 4: 1, 5: 0 };

export interface MagicPuzzle extends LogicBase {
  kind: 'magic';
  n: number;
  /** the numbers to place, ascending, each once */
  values: number[];
  magic: number;
  /** 0 = empty (no listed number is 0), row-major */
  givens: number[];
  solution: number[];
}

/** The rows, the columns and the two main diagonals, in this order. */
export function magicLines(n: number): number[][] {
  const out: number[][] = [];
  for (let r = 0; r < n; r++) out.push(Array.from({ length: n }, (_, c) => r * n + c));
  for (let c = 0; c < n; c++) out.push(Array.from({ length: n }, (_, r) => r * n + c));
  out.push(Array.from({ length: n }, (_, i) => i * n + i));
  out.push(Array.from({ length: n }, (_, i) => i * n + (n - 1 - i)));
  return out;
}

/**
 * Counts completions up to `limit`: a line with one empty cell forces that cell; otherwise the empty cell in the
 * fullest line is tried with each unused number that keeps every line's partial sum reachable.
 */
export function solveMagic(
  n: number,
  values: readonly number[],
  magic: number,
  givens: readonly number[],
  limit = 2,
  order?: (xs: number[]) => number[],
): { count: number; solution: number[] | null } {
  const L = magicLines(n);
  const of = Array.from({ length: n * n }, () => [] as number[]);
  L.forEach((ln, k) => ln.forEach((i) => of[i].push(k)));
  const grid = givens.slice();
  const used = new Set(givens.filter(Boolean));
  const sorted = values.slice().sort((a, b) => a - b);
  let count = 0;
  let first: number[] | null = null;
  const lineOk = (k: number): boolean => {
    let s = 0;
    let empty = 0;
    for (const i of L[k]) {
      if (grid[i]) s += grid[i];
      else empty++;
    }
    if (empty === 0) return s === magic;
    // the smallest and largest sums the empty cells could still reach
    const free = sorted.filter((v) => !used.has(v));
    let lo = 0;
    let hi = 0;
    for (let j = 0; j < empty; j++) {
      lo += free[j];
      hi += free[free.length - 1 - j];
    }
    return s + lo <= magic && s + hi >= magic;
  };
  const rec = () => {
    if (count >= limit) return;
    // forced cells
    const forced: number[] = [];
    let ok = true;
    for (let progress = true; progress && ok;) {
      progress = false;
      for (let k = 0; k < L.length && ok; k++) {
        let s = 0;
        let hole = -1;
        let empty = 0;
        for (const i of L[k]) {
          if (grid[i]) s += grid[i];
          else {
            empty++;
            hole = i;
          }
        }
        if (empty !== 1) continue;
        const v = magic - s;
        if (used.has(v) || !sorted.includes(v)) ok = false;
        else {
          grid[hole] = v;
          used.add(v);
          forced.push(hole);
          progress = true;
          if (!of[hole].every(lineOk)) ok = false;
        }
      }
    }
    if (ok) {
      let cell = -1;
      let bestEmpty = Infinity;
      for (const ln of L) {
        const e = ln.filter((i) => !grid[i]);
        if (e.length > 0 && e.length < bestEmpty) {
          bestEmpty = e.length;
          cell = e[0];
        }
      }
      if (cell < 0) {
        if (L.every((_, k) => lineOk(k))) {
          count++;
          if (!first) first = grid.slice();
        }
      } else {
        let cands = sorted.filter((v) => !used.has(v));
        if (order) cands = order(cands);
        for (const v of cands) {
          grid[cell] = v;
          used.add(v);
          if (of[cell].every(lineOk)) rec();
          used.delete(v);
          grid[cell] = 0;
          if (count >= limit) break;
        }
      }
    }
    for (const i of forced) {
      used.delete(grid[i]);
      grid[i] = 0;
    }
  };
  if (givens.every((v, i) => !v || of[i].every(lineOk))) rec();
  return { count, solution: first };
}

/** Independent check: the grid uses each listed number once, keeps the givens and every line sums to the constant. */
export function checkMagic(
  p: Pick<MagicPuzzle, 'n' | 'values' | 'magic' | 'givens'>,
  values: readonly number[],
): boolean {
  if (values.length !== p.n * p.n) return false;
  const a = values.slice().sort((x, y) => x - y);
  const b = p.values.slice().sort((x, y) => x - y);
  if (a.some((v, i) => v !== b[i])) return false;
  if (p.givens.some((g, i) => g !== 0 && values[i] !== g)) return false;
  return magicLines(p.n).every((ln) => ln.reduce((s, i) => s + values[i], 0) === p.magic);
}

export function generateMagic(level: Difficulty, seed: string): MagicPuzzle {
  const rng = new Rng(`magic|${level}|${seed}`);
  const n = SIZE[level];
  const a = level === 5 ? rng.int(2, 9) : 1;
  const d = level === 5 ? rng.int(2, 5) : 1;
  const values = Array.from({ length: n * n }, (_, k) => a + d * k);
  const magic = values.reduce((x, y) => x + y, 0) / n;
  const solution = solveMagic(n, values, magic, new Array(n * n).fill(0), 1, (xs) => rng.shuffle(xs)).solution!;
  const givens = solution.slice();
  const order = rng.shuffle(Array.from({ length: n * n }, (_, i) => i));
  const removed: number[] = [];
  for (const i of order) {
    const v = givens[i];
    givens[i] = 0;
    if (solveMagic(n, values, magic, givens).count === 1) removed.push(i);
    else givens[i] = v;
  }
  for (const i of removed.slice(0, KEEP[level])) givens[i] = solution[i];
  const body = `${n}|${values.join(',')}|${givens.join(',')}`;
  return {
    kind: 'magic',
    level,
    seed,
    generatorVersion: MAGIC_VERSION,
    ...identity('MAG', level, body),
    n,
    values,
    magic,
    givens,
    solution,
  };
}
