// Algevia 3.1 Release L (D-74): logic grid — m people sit in seats numbered 1..m; each has exactly one item of every
// category (colour, pet, fruit, subject). From the clues, decide which item of each category belongs to each seat.
// Generation: random items and assignment, a pool of true clues (same seat, different seats, seat number, neighbours,
// directly before, somewhere before), then clues are removed (seat-number clues first) while the solver still finds
// exactly one solution; a removal is kept only when the solver finishes. Items are stored as ids and shown through the
// i18n strings in both languages. Levels: L1 3 seats × 2 categories, L2 4 × 3, L3 4 × 4, L4 5 × 3, L5 5 × 4.
import { Rng } from '../../core/rng.ts';
import type { Difficulty } from '../../core/types.ts';
import { identity, lowBit, popcount, type LogicBase } from './common.ts';

export const LOGICGRID_VERSION = 'logicgrid@1.0.0';
export const LG_CATEGORIES = {
  name: ['sara', 'omar', 'lina', 'adam', 'huda', 'karim'],
  colour: ['red', 'blue', 'green', 'yellow', 'white', 'black'],
  pet: ['cat', 'dog', 'bird', 'fish', 'rabbit', 'turtle'],
  fruit: ['apple', 'banana', 'grape', 'orange', 'mango', 'fig'],
  subject: ['maths', 'science', 'history', 'art', 'music', 'sport'],
} as const;
export type LgCategory = keyof typeof LG_CATEGORIES;
const ORDER: LgCategory[] = ['name', 'colour', 'pet', 'fruit', 'subject'];
const CONF: Record<Difficulty, { m: number; k: number }> = {
  1: { m: 3, k: 2 },
  2: { m: 4, k: 3 },
  3: { m: 4, k: 4 },
  4: { m: 5, k: 3 },
  5: { m: 5, k: 4 },
};
const NODE_BUDGET = 20_000;

/** An item: category index (into `cats`) and item index (into that category's `items`). */
export type Ref = [number, number];
export type Clue =
  { t: 'same' | 'not' | 'next' | 'right' | 'before'; a: Ref; b: Ref } | { t: 'at' | 'notAt'; a: Ref; p: number };

export interface LogicGridPuzzle extends LogicBase {
  kind: 'logicgrid';
  m: number;
  cats: { id: LgCategory; items: string[] }[];
  clues: Clue[];
  /** solution[c * m + seat] = item index + 1 */
  solution: number[];
}

/** Independent check: every category row is a permutation of its items, and every clue holds. */
export function checkLogicGrid(
  p: { m: number; cats: readonly unknown[]; clues: readonly Clue[] },
  vals: readonly number[],
): boolean {
  const { m } = p;
  const k = p.cats.length;
  if (vals.length !== k * m) return false;
  const seat: number[][] = [];
  for (let c = 0; c < k; c++) {
    const s = new Array<number>(m).fill(-1);
    for (let q = 0; q < m; q++) {
      const v = vals[c * m + q];
      if (!Number.isInteger(v) || v < 1 || v > m || s[v - 1] !== -1) return false;
      s[v - 1] = q;
    }
    seat.push(s);
  }
  const at = (r: Ref) => seat[r[0]][r[1]];
  return p.clues.every((cl) => {
    switch (cl.t) {
      case 'same':
        return at(cl.a) === at(cl.b);
      case 'not':
        return at(cl.a) !== at(cl.b);
      case 'next':
        return Math.abs(at(cl.a) - at(cl.b)) === 1;
      case 'right':
        return at(cl.b) === at(cl.a) + 1;
      case 'before':
        return at(cl.a) < at(cl.b);
      case 'at':
        return at(cl.a) === cl.p;
      case 'notAt':
        return at(cl.a) !== cl.p;
    }
  });
}

/**
 * Narrows the seats of every item (d: bit masks, changed in place) by the given clues and by "one item per seat and
 * category" until nothing changes; false when an item has no seat left.
 */
export function narrowSeats(m: number, k: number, clues: readonly Clue[], d: number[]): boolean {
  const full = (1 << m) - 1;
  const idx = (r: Ref) => r[0] * m + r[1];
  const highBit = (x: number) => 31 - Math.clz32(x);
  const near = (x: number) => ((x << 1) | (x >> 1)) & full;
  for (let changed = true; changed;) {
    changed = false;
    const set = (i: number, v: number) => {
      if (v !== d[i]) {
        d[i] = v;
        changed = true;
      }
    };
    for (const cl of clues) {
      const a = idx(cl.a);
      if ('p' in cl) set(a, cl.t === 'at' ? d[a] & (1 << cl.p) : d[a] & ~(1 << cl.p));
      else {
        const b = idx(cl.b);
        if (cl.t === 'same') {
          set(a, d[a] & d[b]);
          set(b, d[a] & d[b]);
        } else if (cl.t === 'not') {
          if (popcount(d[a]) === 1) set(b, d[b] & ~d[a]);
          if (popcount(d[b]) === 1) set(a, d[a] & ~d[b]);
        } else if (cl.t === 'next') {
          set(a, d[a] & near(d[b]));
          set(b, d[b] & near(d[a]));
        } else if (cl.t === 'right') {
          set(b, d[b] & (d[a] << 1) & full);
          set(a, d[a] & (d[b] >> 1));
        } else {
          // before: seat(a) < seat(b)
          if (d[b]) set(a, d[a] & ((1 << highBit(d[b])) - 1));
          if (d[a]) set(b, d[b] & ~((1 << (lowBit(d[a]) + 1)) - 1));
        }
      }
      if (d[a] === 0) return false;
    }
    // every category: each seat holds exactly one item
    for (let c = 0; c < k; c++) {
      for (let i = 0; i < m; i++) {
        const x = d[c * m + i];
        if (x === 0) return false;
        if (popcount(x) === 1)
          for (let j = 0; j < m; j++) if (j !== i && d[c * m + j] & x) set(c * m + j, d[c * m + j] & ~x);
      }
      for (let q = 0; q < m; q++) {
        let who = -1;
        let seen = 0;
        for (let i = 0; i < m; i++)
          if (d[c * m + i] & (1 << q)) {
            seen++;
            who = i;
          }
        if (seen === 0) return false;
        if (seen === 1) set(c * m + who, 1 << q);
      }
    }
  }
  return true;
}

