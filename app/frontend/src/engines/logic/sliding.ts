// Algevia 3.1 Release L (D-74): sliding tiles — slide numbered tiles into the empty space until they read 1, 2, 3, …
// in order with the space last. Generation: a random walk from the solved board (so the puzzle is always solvable),
// never undoing the previous move; the stored solution is the walk reversed with back-and-forth pairs removed, and the
// checker replays it. On 3×3 boards the optimal number of moves comes from a breadth-first search over all 181,440
// reachable boards; on 4×4 boards the hint uses a bounded IDA* search (Manhattan distance + linear conflicts) and falls
// back to the stored solution. Levels: L1 3×3 (8 moves), L2 3×3 (16), L3 3×3 (40, mixed), L4 4×4 (24), L5 4×4 (40).
import { Rng } from '../../core/rng.ts';
import type { Difficulty } from '../../core/types.ts';
import { identity, type LogicBase } from './common.ts';

export const SLIDING_VERSION = 'sliding@1.0.0';
const SIZE: Record<Difficulty, number> = { 1: 3, 2: 3, 3: 3, 4: 4, 5: 4 };
const WALK: Record<Difficulty, number> = { 1: 8, 2: 16, 3: 40, 4: 24, 5: 40 };
const MIN_OPT: Record<Difficulty, number> = { 1: 6, 2: 12, 3: 18, 4: 14, 5: 22 };

export interface SlidingPuzzle extends LogicBase {
  kind: 'sliding';
  n: number;
  /** tiles row-major, 0 = the empty space */
  start: number[];
  /** a verified solution: the tile to slide at each step */
  solution: number[];
  /** the fewest moves (3×3: exact by search; 4×4: the length of the stored solution, an upper bound) */
  optimal: number;
  optimalExact: boolean;
}

export const goalOf = (n: number) => Array.from({ length: n * n }, (_, i) => (i + 1) % (n * n));
export const isGoal = (b: readonly number[]) => b.every((v, i) => v === (i + 1) % b.length);

/** Slides `tile` into the space when they are neighbours; returns null otherwise. */
export function slide(b: readonly number[], n: number, tile: number): number[] | null {
  const t = b.indexOf(tile);
  const z = b.indexOf(0);
  if (tile === 0 || t < 0) return null;
  const adjacent = Math.abs(Math.floor(t / n) - Math.floor(z / n)) + Math.abs((t % n) - (z % n)) === 1;
  if (!adjacent) return null;
  const next = b.slice();
  next[z] = tile;
  next[t] = 0;
  return next;
}

/** Tiles that can slide now (the neighbours of the space). */
export function movable(b: readonly number[], n: number): number[] {
  const z = b.indexOf(0);
  const r = Math.floor(z / n);
  const c = z % n;
  const out: number[] = [];
  for (const [dr, dc] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ]) {
    const rr = r + dr;
    const cc = c + dc;
    if (rr >= 0 && rr < n && cc >= 0 && cc < n) out.push(b[rr * n + cc]);
  }
  return out;
}

/** Independent check: replaying the moves from the start reaches the solved board, every move legal. */
export function checkSliding(p: Pick<SlidingPuzzle, 'n' | 'start'>, moves: readonly number[]): boolean {
  let b: number[] | null = p.start.slice();
  for (const m of moves) {
    b = slide(b, p.n, m);
    if (!b) return false;
  }
  return isGoal(b);
}

// ---- 3×3: exact distances by breadth-first search from the goal (computed once, 181,440 boards)
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
function rank9(b: readonly number[]): number {
  let r = 0;
  for (let i = 0; i < 9; i++) {
    let smaller = 0;
    for (let j = i + 1; j < 9; j++) if (b[j] < b[i]) smaller++;
    r += smaller * FACT[8 - i];
  }
  return r;
}
let DIST3: Uint8Array | null = null;
export function distance3(b: readonly number[]): number {
  if (!DIST3) {
    const d = new Uint8Array(362880).fill(255);
    const goal = goalOf(3);
    d[rank9(goal)] = 0;
    let frontier: number[][] = [goal];
    for (let depth = 0; frontier.length; depth++) {
      const next: number[][] = [];
      for (const s of frontier)
        for (const t of movable(s, 3)) {
          const u = slide(s, 3, t)!;
          const k = rank9(u);
          if (d[k] === 255) {
            d[k] = depth + 1;
            next.push(u);
          }
        }
      frontier = next;
    }
    DIST3 = d;
  }
  return DIST3[rank9(b)];
}

