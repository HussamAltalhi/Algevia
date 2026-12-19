// Algevia 3.1 Release L (D-74): pattern recognition — number sequences with one missing term. Every sequence follows
// one rule from a declared list of families: add the same number (arithmetic), multiply by the same number
// (geometric), differences that grow by the same number (quadratic), each term the sum of the two before it
// (Fibonacci-like), or two arithmetic sequences taking turns (interleaved). A row is published only when every family
// that fits the shown terms gives the same missing value — the answer is unique within the declared families, which the
// rules text states. All arithmetic is exact (rationals). Levels: L1 4 rows (arithmetic, last term missing); L2 5 rows
// (+ geometric, any term); L3 5 rows (+ quadratic); L4 6 rows (+ Fibonacci-like, interleaved); L5 6 rows (all families,
// larger and negative numbers).
import { Rng } from '../../core/rng.ts';
import { Rat } from '../../core/rational.ts';
import type { Difficulty } from '../../core/types.ts';
import { identity, type LogicBase } from './common.ts';

export const PATTERN_VERSION = 'pattern@1.0.0';
export type Family = 'arith' | 'geom' | 'quad' | 'fib' | 'inter';
export const FAMILIES: readonly Family[] = ['arith', 'geom', 'quad', 'fib', 'inter'];
const CONF: Record<Difficulty, { rows: number; fams: Family[]; anywhere: boolean; big: boolean }> = {
  1: { rows: 4, fams: ['arith'], anywhere: false, big: false },
  2: { rows: 5, fams: ['arith', 'geom'], anywhere: true, big: false },
  3: { rows: 5, fams: ['arith', 'geom', 'quad'], anywhere: true, big: false },
  4: { rows: 6, fams: ['quad', 'fib', 'inter', 'geom'], anywhere: true, big: false },
  5: { rows: 6, fams: ['arith', 'geom', 'quad', 'fib', 'inter'], anywhere: true, big: true },
};
const LEN = 7;

export interface PatternRow {
  /** the terms, with null at the missing place */
  shown: (number | null)[];
  blank: number;
  answer: number;
  family: Family;
  /** the parameters shown after solving: arithmetic d; geometric r; quadratic second difference; interleaved d1, d2 */
  params: number[];
}
export interface PatternPuzzle extends LogicBase {
  kind: 'pattern';
  rows: PatternRow[];
  /** one value per row: the missing term */
  solution: number[];
}

/** The missing value predicted by a family from the shown terms, or null when the family does not fit them. */
export function predict(family: Family, shown: readonly (number | null)[]): Rat | null {
  const known = shown.map((v, k) => (v === null ? null : { k, v: Rat.of(v) })).filter((x) => x !== null);
  const blank = shown.indexOf(null);
  const R = (n: number) => Rat.of(n);
  switch (family) {
    case 'arith':
    case 'quad': {
      // polynomial of degree 1 or 2 through the first known terms (Lagrange), checked on the others
      const deg = family === 'arith' ? 1 : 2;
      const base = known.slice(0, deg + 1);
      const at = (x: number) => {
        let sum = R(0);
        for (const { k, v } of base) {
          let term = v;
          for (const o of base) if (o.k !== k) term = term.mul(R(x - o.k)).div(R(k - o.k));
          sum = sum.add(term);
        }
        return sum;
      };
      if (!known.every(({ k, v }) => at(k).eq(v))) return null;
      return at(blank);
    }
    case 'geom': {
      // ratio from a pair of neighbouring known terms (the first term non-zero)
      let r: Rat | null = null;
      for (let k = 0; k + 1 < shown.length && !r; k++)
        if (shown[k] !== null && shown[k + 1] !== null && shown[k] !== 0) r = R(shown[k + 1]!).div(R(shown[k]!));
      if (!r || r.isZero()) return null;
      const ratio = r;
      const ref = known[0];
      const at = (x: number) => {
        let v = ref.v;
        for (let s = ref.k; s < x; s++) v = v.mul(ratio);
        for (let s = ref.k; s > x; s--) v = v.div(ratio);
        return v;
      };
      if (!known.every(({ k, v }) => at(k).eq(v))) return null;
      return at(blank);
    }
    case 'fib': {
      // t[k] = t[k-1] + t[k-2]: the relation through the blank fixes it; every relation must hold
      let value: Rat | null = null;
      for (let k = 2; k < shown.length && value === null; k++) {
        const trio = [k - 2, k - 1, k];
        if (!trio.includes(blank)) continue;
        const get = (j: number) => R(shown[j]!);
        value =
          blank === k ? get(k - 1).add(get(k - 2)) : blank === k - 1 ? get(k).sub(get(k - 2)) : get(k).sub(get(k - 1));
      }
      if (value === null) return null;
      const full = shown.map((v, k) => (k === blank ? value! : R(v!)));
      for (let k = 2; k < full.length; k++) if (!full[k].eq(full[k - 1].add(full[k - 2]))) return null;
      return value;
    }
    case 'inter': {
      // even places and odd places are two arithmetic sequences
      const p = blank % 2;
      const own = shown.filter((_, k) => k % 2 === p);
      const other = shown.filter((_, k) => k % 2 !== p) as number[];
      if (own.filter((v) => v !== null).length < 2 || other.length < 2) return null;
      const d = other[1] - other[0];
      if (!other.every((v, i) => v === other[0] + d * i)) return null;
      return predict('arith', own);
    }
  }
}

