// Algevia 4.0 Release Y (F05, D-88): arithmetic crosswords. Equations A op B = C lie across and down on a lattice and
// cross in number cells. The numbers of the empty cells stand in a bank; each number of the bank is used exactly once.
// Every equation has one operation, so no order of operations is involved; a division is always exact. All numbers are
// whole and lie between 1 and the level's limit.
//   Rule check: checkArithCross reads the equations and the bank only, never the stored solution.
//   Uniqueness: solveArithCross counts the fillings of the empty cells by the numbers of the bank up to two; a puzzle is
//     kept only with exactly one. While numbers are taken out, a count that exceeds its step budget keeps the number,
//     so every puzzle is proved.
// Levels: 4, 6, 8, 10, 12 equations; + − at level 1, × from level 2, ÷ from level 3; numbers up to 20, 40, 60, 80, 99.
import { Rng } from '../../core/rng.ts';
import type { Difficulty } from '../../core/types.ts';
import { identity, type LogicBase } from './common.ts';

export const ARITHCROSS_VERSION = 'arithcross@1.0.0';
export type ArithOp = '+' | '-' | '*' | '/';
export interface Equation {
  /** the cell of the first number */
  r: number;
  c: number;
  dir: 'A' | 'D';
  op: ArithOp;
}
export interface ArithCrossPuzzle extends LogicBase {
  kind: 'arithcross';
  rows: number;
  cols: number;
  eqs: Equation[];
  /** row-major over the whole board: the number of a number cell, 0 elsewhere */
  solution: number[];
  /** the printed numbers; 0 = to be filled (or no number cell) */
  givens: number[];
  /** the numbers of the empty cells, ascending */
  bank: number[];
}
type Rules = Pick<ArithCrossPuzzle, 'rows' | 'cols' | 'eqs' | 'givens' | 'bank'>;

/** The board indices of an equation's three numbers. */
export function numberCells(e: Equation, cols: number): [number, number, number] {
  const s = e.dir === 'A' ? 2 : 2 * cols;
  const i = e.r * cols + e.c;
  return [i, i + s, i + 2 * s];
}
export const calc = (a: number, op: ArithOp, b: number) =>
  op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b;

/** Independent check: every equation is true and the filled cells use each number of the bank exactly once. */
export function checkArithCross(p: Rules, vals: readonly number[]): boolean {
  if (vals.length !== p.rows * p.cols) return false;
  const cells = new Set(p.eqs.flatMap((e) => numberCells(e, p.cols)));
  for (const i of cells) if (!Number.isInteger(vals[i]) || vals[i] < 1) return false;
  if (p.givens.some((g, i) => g > 0 && vals[i] !== g)) return false;
  const used = [...cells]
    .filter((i) => !p.givens[i])
    .map((i) => vals[i])
    .sort((a, b) => a - b);
  if (used.length !== p.bank.length || used.some((v, k) => v !== p.bank[k])) return false;
  return p.eqs.every((e) => {
    const [a, b, c] = numberCells(e, p.cols).map((i) => vals[i]);
    if (e.op === '/') return b * c === a;
    return calc(a, e.op, b) === c;
  });
}

/** The missing number of an equation with two known ones, or 0 when there is no whole positive number. */
function missing(op: ArithOp, a: number, b: number, c: number): number {
  let v: number;
  if (!c) v = calc(a, op, b);
  else if (!b) v = op === '+' ? c - a : op === '-' ? a - c : op === '*' ? c / a : a / c;
  else v = op === '+' ? c - b : op === '-' ? c + b : op === '*' ? c / b : c * b;
  return Number.isInteger(v) && v > 0 ? v : 0;
}

/** Counts the solutions up to `limit`: always the equation with the fewest open numbers next. `count` is -1 when the
 *  search exceeds `budget` steps (then nothing is claimed). */
