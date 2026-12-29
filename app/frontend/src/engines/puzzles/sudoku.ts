// Sudoku 4×4 (2×2 boxes), 6×6 (2×3 boxes), 9×9 (3×3 boxes).
// Uniqueness: Solver A (bitmask backtracking, MRV) generates and counts; Solver B (Algorithm X exact cover)
// independently re-counts. A puzzle is accepted only if both report exactly one solution.
// Difficulty: hardest human technique required by a logical solver (not the number of empty cells).
import { Rng, fnv1a64 } from '../../core/rng.ts';
import type { Difficulty } from '../../core/types.ts';

export type SudokuSize = 4 | 6 | 9;
export const BOX: Record<SudokuSize, [number, number]> = { 4: [2, 2], 6: [2, 3], 9: [3, 3] };

export interface SudokuPuzzle {
  id: string;
  size: SudokuSize;
  difficulty: Difficulty;
  puzzle: number[]; // 0 = empty, row-major
  solution: number[];
  clues: number;
  hardestTechnique: Technique;
  techniqueCounts: Partial<Record<Technique, number>>;
  verification: { uniqueA: boolean; uniqueB: boolean; solutionValid: boolean; cluesMatchSolution: boolean };
  seed: string;
  generatorVersion: string;
  fingerprint: string;
  /** made in the puzzle editor (D-88): the id of the stored puzzle; absent on generated puzzles */
  custom?: string;
}

export type Technique =
  'naked_single' | 'hidden_single' | 'locked_candidates' | 'naked_pair' | 'hidden_pair' | 'x_wing' | 'search';
export const TECHNIQUE_RANK: Record<Technique, number> = {
  naked_single: 1,
  hidden_single: 2,
  locked_candidates: 3,
  naked_pair: 4,
  hidden_pair: 4,
  x_wing: 5,
  search: 6,
};
export const GENERATOR_VERSION = 'sudoku@2.0.0';

interface Geometry {
  N: number;
  units: number[][];
  unitsOf: number[][];
  peers: number[][];
  rows: number[][];
  cols: number[][];
  boxes: number[][];
}
const geoCache = new Map<number, Geometry>();
export function geometry(N: SudokuSize): Geometry {
  const hit = geoCache.get(N);
  if (hit) return hit;
  const [br, bc] = BOX[N];
  const rows = Array.from({ length: N }, (_, r) => Array.from({ length: N }, (_, c) => r * N + c));
  const cols = Array.from({ length: N }, (_, c) => Array.from({ length: N }, (_, r) => r * N + c));
  const boxes: number[][] = [];
  for (let r0 = 0; r0 < N; r0 += br)
    for (let c0 = 0; c0 < N; c0 += bc) {
      const b: number[] = [];
      for (let i = 0; i < br; i++) for (let j = 0; j < bc; j++) b.push((r0 + i) * N + c0 + j);
      boxes.push(b);
    }
  const units = [...rows, ...cols, ...boxes];
  const unitsOf = Array.from({ length: N * N }, (_, i) =>
    units.map((u, k) => (u.includes(i) ? k : -1)).filter((k) => k >= 0),
  );
  const peers = Array.from({ length: N * N }, (_, i) =>
    [...new Set(unitsOf[i].flatMap((k) => units[k]))].filter((j) => j !== i),
  );
  const g = { N, units, unitsOf, peers, rows, cols, boxes };
  geoCache.set(N, g);
  return g;
}

const popcount = (m: number) => {
  let c = 0;
  while (m) {
    m &= m - 1;
    c++;
  }
  return c;
};
const bitIndex = (m: number) => 31 - Math.clz32(m); // for single-bit masks
const digitOf = (bit: number) => bitIndex(bit) + 1;

// ---------------------------------------------------------------- Solver A: bitmask backtracking
export function countSolutionsA(
  grid: number[],
  N: SudokuSize,
  limit = 2,
): { count: number; solution: number[] | null } {
  const g = geometry(N);
  const full = (1 << N) - 1;
  const cells = grid.slice();
  let count = 0;
  let solution: number[] | null = null;
  // contradictory givens ⇒ no solution (avoids an exponential search)
  for (let i = 0; i < N * N; i++)
    if (cells[i] && g.peers[i].some((j) => cells[j] === cells[i])) return { count: 0, solution: null };
  const cand = (i: number) => {
    let m = full;
    for (const j of g.peers[i]) if (cells[j]) m &= ~(1 << (cells[j] - 1));
    return m;
  };
  const rec = (): void => {
    if (count >= limit) return;
    let best = -1;
    let bm = 0;
    let bc = N + 1;
    for (let i = 0; i < N * N; i++) {
      if (cells[i]) continue;
      const m = cand(i);
      const c = popcount(m);
      if (c === 0) return;
      if (c < bc) {
        best = i;
        bm = m;
        bc = c;
        if (c === 1) break;
      }
    }
    if (best < 0) {
      count++;
      if (!solution) solution = cells.slice();
      return;
    }
    let m = bm;
    while (m && count < limit) {
      const low = m & -m;
      m ^= low;
      cells[best] = digitOf(low);
      rec();
      cells[best] = 0;
    }
  };
  rec();
  return { count, solution };
}

