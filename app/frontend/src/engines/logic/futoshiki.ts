// Futoshiki (Release F, D-68): fill an n×n grid with 1..n, each once per row and column, so that every inequality
// sign between two neighbouring cells holds. Generation: a random Latin square, then every given and every
// inequality is a candidate clue; clues are removed in random order while the puzzle keeps exactly one solution,
// and lower levels add some removed clues back. Levels: L1 4×4, L2 5×5, L3 5×5 (fewer clues), L4 6×6, L5 7×7
// (a minimal puzzle: no clue can be removed).
import { Rng } from '../../core/rng.ts';
import type { Difficulty } from '../../core/types.ts';
import { identity, isLatin, lowBit, popcount, randomLatin, type LogicBase } from './common.ts';

export const FUTOSHIKI_VERSION = 'futoshiki@1.0.0';
const SIZE: Record<Difficulty, number> = { 1: 4, 2: 5, 3: 5, 4: 6, 5: 7 };
const KEEP: Record<Difficulty, number> = { 1: 0.35, 2: 0.25, 3: 0.08, 4: 0.12, 5: 0 };

export interface FutoshikiPuzzle extends LogicBase {
  kind: 'futoshiki';
  n: number;
  /** 0 = empty, row-major */
  givens: number[];
  /** [a, b]: the value in cell a is less than the value in cell b (a and b are neighbours) */
  rel: [number, number][];
  solution: number[];
}

const highBit = (m: number) => 31 - Math.clz32(m);

/** Counts solutions up to `limit` (candidate masks, Latin and inequality propagation, MRV branching). */
export function solveFutoshiki(
  n: number,
  givens: readonly number[],
  rel: readonly (readonly [number, number])[],
  limit = 2,
): { count: number; solution: number[] | null } {
  const full = ((1 << (n + 1)) - 1) & ~1;
  const start = givens.map((v) => (v ? 1 << v : full));
  let count = 0;
  let first: number[] | null = null;
  const propagate = (c: number[]): boolean => {
    for (let changed = true; changed;) {
      changed = false;
      for (let i = 0; i < n * n; i++) {
        if (c[i] === 0) return false;
        if (popcount(c[i]) !== 1) continue;
        const r = Math.floor(i / n);
        const col = i % n;
        for (let k = 0; k < n; k++) {
          for (const j of [r * n + k, k * n + col]) {
            if (j === i || !(c[j] & c[i])) continue;
            c[j] &= ~c[i];
            if (c[j] === 0) return false;
            changed = true;
          }
        }
      }
      for (const [a, b] of rel) {
        const na = c[a] & ((1 << highBit(c[b])) - 1);
        const nb = c[b] & ~((1 << (lowBit(c[a]) + 1)) - 1);
        if (na === 0 || nb === 0) return false;
        if (na !== c[a] || nb !== c[b]) {
          c[a] = na;
          c[b] = nb;
          changed = true;
        }
      }
      // hidden singles per row and column
      for (let u = 0; u < 2 * n; u++) {
        for (let d = 1; d <= n; d++) {
          let at = -1;
          let seen = 0;
          for (let k = 0; k < n; k++) {
            const j = u < n ? u * n + k : k * n + (u - n);
            if (c[j] & (1 << d)) {
              seen++;
              at = j;
            }
          }
          if (seen === 0) return false;
          if (seen === 1 && c[at] !== 1 << d) {
            c[at] = 1 << d;
            changed = true;
          }
        }
      }
    }
    return true;
  };
  const rec = (c: number[]) => {
    if (count >= limit || !propagate(c)) return;
    let best = -1;
    for (let i = 0; i < n * n; i++)
      if (popcount(c[i]) > 1 && (best < 0 || popcount(c[i]) < popcount(c[best]))) best = i;
    if (best < 0) {
      count++;
      if (!first) first = c.map(lowBit);
      return;
    }
    for (let m = c[best]; m && count < limit; m &= m - 1) {
      const next = c.slice();
      next[best] = m & -m;
      rec(next);
    }
  };
  rec(start);
  return { count, solution: first };
}

/** Independent check of a filled grid against the rules (Latin square, givens, every inequality). */
export function checkFutoshiki(p: Pick<FutoshikiPuzzle, 'n' | 'givens' | 'rel'>, values: readonly number[]): boolean {
  if (!isLatin(values, p.n)) return false;
  if (p.givens.some((g, i) => g !== 0 && values[i] !== g)) return false;
  return p.rel.every(([a, b]) => values[a] < values[b]);
}

export function generateFutoshiki(level: Difficulty, seed: string): FutoshikiPuzzle {
  const rng = new Rng(`futoshiki|${level}|${seed}`);
  const n = SIZE[level];
  const solution = randomLatin(n, (lo, hi) => rng.int(lo, hi));
  type Clue = { t: 'g'; i: number } | { t: 'r'; a: number; b: number };
  const all: Clue[] = [];
  for (let i = 0; i < n * n; i++) all.push({ t: 'g', i });
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      const i = r * n + c;
      for (const j of [c + 1 < n ? i + 1 : -1, r + 1 < n ? i + n : -1])
        if (j >= 0) all.push(solution[i] < solution[j] ? { t: 'r', a: i, b: j } : { t: 'r', a: j, b: i });
    }
  rng.shuffle(all);
  const kept = new Set(all);
  const build = (set: Set<Clue>) => {
    const givens = new Array<number>(n * n).fill(0);
    const rel: [number, number][] = [];
    for (const k of set) {
      if (k.t === 'g') givens[k.i] = solution[k.i];
      else rel.push([k.a, k.b]);
    }
    return { givens, rel };
  };
  const removed: Clue[] = [];
  for (const k of all) {
    kept.delete(k);
    const { givens, rel } = build(kept);
    if (solveFutoshiki(n, givens, rel).count === 1) removed.push(k);
    else kept.add(k);
  }
  // easier levels: put back a share of the removed clues, inequalities first (they keep the puzzle a Futoshiki)
  const back = Math.round(removed.length * KEEP[level]);
  removed.sort((x, y) => (x.t === y.t ? 0 : x.t === 'r' ? -1 : 1));
  for (const k of removed.slice(0, back)) kept.add(k);
  const { givens, rel } = build(kept);
  rel.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const body = `${n}|${givens.join('')}|${rel.map((x) => x.join('<')).join(',')}`;
  return {
    kind: 'futoshiki',
    level,
    seed,
    generatorVersion: FUTOSHIKI_VERSION,
    ...identity('FUT', level, body),
    n,
    givens,
    rel,
    solution,
  };
}
