// Algevia 3.1 Release L (D-74): number search — find the listed numbers hidden in a grid of digits, in straight lines.
// From level 4 the list shows calculations (37 × 12, 2⁹ + 5, …): the number to find is their exact value. The grid is
// always read left to right (digits), in the directions of the level. Guarantees, checked by checkNumberSearch before a
// puzzle is returned: every target reads its digits at its recorded start and direction; every target occurs exactly
// once in the whole grid in all eight directions (so its place is unambiguous whatever the level allows); no target is
// a palindrome or contained in another target, forwards or backwards. Levels: L1 8×8 forwards and down, 6 numbers of
// 3–4 digits; L2 10×10 + diagonals, 8; L3 10×10 all directions, 9; L4 12×12 all directions, 10, as calculations;
// L5 12×12 all directions, 12 of 4–6 digits, as calculations.
import { Rng } from '../../core/rng.ts';
import type { Difficulty } from '../../core/types.ts';
import { identity, type LogicBase } from './common.ts';

export const NUMSEARCH_VERSION = 'numsearch@1.0.0';
type Dir = readonly [number, number];
const ALL: readonly Dir[] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [-1, 1],
  [0, -1],
  [-1, 0],
  [1, -1],
  [-1, -1],
];
const CONF: Record<Difficulty, { n: number; count: number; len: [number, number]; dirs: number; calc: boolean }> = {
  1: { n: 8, count: 6, len: [3, 4], dirs: 2, calc: false },
  2: { n: 10, count: 8, len: [3, 5], dirs: 4, calc: false },
  3: { n: 10, count: 9, len: [4, 5], dirs: 8, calc: false },
  4: { n: 12, count: 10, len: [3, 5], dirs: 8, calc: true },
  5: { n: 12, count: 12, len: [4, 6], dirs: 8, calc: true },
};

export interface NumberTarget {
  /** the digits to find */
  digits: string;
  /** TeX shown in the list (the number itself below level 4, a calculation from level 4) */
  tex: string;
  r: number;
  c: number;
  dr: number;
  dc: number;
}
export interface NumberSearchPuzzle extends LogicBase {
  kind: 'numsearch';
  n: number;
  /** n strings of n digits */
  grid: string[];
  targets: NumberTarget[];
  /** number of directions allowed at this level (2, 4 or 8, in the order of ALL) */
  dirs: number;
}

export const reverse = (s: string) => s.split('').reverse().join('');

/** Every place a digit string reads in the grid (all eight directions). */
export function occurrences(
  grid: readonly string[],
  digits: string,
): { r: number; c: number; dr: number; dc: number }[] {
  const n = grid.length;
  const out: { r: number; c: number; dr: number; dc: number }[] = [];
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      if (grid[r][c] !== digits[0]) continue;
      for (const [dr, dc] of ALL) {
        let k = 1;
        for (; k < digits.length; k++) {
          const rr = r + dr * k;
          const cc = c + dc * k;
          if (rr < 0 || rr >= n || cc < 0 || cc >= n || grid[rr][cc] !== digits[k]) break;
        }
        if (k === digits.length) out.push({ r, c, dr, dc });
      }
    }
  return out;
}

/** Independent check of the guarantees listed above (and that each calculation evaluates to its digits). */
export function checkNumberSearch(p: Pick<NumberSearchPuzzle, 'n' | 'grid' | 'targets'>): boolean {
  if (p.grid.length !== p.n || p.grid.some((row) => !new RegExp(`^[0-9]{${p.n}}$`).test(row))) return false;
  for (const t of p.targets) {
    if (!/^[1-9][0-9]*$/.test(t.digits) || t.digits === reverse(t.digits)) return false;
    const occ = occurrences(p.grid, t.digits);
    if (occ.length !== 1) return false;
    const o = occ[0];
    if (o.r !== t.r || o.c !== t.c || o.dr !== t.dr || o.dc !== t.dc) return false;
    if (calcValue(t.tex) !== t.digits) return false;
    for (const u of p.targets)
      if (u !== t && (u.digits.includes(t.digits) || reverse(u.digits).includes(t.digits))) return false;
  }
  return true;
}

/** Exact value of a list entry: a plain number, a × b, a + b, a − b, or a^{e} ± b (integers only). */
export function calcValue(tex: string): string | null {
  const num = /^[0-9]+$/;
  if (num.test(tex)) return BigInt(tex).toString();
  let m = /^([0-9]+) \\times ([0-9]+)$/.exec(tex);
  if (m) return (BigInt(m[1]) * BigInt(m[2])).toString();
  m = /^([0-9]+) ([+-]) ([0-9]+)$/.exec(tex);
  if (m) return (m[2] === '+' ? BigInt(m[1]) + BigInt(m[3]) : BigInt(m[1]) - BigInt(m[3])).toString();
  m = /^([0-9]+)\^\{([0-9]+)\} ([+-]) ([0-9]+)$/.exec(tex);
  if (m) {
    const p = BigInt(m[1]) ** BigInt(m[2]);
    return (m[3] === '+' ? p + BigInt(m[4]) : p - BigInt(m[4])).toString();
  }
  return null;
}