export function solveArithCross(p: Rules, limit = 2, budget = 60_000): { count: number; solutions: number[][] } {
  const vals = p.givens.slice();
  const left = new Map<number, number>();
  for (const v of p.bank) left.set(v, (left.get(v) ?? 0) + 1);
  const eqs = p.eqs.map((e) => ({ op: e.op, cells: numberCells(e, p.cols) }));
  const solutions: number[][] = [];
  let steps = 0;
  const take = (i: number, v: number) => {
    const n = left.get(v) ?? 0;
    if (!n) return false;
    left.set(v, n - 1);
    vals[i] = v;
    return true;
  };
  const give = (i: number) => {
    left.set(vals[i], left.get(vals[i])! + 1);
    vals[i] = 0;
  };
  const rec = () => {
    if (solutions.length >= limit || ++steps > budget) return;
    let next = null;
    let open = 4;
    for (const e of eqs) {
      const n = e.cells.filter((i) => !vals[i]).length;
      if (n === 0) {
        if (missing(e.op, vals[e.cells[0]], vals[e.cells[1]], 0) !== vals[e.cells[2]]) return;
      } else if (n < open) {
        open = n;
        next = e;
      }
    }
    if (!next) {
      solutions.push(vals.slice());
      return;
    }
    const cells = next.cells.filter((i) => !vals[i]);
    if (open === 1) {
      const v = missing(next.op, vals[next.cells[0]], vals[next.cells[1]], vals[next.cells[2]]);
      if (v && take(cells[0], v)) {
        rec();
        give(cells[0]);
      }
      return;
    }
    for (const v of [...left.keys()].sort((a, b) => a - b))
      if (take(cells[0], v)) {
        rec();
        give(cells[0]);
      }
  };
  rec();
  return steps > budget ? { count: -1, solutions: [] } : { count: solutions.length, solutions };
}

interface Level {
  eqs: number;
  ops: ArithOp[];
  max: number;
  /** the largest share of number cells left empty */
  open: number;
}
const LEVELS: Record<Difficulty, Level> = {
  1: { eqs: 4, ops: ['+', '-'], max: 20, open: 0.5 },
  2: { eqs: 6, ops: ['+', '-', '*'], max: 40, open: 0.55 },
  3: { eqs: 8, ops: ['+', '-', '*', '/'], max: 60, open: 0.6 },
  4: { eqs: 10, ops: ['+', '-', '*', '/'], max: 80, open: 0.7 },
  5: { eqs: 12, ops: ['+', '-', '*', '/'], max: 99, open: 0.85 },
};
export const arithCrossLevel = (level: Difficulty) => LEVELS[level];
const SPAN = 7; // the lattice has 7 × 7 number places, so a board has at most 13 × 13 cells
export const ARITH_MAX_SIDE = 2 * SPAN - 1;

