// Arithmetic cages (Release F, D-68): fill an n×n grid with 1..n, each once per row and column; the numbers in each
// outlined cage give its target with its operation (+ sum, × product, − difference and ÷ quotient of two cells,
// a single cell shows its value). Generation: a random Latin square, a random partition into connected cages and
// an operation per cage; a partition is kept only when the puzzle has exactly one solution (otherwise a new
// partition is drawn). Levels: L1 4×4 with + and − only, L2 4×4 all operations, L3 5×5, L4 6×6, L5 6×6 with
// larger cages and fewer single cells.
import { Rng } from '../../core/rng.ts';
import type { Difficulty } from '../../core/types.ts';
import { identity, isLatin, randomLatin, type LogicBase } from './common.ts';

export const CAGES_VERSION = 'cages@1.0.0';
export type CageOp = '+' | '-' | '×' | '÷' | '=';
export interface Cage {
  cells: number[];
  op: CageOp;
  target: number;
}
export interface CagesPuzzle extends LogicBase {
  kind: 'cages';
  n: number;
  cages: Cage[];
  solution: number[];
}

interface LevelSpec {
  n: number;
  /** probabilities of cage sizes 1, 2, 3, 4 */
  sizes: number[];
  allOps: boolean;
}
const SPEC: Record<Difficulty, LevelSpec> = {
  1: { n: 4, sizes: [0.15, 0.6, 0.25, 0], allOps: false },
  2: { n: 4, sizes: [0.12, 0.58, 0.3, 0], allOps: true },
  3: { n: 5, sizes: [0.1, 0.55, 0.3, 0.05], allOps: true },
  4: { n: 6, sizes: [0.08, 0.52, 0.3, 0.1], allOps: true },
  5: { n: 6, sizes: [0.04, 0.4, 0.38, 0.18], allOps: true },
};

/** Whether the values of a cage meet its target (independent of the solver). */
export function cageHolds(op: CageOp, target: number, vals: readonly number[]): boolean {
  if (vals.some((v) => !Number.isInteger(v) || v < 1)) return false;
  switch (op) {
    case '=':
      return vals.length === 1 && vals[0] === target;
    case '+':
      return vals.reduce((a, b) => a + b, 0) === target;
    case '×':
      return vals.reduce((a, b) => a * b, 1) === target;
    case '-':
      return vals.length === 2 && Math.abs(vals[0] - vals[1]) === target;
    case '÷': {
      if (vals.length !== 2) return false;
      const [hi, lo] = vals[0] >= vals[1] ? vals : [vals[1], vals[0]];
      return hi === lo * target;
    }
  }
}

/** Independent check: a Latin square in which every cage holds. */
export function checkCages(p: Pick<CagesPuzzle, 'n' | 'cages'>, values: readonly number[]): boolean {
  if (!isLatin(values, p.n)) return false;
  return p.cages.every((c) =>
    cageHolds(
      c.op,
      c.target,
      c.cells.map((i) => values[i]),
    ),
  );
}

/** Every assignment of a cage that meets its target and repeats no value within a row or column of the cage. */
function cageTuples(n: number, cage: Cage): number[][] {
  const out: number[][] = [];
  const k = cage.cells.length;
  const cur = new Array<number>(k);
  const rec = (i: number) => {
    if (i === k) {
      if (cageHolds(cage.op, cage.target, cur)) out.push(cur.slice());
      return;
    }
    const ci = cage.cells[i];
    for (let v = 1; v <= n; v++) {
      let clash = false;
      for (let j = 0; j < i && !clash; j++) {
        const cj = cage.cells[j];
        if (cur[j] === v && (Math.floor(cj / n) === Math.floor(ci / n) || cj % n === ci % n)) clash = true;
      }
      if (clash) continue;
      cur[i] = v;
      rec(i + 1);
    }
  };
  rec(0);
  return out;
}

