// Cryptarithms (Release F, D-68): every letter stands for a different digit, no number starts with 0, and the sum
// (or difference) is correct. The words are not words: letters are drawn at random from a fixed alphabet (Latin
// or Arabic, chosen by the interface language), so no third-party puzzle collection is involved. Generation: random
// numbers give the equation; when it has more than one solution, the letter whose digit differs between two
// solutions is revealed, until exactly one solution remains; of several candidates the one needing the fewest
// revealed letters is kept. Levels: L1 two 2-digit numbers, L2 two 3-digit numbers, L3 a 4-digit and a 3- or
// 4-digit number, L4 a subtraction of 4-digit numbers, L5 three 3- or 4-digit numbers.
import { Rng } from '../../core/rng.ts';
import type { Difficulty } from '../../core/types.ts';
import { identity, type LogicBase } from './common.ts';

export const CRYPTARITHM_VERSION = 'cryptarithm@1.0.0';
/** 20 letters per alphabet; a puzzle stores pool indices, so the same puzzle reads the same in both languages. */
export const LETTERS = {
  en: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'K', 'L', 'M', 'N', 'P', 'R', 'S', 'T', 'U', 'W', 'X', 'Y'],
  ar: ['ا', 'ب', 'ت', 'ج', 'ح', 'د', 'ر', 'س', 'ش', 'ص', 'ط', 'ع', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'هـ', 'ي'],
} as const;

export interface CryptarithmPuzzle extends LogicBase {
  kind: 'cryptarithm';
  op: '+' | '-';
  /** letter ids per number, most significant first: the operands in order, then the result */
  terms: number[][];
  /** pool index (into LETTERS.en / LETTERS.ar) of each letter id */
  pool: number[];
  /** the letters themselves, by letter id (puzzle editor, D-88); absent = the letters of the pool */
  letters?: string[];
  /** digit of each letter id given in advance, or -1 */
  givens: number[];
  /** digit of each letter id */
  solution: number[];
}

/** The letter shown for a letter id. */
export const letterOf = (p: Pick<CryptarithmPuzzle, 'pool' | 'letters'>, id: number, lang: 'ar' | 'en') =>
  p.letters?.[id] ?? LETTERS[lang][p.pool[id]];

const NUM = (terms: number[][], digits: readonly number[]) =>
  terms.map((t) => t.reduce((acc, l) => acc * 10 + digits[l], 0));

/** Independent check: distinct digits, no leading zero, givens kept, and the equation true. */
export function checkCryptarithm(
  p: Pick<CryptarithmPuzzle, 'op' | 'terms' | 'givens'>,
  digits: readonly number[],
): boolean {
  if (digits.length !== p.givens.length) return false;
  if (digits.some((d) => !Number.isInteger(d) || d < 0 || d > 9)) return false;
  if (new Set(digits).size !== digits.length) return false;
  if (p.givens.some((g, i) => g >= 0 && digits[i] !== g)) return false;
  if (p.terms.some((t) => t.length > 1 && digits[t[0]] === 0)) return false;
  const v = NUM(p.terms, digits);
  const res = v[v.length - 1];
  const ops = v.slice(0, -1);
  return p.op === '+' ? ops.reduce((a, b) => a + b, 0) === res : ops[0] - ops[1] === res;
}

/**
 * Counts solutions up to `limit` column by column from the units, assigning each letter when its column is reached
 * (a difference A − B = R is solved as B + R = A).
 */
