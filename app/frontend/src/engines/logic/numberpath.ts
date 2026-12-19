// Algevia 3.1 Release L (D-74): number paths — original puzzles in the style of the consecutive-number path family.
// Fill an n×n grid with 1..n² so that consecutive numbers are neighbours: with `diag` (kind "numberpath") the eight
// surrounding cells count as neighbours, without it (kind "consecutive") only the four orthogonal ones. Some numbers
// are given (always 1 and n²). Generation: a random Hamiltonian path (randomised backtracking with the
// fewest-onward-moves rule), then givens are removed in random order while the solver still finds exactly one
// solution; easier levels put some removed givens back. Levels: L1 4×4, L2 5×5, L3 5×5 (fewer givens), L4 6×6,
// L5 7×7 (a minimal puzzle: no given can be removed).
import { Rng } from '../../core/rng.ts';
import type { Difficulty } from '../../core/types.ts';
import { identity, type LogicBase } from './common.ts';

export const NUMBERPATH_VERSION = 'numberpath@1.0.0';
export const CONSECUTIVE_VERSION = 'consecutive@1.0.0';
const SIZE: Record<Difficulty, number> = { 1: 4, 2: 5, 3: 5, 4: 6, 5: 7 };
const KEEP: Record<Difficulty, number> = { 1: 0.4, 2: 0.3, 3: 0.1, 4: 0.12, 5: 0 };
/** solver steps allowed per uniqueness test while removing givens (keeps generation fast on a phone) */
const NODE_BUDGET = 20_000;

export interface PathPuzzle extends LogicBase {
  kind: 'numberpath' | 'consecutive';
  n: number;
  /** 0 = empty, row-major */
  givens: number[];
  solution: number[];
}

export function neighbours(n: number, i: number, diag: boolean): number[] {
  const r = Math.floor(i / n);
  const c = i % n;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++)
    for (let dc = -1; dc <= 1; dc++) {
      if ((!dr && !dc) || (!diag && dr && dc)) continue;
      const rr = r + dr;
      const cc = c + dc;
      if (rr >= 0 && rr < n && cc >= 0 && cc < n) out.push(rr * n + cc);
    }
  return out;
}

/** Independent check: a permutation of 1..n², every given kept, consecutive numbers in neighbouring cells. */
export function checkPath(p: Pick<PathPuzzle, 'n' | 'givens' | 'kind'>, values: readonly number[]): boolean {
  const N = p.n * p.n;
  if (values.length !== N) return false;
  const at = new Array<number>(N + 1).fill(-1);
  for (let i = 0; i < N; i++) {
    const v = values[i];
    if (!Number.isInteger(v) || v < 1 || v > N || at[v] !== -1) return false;
    at[v] = i;
    if (p.givens[i] && p.givens[i] !== v) return false;
  }
  const diag = p.kind === 'numberpath';
  for (let v = 1; v < N; v++) {
    const a = at[v];
    const b = at[v + 1];
    const dr = Math.abs(Math.floor(a / p.n) - Math.floor(b / p.n));
    const dc = Math.abs((a % p.n) - (b % p.n));
    if (diag ? Math.max(dr, dc) !== 1 : dr + dc !== 1) return false;
  }
  return true;
}

/** Counts solutions up to `limit`: the path is extended from 1 upwards; a given number must be reached exactly at
 * its cell, and the next given must stay within reach (grid distance ≤ the difference of the numbers). */
