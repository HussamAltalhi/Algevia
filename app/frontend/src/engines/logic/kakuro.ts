// Kakuro-style sum puzzles (Release F, D-68): fill every white cell with a digit 1–9 so that each horizontal and
// vertical run of white cells adds up to the clue at its start and repeats no digit. Generation: a random pattern of
// black cells (every white cell lies in a horizontal and a vertical run of at least two cells, all white cells
// connected), a random digit fill without repeats per run, and the run sums as clues. The solver counts solutions
// up to two using the digit sets that can make each sum; when a fill is not unique another fill is tried, and the
// best fill is made unique by pre-filling a digit where two solutions differ (shown as a given). Levels set the
// grid: L1 4×4 white area, L2 5×5, L3 6×6, L4 7×7, L5 8×8.
import { Rng } from '../../core/rng.ts';
import type { Difficulty } from '../../core/types.ts';
import { identity, lowBit, popcount, type LogicBase } from './common.ts';

export const KAKURO_VERSION = 'kakuro@1.0.0';
const AREA: Record<Difficulty, number> = { 1: 4, 2: 5, 3: 6, 4: 7, 5: 8 };
const BLACK: Record<Difficulty, number> = { 1: 0.18, 2: 0.2, 3: 0.22, 4: 0.24, 5: 0.25 };

export interface KakuroPuzzle extends LogicBase {
  kind: 'kakuro';
  /** grid side including the clue row and column */
  size: number;
  block: boolean[];
  /** sum of the run to the right of a black cell (0 = none) */
  across: number[];
  /** sum of the run below a black cell (0 = none) */
  down: number[];
  /** pre-filled digits (0 = none) */
  givens: number[];
  /** digits of the white cells (0 on black cells) */
  solution: number[];
}

export interface Run {
  clue: number;
  cells: number[];
}

/** The horizontal and vertical runs of white cells, each with the black cell that holds its clue. */
export function runsOf(size: number, block: readonly boolean[]): { across: Run[]; down: Run[] } {
  const across: Run[] = [];
  const down: Run[] = [];
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++) {
      const i = r * size + c;
      if (!block[i]) continue;
      const h: number[] = [];
      for (let k = c + 1; k < size && !block[r * size + k]; k++) h.push(r * size + k);
      if (h.length) across.push({ clue: i, cells: h });
      const v: number[] = [];
      for (let k = r + 1; k < size && !block[k * size + c]; k++) v.push(k * size + c);
      if (v.length) down.push({ clue: i, cells: v });
    }
  return { across, down };
}

/** Independent check: every white cell holds 1–9, the givens are kept, and every run sums to its clue without repeats. */
export function checkKakuro(
  p: Pick<KakuroPuzzle, 'size' | 'block' | 'across' | 'down' | 'givens'>,
  values: readonly number[],
): boolean {
  const { across, down } = runsOf(p.size, p.block);
  for (let i = 0; i < p.size * p.size; i++) {
    if (p.block[i]) continue;
    const v = values[i];
    if (!Number.isInteger(v) || v < 1 || v > 9) return false;
    if (p.givens[i] && v !== p.givens[i]) return false;
  }
  const ok = (runs: Run[], clues: readonly number[]) =>
    runs.every((run) => {
      const ds = run.cells.map((i) => values[i]);
      return new Set(ds).size === ds.length && ds.reduce((a, b) => a + b, 0) === clues[run.clue];
    });
  return ok(across, p.across) && ok(down, p.down);
}

// digit subsets (bit d = digit d, 1..9) grouped by size and sum
const COMBOS: number[][][] = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => [] as number[]));
for (let m = 0; m < 512; m++) {
  let s = 0;
  for (let d = 1; d <= 9; d++) if (m & (1 << (d - 1))) s += d;
  COMBOS[popcount(m)][s].push(m << 1);
}