function layout(level: Difficulty, rng: Rng) {
  const L = LEVELS[level];
  // lattice points hold numbers; an equation takes three neighbouring points of a row or a column
  const num = new Map<number, number>();
  const used = { A: new Set<number>(), D: new Set<number>() };
  const eqs: { r: number; c: number; dir: 'A' | 'D'; op: ArithOp }[] = [];
  const at = (r: number, c: number) => r * SPAN + c;
  const pointsOf = (r: number, c: number, dir: 'A' | 'D') =>
    [0, 1, 2].map((k) => (dir === 'A' ? at(r, c + k) : at(r + k, c)));
  /** numbers for the open points of a new equation that make it true, or null */
  const fill = (op: ArithOp, known: number[]): number[] | null => {
    const options: number[][] = [];
    const [ka, kb, kc] = known;
    const low = op === '*' || op === '/' ? 2 : 1;
    for (let a = ka || 1; a <= (ka || L.max); a++)
      for (let b = kb || low; b <= (kb || L.max); b++) {
        if (b < low || ((op === '*' || op === '/') && a < 2)) continue;
        const c = calc(a, op, b);
        if (!Number.isInteger(c) || c < 1 || c > L.max || (kc && c !== kc)) continue;
        if (op === '/' && c < 2) continue;
        options.push([a, b, c]);
      }
    return options.length ? options[rng.int(0, options.length - 1)] : null;
  };
  const place = (r: number, c: number, dir: 'A' | 'D', op: ArithOp, v: number[]) => {
    pointsOf(r, c, dir).forEach((q, k) => {
      num.set(q, v[k]);
      used[dir].add(q);
    });
    eqs.push({ r, c, dir, op });
  };
  const mid = Math.floor((SPAN - 3) / 2) + rng.int(0, 1);
  const op0 = rng.pick(L.ops);
  const v0 = fill(op0, [0, 0, 0]);
  if (!v0) return null;
  place(mid, mid, 'A', op0, v0);
  for (let guard = 0; eqs.length < L.eqs && guard < 400; guard++) {
    const points = [...num.keys()];
    const q = points[rng.int(0, points.length - 1)];
    const dir = used.A.has(q) && !used.D.has(q) ? 'D' : !used.A.has(q) && used.D.has(q) ? 'A' : null;
    if (!dir) continue;
    const k = rng.int(0, 2);
    const r = Math.floor(q / SPAN) - (dir === 'D' ? k : 0);
    const c = (q % SPAN) - (dir === 'A' ? k : 0);
    if (r < 0 || c < 0 || (dir === 'A' ? c : r) + 2 >= SPAN) continue;
    const pts = pointsOf(r, c, dir);
    if (pts.some((x) => used[dir].has(x))) continue;
    // the places before and after the equation stay free, so that two equations never run into each other
    const before = dir === 'A' ? (c > 0 ? at(r, c - 1) : -1) : r > 0 ? at(r - 1, c) : -1;
    const after = dir === 'A' ? (c + 3 < SPAN ? at(r, c + 3) : -1) : r + 3 < SPAN ? at(r + 3, c) : -1;
    if (num.has(before) || num.has(after)) continue;
    const op = rng.pick(L.ops);
    const v = fill(
      op,
      pts.map((x) => num.get(x) ?? 0),
    );
    if (v) place(r, c, dir, op, v);
  }
  if (eqs.length < L.eqs) return null;
  // the board: lattice points at even rows and columns, cut to the part that is used
  const all = [...num.keys()];
  const r0 = Math.min(...all.map((q) => Math.floor(q / SPAN)));
  const c0 = Math.min(...all.map((q) => q % SPAN));
  const rows = 2 * (Math.max(...all.map((q) => Math.floor(q / SPAN))) - r0) + 1;
  const cols = 2 * (Math.max(...all.map((q) => q % SPAN)) - c0) + 1;
  const solution = new Array<number>(rows * cols).fill(0);
  for (const [q, v] of num) solution[2 * (Math.floor(q / SPAN) - r0) * cols + 2 * ((q % SPAN) - c0)] = v;
  return {
    rows,
    cols,
    solution,
    eqs: eqs
      .map((e) => ({ r: 2 * (e.r - r0), c: 2 * (e.c - c0), dir: e.dir, op: e.op }))
      .sort((a, b) => a.r - b.r || a.c - b.c || a.dir.localeCompare(b.dir)),
  };
}
const bankOf = (solution: number[], givens: number[]) =>
  solution.filter((v, i) => v > 0 && !givens[i]).sort((a, b) => a - b);

export function generateArithCross(level: Difficulty, seed: string): ArithCrossPuzzle | null {
  const rng = new Rng(`arithcross|${level}|${seed}`);
  const L = LEVELS[level];
  for (let t = 0; t < 60; t++) {
    const b = layout(level, rng);
    if (!b) continue;
    const givens = b.solution.slice();
    const cells = b.solution.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
    const most = Math.round(cells.length * L.open);
    let open = 0;
    for (const i of rng.shuffle(cells.slice())) {
      if (open >= most) break;
      givens[i] = 0;
      if (solveArithCross({ ...b, givens, bank: bankOf(b.solution, givens) }).count === 1) open++;
      else givens[i] = b.solution[i];
    }
    if (open < cells.length * (L.open - 0.15)) continue; // too few empty cells for this level
    const bank = bankOf(b.solution, givens);
    const body = `${b.rows}x${b.cols}|${b.eqs.map((e) => `${e.r}.${e.c}${e.dir}${e.op}`).join(',')}|${givens.join(',')}|${bank.join(',')}`;
    return {
      kind: 'arithcross',
      level,
      seed,
      generatorVersion: ARITHCROSS_VERSION,
      ...identity('ARC', level, body),
      ...b,
      givens,
      bank,
    };
  }
  return null;
}
