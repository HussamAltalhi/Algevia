// B02: Taylor polynomials at 0 with exact coefficients, their error, and a bound for it.
import { Rat } from '../core/rational.ts';
import { trim, type Poly } from '../engines/math/m32/poly.ts';

export type Series = 'sin' | 'cos' | 'exp' | 'ln' | 'geo';
export const MAX_DEGREE = 12;
interface Known {
  /** the formula as viz/expr.ts reads it */
  src: string;
  tex: string;
  f: (x: number) => number;
  /** the series converges for |x| < radius */
  radius: number;
  /** the coefficient of x^k */
  coef: (k: number) => Rat;
}
const factorial = (k: number) => {
  let p = 1n;
  for (let i = 2; i <= k; i++) p *= BigInt(i);
  return p;
};
const sign = (even: boolean) => (even ? 1n : -1n);
export const SERIES_OF: Record<Series, Known> = {
  sin: {
    src: 'sin(x)',
    tex: '\\sin x',
    f: Math.sin,
    radius: Infinity,
    coef: (k) => (k % 2 ? Rat.of(sign(k % 4 === 1), factorial(k)) : Rat.ZERO),
  },
  cos: {
    src: 'cos(x)',
    tex: '\\cos x',
    f: Math.cos,
    radius: Infinity,
    coef: (k) => (k % 2 ? Rat.ZERO : Rat.of(sign(k % 4 === 0), factorial(k))),
  },
  exp: { src: 'exp(x)', tex: 'e^{x}', f: Math.exp, radius: Infinity, coef: (k) => Rat.of(1n, factorial(k)) },
  ln: {
    src: 'ln(1 + x)',
    tex: '\\ln(1 + x)',
    f: Math.log1p,
    radius: 1,
    coef: (k) => (k ? Rat.of(sign(k % 2 === 1), BigInt(k)) : Rat.ZERO),
  },
  geo: { src: '1/(1 - x)', tex: '\\frac{1}{1 - x}', f: (x) => 1 / (1 - x), radius: 1, coef: () => Rat.ONE },
};

export const taylor = (s: Series, degree: number): Poly =>
  trim(Array.from({ length: degree + 1 }, (_, k) => SERIES_OF[s].coef(k)));

/** Value of the polynomial minus value of the function. Where the difference of the two decimals would only show
 *  rounding, the rest of the series is added up instead. */
export function taylorError(s: Series, degree: number, x: number): number {
  const { f, radius, coef } = SERIES_OF[s];
  if (s === 'geo') return -(x ** (degree + 1)) / (1 - x);
  if (radius === Infinity || Math.abs(x) <= 0.5) {
    let rest = 0;
    for (let k = degree + 80; k > degree; k--) rest += coef(k).toNumber() * x ** k;
    return -rest;
  }
  return taylor(s, degree).reduceRight((v, c) => v * x + c.toNumber(), 0) - f(x);
}

/** A number the error certainly does not exceed; null where this laboratory states none. */
export function taylorBound(s: Series, degree: number, x: number): number | null {
  const n = degree + 1;
  const next = Math.abs(x) ** n;
  if (s === 'sin' || s === 'cos') return next / Number(factorial(n)); // every derivative lies between −1 and 1
  if (s === 'exp') return (Math.max(1, Math.exp(x)) * next) / Number(factorial(n));
  return s === 'ln' && x >= 0 && x <= 1 ? next / n : null; // alternating with shrinking terms
}