/**
 * Counts solutions up to `limit` (MRV over white cells; a cell's candidates are what both of its runs still allow).
 * `budget` caps the search nodes: when it runs out, `complete` is false and the count proves nothing.
 */
export function solveKakuro(
  p: Pick<KakuroPuzzle, 'size' | 'block' | 'across' | 'down' | 'givens'>,
  limit = 2,
  budget = Infinity,
): { count: number; solutions: number[][]; complete: boolean } {
  const N = p.size * p.size;
  const { across, down } = runsOf(p.size, p.block);
  const runs = [
    ...across.map((r) => ({ ...r, sum: p.across[r.clue] })),
    ...down.map((r) => ({ ...r, sum: p.down[r.clue] })),
  ];
  const runsOfCell = Array.from({ length: N }, () => [] as number[]);
  runs.forEach((r, k) => r.cells.forEach((i) => runsOfCell[i].push(k)));
  const grid = p.givens.slice();
  const solutions: number[][] = [];
  const allowed = (k: number): number => {
    const r = runs[k];
    let used = 0;
    let s = 0;
    let free = 0;
    for (const i of r.cells) {
      if (grid[i]) {
        if (used & (1 << grid[i])) return 0;
        used |= 1 << grid[i];
        s += grid[i];
      } else free++;
    }
    const rem = r.sum - s;
    if (free === 0) return rem === 0 ? -1 : 0;
    if (rem < 0 || rem > 45) return 0;
    let out = 0;
    for (const m of COMBOS[free][rem]) if (!(m & used)) out |= m;
    return out;
  };
  const whites = Array.from({ length: N }, (_, i) => i).filter((i) => !p.block[i]);
  let nodes = 0;
  const rec = () => {
    if (solutions.length >= limit || nodes > budget) return;
    nodes++;
    let best = -1;
    let bestMask = 0;
    for (const i of whites) {
      if (grid[i]) continue;
      let m = 0x3fe;
      for (const k of runsOfCell[i]) {
        const a = allowed(k);
        if (a === 0) return;
        m &= a;
      }
      if (m === 0) return;
      if (best < 0 || popcount(m) < popcount(bestMask)) {
        best = i;
        bestMask = m;
        if (popcount(m) === 1) break;
      }
    }
    if (best < 0) {
      for (let k = 0; k < runs.length; k++) if (allowed(k) !== -1) return;
      solutions.push(grid.slice());
      return;
    }
    for (let m = bestMask; m && solutions.length < limit; m &= m - 1) {
      grid[best] = lowBit(m);
      rec();
      grid[best] = 0;
    }
  };
  rec();
  return { count: solutions.length, solutions, complete: nodes <= budget || solutions.length >= limit };
}

function pattern(size: number, density: number, rng: Rng): boolean[] | null {
  const block = new Array<boolean>(size * size).fill(false);
  for (let i = 0; i < size; i++) {
    block[i] = true;
    block[i * size] = true;
  }
  for (let r = 1; r < size; r++) for (let c = 1; c < size; c++) if (rng.bool(density)) block[r * size + c] = true;
  // repair: a white cell in a run of length 1 (either direction) becomes black
  for (let changed = true; changed;) {
    changed = false;
    for (let r = 1; r < size; r++)
      for (let c = 1; c < size; c++) {
        const i = r * size + c;
        if (block[i]) continue;
        const h = (!block[i - 1] ? 1 : 0) + (c + 1 < size && !block[i + 1] ? 1 : 0);
        const v = (!block[i - size] ? 1 : 0) + (r + 1 < size && !block[i + size] ? 1 : 0);
        if (h === 0 || v === 0) {
          block[i] = true;
          changed = true;
        }
      }
  }
  const whites = block.flatMap((b, i) => (b ? [] : [i]));
  const area = (size - 1) * (size - 1);
  if (whites.length < area * 0.55) return null;
  // connected
  const seen = new Set([whites[0]]);
  const stack = [whites[0]];
  while (stack.length) {
    const i = stack.pop()!;
    const r = Math.floor(i / size);
    const c = i % size;
    for (const j of [c > 0 ? i - 1 : -1, c + 1 < size ? i + 1 : -1, i - size, i + size])
      if (j >= 0 && j < size * size && !block[j] && !seen.has(j)) {
        seen.add(j);
        stack.push(j);
      }
    void r;
  }
  return seen.size === whites.length ? block : null;
}

