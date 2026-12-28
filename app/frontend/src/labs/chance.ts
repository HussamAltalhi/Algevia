// Probability lab (B04): Bayes' theorem with natural frequencies, and draws from an urn as a tree. Exact fractions.
import { Rat } from '../core/rational.ts';

// ---------------------------------------------------------------- Bayes
export interface Bayes {
  /** joint probabilities: with the property and a positive test, … */
  joint: { tp: Rat; fn: Rat; fp: Rat; tn: Rat };
  positive: Rat;
  /** P(property | positive); null when no test can be positive */
  ppv: Rat | null;
  /** P(property | negative); null when no test can be negative */
  missed: Rat | null;
}
export function bayes(prior: Rat, sensitivity: Rat, falsePositive: Rat): Bayes {
  const rest = Rat.ONE.sub(prior);
  const tp = prior.mul(sensitivity);
  const fp = rest.mul(falsePositive);
  const joint = { tp, fn: prior.sub(tp), fp, tn: rest.sub(fp) };
  const positive = tp.add(fp);
  const negative = Rat.ONE.sub(positive);
  return {
    joint,
    positive,
    ppv: positive.isZero() ? null : tp.div(positive),
    missed: negative.isZero() ? null : joint.fn.div(negative),
  };
}
/** Whole numbers with the given total, as near as possible to total·share: the largest remainders get the last units. */
export function wholeParts(shares: Rat[], total: number): number[] {
  const exact = shares.map((s) => s.mul(total));
  const out = exact.map((x) => Number(x.n / x.d));
  const order = exact.map((x, i) => ({ i, rest: x.sub(out[i]) })).sort((a, b) => b.rest.cmp(a.rest) || a.i - b.i);
  const left = total - out.reduce((a, b) => a + b, 0);
  for (let k = 0; k < left; k++) out[order[k].i]++;
  return out;
}

// ---------------------------------------------------------------- the urn
export const MAX_STAGES = 3;
export interface Branch {
  colour: number;
  /** probability on this branch, given the draws before it */
  p: Rat;
  /** product of the branches from the root */
  path: Rat;
  /** colours drawn so far, this one included */
  drawn: number[];
  next: Branch[];
}
/** All draws of up to three balls; branches with probability 0 are left out. Without replacement an empty urn ends it. */
export function urnTree(counts: number[], stages: number, replace: boolean): Branch[] {
  if (stages > MAX_STAGES) throw new RangeError('urnTree: too many stages');
  const grow = (left: number[], depth: number, path: Rat, drawn: number[]): Branch[] => {
    const all = left.reduce((a, b) => a + b, 0);
    if (!depth || !all) return [];
    return left.flatMap((c, colour) => {
      if (!c) return [];
      const p = Rat.of(c, all);
      const here = [...drawn, colour];
      const rest = replace ? left : left.map((x, i) => (i === colour ? x - 1 : x));
      return [{ colour, p, path: path.mul(p), drawn: here, next: grow(rest, depth - 1, path.mul(p), here) }];
    });
  };
  return grow(counts, stages, Rat.ONE, []);
}
export const leaves = (bs: Branch[]): Branch[] => bs.flatMap((b) => (b.next.length ? leaves(b.next) : [b]));

export type UrnEvent = { k: 'exactly' | 'atLeast'; colour: number; m: number } | { k: 'same' } | { k: 'different' };
export function inEvent(drawn: number[], e: UrnEvent): boolean {
  if (e.k === 'same') return drawn.every((c) => c === drawn[0]);
  if (e.k === 'different') return new Set(drawn).size === drawn.length;
  const c = drawn.filter((x) => x === e.colour).length;
  return e.k === 'exactly' ? c === e.m : c >= e.m;
}
export const eventProb = (tree: Branch[], e: UrnEvent): Rat =>
  leaves(tree)
    .filter((b) => inEvent(b.drawn, e))
    .reduce((a, b) => a.add(b.path), Rat.ZERO);
