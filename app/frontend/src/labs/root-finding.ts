// B14: bisection, Newton, secant and fixed-point iteration with every iterate, and the reason why each one stopped.
import { bisect, type F } from '../viz/numeric.ts';

export const MAX_ITERATIONS = 50;
/** steps: all steps done · zero: arrived (to the last digit) · stuck: the value no longer changes, but is no zero ·
 *  noChange: equal signs at both ends · flat: horizontal tangent or chord · cycle: an earlier value has come again ·
 *  far: beyond ±10⁸ · gap: not defined there · jump: the sign changes, but at a jump, a pole or a gap */
export type End = 'steps' | 'zero' | 'stuck' | 'noChange' | 'flat' | 'cycle' | 'far' | 'gap' | 'jump';
export interface Track {
  /** the starting values first (bisection: the first midpoint) */
  xs: number[];
  end: End;
  /** cycle: how many values repeat */
  period?: number;
}
export interface Halving extends Track {
  /** the interval whose midpoint xs[k] is; empty if an end of [a, b] is already a zero */
  intervals: [number, number][];
  /** jump: where */
  at?: number;
}

export function bisection(f: F, a: number, b: number, steps: number): Halving {
  const [xs, intervals]: [number[], [number, number][]] = [[], []];
  const [fa, fb] = [f(a), f(b)];
  const done = (end: End): Halving => ({ xs, intervals, end });
  if (!Number.isFinite(fa) || !Number.isFinite(fb)) return done('gap');
  if (fa === 0 || fb === 0) return { xs: [fa === 0 ? a : b], intervals: [], end: 'zero' };
  if (Math.sign(fa) === Math.sign(fb)) return done('noChange');
  let [lo, hi] = [a, b];
  for (let k = 0; k < Math.min(steps, MAX_ITERATIONS); k++) {
    const m = (lo + hi) / 2;
    const fm = f(m);
    xs.push(m);
    intervals.push([lo, hi]);
    if (!Number.isFinite(fm)) return { ...done('jump'), at: m };
    if (fm === 0) return done('zero');
    if (Math.sign(fm) === Math.sign(fa)) lo = m;
    else hi = m;
  }
  return jumps(f, a, b) ? { ...done('jump'), at: bisect(f, a, b) } : done('steps');
}
/** What |xs[k] − zero| certainly does not exceed if f is continuous. Close to a zero the calculated sign can be wrong, so
 *  only intervals count at whose ends f is `sure` not to be 0; null before the first of them. */
export function halvingBounds(h: Halving, sure: (x: number) => boolean): (number | null)[] {
  let known: [number, number] | null = null;
  return h.intervals.map((i, k) => {
    if (i.every(sure)) known = i;
    return known && Math.max(h.xs[k] - known[0], known[1] - h.xs[k]);
  });
}
/** Does the sign change at a jump or a pole? Then f does not become small where bisection ends. */
function jumps(f: F, a: number, b: number): boolean {
  const y = f(bisect(f, a, b));
  return !(Math.abs(y) <= 1e-6 * (1 + Math.max(Math.abs(f(a)), Math.abs(f(b)))));
}

const near = (x: number, y: number, rel: number) => Math.abs(x - y) <= rel * (1 + Math.abs(y));
/** Is f at x tiny against its neighbourhood? A step can also vanish because the slope is huge or f(x₀) was. */
function settled(f: F, x: number): boolean {
  const d = 1e-3 * (1 + Math.abs(x));
  const around = [f(x - d), f(x + d)].filter(Number.isFinite).map(Math.abs);
  return Math.abs(f(x)) <= 1e-6 * Math.max(0, ...around);
}
function iterate(
  start: number[],
  steps: number,
  next: (xs: number[]) => number | End,
  arrived: (x: number) => boolean = () => true,
): Track {
  const xs = start.slice();
  if (!xs.every(Number.isFinite)) return { xs, end: 'gap' };
  for (let k = 0; k < Math.min(steps, MAX_ITERATIONS); k++) {
    const x = next(xs);
    if (typeof x === 'string') return { xs, end: x };
    if (!Number.isFinite(x)) return { xs, end: 'gap' };
    xs.push(x);
    if (Math.abs(x) > 1e8) return { xs, end: 'far' };
    if (near(x, xs[xs.length - 2], 1e-15)) return { xs, end: arrived(x) ? 'zero' : 'stuck' };
    const back = xs.slice(0, -2).reduce((at, y, i) => (near(x, y, 1e-13) ? i : at), -1);
    if (back >= 0 && !near(x, xs[xs.length - 2], 1e-6)) return { xs, end: 'cycle', period: xs.length - 1 - back };
  }
  return { xs, end: 'steps' };
}
/** xₙ₊₁ = xₙ − f(xₙ)/f′(xₙ) */
export const newton = (f: F, df: F, x0: number, steps: number): Track =>
  iterate(
    [x0],
    steps,
    (xs) => {
      const x = xs[xs.length - 1];
      const [y, d] = [f(x), df(x)];
      return y === 0 ? 'zero' : d === 0 ? 'flat' : x - y / d;
    },
    (x) => settled(f, x),
  );
/** The zero of the chord through the last two points. */
export const secant = (f: F, x0: number, x1: number, steps: number): Track =>
  iterate(
    [x0, x1],
    steps,
    (xs) => {
      const [p, q] = xs.slice(-2);
      const [y, z] = [f(p), f(q)];
      return z === 0 ? 'zero' : y === z ? 'flat' : q - (z * (q - p)) / (z - y);
    },
    (x) => settled(f, x),
  );
/** xₙ₊₁ = g(xₙ) */
export const fixedPoint = (g: F, x0: number, steps: number): Track =>
  iterate([x0], steps, (xs) => g(xs[xs.length - 1]));

/** The zero the errors are measured from: in [a, b] if the sign changes there, else the one a method arrived at. */
export function referenceZero(f: F, a: number, b: number, tracks: Track[]): number | null {
  const [y, z] = [f(a), f(b)];
  if (y === 0) return a;
  if (z === 0) return b;
  if (Number.isFinite(y) && Number.isFinite(z) && Math.sign(y) !== Math.sign(z) && !jumps(f, a, b))
    return bisect(f, a, b);
  const t = tracks.find((q) => q.end === 'zero' && Math.abs(f(q.xs[q.xs.length - 1])) < 1e-9);
  return t ? t.xs[t.xs.length - 1] : null;
}
/** How closely z is known: the smallest distance at which f certainly differs from 0 on both sides (or has no value
 *  there). A double zero is flat, so rounding hides it already far away. Null if f looks like 0 all around. */
export function zeroAccuracy(f: F, z: number, sure: (x: number) => boolean): number | null {
  for (let k = -13; k < 0; k++) {
    const d = 10 ** k * (1 + Math.abs(z));
    if ([z - d, z + d].every((x) => !Number.isFinite(f(x)) || sure(x))) return d;
  }
  return null;
}