// ---------------------------------------------------------------- Solver B: Algorithm X (exact cover)
export function countSolutionsB(grid: number[], N: SudokuSize, limit = 2): number {
  const g = geometry(N);
  const [br, bc] = BOX[N];
  const boxOf = (r: number, c: number) => Math.floor(r / br) * (N / bc) + Math.floor(c / bc);
  // columns: cell(r,c), row-digit, col-digit, box-digit
  const X = new Map<string, Set<number>>();
  const Y = new Map<number, string[]>();
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++)
      for (let d = 1; d <= N; d++) {
        const id = (r * N + c) * N + (d - 1);
        const cols = [`c${r},${c}`, `r${r},${d}`, `k${c},${d}`, `b${boxOf(r, c)},${d}`];
        Y.set(id, cols);
        for (const col of cols) {
          if (!X.has(col)) X.set(col, new Set());
          X.get(col)!.add(id);
        }
      }
  const select = (id: number) => {
    const removed: Set<number>[] = [];
    for (const j of Y.get(id)!) {
      for (const i of X.get(j)!) for (const k of Y.get(i)!) if (k !== j) X.get(k)!.delete(i);
      removed.push(X.get(j)!);
      X.delete(j);
    }
    return removed;
  };
  const deselect = (id: number, removed: Set<number>[]) => {
    const cols = Y.get(id)!;
    for (let t = cols.length - 1; t >= 0; t--) {
      const j = cols[t];
      X.set(j, removed[t]);
      for (const i of X.get(j)!) for (const k of Y.get(i)!) if (k !== j) X.get(k)!.add(i);
    }
  };
  for (let i = 0; i < N * N; i++) {
    if (!grid[i]) continue;
    const id = i * N + (grid[i] - 1);
    if (!Y.get(id)!.every((col) => X.has(col) && X.get(col)!.has(id))) return 0;
    select(id);
  }
  let count = 0;
  const search = (): void => {
    if (count >= limit) return;
    if (X.size === 0) {
      count++;
      return;
    }
    let best: string | null = null;
    let bs = Infinity;
    for (const [k, v] of X)
      if (v.size < bs) {
        bs = v.size;
        best = k;
      }
    if (bs === 0) return;
    for (const id of [...X.get(best!)!]) {
      const rem = select(id);
      search();
      deselect(id, rem);
      if (count >= limit) return;
    }
  };
  void g;
  search();
  return count;
}