function fill(size: number, block: boolean[], rng: Rng): number[] | null {
  const { across, down } = runsOf(size, block);
  const runOf = new Map<number, number[][]>();
  for (const r of [...across, ...down]) for (const i of r.cells) runOf.set(i, [...(runOf.get(i) ?? []), r.cells]);
  const grid = new Array<number>(size * size).fill(0);
  const whites = block.flatMap((b, i) => (b ? [] : [i]));
  let steps = 0;
  const rec = (k: number): boolean => {
    if (k === whites.length) return true;
    if (++steps > 20000) return false;
    const i = whites[k];
    const digits = rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const d of digits) {
      if (runOf.get(i)!.some((cells) => cells.some((j) => grid[j] === d))) continue;
      grid[i] = d;
      if (rec(k + 1)) return true;
      grid[i] = 0;
    }
    return false;
  };
  return rec(0) ? grid : null;
}

/** Search nodes allowed per uniqueness check during generation (a count, so generation stays deterministic). */
const SOLVER_BUDGET = 20000;
/** Patterns and fills tried per puzzle (fixed counts, so a seed always gives the same puzzle). */
const SEARCH: Record<Difficulty, [number, number]> = { 1: [12, 8], 2: [10, 8], 3: [8, 6], 4: [6, 5], 5: [4, 4] };

export function generateKakuro(level: Difficulty, seed: string): KakuroPuzzle | null {
  const rng = new Rng(`kakuro|${level}|${seed}`);
  const size = AREA[level] + 1;
  const [patterns, fills] = SEARCH[level];
  let best: { block: boolean[]; solution: number[]; givens: number[]; across: number[]; down: number[] } | null = null;
  const givenCount = (g: number[]) => g.filter(Boolean).length;
  for (let tries = 0, found = 0; tries < 80 && found < patterns; tries++) {
    const block = pattern(size, BLACK[level], rng);
    if (!block) continue;
    found++;
    for (let f = 0; f < fills; f++) {
      const solution = fill(size, block, rng);
      if (!solution) continue;
      const { across: ar, down: dr } = runsOf(size, block);
      const across = new Array<number>(size * size).fill(0);
      const down = new Array<number>(size * size).fill(0);
      for (const r of ar) across[r.clue] = r.cells.reduce((s, i) => s + solution[i], 0);
      for (const r of dr) down[r.clue] = r.cells.reduce((s, i) => s + solution[i], 0);
      const givens = new Array<number>(size * size).fill(0);
      for (let guard = 0; guard < size * size; guard++) {
        if (best && givenCount(givens) >= givenCount(best.givens)) break;
        const res = solveKakuro({ size, block, across, down, givens }, 2, SOLVER_BUDGET);
        if (!res.complete) break; // not proven within the budget: this fill is not used
        if (res.count === 1) {
          best = { block, solution, givens, across, down };
          break;
        }
        const [a, b] = res.solutions;
        const at = a.findIndex((v, i) => v !== b[i]);
        givens[at] = solution[at];
      }
      if (best && givenCount(best.givens) === 0) break;
    }
    if (best && givenCount(best.givens) === 0) break;
  }
  if (!best) return null;
  const body = `${size}|${best.block.map((b) => (b ? 1 : 0)).join('')}|${best.across.join(',')}|${best.down.join(',')}|${best.givens.join(',')}`;
  return {
    kind: 'kakuro',
    level,
    seed,
    generatorVersion: KAKURO_VERSION,
    ...identity('KAK', level, body),
    size,
    ...best,
  };
}