/** A calculation whose value is `value` (deterministic choice of form; all forms are integer-exact). */
function calcFor(value: number, rng: Rng): string {
  const forms: string[] = [];
  for (let a = 11; a <= 99 && forms.length < 40; a++)
    if (value % a === 0 && value / a >= 11) forms.push(`${a} \\times ${value / a}`);
  for (const base of [2, 3, 5, 7]) {
    for (let e = 3; base ** e < value; e++) {
      const d = value - base ** e;
      if (d > 0 && d < base ** e) forms.push(`${base}^{${e}} + ${d}`);
    }
  }
  const a = rng.int(Math.max(10, Math.floor(value / 3)), Math.max(11, value - 10));
  if (a < value) forms.push(`${a} + ${value - a}`);
  const k = rng.int(11, 99);
  forms.push(`${value + k} - ${k}`);
  return rng.pick(forms);
}

export function generateNumberSearch(level: Difficulty, seed: string): NumberSearchPuzzle | null {
  const rng = new Rng(`numsearch|${level}|${seed}`);
  const { n, count, len, dirs, calc } = CONF[level];
  for (let attempt = 0; attempt < 30; attempt++) {
    const cells: (string | null)[][] = Array.from({ length: n }, () => new Array<string | null>(n).fill(null));
    const owned: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
    const targets: NumberTarget[] = [];
    for (let tries = 0; targets.length < count && tries < 400; tries++) {
      const L = rng.int(len[0], len[1]);
      let digits = String(rng.int(1, 9));
      for (let k = 1; k < L; k++) digits += String(rng.int(0, 9));
      if (digits === reverse(digits)) continue;
      if (
        targets.some(
          (t) =>
            t.digits.includes(digits) ||
            reverse(t.digits).includes(digits) ||
            digits.includes(t.digits) ||
            digits.includes(reverse(t.digits)),
        )
      )
        continue;
      const [dr, dc] = ALL[rng.int(0, dirs - 1)];
      const r = rng.int(0, n - 1);
      const c = rng.int(0, n - 1);
      let fits = true;
      for (let k = 0; k < L && fits; k++) {
        const rr = r + dr * k;
        const cc = c + dc * k;
        fits = rr >= 0 && rr < n && cc >= 0 && cc < n && (cells[rr][cc] === null || cells[rr][cc] === digits[k]);
      }
      if (!fits) continue;
      for (let k = 0; k < L; k++) {
        cells[r + dr * k][c + dc * k] = digits[k];
        owned[r + dr * k][c + dc * k] = true;
      }
      targets.push({ digits, tex: digits, r, c, dr, dc });
    }
    if (targets.length < count) continue;
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) if (cells[r][c] === null) cells[r][c] = String(rng.int(0, 9));
    // re-roll free cells of any extra occurrence until every target reads exactly once
    let grid = cells.map((row) => row.join(''));
    for (let round = 0; round < 200; round++) {
      let extra = false;
      for (const t of targets) {
        for (const o of occurrences(grid, t.digits)) {
          if (o.r === t.r && o.c === t.c && o.dr === t.dr && o.dc === t.dc) continue;
          extra = true;
          const free: [number, number][] = [];
          for (let k = 0; k < t.digits.length; k++) {
            const rr = o.r + o.dr * k;
            const cc = o.c + o.dc * k;
            if (!owned[rr][cc]) free.push([rr, cc]);
          }
          if (free.length) {
            const [rr, cc] = rng.pick(free);
            cells[rr][cc] = String(rng.int(0, 9));
          }
        }
      }
      grid = cells.map((row) => row.join(''));
      if (!extra) break;
    }
    if (calc) for (const t of targets) t.tex = calcFor(Number(t.digits), rng);
    const p = { n, grid, targets };
    if (!checkNumberSearch(p)) continue;
    targets.sort((a, b) => a.digits.localeCompare(b.digits));
    return {
      kind: 'numsearch',
      level,
      seed,
      generatorVersion: NUMSEARCH_VERSION,
      ...identity('NSR', level, `${n}|${grid.join('')}|${targets.map((t) => t.tex).join(',')}`),
      n,
      grid,
      targets,
      dirs,
    };
  }
  return null;
}
