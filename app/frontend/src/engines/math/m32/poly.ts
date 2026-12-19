// Algevia 3.5 Release O (D-77): exact polynomials over Q for the analysis categories of dataset 3.2.0 (C27 differential
// calculus, C28 integral calculus, C30 optimisation). Mirrored by scripts/verify/m32/_poly.py.
// A polynomial is an array of Rat coefficients in ASCENDING powers (p[k] is the coefficient of x^k), trailing zeros
// removed; the zero polynomial is [].
// TeX convention (identical in Python): descending powers, zero terms omitted, coefficient 1/−1 shown as x / −x,
// powers as x^{k}, x^{1} as x, separators " + " / " - ", a leading negative term as "-…", the zero polynomial as "0",
// rational coefficients as \frac{p}{q} before the power (\frac{1}{2}x^{2}).
import { Rat } from '../../../core/rational.ts';

export type Poly = Rat[];

export function trim(p: Poly): Poly {
  const q = [...p];
  while (q.length && q[q.length - 1].isZero()) q.pop();
  return q;
}
export const poly = (cs: (number | Rat)[]): Poly => trim(cs.map((c) => (c instanceof Rat ? c : Rat.of(c))));
export const deg = (p: Poly): number => trim(p).length - 1;
const at = (p: Poly, k: number) => p[k] ?? Rat.ZERO;

export function padd(p: Poly, q: Poly): Poly {
  return trim(Array.from({ length: Math.max(p.length, q.length) }, (_, k) => at(p, k).add(at(q, k))));
}
export function pscale(p: Poly, r: Rat | number): Poly {
  return trim(p.map((c) => c.mul(r)));
}
export const psub = (p: Poly, q: Poly): Poly => padd(p, pscale(q, -1));
export function pmul(p: Poly, q: Poly): Poly {
  if (!p.length || !q.length) return [];
  const out = Array.from({ length: p.length + q.length - 1 }, () => Rat.ZERO);
  p.forEach((a, i) => q.forEach((b, j) => (out[i + j] = out[i + j].add(a.mul(b)))));
  return trim(out);
}
export function ppow(p: Poly, n: number): Poly {
  let out: Poly = [Rat.ONE];
  for (let i = 0; i < n; i++) out = pmul(out, p);
  return out;
}
/** term-by-term derivative (power rule) */
export const pderiv = (p: Poly): Poly => trim(p.slice(1).map((c, k) => c.mul(k + 1)));
/** the antiderivative with constant term 0 */
export const pint = (p: Poly): Poly => trim([Rat.ZERO, ...p.map((c, k) => c.div(k + 1))]);
/** Horner's rule */
export function peval(p: Poly, x: Rat | number): Rat {
  let v = Rat.ZERO;
  for (let k = p.length - 1; k >= 0; k--) v = v.mul(x).add(p[k]);
  return v;
}

/** parenthesise a negative number (a factor in a product) */
export const pn = (r: Rat | number): string => {
  const q = r instanceof Rat ? r : Rat.of(r);
  return q.sign() < 0 ? `\\left(${q.tex()}\\right)` : q.tex();
};
/** parenthesise a negative or fractional number (the base of a power, a substituted value) */
export const pb = (r: Rat | number): string => {
  const q = r instanceof Rat ? r : Rat.of(r);
  return q.sign() < 0 || !q.isInt() ? `\\left(${q.tex()}\\right)` : q.tex();
};

function joinTerms(terms: [Rat, string][]): string {
  if (!terms.length) return '0';
  return terms
    .map(([c, body], i) => {
      const neg = c.sign() < 0;
      return i === 0 ? `${neg ? '-' : ''}${body}` : `${neg ? ' - ' : ' + '}${body}`;
    })
    .join('');
}
const desc = (p: Poly): [Rat, number][] =>
  p
    .map((c, k) => [c, k] as [Rat, number])
    .filter(([c]) => !c.isZero())
    .reverse();

