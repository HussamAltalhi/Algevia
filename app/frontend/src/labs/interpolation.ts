// B14: the polynomial through given points by Newton's divided differences, in exact fractions.
import { Rat } from '../core/rational.ts';
import { padd, peval, pmul, pscale, type Poly } from '../engines/math/m32/poly.ts';
import { ratNumber } from './formula.ts';
import { ratList, ratOf, say, type Reader } from './read.ts';

export const MAX_POINTS = 11;
const SHORT = 10n ** 6n;
const isShort = (x: Rat) => x.abs().n <= SHORT && x.d <= SHORT;
/** Values with at most 6 digits above and below the fraction line, so that the results stay readable. */
export const shortList =
  (min: number, max: number): Reader<Rat[]> =>
  (text) => {
    const r = ratList(min, max)(text);
    if (!r.ok || r.value.every(isShort)) return r;
    return say(
      'At most 6 digits above and below the fraction line, please.',
      'لا تزد الأرقام على 6 في البسط ولا في المقام.',
    );
  };

/** A value as shortList reads it: the exact one if it is short, else rounded to 6 digits. Null if there is none. */
export function shortText(exact: Rat | null, v: number): string | null {
  if (exact && isShort(exact)) return exact.toString();
  if (!Number.isFinite(v)) return null;
  const digits = v === 0 ? 0 : Math.floor(Math.log10(Math.abs(v)));
  const text = String(+v.toFixed(Math.max(0, Math.min(6, 5 - digits))));
  const r = ratOf(text);
  return r && isShort(r) ? text : null;
}

export interface Interpolation {
  /** t[k][i] = f[xᵢ, …, xᵢ₊ₖ] */
  t: Rat[][];
  /** the coefficients of 1, (x − x₀), (x − x₀)(x − x₁), … */
  c: Rat[];
  p: Poly;
}
/** The first pair of equal nodes, or null. */
export function equalNodes(xs: Rat[]): [number, number] | null {
  for (const [j, x] of xs.entries()) {
    const i = xs.findIndex((y) => y.eq(x));
    if (i < j) return [i, j];
  }
  return null;
}
/** Needs nodes that are all different. */
export function interpolate(xs: Rat[], ys: Rat[]): Interpolation {
  const t = [ys];
  for (let k = 1; k < xs.length; k++)
    t.push(Array.from({ length: xs.length - k }, (_, i) => t[k - 1][i + 1].sub(t[k - 1][i]).div(xs[i + k].sub(xs[i]))));
  const c = t.map((r) => r[0]);
  let p: Poly = [];
  let product: Poly = [Rat.ONE];
  c.forEach((a, k) => {
    p = padd(p, pscale(product, a));
    product = pmul(product, [xs[k].neg(), Rat.ONE]);
  });
  return { t, c, p };
}
export const valueAt = (r: Interpolation, x: Rat): Rat => peval(r.p, x);
/** The same in decimals, for drawing. The Newton form keeps its digits where the expanded one loses all of them, as with
 *  nodes such as 1000, 1001, 1002, … */
export function nearValue(r: Interpolation, xs: Rat[]): (x: number) => number {
  const [c, at] = [r.c.map(ratNumber), xs.map(ratNumber)];
  return (x) => c.reduceRight((s, a, k) => a + (k + 1 < c.length ? s * (x - at[k]) : 0), 0);
}
