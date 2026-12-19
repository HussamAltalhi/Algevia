// Algevia 3.1 Release L (D-74): mine detection — an original logic puzzle in the mine-counting family. Some cells show
// how many mines touch them (the eight surrounding cells); those cells are safe. The total number of mines is given.
// Mark every other cell as mine or safe. Generation: mines placed at random, every safe cell starts as a clue, clues
// are removed in random order while the solver still finds exactly one solution (a removal is kept only when the solver
// finishes), easier levels put some back. Levels by size: L1 5×5, L2 6×6, L3 7×7, L4 8×8, L5 9×9.
import { Rng } from '../../core/rng.ts';
import type { Difficulty } from '../../core/types.ts';
import { identity, type LogicBase } from './common.ts';
import { neighbours } from './numberpath.ts';

export const MINES_VERSION = 'mines@1.0.0';
const SIZE: Record<Difficulty, number> = { 1: 5, 2: 6, 3: 7, 4: 8, 5: 9 };
const DENSITY: Record<Difficulty, number> = { 1: 0.16, 2: 0.18, 3: 0.18, 4: 0.2, 5: 0.2 };
const KEEP: Record<Difficulty, number> = { 1: 0.45, 2: 0.3, 3: 0.2, 4: 0.12, 5: 0.05 };
const NODE_BUDGET = 50_000;

export interface MinesPuzzle extends LogicBase {
  kind: 'mines';
  n: number;
  /** -1 = no clue; otherwise the number of mines among the eight neighbours (the cell itself is safe) */
  clues: number[];
  total: number;
  /** 1 = mine, 0 = safe */
  solution: number[];
}

/** Independent check of a marking (1 = mine, 2 = safe or anything else = not a mine) against the clues and total. */
export function checkMines(p: Pick<MinesPuzzle, 'n' | 'clues' | 'total'>, marks: readonly number[]): boolean {
  const N = p.n * p.n;
  if (marks.length !== N) return false;
  let mines = 0;
  for (let i = 0; i < N; i++) {
    if (p.clues[i] >= 0) {
      if (marks[i] === 1) return false;
      let around = 0;
      for (const j of neighbours(p.n, i, true)) if (marks[j] === 1) around++;
      if (around !== p.clues[i]) return false;
    } else if (marks[i] === 1) mines++;
    else if (marks[i] !== 2) return false; // every cell must be decided
  }
  return mines === p.total;
}

/** Counts mine placements up to `limit` (unit propagation on the clue sums and the total, then branching). */
export function solveMines(
  n: number,
  clues: readonly number[],
  total: number,
  limit = 2,
  budget = Infinity,
): { count: number; solution: number[] | null; exhausted: boolean } {
  const N = n * n;
  const nb = Array.from({ length: N }, (_, i) => neighbours(n, i, true));
  const clueCells = clues.map((c, i) => (c >= 0 ? i : -1)).filter((i) => i >= 0);
  // -1 unknown, 0 safe, 1 mine
  const start = clues.map((c) => (c >= 0 ? 0 : -1));
  let count = 0;
  let first: number[] | null = null;
  let nodes = 0;
  let exhausted = false;
  const propagate = (v: number[]): boolean => {
    for (let changed = true; changed;) {
      changed = false;
      for (const i of clueCells) {
        let mines = 0;
        const unknown: number[] = [];
        for (const j of nb[i]) {
          if (v[j] === 1) mines++;
          else if (v[j] === -1) unknown.push(j);
        }
        const need = clues[i] - mines;
        if (need < 0 || need > unknown.length) return false;
        if (unknown.length && (need === 0 || need === unknown.length)) {
          for (const j of unknown) v[j] = need === 0 ? 0 : 1;
          changed = true;
        }
      }
      let mines = 0;
      const unknown: number[] = [];
      for (let i = 0; i < N; i++) {
        if (v[i] === 1) mines++;
        else if (v[i] === -1) unknown.push(i);
      }
      const need = total - mines;
      if (need < 0 || need > unknown.length) return false;
      if (unknown.length && (need === 0 || need === unknown.length)) {
        for (const j of unknown) v[j] = need === 0 ? 0 : 1;
        changed = true;
      }
    }
    return true;
  };
  const rec = (v: number[]) => {
    if (count >= limit || exhausted) return;
    if (++nodes > budget) {
      exhausted = true;
      return;
    }
    if (!propagate(v)) return;
    // branch on an unknown cell next to a clue (most constrained first), else any unknown cell
    let best = -1;
    for (let k = 0; k < clueCells.length && best < 0; k++) best = nb[clueCells[k]].find((j) => v[j] === -1) ?? -1;
    if (best < 0) best = v.indexOf(-1);
    if (best < 0) {
      count++;
      if (!first) first = v.map((x) => (x === 1 ? 1 : 0));
      return;
    }
    for (const x of [1, 0]) {
      const next = v.slice();
      next[best] = x;
      rec(next);
      if (count >= limit || exhausted) return;
    }
  };
  rec(start);
  return { count, solution: first, exhausted };
}

export function generateMines(level: Difficulty, seed: string): MinesPuzzle | null {
  const rng = new Rng(`mines|${level}|${seed}`);
  const n = SIZE[level];
  const N = n * n;
  const total = Math.round(N * DENSITY[level]);
  const order = rng.shuffle(Array.from({ length: N }, (_, k) => k));
  const solution = new Array<number>(N).fill(0);
  for (const i of order.slice(0, total)) solution[i] = 1;
  const countAround = (i: number) => neighbours(n, i, true).filter((j) => solution[j] === 1).length;
  const clues = solution.map((m, i) => (m ? -1 : countAround(i)));
  if (solveMines(n, clues, total, 2, NODE_BUDGET).count !== 1) return null;
  const removed: number[] = [];
  for (const i of rng.shuffle(Array.from({ length: N }, (_, k) => k))) {
    if (clues[i] < 0) continue;
    const c = clues[i];
    clues[i] = -1;
    const r = solveMines(n, clues, total, 2, NODE_BUDGET);
    if (!r.exhausted && r.count === 1) removed.push(i);
    else clues[i] = c;
  }
  for (const i of removed.slice(0, Math.round(removed.length * KEEP[level]))) clues[i] = countAround(i);
  const body = `${n}|${total}|${clues.join(',')}`;
  return {
    kind: 'mines',
    level,
    seed,
    generatorVersion: MINES_VERSION,
    ...identity('MIN', level, body),
    n,
    clues,
    total,
    solution,
  };
}