export function polyTex(p: Poly, v = 'x'): string {
  return joinTerms(
    desc(p).map(([c, k]) => {
      const a = c.abs();
      if (k === 0) return [c, a.tex()];
      const pw = k === 1 ? v : `${v}^{${k}}`;
      return [c, a.eq(1) ? pw : `${a.tex()}${pw}`];
    }),
  );
}

/** p with x replaced by the value x0, e.g. 3\cdot \left(-2\right)^{2} - 4\cdot \left(-2\right) + 1 */
export function substTex(p: Poly, x0: Rat | number): string {
  return joinTerms(
    desc(p).map(([c, k]) => {
      const a = c.abs();
      if (k === 0) return [c, a.tex()];
      const base = k === 1 ? pb(x0) : `${pb(x0)}^{${k}}`;
      return [c, a.eq(1) ? base : `${a.tex()}\\cdot ${base}`];
    }),
  );
}

/** v − a shown as "x - 2", "x + 2" or "x" */
export function shiftTex(v: string, a: Rat | number): string {
  const q = a instanceof Rat ? a : Rat.of(a);
  return q.isZero() ? v : q.sign() > 0 ? `${v} - ${q.tex()}` : `${v} + ${q.neg().tex()}`;
}

/** a coefficient in front of a bracket or an integral: 1 → "", −1 → "-", else its TeX */
export function coefTex(r: Rat | number): string {
  const q = r instanceof Rat ? r : Rat.of(r);
  return q.eq(1) ? '' : q.eq(-1) ? '-' : q.tex();
}

/** k(x − r1)(x − r2) with a root 0 shown as the factor x (placed first) */
export function factoredTex(k: Rat | number, roots: number[]): string {
  const rs = [...roots].sort((a, b) => (a === 0 ? -1 : b === 0 ? 1 : 0));
  return coefTex(k) + rs.map((r) => (r === 0 ? 'x' : `\\left(${shiftTex('x', r)}\\right)`)).join('');
}

/** a·x + b·y with the polynomial conventions (coefficient 1 omitted, signs as separators) */
export function linTex(a: number, b: number): string {
  const t: [Rat, string][] = [];
  if (a) t.push([Rat.of(a), `${Math.abs(a) === 1 ? '' : Math.abs(a)}x`]);
  if (b) t.push([Rat.of(b), `${Math.abs(b) === 1 ? '' : Math.abs(b)}y`]);
  return joinTerms(t);
}

/**
 * f'(x0) for a polynomial-valued function f by an exact limit argument that never differentiates: the symmetric
 * difference quotient D(h) = (f(x0 + h) − f(x0 − h))/(2h) of a polynomial of degree ≤ 2m is a polynomial of degree
 * < m in h²; Lagrange extrapolation of D(1), …, D(m) to h² = 0 gives D(0) = f'(x0) exactly.
 */
export function richardsonDerivative(f: (x: Rat) => Rat, x0: number, degree: number): Rat {
  const m = Math.max(1, Math.ceil(degree / 2));
  const s = Array.from({ length: m }, (_, i) => (i + 1) * (i + 1));
  const D = s.map((_, i) => {
    const h = i + 1;
    return f(Rat.of(x0 + h))
      .sub(f(Rat.of(x0 - h)))
      .div(2 * h);
  });
  let out = Rat.ZERO;
  for (let i = 0; i < m; i++) {
    let w = Rat.ONE;
    for (let j = 0; j < m; j++) if (j !== i) w = w.mul(Rat.of(-s[j], s[i] - s[j]));
    out = out.add(D[i].mul(w));
  }
  return out;
}

/** synthetic division of p by (x − r): [quotient, remainder] */
export function divLinear(p: Poly, r: Rat | number): [Poly, Rat] {
  if (!p.length) return [[], Rat.ZERO];
  const n = p.length - 1;
  const q: Rat[] = Array.from({ length: n }, () => Rat.ZERO);
  let acc = p[n];
  for (let k = n - 1; k >= 0; k--) {
    q[k] = acc;
    acc = acc.mul(r).add(p[k]);
  }
  return [trim(q), acc];
}