// ---------------------------------------------------------------- logical solver / grader
export function grade(
  puzzle: number[],
  N: SudokuSize,
): { solved: boolean; hardest: Technique; counts: Partial<Record<Technique, number>> } {
  const g = geometry(N);
  const full = (1 << N) - 1;
  const val = puzzle.slice();
  const cand = new Array(N * N).fill(full);
  const counts: Partial<Record<Technique, number>> = {};
  let hardest: Technique = 'naked_single';
  const record = (t: Technique) => {
    counts[t] = (counts[t] ?? 0) + 1;
    if (TECHNIQUE_RANK[t] > TECHNIQUE_RANK[hardest]) hardest = t;
  };
  const place = (i: number, d: number) => {
    val[i] = d;
    cand[i] = 0;
    for (const j of g.peers[i]) cand[j] &= ~(1 << (d - 1));
  };
  for (let i = 0; i < N * N; i++) if (val[i]) cand[i] = 0;
  for (let i = 0; i < N * N; i++) if (val[i]) for (const j of g.peers[i]) cand[j] &= ~(1 << (val[i] - 1));

  const nakedSingle = () => {
    for (let i = 0; i < N * N; i++)
      if (!val[i] && popcount(cand[i]) === 1) {
        place(i, digitOf(cand[i]));
        record('naked_single');
        return true;
      }
    return false;
  };
  const hiddenSingle = () => {
    for (const u of g.units)
      for (let d = 0; d < N; d++) {
        const bit = 1 << d;
        const where = u.filter((i) => !val[i] && cand[i] & bit);
        if (where.length === 1 && !u.some((i) => val[i] === d + 1)) {
          place(where[0], d + 1);
          record('hidden_single');
          return true;
        }
      }
    return false;
  };
  const locked = () => {
    // pointing: digit in a box confined to one row/col → eliminate from rest of that row/col; claiming: reverse.
    for (const box of g.boxes)
      for (const line of [...g.rows, ...g.cols]) {
        const inter = box.filter((i) => line.includes(i));
        if (inter.length < 2) continue;
        for (let d = 0; d < N; d++) {
          const bit = 1 << d;
          const inBox = box.filter((i) => cand[i] & bit);
          const inLine = line.filter((i) => cand[i] & bit);
          if (inBox.length && inBox.every((i) => inter.includes(i))) {
            const elim = inLine.filter((i) => !inter.includes(i));
            if (elim.length) {
              elim.forEach((i) => (cand[i] &= ~bit));
              record('locked_candidates');
              return true;
            }
          }
          if (inLine.length && inLine.every((i) => inter.includes(i))) {
            const elim = inBox.filter((i) => !inter.includes(i));
            if (elim.length) {
              elim.forEach((i) => (cand[i] &= ~bit));
              record('locked_candidates');
              return true;
            }
          }
        }
      }
    return false;
  };
  const nakedPair = () => {
    for (const u of g.units) {
      const pairs = u.filter((i) => !val[i] && popcount(cand[i]) === 2);
      for (let a = 0; a < pairs.length; a++)
        for (let b = a + 1; b < pairs.length; b++) {
          if (cand[pairs[a]] !== cand[pairs[b]]) continue;
          const m = cand[pairs[a]];
          const elim = u.filter((i) => i !== pairs[a] && i !== pairs[b] && cand[i] & m);
          if (elim.length) {
            elim.forEach((i) => (cand[i] &= ~m));
            record('naked_pair');
            return true;
          }
        }
    }
    return false;
  };
  const hiddenPair = () => {
    for (const u of g.units) {
      const pos = Array.from({ length: N }, (_, d) => u.filter((i) => cand[i] & (1 << d)));
      for (let a = 0; a < N; a++)
        for (let b = a + 1; b < N; b++) {
          if (pos[a].length !== 2 || pos[b].length !== 2 || pos[a][0] !== pos[b][0] || pos[a][1] !== pos[b][1])
            continue;
          const keep = (1 << a) | (1 << b);
          const cells = pos[a];
          if (cells.some((i) => cand[i] & ~keep)) {
            cells.forEach((i) => (cand[i] &= keep));
            record('hidden_pair');
            return true;
          }
        }
    }
    return false;
  };
  const xWing = () => {
    for (const [lines, cross] of [
      [g.rows, g.cols],
      [g.cols, g.rows],
    ] as const)
      for (let d = 0; d < N; d++) {
        const bit = 1 << d;
        const spots = lines.map((l) => l.map((i, k) => (cand[i] & bit ? k : -1)).filter((k) => k >= 0));
        for (let a = 0; a < N; a++)
          for (let b = a + 1; b < N; b++) {
            if (
              spots[a].length !== 2 ||
              spots[b].length !== 2 ||
              spots[a][0] !== spots[b][0] ||
              spots[a][1] !== spots[b][1]
            )
              continue;
            let changed = false;
            for (const k of spots[a])
              for (const i of cross[k])
                if (!lines[a].includes(i) && !lines[b].includes(i) && cand[i] & bit) {
                  cand[i] &= ~bit;
                  changed = true;
                }
            if (changed) {
              record('x_wing');
              return true;
            }
          }
      }
    return false;
  };
  const techniques = [nakedSingle, hiddenSingle, locked, nakedPair, hiddenPair, xWing];
  for (let guard = 0; guard < 2000; guard++) {
    if (val.every((v) => v)) return { solved: true, hardest, counts };
    if (!techniques.some((t) => t())) break;
  }
  record('search');
  return { solved: false, hardest: 'search', counts };
}

/** Category-specific difficulty from technique rank, technique frequency and clue density. */
export function levelFor(
  N: SudokuSize,
  hardest: Technique,
  clues: number,
  counts: Partial<Record<Technique, number>> = {},
): Difficulty {
  const rank = TECHNIQUE_RANK[hardest];
  const density = clues / (N * N);
  if (N === 9) {
    if (rank >= 5) return 5;
    if (rank === 4) return 4;
    if (rank === 3) return 3;
    if (rank === 2) return 2;
    return 1;
  }
  // Small grids rarely need advanced techniques: combine the hardest technique with how often
  // hidden singles are required and the clue density.
  const hs = counts.hidden_single ?? 0;
  if (rank >= 3) return 5;
  if (rank === 2) return hs >= (N === 4 ? 2 : 3) && density < 0.45 ? 4 : 3;
  return density >= 0.5 ? 1 : 2;
}