/** Counts solutions up to `limit`: seat domains (bitmasks) per item, propagation, smallest-domain branching. */
export function solveLogicGrid(
  m: number,
  k: number,
  clues: readonly Clue[],
  limit = 2,
  budget = Infinity,
): { count: number; solution: number[] | null; exhausted: boolean } {
  const full = (1 << m) - 1;
  const start = new Array<number>(k * m).fill(full);
  let count = 0;
  let first: number[] | null = null;
  let nodes = 0;
  let exhausted = false;
  const propagate = (d: number[]) => narrowSeats(m, k, clues, d);
  const rec = (d: number[]) => {
    if (count >= limit || exhausted) return;
    if (++nodes > budget) {
      exhausted = true;
      return;
    }
    if (!propagate(d)) return;
    let best = -1;
    for (let i = 0; i < d.length; i++)
      if (popcount(d[i]) > 1 && (best < 0 || popcount(d[i]) < popcount(d[best]))) best = i;
    if (best < 0) {
      // a full assignment: confirm with the rule checker (propagation is not complete for every clue type)
      const vals = new Array<number>(k * m);
      for (let c = 0; c < k; c++) for (let i = 0; i < m; i++) vals[c * m + lowBit(d[c * m + i])] = i + 1;
      if (!checkLogicGrid({ m, cats: new Array<null>(k).fill(null), clues }, vals)) return;
      count++;
      if (!first) first = vals;
      return;
    }
    for (let x = d[best]; x && count < limit && !exhausted; x &= x - 1) {
      const next = d.slice();
      next[best] = x & -x;
      rec(next);
    }
  };
  rec(start);
  return { count, solution: first, exhausted };
}

export function generateLogicGrid(level: Difficulty, seed: string): LogicGridPuzzle | null {
  const rng = new Rng(`logicgrid|${level}|${seed}`);
  const { m, k } = CONF[level];
  const chosen = ['name' as LgCategory, ...rng.shuffle(ORDER.slice(1)).slice(0, k - 1)];
  const cats = chosen.map((id) => ({
    id,
    items: rng
      .shuffle([...LG_CATEGORIES[id]])
      .slice(0, m)
      .sort(),
  }));
  // seatOf[c][i]: the seat of item i of category c
  const seatOf = cats.map(() => rng.shuffle(Array.from({ length: m }, (_, q) => q)));
  const refs: Ref[] = [];
  for (let c = 0; c < k; c++) for (let i = 0; i < m; i++) refs.push([c, i]);
  const s = (r: Ref) => seatOf[r[0]][r[1]];
  const pool: Clue[] = [];
  for (const a of refs) {
    pool.push({ t: 'at', a, p: s(a) });
    for (const b of refs) {
      if (b[0] <= a[0] && !(b[0] === a[0] && b[1] > a[1])) continue;
      if (a[0] !== b[0] && s(a) === s(b)) pool.push({ t: 'same', a, b });
      if (a[0] !== b[0] && s(a) !== s(b) && rng.bool(0.35)) pool.push({ t: 'not', a, b });
      if (Math.abs(s(a) - s(b)) === 1 && rng.bool(0.5)) pool.push({ t: 'next', a, b });
      if (s(b) === s(a) + 1 && rng.bool(0.5)) pool.push({ t: 'right', a, b });
      if (s(a) === s(b) + 1 && rng.bool(0.5)) pool.push({ t: 'right', a: b, b: a });
      if (s(a) < s(b) - 1 && rng.bool(0.4)) pool.push({ t: 'before', a, b });
      if (s(b) < s(a) - 1 && rng.bool(0.4)) pool.push({ t: 'before', a: b, b: a });
    }
    if (rng.bool(0.25)) pool.push({ t: 'notAt', a, p: (s(a) + rng.int(1, m - 1)) % m });
  }
  // de-duplicate (the same statement may be drawn twice)
  const seen = new Set<string>();
  let kept = pool.filter((c) => {
    const key = JSON.stringify(c);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const order = rng.shuffle(kept.slice()).sort((x, y) => (x.t === 'at' ? 0 : 1) - (y.t === 'at' ? 0 : 1));
  for (const cl of order) {
    const trial = kept.filter((x) => x !== cl);
    const r = solveLogicGrid(m, k, trial, 2, NODE_BUDGET);
    if (!r.exhausted && r.count === 1) kept = trial;
  }
  const solution = new Array<number>(k * m);
  for (let c = 0; c < k; c++) for (let i = 0; i < m; i++) solution[c * m + seatOf[c][i]] = i + 1;
  const clues = rng.shuffle(kept);
  const p = { m, cats, clues };
  if (!checkLogicGrid(p, solution) || solveLogicGrid(m, k, clues).count !== 1) return null;
  return {
    kind: 'logicgrid',
    level,
    seed,
    generatorVersion: LOGICGRID_VERSION,
    ...identity('LGR', level, JSON.stringify(p)),
    m,
    cats,
    clues,
    solution,
  };
}
