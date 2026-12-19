// Algevia 3.1 Release L (D-74): memory pairs — turn two cards at a time and find the pairs whose values are equal: an
// expression and its value (7 × 8 and 56, 2³ and 8, 3/4 and 0.75, …). Every pair is checked with exact rational
// arithmetic, and no two pairs share a value, so each card has exactly one partner. Levels: L1 6 pairs of products,
// L2 8 pairs (sums and products), L3 10 (powers and squares), L4 12 (fractions and decimals), L5 15 (mixed).
import { Rng } from '../../core/rng.ts';
import { Rat } from '../../core/rational.ts';
import type { Difficulty } from '../../core/types.ts';
import { identity, type LogicBase } from './common.ts';

export const MEMORY_VERSION = 'memory@1.0.0';
const PAIRS: Record<Difficulty, number> = { 1: 6, 2: 8, 3: 10, 4: 12, 5: 15 };

/** One face of a card: an expression with its exact value written as "p/q". */
export interface Face {
  /** TeX shown on the card */
  tex: string;
  /** the exact value, "p" or "p/q" in lowest terms */
  value: string;
}
export interface MemoryPuzzle extends LogicBase {
  kind: 'memory';
  /** the cards in table order; card i and card partner[i] form a pair */
  cards: Face[];
  partner: number[];
  /** columns of the table */
  cols: number;
}

type Maker = (rng: Rng) => [string, Rat];
const prod: Maker = (rng) => {
  const a = rng.int(2, 9);
  const b = rng.int(2, 9);
  return [`${a} \\times ${b}`, Rat.of(a * b)];
};
const sum: Maker = (rng) => {
  const a = rng.int(11, 49);
  const b = rng.int(11, 49);
  return [`${a} + ${b}`, Rat.of(a + b)];
};
const power: Maker = (rng) => {
  const a = rng.int(2, 5);
  const e = rng.int(2, a === 2 ? 6 : 3);
  return [`${a}^{${e}}`, Rat.of(a ** e)];
};
const root: Maker = (rng) => {
  const a = rng.int(2, 15);
  return [`\\sqrt{${a * a}}`, Rat.of(a)];
};
const frac: Maker = (rng) => {
  const d = rng.pick([2, 4, 5, 8, 10, 20, 25]);
  const n = rng.int(1, d - 1);
  return [`\\frac{${n}}{${d}}`, Rat.of(n, d)];
};
const pct: Maker = (rng) => {
  const p = rng.pick([10, 20, 25, 50, 75]);
  const x = rng.pick([20, 40, 60, 80, 120, 200]);
  return [`${p}\\%\\ \\text{of}\\ ${x}`, Rat.of(p * x, 100)];
};
const MAKERS: Record<Difficulty, Maker[]> = {
  1: [prod],
  2: [prod, sum],
  3: [power, root, prod],
  4: [frac],
  5: [prod, sum, power, root, frac, pct],
};

/** A decimal or integer written exactly (only terminating decimals are produced). */
export function valueTex(v: Rat): string {
  if (v.d === 1n) return v.n.toString();
  let pow = 1n;
  let digits = 0;
  while (pow % v.d !== 0n) {
    if (digits >= 12) throw new RangeError(`valueTex: ${v.toString()} has no terminating decimal`);
    pow *= 10n;
    digits++;
  }
  const scaled = (v.n * pow) / v.d;
  const abs = (scaled < 0n ? -scaled : scaled).toString().padStart(digits + 1, '0');
  return `${scaled < 0n ? '-' : ''}${abs.slice(0, abs.length - digits)}.${abs.slice(abs.length - digits)}`;
}

/** Independent check: every card has exactly one partner, partners are mutual, and their values are equal. */
export function checkMemory(p: Pick<MemoryPuzzle, 'cards' | 'partner'>): boolean {
  const n = p.cards.length;
  if (n % 2 || p.partner.length !== n) return false;
  const values = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const j = p.partner[i];
    if (j === i || p.partner[j] !== i || p.cards[i].value !== p.cards[j].value) return false;
    values.set(p.cards[i].value, (values.get(p.cards[i].value) ?? 0) + 1);
  }
  return [...values.values()].every((c) => c === 2);
}

export function generateMemory(level: Difficulty, seed: string): MemoryPuzzle | null {
  const rng = new Rng(`memory|${level}|${seed}`);
  const pairs: [Face, Face][] = [];
  const used = new Set<string>();
  for (let tries = 0; pairs.length < PAIRS[level] && tries < 2000; tries++) {
    const [tex, v] = rng.pick(MAKERS[level])(rng);
    const key = v.toString();
    if (used.has(key)) continue;
    used.add(key);
    pairs.push([
      { tex, value: key },
      { tex: valueTex(v), value: key },
    ]);
  }
  if (pairs.length < PAIRS[level]) return null;
  const order = rng.shuffle(Array.from({ length: pairs.length * 2 }, (_, k) => k));
  const cards = order.map((k) => pairs[k >> 1][k & 1]);
  const partner = order.map((k) => order.indexOf(k ^ 1));
  const body = cards.map((c) => c.tex).join('|');
  return {
    kind: 'memory',
    level,
    seed,
    generatorVersion: MEMORY_VERSION,
    ...identity('MEM', level, body),
    cards,
    partner,
    cols: cards.length <= 12 ? 4 : cards.length <= 20 ? 5 : 6,
  };
}