/** Independent check of a row: the answer completes the sequence under its family, and every family that fits the
 * shown terms predicts the same value. */
export function checkPatternRow(row: Pick<PatternRow, 'shown' | 'answer' | 'family'>): boolean {
  const own = predict(row.family, row.shown);
  if (!own || !own.eq(Rat.of(row.answer))) return false;
  for (const f of FAMILIES) {
    const v = predict(f, row.shown);
    if (v && !v.eq(own)) return false;
  }
  return true;
}

function makeRow(family: Family, rng: Rng, big: boolean, anywhere: boolean): PatternRow | null {
  const s = (lo: number, hi: number) => (big && rng.bool(0.4) ? -1 : 1) * rng.int(lo, hi);
  let terms: number[];
  let params: number[] = [];
  if (family === 'arith') {
    const a = s(1, big ? 90 : 30);
    const d = rng.pick([-1, 1]) * rng.int(2, big ? 25 : 12);
    terms = Array.from({ length: LEN }, (_, k) => a + d * k);
    params = [d];
  } else if (family === 'geom') {
    const r = rng.pick(big ? [2, 3, -2, -3] : [2, 3]);
    const a = s(1, r === 3 || r === -3 ? 4 : 9);
    terms = Array.from({ length: LEN }, (_, k) => a * r ** k);
    params = [r];
  } else if (family === 'quad') {
    const a = s(1, 20);
    const d0 = rng.int(1, 9);
    const c = rng.pick([1, 2, 3, -1, -2]);
    terms = [a];
    for (let k = 1; k < LEN; k++) terms.push(terms[k - 1] + d0 + c * (k - 1));
    params = [c];
  } else if (family === 'fib') {
    terms = [s(1, 9), s(1, 12)];
    for (let k = 2; k < LEN; k++) terms.push(terms[k - 1] + terms[k - 2]);
  } else {
    const a = s(1, 30);
    const b = s(1, 30);
    const d1 = rng.pick([-1, 1]) * rng.int(2, 9);
    let d2 = rng.pick([-1, 1]) * rng.int(2, 9);
    if (d2 === d1) d2 += 1;
    terms = Array.from({ length: LEN }, (_, k) => (k % 2 === 0 ? a + d1 * (k / 2) : b + d2 * ((k - 1) / 2)));
    params = [d1, d2];
  }
  if (!big && terms.some((v) => v < 0)) return null; // negative numbers only at level 5
  const blank = anywhere ? rng.int(family === 'fib' ? 0 : 1, LEN - 1) : LEN - 1;
  const shown = terms.map((v, k) => (k === blank ? null : v));
  const row: PatternRow = { shown, blank, answer: terms[blank], family, params };
  return checkPatternRow(row) ? row : null;
}

export function generatePattern(level: Difficulty, seed: string): PatternPuzzle | null {
  const rng = new Rng(`pattern|${level}|${seed}`);
  const { rows: count, fams, anywhere, big } = CONF[level];
  const rows: PatternRow[] = [];
  const seen = new Set<string>();
  for (let tries = 0; rows.length < count && tries < 500; tries++) {
    // cycle through the level's families so every row type appears
    const row = makeRow(fams[rows.length % fams.length], rng, big, anywhere);
    if (!row) continue;
    const key = row.shown.join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(row);
  }
  if (rows.length < count) return null;
  rng.shuffle(rows);
  return {
    kind: 'pattern',
    level,
    seed,
    generatorVersion: PATTERN_VERSION,
    ...identity('PAT', level, rows.map((r) => r.shown.map((v) => v ?? '?').join(',')).join('|')),
    rows,
    solution: rows.map((r) => r.answer),
  };
}