export function solvePath(
  n: number,
  givens: readonly number[],
  diag: boolean,
  limit = 2,
  budget = Infinity,
): { count: number; solution: number[] | null; exhausted: boolean } {
  const N = n * n;
  const pos = new Array<number>(N + 1).fill(-1);
  givens.forEach((v, i) => {
    if (v) pos[v] = i;
  });
  const nextGiven = new Array<number>(N + 2).fill(N + 1);
  for (let v = N; v >= 1; v--) nextGiven[v] = pos[v] >= 0 ? v : nextGiven[v + 1];
  const dist = (a: number, b: number) => {
    const dr = Math.abs(Math.floor(a / n) - Math.floor(b / n));
    const dc = Math.abs((a % n) - (b % n));
    return diag ? Math.max(dr, dc) : dr + dc;
  };
  const nb = Array.from({ length: N }, (_, i) => neighbours(n, i, diag));
  const grid = givens.slice();
  let count = 0;
  let first: number[] | null = null;
  let nodes = 0;
  let exhausted = false;
  const rec = (v: number, at: number) => {
    if (count >= limit || exhausted) return;
    if (++nodes > budget) {
      exhausted = true;
      return;
    }
    if (v === N) {
      count++;
      if (!first) first = grid.slice();
      return;
    }
    const target = pos[v + 1];
    const g = nextGiven[v + 1];
    for (const j of target >= 0 ? [target] : nb[at]) {
      if (target >= 0 ? !nb[at].includes(j) : grid[j] !== 0) continue;
      if (target < 0 && g <= N && dist(j, pos[g]) > g - (v + 1)) continue;
      if (target < 0) grid[j] = v + 1;
      rec(v + 1, j);
      if (target < 0) grid[j] = 0;
      if (count >= limit || exhausted) return;
    }
  };
  if (pos[1] >= 0) rec(1, pos[1]);
  else
    for (let s = 0; s < N && count < limit; s++) {
      if (grid[s] !== 0) continue;
      grid[s] = 1;
      rec(1, s);
      grid[s] = 0;
    }
  return { count, solution: first, exhausted };
}

/** A random Hamiltonian path through the grid (randomised backtracking, fewest onward moves first). */
function randomPath(n: number, diag: boolean, rng: Rng): number[] | null {
  const N = n * n;
  const nb = Array.from({ length: N }, (_, i) => neighbours(n, i, diag));
  const used = new Array<boolean>(N).fill(false);
  const path: number[] = [];
  let budget = 0;
  const free = (i: number) => nb[i].filter((j) => !used[j]).length;
  const rec = (i: number): boolean => {
    if (--budget < 0) return false;
    used[i] = true;
    path.push(i);
    if (path.length === N) return true;
    const next = rng.shuffle(nb[i].filter((j) => !used[j])).sort((a, b) => free(a) - free(b));
    for (const j of next) if (rec(j)) return true;
    used[i] = false;
    path.pop();
    return false;
  };
  // on an odd grid an orthogonal path must start on a cell of the majority colour ((row + column) even)
  const starts = Array.from({ length: N }, (_, k) => k).filter(
    (k) => diag || n % 2 === 0 || (Math.floor(k / n) + (k % n)) % 2 === 0,
  );
  // a search that runs out of steps starts again from another cell; a seed that succeeds at the first attempt draws
  // exactly what it drew before retries existed
  for (let attempt = 0; attempt < 20; attempt++) {
    budget = 200_000;
    used.fill(false);
    path.length = 0;
    if (rec(rng.pick(starts))) return path;
  }
  return null;
}

export function generatePath(kind: 'numberpath' | 'consecutive', level: Difficulty, seed: string): PathPuzzle | null {
  const rng = new Rng(`${kind}|${level}|${seed}`);
  const n = SIZE[level];
  const N = n * n;
  const diag = kind === 'numberpath';
  const path = randomPath(n, diag, rng);
  if (!path) return null;
  const solution = new Array<number>(N).fill(0);
  path.forEach((cell, k) => (solution[cell] = k + 1));
  const givens = solution.slice();
  const removed: number[] = [];
  for (const i of rng.shuffle(Array.from({ length: N }, (_, k) => k))) {
    if (solution[i] === 1 || solution[i] === N) continue; // the ends stay given
    givens[i] = 0;
    // a given is removed only when the solver finishes and finds exactly one solution
    const r = solvePath(n, givens, diag, 2, NODE_BUDGET);
    if (!r.exhausted && r.count === 1) removed.push(i);
    else givens[i] = solution[i];
  }
  for (const i of removed.slice(0, Math.round(removed.length * KEEP[level]))) givens[i] = solution[i];
  const body = `${kind}|${n}|${givens.join(',')}`;
  return {
    kind,
    level,
    seed,
    generatorVersion: diag ? NUMBERPATH_VERSION : CONSECUTIVE_VERSION,
    ...identity(diag ? 'NPT' : 'CNS', level, body),
    n,
    givens,
    solution,
  };
}
