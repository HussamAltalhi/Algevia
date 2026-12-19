// Nonograms (Release F, D-68): shade cells so that each row and column shows the runs of shaded cells listed beside
// it, in order. Generation: a random picture; the puzzle is kept only when line-by-line logic alone (no guessing)
// determines every cell — which also proves the solution is unique. While some cells stay undetermined, one of them
// is flipped in the picture and the clues are recomputed (a fixed number of times, so a seed always gives the same
// puzzle). Levels set the grid: L1 5×5, L2 8×8, L3 10×10, L4 12×12, L5 15×15.
import { Rng } from '../../core/rng.ts';
import type { Difficulty } from '../../core/types.ts';
import { identity, type LogicBase } from './common.ts';

export const NONOGRAM_VERSION = 'nonogram@1.0.0';
const SIZE: Record<Difficulty, number> = { 1: 5, 2: 8, 3: 10, 4: 12, 5: 15 };

export interface NonogramPuzzle extends LogicBase {
  kind: 'nonogram';
  n: number;
  rowClues: number[][];
  colClues: number[][];
  /** 1 = shaded, 0 = empty, row-major */
  solution: number[];
}

/** The runs of shaded cells of a line, in order (an empty line has no runs). */
export function clueOf(line: readonly number[]): number[] {
  const out: number[] = [];
  let run = 0;
  for (const v of line) {
    if (v === 1) run++;
    else if (run) {
      out.push(run);
      run = 0;
    }
  }
  if (run) out.push(run);
  return out;
}

const rowOf = (g: readonly number[], n: number, r: number) => g.slice(r * n, r * n + n);
const colOf = (g: readonly number[], n: number, c: number) => Array.from({ length: n }, (_, r) => g[r * n + c]);

/** Independent check: every row and column of the shading has exactly the listed runs. */
export function checkNonogram(
  p: Pick<NonogramPuzzle, 'n' | 'rowClues' | 'colClues'>,
  values: readonly number[],
): boolean {
  const n = p.n;
  if (values.length !== n * n) return false;
  const shaded = values.map((v) => (v === 1 ? 1 : 0));
  const same = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => x === b[i]);
  for (let k = 0; k < n; k++) {
    if (!same(clueOf(rowOf(shaded, n, k)), p.rowClues[k])) return false;
    if (!same(clueOf(colOf(shaded, n, k)), p.colClues[k])) return false;
  }
  return true;
}

/**
 * One line, exactly: which cells are shaded (1) or empty (0) in every arrangement of the runs consistent with the
 * known cells (-1 = unknown). Returns null when no arrangement fits. Prefix/suffix dynamic programming, O(n·k).
 */