/** Counts solutions up to `limit` by choosing, each time, the cage with the fewest assignments still possible. */
export function solveCages(n: number, cages: readonly Cage[], limit = 2): { count: number; solution: number[] | null } {
  const tuples = cages.map((c) => cageTuples(n, c));
  const rows = new Array<number>(n).fill(0);
  const cols = new Array<number>(n).fill(0);
  const grid = new Array<number>(n * n).fill(0);
  const done = new Array<boolean>(cages.length).fill(false);
  let count = 0;
  let first: number[] | null = null;
  const fits = (ci: number, t: number[]) =>
    cages[ci].cells.every((cell, j) => {
      const b = 1 << t[j];
      return !(rows[Math.floor(cell / n)] & b) && !(cols[cell % n] & b);
    });
  const place = (ci: number, t: number[], on: boolean) =>
    cages[ci].cells.forEach((cell, j) => {
      const b = 1 << t[j];
      if (on) {
        rows[Math.floor(cell / n)] |= b;
        cols[cell % n] |= b;
        grid[cell] = t[j];
      } else {
        rows[Math.floor(cell / n)] &= ~b;
        cols[cell % n] &= ~b;
        grid[cell] = 0;
      }
    });
  const rec = (left: number) => {
    if (count >= limit) return;
    if (left === 0) {
      count++;
      if (!first) first = grid.slice();
      return;
    }
    let best = -1;
    let bestList: number[][] = [];
    for (let ci = 0; ci < cages.length; ci++) {
      if (done[ci]) continue;
      const ok = tuples[ci].filter((t) => fits(ci, t));
      if (ok.length === 0) return;
      if (best < 0 || ok.length < bestList.length) {
        best = ci;
        bestList = ok;
        if (ok.length === 1) break;
      }
    }
    done[best] = true;
    for (const t of bestList) {
      place(best, t, true);
      rec(left - 1);
      place(best, t, false);
      if (count >= limit) break;
    }
    done[best] = false;
  };
  rec(cages.length);
  return { count, solution: first };
}

function partition(n: number, spec: LevelSpec, rng: Rng): number[][] {
  const owner = new Array<number>(n * n).fill(-1);
  const groups: number[][] = [];
  const order = rng.shuffle(Array.from({ length: n * n }, (_, i) => i));
  const drawSize = () => {
    let x = rng.next();
    for (let s = 0; s < spec.sizes.length; s++) {
      x -= spec.sizes[s];
      if (x < 0) return s + 1;
    }
    return 2;
  };
  for (const start of order) {
    if (owner[start] >= 0) continue;
    const g = [start];
    owner[start] = groups.length;
    const want = drawSize();
    while (g.length < want) {
      const free: number[] = [];
      for (const cell of g) {
        const r = Math.floor(cell / n);
        const c = cell % n;
        for (const [rr, cc] of [
          [r - 1, c],
          [r + 1, c],
          [r, c - 1],
          [r, c + 1],
        ])
          if (rr >= 0 && rr < n && cc >= 0 && cc < n && owner[rr * n + cc] < 0) free.push(rr * n + cc);
      }
      if (free.length === 0) break;
      const nx = rng.pick(free);
      owner[nx] = groups.length;
      g.push(nx);
    }
    groups.push(g.sort((a, b) => a - b));
  }
  return groups;
}

function chooseOp(vals: number[], spec: LevelSpec, rng: Rng): { op: CageOp; target: number } {
  if (vals.length === 1) return { op: '=', target: vals[0] };
  const sum = vals.reduce((a, b) => a + b, 0);
  const prod = vals.reduce((a, b) => a * b, 1);
  if (vals.length === 2) {
    const hi = Math.max(...vals);
    const lo = Math.min(...vals);
    if (!spec.allOps) return rng.bool(0.5) ? { op: '+', target: sum } : { op: '-', target: hi - lo };
    if (hi % lo === 0 && rng.bool(0.5)) return { op: '÷', target: hi / lo };
    const x = rng.next();
    return x < 0.4 ? { op: '-', target: hi - lo } : x < 0.7 ? { op: '+', target: sum } : { op: '×', target: prod };
  }
  return !spec.allOps || rng.bool(0.55) ? { op: '+', target: sum } : { op: '×', target: prod };
}

export function generateCages(level: Difficulty, seed: string, maxTries = 400): CagesPuzzle | null {
  const spec = SPEC[level];
  const n = spec.n;
  const rng = new Rng(`cages|${level}|${seed}`);
  for (let attempt = 0; attempt < maxTries; attempt++) {
    const solution = randomLatin(n, (lo, hi) => rng.int(lo, hi));
    const cages: Cage[] = partition(n, spec, rng).map((cells) => ({
      cells,
      ...chooseOp(
        cells.map((i) => solution[i]),
        spec,
        rng,
      ),
    }));
    if (solveCages(n, cages).count !== 1) continue;
    cages.sort((a, b) => a.cells[0] - b.cells[0]);
    const body = `${n}|${cages.map((c) => `${c.cells.join('.')}${c.op}${c.target}`).join(',')}`;
    return {
      kind: 'cages',
      level,
      seed,
      generatorVersion: CAGES_VERSION,
      ...identity('CAG', level, body),
      n,
      cages,
      solution,
    };
  }
  return null;
}