// ---- 4×4: bounded IDA* (Manhattan distance + linear conflicts)
function heuristic(b: readonly number[], n: number): number {
  let h = 0;
  for (let i = 0; i < b.length; i++) {
    const v = b[i];
    if (!v) continue;
    const g = v - 1;
    h += Math.abs(Math.floor(i / n) - Math.floor(g / n)) + Math.abs((i % n) - (g % n));
  }
  for (let r = 0; r < n; r++)
    for (let a = 0; a < n; a++)
      for (let c = a + 1; c < n; c++) {
        const x = b[r * n + a];
        const y = b[r * n + c];
        if (x && y && Math.floor((x - 1) / n) === r && Math.floor((y - 1) / n) === r && x > y) h += 2;
      }
  for (let col = 0; col < n; col++)
    for (let a = 0; a < n; a++)
      for (let c = a + 1; c < n; c++) {
        const x = b[a * n + col];
        const y = b[c * n + col];
        if (x && y && (x - 1) % n === col && (y - 1) % n === col && x > y) h += 2;
      }
  return h;
}
/** An optimal next move for board b (null when the search budget runs out). */
export function bestMove(b: readonly number[], n: number, budget = 200_000): number | null {
  if (isGoal(b)) return null;
  if (n === 3) {
    const d = distance3(b);
    return movable(b, 3).find((t) => distance3(slide(b, 3, t)!) === d - 1) ?? null;
  }
  let nodes = 0;
  const path: number[] = [];
  const search = (s: number[], g: number, bound: number, last: number): number => {
    const f = g + heuristic(s, n);
    if (f > bound) return f;
    if (isGoal(s)) return -1;
    if (++nodes > budget) return Infinity;
    let min = Infinity;
    for (const t of movable(s, n)) {
      if (t === last) continue;
      path.push(t);
      const r = search(slide(s, n, t)!, g + 1, bound, t);
      if (r === -1) return -1;
      path.pop();
      if (r < min) min = r;
    }
    return min;
  };
  for (let bound = heuristic(b, n); bound < 80;) {
    const r = search(b.slice(), 0, bound, -1);
    if (r === -1) return path[0];
    if (r === Infinity) return null;
    bound = r;
  }
  return null;
}

export function generateSliding(level: Difficulty, seed: string): SlidingPuzzle | null {
  const rng = new Rng(`sliding|${level}|${seed}`);
  const n = SIZE[level];
  for (let attempt = 0; attempt < 20; attempt++) {
    let b = goalOf(n);
    const walk: number[] = [];
    for (let k = 0; k < WALK[level]; k++) {
      const options = movable(b, n).filter((t) => t !== walk[walk.length - 1]);
      const t = rng.pick(options);
      walk.push(t);
      b = slide(b, n, t)!;
    }
    if (isGoal(b)) continue;
    // the walk reversed solves the board; cancel immediate back-and-forth pairs
    const solution: number[] = [];
    for (const t of walk.slice().reverse()) {
      if (solution[solution.length - 1] === t) solution.pop();
      else solution.push(t);
    }
    const optimalExact = n === 3;
    const optimal = optimalExact ? distance3(b) : solution.length;
    if (optimal < MIN_OPT[level]) continue;
    const start = b;
    if (!checkSliding({ n, start }, solution)) return null;
    return {
      kind: 'sliding',
      level,
      seed,
      generatorVersion: SLIDING_VERSION,
      ...identity('SLD', level, `${n}|${start.join(',')}`),
      n,
      start,
      solution,
      optimal,
      optimalExact,
    };
  }
  return null;
}