export function solveLine(cells: readonly number[], runs: readonly number[]): number[] | null {
  const n = cells.length;
  const k = runs.length;
  const f = Array.from({ length: n + 1 }, () => new Array<boolean>(k + 1).fill(false));
  const g = Array.from({ length: n + 2 }, () => new Array<boolean>(k + 1).fill(false));
  const noZero = (a: number, b: number) => {
    for (let x = a; x < b; x++) if (cells[x] === 0) return false;
    return true;
  };
  f[0][0] = true;
  for (let i = 1; i <= n; i++)
    for (let j = 0; j <= k; j++) {
      let ok = cells[i - 1] !== 1 && f[i - 1][j];
      if (!ok && j > 0) {
        const s = i - runs[j - 1];
        if (s >= 0 && noZero(s, i)) ok = j === 1 ? f[s][0] : s >= 1 && cells[s - 1] !== 1 && f[s - 1][j - 1];
      }
      f[i][j] = ok;
    }
  g[n][k] = true;
  for (let i = n - 1; i >= 0; i--)
    for (let j = k; j >= 0; j--) {
      let ok = cells[i] !== 1 && g[i + 1][j];
      if (!ok && j < k) {
        const e = i + runs[j];
        if (e <= n && noZero(i, e)) ok = j === k - 1 ? g[e][k] : e < n && cells[e] !== 1 && g[e + 1][j + 1];
      }
      g[i][j] = ok;
    }
  if (!f[n][k]) return null;
  const canEmpty = new Array<boolean>(n).fill(false);
  const fillDiff = new Array<number>(n + 1).fill(0);
  for (let x = 0; x < n; x++) {
    if (cells[x] === 1) continue;
    for (let j = 0; j <= k && !canEmpty[x]; j++) if (f[x][j] && g[x + 1][j]) canEmpty[x] = true;
  }
  for (let j = 0; j < k; j++) {
    const L = runs[j];
    for (let s = 0; s + L <= n; s++) {
      if (!noZero(s, s + L)) continue;
      const pre = j === 0 ? f[s][0] : s >= 1 && cells[s - 1] !== 1 && f[s - 1][j];
      if (!pre) continue;
      const e = s + L;
      const post = j === k - 1 ? g[e][k] : e < n && cells[e] !== 1 && g[e + 1][j + 1];
      if (!post) continue;
      fillDiff[s]++;
      fillDiff[e]--;
    }
  }
  const out = cells.slice();
  let acc = 0;
  for (let x = 0; x < n; x++) {
    acc += fillDiff[x];
    const canFill = acc > 0;
    if (!canFill && !canEmpty[x]) return null;
    if (canFill && !canEmpty[x]) out[x] = 1;
    else if (!canFill && canEmpty[x]) out[x] = 0;
  }
  return out;
}

/**
 * Line-by-line logic over the whole grid until nothing changes. Returns the grid (-1 where undetermined) or null on a
 * contradiction. A grid with no -1 left is the only solution.
 */
export function lineSolve(n: number, rowClues: readonly number[][], colClues: readonly number[][]): number[] | null {
  const g = new Array<number>(n * n).fill(-1);
  const dirty = new Set<number>(Array.from({ length: 2 * n }, (_, i) => i));
  while (dirty.size) {
    const u = dirty.values().next().value as number;
    dirty.delete(u);
    const isRow = u < n;
    const k = isRow ? u : u - n;
    const line = isRow ? rowOf(g, n, k) : colOf(g, n, k);
    const res = solveLine(line, isRow ? rowClues[k] : colClues[k]);
    if (!res) return null;
    for (let x = 0; x < n; x++) {
      if (res[x] === line[x]) continue;
      const i = isRow ? k * n + x : x * n + k;
      g[i] = res[x];
      dirty.add(isRow ? n + x : x);
    }
  }
  return g;
}

export function generateNonogram(level: Difficulty, seed: string): NonogramPuzzle | null {
  const rng = new Rng(`nonogram|${level}|${seed}`);
  const n = SIZE[level];
  for (let attempt = 0; attempt < 20; attempt++) {
    const pic: number[] = Array.from({ length: n * n }, () => (rng.bool(0.58) ? 1 : 0));
    for (let fix = 0; fix < n * n; fix++) {
      const rowClues = Array.from({ length: n }, (_, r) => clueOf(rowOf(pic, n, r)));
      const colClues = Array.from({ length: n }, (_, c) => clueOf(colOf(pic, n, c)));
      const res = lineSolve(n, rowClues, colClues);
      if (!res) break; // cannot happen for clues taken from a picture; guards the invariant
      const open = res.flatMap((v, i) => (v < 0 ? [i] : []));
      if (open.length === 0) {
        const body = `${n}|${rowClues.map((c) => c.join('.')).join(',')}|${colClues.map((c) => c.join('.')).join(',')}`;
        return {
          kind: 'nonogram',
          level,
          seed,
          generatorVersion: NONOGRAM_VERSION,
          ...identity('NON', level, body),
          n,
          rowClues,
          colClues,
          solution: pic,
        };
      }
      const flip = rng.pick(open);
      pic[flip] = 1 - pic[flip];
    }
  }
  return null;
}
