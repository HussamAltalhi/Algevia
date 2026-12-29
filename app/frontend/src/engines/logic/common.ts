// Algevia 3.0 Release F (D-63, D-68): original logic puzzles generated in the browser. Every engine follows the
// same contract:
//   - generate(level, seed) is deterministic: the same level and seed give the same puzzle (its fingerprint);
//   - the stored solution satisfies an independent rule checker (`check*`), which reads only the rules, never the
//     generator or the solver;
//   - a solver counts solutions up to two; a puzzle is published only when it has exactly one;
//   - a level is defined by size and clue density (documented per engine), not by a claim of human difficulty.
import { fnv1a64 } from '../../core/rng.ts';
import type { Difficulty } from '../../core/types.ts';

export type LogicKind =
  | 'kakuro'
  | 'nonogram'
  | 'cages'
  | 'futoshiki'
  | 'magic'
  | 'cryptarithm'
  // Algevia 3.1 Release L (D-74): group B (number and reasoning puzzles) and group C (games)
  | 'numberpath'
  | 'consecutive'
  | 'numsearch'
  | 'logicgrid'
  | 'pattern'
  | 'mines'
  | 'sliding'
  | 'memory'
  // Algevia 4.0 Release Y (D-88): group D (words, numbers and chess)
  | 'chess'
  | 'cryptogram'
  | 'anagram'
  | 'arithcross'
  | 'mental';
/** The groups: A (Release F), B (number and reasoning), C (games), D (Release Y); the page shows them in this order. */
export const LOGIC_GROUPS: readonly { id: 'a' | 'b' | 'c' | 'd'; kinds: readonly LogicKind[] }[] = [
  { id: 'a', kinds: ['kakuro', 'nonogram', 'cages', 'futoshiki', 'magic', 'cryptarithm'] },
  { id: 'b', kinds: ['numberpath', 'consecutive', 'numsearch', 'logicgrid', 'pattern'] },
  { id: 'c', kinds: ['mines', 'sliding', 'memory'] },
  { id: 'd', kinds: ['chess', 'cryptogram', 'anagram', 'arithcross', 'mental'] },
];
/** Kinds whose content depends on a language: the puzzle records it, and the page lets the player choose it. */
export const LANGUAGE_KINDS: readonly LogicKind[] = ['cryptogram', 'anagram'];
export const LOGIC_KINDS: readonly LogicKind[] = LOGIC_GROUPS.flatMap((g) => g.kinds);
/** Kinds the PDF Workbook can print (D-62, D-69; the Release L boards since D-75; four kinds of Release Y, D-88).
 *  Screen-only: sliding and memory, which are moves and not a board to fill, and mental arithmetic, because exercises in
 *  mathematics are never exported as PDF (D-62). */
export const PRINTABLE_KINDS = [
  'kakuro',
  'nonogram',
  'cages',
  'futoshiki',
  'magic',
  'cryptarithm',
  'numberpath',
  'consecutive',
  'numsearch',
  'logicgrid',
  'pattern',
  'mines',
  'chess',
  'cryptogram',
  'anagram',
  'arithcross',
] as const;
export type PrintableKind = (typeof PRINTABLE_KINDS)[number];

export interface LogicBase {
  kind: LogicKind;
  id: string;
  level: Difficulty;
  seed: string;
  generatorVersion: string;
  fingerprint: string;
  /** made in the puzzle editor (D-88): the id of the stored puzzle; absent on generated puzzles */
  custom?: string;
}

/** Bit count of a small mask. */
export function popcount(m: number): number {
  let c = 0;
  while (m) {
    m &= m - 1;
    c++;
  }
  return c;
}

/** Lowest set bit index of a non-zero mask. */
export function lowBit(m: number): number {
  return 31 - Math.clz32(m & -m);
}

export function identity(prefix: string, level: Difficulty, body: string): { id: string; fingerprint: string } {
  const fingerprint = fnv1a64(`${prefix}|${body}`);
  return { id: `${prefix}-L${level}-${fingerprint.slice(0, 8).toUpperCase()}`, fingerprint };
}

/** Random Latin square of order n (randomised backtracking; n ≤ 9 is instant). */
export function randomLatin(n: number, next: (lo: number, hi: number) => number): number[] {
  const g = new Array<number>(n * n).fill(0);
  const rows = new Array<number>(n).fill(0);
  const cols = new Array<number>(n).fill(0);
  const fill = (i: number): boolean => {
    if (i === n * n) return true;
    const r = Math.floor(i / n);
    const c = i % n;
    const digits = Array.from({ length: n }, (_, k) => k + 1);
    for (let k = n - 1; k > 0; k--) {
      const j = next(0, k);
      [digits[k], digits[j]] = [digits[j], digits[k]];
    }
    for (const d of digits) {
      const b = 1 << d;
      if (rows[r] & b || cols[c] & b) continue;
      g[i] = d;
      rows[r] |= b;
      cols[c] |= b;
      if (fill(i + 1)) return true;
      rows[r] &= ~b;
      cols[c] &= ~b;
    }
    g[i] = 0;
    return false;
  };
  fill(0);
  return g;
}

/** Independent Latin-square check: every row and column holds 1..n exactly once. */
export function isLatin(g: readonly number[], n: number): boolean {
  if (g.length !== n * n) return false;
  for (let r = 0; r < n; r++) {
    let rm = 0;
    let cm = 0;
    for (let c = 0; c < n; c++) {
      const a = g[r * n + c];
      const b = g[c * n + r];
      if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || a > n || b < 1 || b > n) return false;
      rm |= 1 << a;
      cm |= 1 << b;
    }
    const full = ((1 << (n + 1)) - 1) & ~1;
    if (rm !== full || cm !== full) return false;
  }
  return true;
}
