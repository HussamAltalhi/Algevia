// Interval arithmetic on a parsed formula: an interval that certainly contains every value of the formula for x in [a, b].
// It gives error bounds that do not rest on sampling. Decimal arithmetic, each result widened by a few units in the last
// place; null where the formula may be undefined or unbounded.
import { evaluate, type Node } from '../viz/expr.ts';

export type Interval = [number, number];
type Maybe = Interval | null;
const wide = (lo: number, hi: number): Maybe => {
  const [p, q] = [lo - Math.abs(lo) * 1e-15, hi + Math.abs(hi) * 1e-15];
  return Number.isFinite(p) && Number.isFinite(q) ? [p, q] : null;
};
const span = (vs: number[]): Maybe => (vs.some(Number.isNaN) ? null : wide(Math.min(...vs), Math.max(...vs)));
const mul = (a: Interval, b: Interval) => span([a[0] * b[0], a[0] * b[1], a[1] * b[0], a[1] * b[1]]);
const inv = (a: Maybe): Maybe => (!a || (a[0] <= 0 && a[1] >= 0) ? null : wide(1 / a[1], 1 / a[0]));
const isConstant = (n: Node): boolean =>
  n.t === 'num' || (n.t === 'bin' ? isConstant(n.a) && isConstant(n.b) : n.t !== 'var' && isConstant(n.a));

/** sin or cos, with one place where it is −1 and one where it is 1 */
function wave(g: (v: number) => number, low: number, high: number, [lo, hi]: Interval): Maybe {
  const turn = 2 * Math.PI;
  const passes = (at: number) => Math.ceil((lo - at) / turn - 1e-12) * turn + at <= hi + 1e-12 * (1 + Math.abs(hi));
  const ends = [g(lo), g(hi)];
  return wide(passes(low) ? -1 : Math.min(...ends), passes(high) ? 1 : Math.max(...ends));
}
const cosine = (a: Interval) => wave(Math.cos, Math.PI, 0, a);
function power(a: Interval, e: number): Maybe {
  if (Number.isInteger(e)) {
    if (e < 0) return inv(power(a, -e));
    const ends = [a[0] ** e, a[1] ** e];
    return span(e % 2 === 0 && e > 0 && a[0] < 0 && a[1] > 0 ? [0, ...ends] : ends);
  }
  // also a negative base under an odd root, by the rule of viz/expr.ts; NaN where there is no real power
  const g = (v: number) => evaluate({ t: 'bin', op: '^', a: { t: 'num', v }, b: { t: 'num', v: e } }, {});
  const through = a[0] <= 0 && a[1] >= 0;
  return through && e < 0 ? null : span([g(a[0]), g(a[1]), ...(through ? [0] : [])]);
}

export function enclose(n: Node, x: Interval): Maybe {
  if (n.t === 'num') return Number.isInteger(n.v) ? [n.v, n.v] : wide(n.v, n.v); // 0.1 and π are not stored exactly
  if (n.t === 'var') return x;
  const a = enclose(n.a, x);
  if (!a) return null;
  if (n.t === 'neg') return [-a[1], -a[0]];
  if (n.t === 'bin') {
    if (n.op === '^' && isConstant(n.b)) return power(a, evaluate(n.b, {}));
    const b = enclose(n.b, x);
    if (!b) return null;
    switch (n.op) {
      case '+':
        return wide(a[0] + b[0], a[1] + b[1]);
      case '-':
        return wide(a[0] - b[1], a[1] - b[0]);
      case '*':
        return mul(a, b);
      case '/': {
        const r = inv(b);
        return r && mul(a, r);
      }
      case '^': {
        if (a[0] <= 0) return null;
        const r = mul([Math.log(a[0]), Math.log(a[1])], b);
        return r && wide(Math.exp(r[0]), Math.exp(r[1]));
      }
    }
  }
  const rising = (g: (v: number) => number) => span([g(a[0]), g(a[1])]);
  switch (n.f) {
    case 'sin':
      return wave(Math.sin, -Math.PI / 2, Math.PI / 2, a);
    case 'cos':
      return cosine(a);
    case 'tan': {
      const c = cosine(a);
      return c && (c[0] > 0 || c[1] < 0) ? rising(Math.tan) : null;
    }
    case 'asin':
      return rising(Math.asin);
    case 'acos':
      return rising(Math.acos);
    case 'atan':
      return rising(Math.atan);
    case 'sinh':
      return rising(Math.sinh);
    case 'cosh':
      return span([...(a[0] < 0 && a[1] > 0 ? [1] : []), Math.cosh(a[0]), Math.cosh(a[1])]);
    case 'tanh':
      return rising(Math.tanh);
    case 'exp':
      return rising(Math.exp);
    case 'ln':
      return a[0] > 0 ? rising(Math.log) : null;
    case 'log':
      return a[0] > 0 ? rising(Math.log10) : null;
    case 'sqrt':
      return a[0] >= 0 ? rising(Math.sqrt) : null;
    case 'abs':
      return span([...(a[0] < 0 && a[1] > 0 ? [0] : []), Math.abs(a[0]), Math.abs(a[1])]);
  }
}

/** Does n certainly have a value other than 0 at x, whatever the rounding? */
export function awayFromZero(n: Node, x: number): boolean {
  const r = enclose(n, [x, x]);
  return !!r && (r[0] > 0 || r[1] < 0);
}

/** A number that |n| certainly does not exceed on [a, b], from `parts` pieces; null if there is none to be found. */
export function largest(n: Node, a: number, b: number, parts = 64): number | null {
  let m = 0;
  for (let i = 0; i < parts; i++) {
    const r = enclose(n, [a + ((b - a) * i) / parts, a + ((b - a) * (i + 1)) / parts]);
    if (!r) return null;
    m = Math.max(m, Math.abs(r[0]), Math.abs(r[1]));
  }
  return m;
}
export const size = (n: Node): number =>
  n.t === 'num' || n.t === 'var' ? 1 : 1 + size(n.a) + (n.t === 'bin' ? size(n.b) : 0);