export function solveCryptarithm(
  p: Pick<CryptarithmPuzzle, 'op' | 'terms' | 'givens'>,
  limit = 2,
): { count: number; solutions: number[][] } {
  const addends = p.op === '+' ? p.terms.slice(0, -1) : [p.terms[1], p.terms[2]];
  const result = p.op === '+' ? p.terms[p.terms.length - 1] : p.terms[0];
  const digit = p.givens.slice();
  const usedDigit = new Array<boolean>(10).fill(false);
  for (const g of digit) if (g >= 0) usedDigit[g] = true;
  const leading = new Set<number>();
  for (const t of [...addends, result]) if (t.length > 1) leading.add(t[0]);
  if ([...leading].some((l) => digit[l] === 0)) return { count: 0, solutions: [] };
  const width = Math.max(result.length, ...addends.map((a) => a.length));
  const at = (t: number[], col: number) => (col < t.length ? t[t.length - 1 - col] : -1);
  const solutions: number[][] = [];
  const colLetters = (col: number) => [...addends.map((a) => at(a, col)), at(result, col)].filter((l) => l >= 0);
  const rec = (col: number, carry: number, pending: number[]) => {
    if (solutions.length >= limit) return;
    if (pending.length > 0) {
      const l = pending[0];
      const rest = pending.slice(1);
      if (digit[l] >= 0) return rec(col, carry, rest);
      for (let d = leading.has(l) ? 1 : 0; d <= 9; d++) {
        if (usedDigit[d]) continue;
        digit[l] = d;
        usedDigit[d] = true;
        rec(col, carry, rest);
        usedDigit[d] = false;
        digit[l] = -1;
        if (solutions.length >= limit) return;
      }
      return;
    }
    if (col === width) {
      if (carry === 0 && digit.every((d) => d >= 0)) solutions.push(digit.slice());
      return;
    }
    let s = carry;
    for (const a of addends) {
      const l = at(a, col);
      if (l >= 0) s += digit[l];
    }
    const r = at(result, col);
    const rd = r >= 0 ? digit[r] : 0;
    if (s % 10 !== rd) return;
    const nextCol = col + 1;
    rec(nextCol, Math.floor(s / 10), nextCol < width ? colLetters(nextCol) : []);
  };
  rec(0, 0, colLetters(0));
  return { count: solutions.length, solutions };
}

interface Shape {
  op: '+' | '-';
  lens: [number, number][];
}
const SHAPES: Record<Difficulty, Shape> = {
  1: {
    op: '+',
    lens: [
      [2, 2],
      [2, 2],
    ],
  },
  2: {
    op: '+',
    lens: [
      [3, 3],
      [3, 3],
    ],
  },
  3: {
    op: '+',
    lens: [
      [4, 4],
      [3, 4],
    ],
  },
  4: {
    op: '-',
    lens: [
      [4, 4],
      [3, 4],
    ],
  },
  5: {
    op: '+',
    lens: [
      [3, 4],
      [3, 4],
      [3, 4],
    ],
  },
};

function attempt(level: Difficulty, rng: Rng) {
  const shape = SHAPES[level];
  const nums = shape.lens.map(([lo, hi]) => {
    const len = rng.int(lo, hi);
    return rng.int(10 ** (len - 1), 10 ** len - 1);
  });
  if (shape.op === '-') {
    nums.sort((a, b) => b - a);
    if (nums[0] === nums[1]) return null;
  }
  const result = shape.op === '+' ? nums.reduce((a, b) => a + b, 0) : nums[0] - nums[1];
  if (shape.op === '-' && result < 10) return null;
  const strs = [...nums, result].map(String);
  const used = [...new Set(strs.join(''))].map(Number);
  // letter ids in order of first appearance; each letter is one digit
  const idOf = new Map<number, number>();
  for (const ch of strs.join('')) if (!idOf.has(Number(ch))) idOf.set(Number(ch), idOf.size);
  const terms = strs.map((s) => [...s].map((ch) => idOf.get(Number(ch))!));
  const solution = new Array<number>(used.length);
  for (const [d, id] of idOf) solution[id] = d;
  const givens = new Array<number>(used.length).fill(-1);
  const p = { op: shape.op, terms, givens };
  for (let guard = 0; guard <= used.length; guard++) {
    const r = solveCryptarithm(p, 2);
    if (r.count === 1) return { ...p, solution };
    // reveal the first letter (in order of appearance) whose digit differs between two solutions
    const [s1, s2] = r.solutions;
    const pick = s1.findIndex((d, i) => d !== s2[i]);
    givens[pick] = solution[pick];
  }
  return null;
}

export function generateCryptarithm(level: Difficulty, seed: string, candidates = 24): CryptarithmPuzzle | null {
  const rng = new Rng(`cryptarithm|${level}|${seed}`);
  let best: ReturnType<typeof attempt> = null;
  for (let i = 0; i < candidates * 4 && i < 400; i++) {
    const a = attempt(level, rng);
    if (!a) continue;
    const g = a.givens.filter((x) => x >= 0).length;
    if (!best || g < best.givens.filter((x) => x >= 0).length) best = a;
    if (g === 0 || --candidates <= 0) break;
  }
  if (!best) return null;
  const pool = rng.shuffle(Array.from({ length: 20 }, (_, i) => i)).slice(0, best.solution.length);
  const body = `${best.op}|${best.terms.map((t) => t.join('.')).join(',')}|${best.givens.join(',')}|${pool.join(',')}`;
  return {
    kind: 'cryptarithm',
    level,
    seed,
    generatorVersion: CRYPTARITHM_VERSION,
    ...identity('CRY', level, body),
    ...best,
    pool,
  };
}
