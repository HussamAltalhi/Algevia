// What the laboratories of analysis share: reading a formula or a constant (viz/expr.ts, never as code), numbers from very
// long fractions, and decimals written for a formula.
import { evalRatAt, parse as parseExact, ParseError, ratDegrees, type Node as ExactNode } from '../core/expr.ts';
import { Rat } from '../core/rational.ts';
import { evaluate, ExprError, parse, type Node } from '../viz/expr.ts';
import { fmt } from '../viz/numeric.ts';
import { bad, latinDigits, ok, type Read, type Reader } from './read.ts';

/** A formula in the given variables. */
export const formula =
  (vars: readonly string[]): Reader<Node> =>
  (text) => {
    try {
      return ok(parse(latinDigits(text), vars));
    } catch (e) {
      if (e instanceof ExprError) return bad(`viz.err.${e.code}`, { pos: e.pos + 1, name: e.detail });
      throw e;
    }
  };

/** A number, also as "pi/2", "1/3" or "sqrt(2)", between lo and hi. */
export const constant =
  (lo: number, hi: number): Reader<number> =>
  (text): Read<number> => {
    const r = formula([])(text);
    if (!r.ok) return r;
    const v = evaluate(r.value, {});
    return v >= lo && v <= hi ? ok(v) : bad('labs.err.range', { lo, hi });
  };

const MAX_POWER = 60;
/** How often the powers of a formula repeat a factor; Infinity when an exponent is not a whole number. */
function weight(n: ExactNode): number {
  if (n.k === 'neg') return weight(n.a);
  if (n.k === 'fn') return Infinity;
  if (n.k !== 'bin') return 1;
  if (n.op !== '^') return weight(n.a) + weight(n.b);
  const e = n.b.k === 'neg' ? n.b.a : n.b;
  return e.k === 'num' && e.v.isInt() ? weight(n.a) * Math.max(1, e.v.toNumber()) : Infinity;
}
/** The exact values of a formula that is a quotient of polynomials with rational coefficients; null for any other. */
export function exactFunction(text: string): ((x: Rat) => Rat | null) | null {
  try {
    const n = parseExact(latinDigits(text), ['x']);
    return weight(n) <= MAX_POWER && ratDegrees(n, 'x') ? (x) => evalRatAt(n, 'x', x) : null;
  } catch (e) {
    if (e instanceof ParseError) return null;
    throw e;
  }
}

/** The fraction that a finite decimal number of the computer stands for, without any rounding. */
export function ratFrom(v: number): Rat {
  let k = 0n;
  for (; !Number.isInteger(v); k++) v *= 2;
  return Rat.of(BigInt(v), 2n ** k);
}

const BITS = 1000;
/** The nearest number, also when numerator and denominator are too long for a number themselves. */
export function ratNumber(r: Rat): number {
  const size = Math.max(r.n.toString(16).length, r.d.toString(16).length) * 4;
  if (size <= BITS) return r.toNumber();
  const s = BigInt(size - BITS);
  return (r.n < 0n ? -1 : 1) * (Number((r.n < 0n ? -r.n : r.n) >> s) / Number(r.d >> s));
}

/** A decimal for a table cell: "-0.25", "1.5e-7" with the signs of viz/numeric.ts. */
export const dec = (v: number, sig = 8): string => {
  // viz/numeric.ts shows everything below 10⁻¹² as 0; a small error must not look like none
  const s = v !== 0 && Math.abs(v) < 1e-12 ? v.toExponential(sig - 1).replaceAll('-', '−') : fmt(v, sig);
  return s.replace(/\.?0+(?=e)/, '');
};
/** The next number with `sig` digits that is not below v ≥ 0: a bound is never shown smaller than it is. */
export function roundUp(v: number, sig = 4): number {
  const p = Number(v.toPrecision(sig));
  return p >= v || !Number.isFinite(p) ? p : Number((p + 10 ** (Math.floor(Math.log10(v)) - sig + 1)).toPrecision(sig));
}
/** The same for a formula: "1.5\cdot 10^{-7}". */
export function decTex(v: number, sig = 8): string {
  const s = dec(v, sig).replaceAll('−', '-').replace('∞', '\\infty');
  const m = /^(.+)e([+-]\d+)$/.exec(s);
  return m ? `${m[1]}\\cdot 10^{${Number(m[2])}}` : s;
}