function fullGrid(rng: Rng, N: SudokuSize): number[] {
  const g = geometry(N);
  const cells = new Array(N * N).fill(0);
  const rec = (i: number): boolean => {
    if (i === N * N) return true;
    const used = new Set(g.peers[i].map((j) => cells[j]));
    for (const d of rng.shuffle(Array.from({ length: N }, (_, k) => k + 1))) {
      if (used.has(d)) continue;
      cells[i] = d;
      if (rec(i + 1)) return true;
    }
    cells[i] = 0;
    return false;
  };
  rec(0);
  return cells;
}

export function isValidSolution(sol: number[], N: SudokuSize): boolean {
  const g = geometry(N);
  return (
    sol.length === N * N &&
    g.units.every((u) => new Set(u.map((i) => sol[i])).size === N && u.every((i) => sol[i] >= 1 && sol[i] <= N))
  );
}

/** Generate one puzzle at the target level; returns null if the target was not reached within the attempt budget. */
export function generateSudoku(N: SudokuSize, target: Difficulty, seed: string, maxTries = 30): SudokuPuzzle | null {
  const rng = new Rng(`sudoku|${N}|${target}|${seed}`);
  for (let t = 0; t < maxTries; t++) {
    const solution = fullGrid(rng, N);
    const puzzle = solution.slice();
    const order = rng.shuffle(Array.from({ length: N * N }, (_, i) => i));
    let best: { p: number[]; lvl: Difficulty; gr: ReturnType<typeof grade> } | null = null;
    for (const i of order) {
      const keep = puzzle[i];
      puzzle[i] = 0;
      if (countSolutionsA(puzzle, N, 2).count !== 1) {
        puzzle[i] = keep;
        continue;
      }
      const gr = grade(puzzle, N);
      const clues = puzzle.filter(Boolean).length;
      const lvl = levelFor(N, gr.hardest, clues, gr.counts);
      if (lvl > target) {
        puzzle[i] = keep;
        continue;
      }
      if (lvl === target) best = { p: puzzle.slice(), lvl, gr };
      // L1 on 9x9: stop early to keep generous clues
      if (N === 9 && target === 1 && clues <= 36 && best) break;
    }
    if (!best) continue;
    const clues = best.p.filter(Boolean).length;
    const uniqueA = countSolutionsA(best.p, N, 2).count === 1;
    const uniqueB = countSolutionsB(best.p, N, 2) === 1;
    const solutionValid = isValidSolution(solution, N);
    const cluesMatchSolution = best.p.every((v, i) => !v || v === solution[i]);
    if (!(uniqueA && uniqueB && solutionValid && cluesMatchSolution)) continue;
    return {
      id: `SDK${N}-L${best.lvl}-${fnv1a64(best.p.join('')).slice(0, 8)}`,
      size: N,
      difficulty: best.lvl,
      puzzle: best.p,
      solution,
      clues,
      hardestTechnique: best.gr.hardest,
      techniqueCounts: best.gr.counts,
      verification: { uniqueA, uniqueB, solutionValid, cluesMatchSolution },
      seed: `${seed}#${t}`,
      generatorVersion: GENERATOR_VERSION,
      fingerprint: fnv1a64(canonicalSudoku(best.p, N)),
    };
  }
  return null;
}

/** Canonical form for duplicate detection: digit relabeling by first appearance (row-major). */
export function canonicalSudoku(p: number[], N: number): string {
  const map = new Map<number, number>();
  let next = 1;
  return p
    .map((v) => {
      if (!v) return '0';
      if (!map.has(v)) map.set(v, next++);
      return String(map.get(v));
    })
    .join('')
    .concat(`|${N}`);
}

export function generateSudokuBatch(
  N: SudokuSize,
  level: Difficulty | 'mixed',
  quantity: number,
  seed: string,
  onProgress?: (n: number) => void,
) {
  const out: SudokuPuzzle[] = [];
  const seen = new Set<string>();
  let failures = 0;
  const rng = new Rng(`batch|${seed}`);
  for (let i = 0; out.length < quantity && i < quantity * 4 + 10; i++) {
    const L = level === 'mixed' ? (rng.int(1, 5) as Difficulty) : level;
    const p = generateSudoku(N, L, `${seed}/${i}`, 8);
    if (!p) {
      failures++;
      continue;
    }
    if (seen.has(p.fingerprint)) continue;
    seen.add(p.fingerprint);
    out.push(p);
    onProgress?.(out.length);
  }
  return { puzzles: out, requested: quantity, produced: out.length, failures };
}
