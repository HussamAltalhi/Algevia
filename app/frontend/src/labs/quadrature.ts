// E11: the composite rules side by side (viz/numeric.ts does the sums), a reference value, bounds for the errors, and the
// places in the interval where the function is not defined.
import { derivative, evaluate, type Node } from '../viz/expr.ts';
import { domainOver, integrate, roots, type F, type Pt, type Rule } from '../viz/numeric.ts';
import { largest, size } from './interval.ts';

export const RULES: readonly Rule[] = ['left', 'right', 'mid', 'trapezoid', 'simpson'];
export const MAX_PARTS = 1000;

// ---------------------------------------------------------------- where f is not defined
export interface Gaps {
  points: number[];
  intervals: [number, number][];
}
/** The parts of a formula that decide where it is defined. `never`: f is undefined at every zero of g. */
function guards(n: Node): { g: Node; never: boolean }[] {
  const num = (v: number): Node => ({ t: 'num', v });
  if (n.t === 'num' || n.t === 'var') return [];
  if (n.t === 'neg') return guards(n.a);
  if (n.t === 'bin') {
    const own =
      n.op === '/'
        ? [{ g: n.b, never: true }]
        : n.op === '^' && !(n.b.t === 'num' && Number.isInteger(n.b.v) && n.b.v >= 0)
          ? [{ g: n.a, never: evaluate(n.b, {}) < 0 }]
          : [];
    return [...own, ...guards(n.a), ...guards(n.b)];
  }
  const own: { g: Node; never: boolean }[] =
    n.f === 'tan'
      ? [{ g: { t: 'fn', f: 'cos', a: n.a }, never: true }]
      : n.f === 'ln' || n.f === 'log'
        ? [{ g: n.a, never: true }]
        : n.f === 'sqrt'
          ? [{ g: n.a, never: false }]
          : n.f === 'asin' || n.f === 'acos'
            ? [{ g: { t: 'bin', op: '-', a: num(1), b: { t: 'bin', op: '^', a: n.a, b: num(2) } }, never: false }]
            : [];
  return [...own, ...guards(n.a)];
}
const SCAN = 800;
/** Points and intervals of [a, b] without a value: from samples, and from the zeros of denominators and the like. */
export function gapsOf(node: Node, f: F, a: number, b: number): Gaps {
  const { pieces } = domainOver(f, a, b, SCAN);
  const intervals: [number, number][] = [];
  const points: number[] = [];
  const put = (at: number) => {
    const x = Math.abs(at) < 1e-12 * (b - a) ? 0 : at;
    const inside = intervals.some(([lo, hi]) => x >= lo - 1e-9 && x <= hi + 1e-9);
    if (!inside && !points.some((p) => Math.abs(p - x) <= 1e-8 * (1 + Math.abs(x)))) points.push(x);
  };
  let from = a;
  for (const p of [...pieces, { lo: b, hi: b }]) {
    if (p.lo - from > 1e-9 * (1 + Math.abs(from))) intervals.push([from, p.lo]);
    else if (!Number.isFinite(f(from))) put(from);
    from = p.hi;
  }
  if (intervals.length === 1 && intervals[0][0] === a && intervals[0][1] === b) return { points: [], intervals };
  for (const { g, never } of guards(node)) {
    const zeros = roots((x) => evaluate(g, { x }), a, b, SCAN);
    if (never) zeros.forEach(put);
    else
      zeros.forEach((z, i) => {
        const d = 1e-7 * (1 + Math.abs(z));
        for (const x of [z - d, z, z + d, (z + (zeros[i + 1] ?? z)) / 2])
          if (x >= a && x <= b && !Number.isFinite(f(x))) put(z);
      });
  }
  return { points: points.sort((x, y) => x - y), intervals };
}

// ---------------------------------------------------------------- reference and bounds
const CUTS = [0, 0.137, 0.291, 0.43, 0.577, 0.719, 0.853, 1]; // uneven, so that a periodic function cannot hide
const PIECES = 32; // in each part, so that a narrow peak is not stepped over
// Gauss–Kronrod on [−1, 1]: 15 places with their weights; the 7 places with odd index alone are the rule of Gauss
const NODES = [
  0.9914553711208126, 0.9491079123427585, 0.8648644233597691, 0.7415311855993945, 0.5860872354676911,
  0.4058451513773972, 0.20778495500789848, 0,
];
const KRONROD = [
  0.022935322010529224, 0.06309209262997856, 0.10479001032225019, 0.14065325971552592, 0.1690047266392679,
  0.19035057806478542, 0.20443294007529889, 0.20948214108472782,
];
const GAUSS = [0.1294849661688697, 0.27970539148927664, 0.3818300505051189, 0.4179591836734694];
interface Piece {
  lo: number;
  hi: number;
  v: number;
  /** difference of the two rules: far more than the error of the better one, where f is smooth */
  e: number;
  /** integral of |f|, the size that errors are compared with */
  s: number;
}
function kronrod(f: F, lo: number, hi: number): Piece {
  const [c, h] = [(lo + hi) / 2, (hi - lo) / 2];
  let [k, g, s] = [0, 0, 0];
  NODES.forEach((x, i) => {
    const [p, q] = x === 0 ? [f(c), 0] : [f(c - h * x), f(c + h * x)];
    const y = p + q;
    k += KRONROD[i] * y;
    s += KRONROD[i] * (Math.abs(p) + Math.abs(q));
    if (i % 2) g += GAUSS[(i - 1) / 2] * y;
  });
  return { lo, hi, v: k * h, e: Math.abs(k - g) * h, s: s * h };
}
export interface Reference {
  value: number;
  /** the estimate of its error, never below the rounding of the sums it is compared with */
  tol: number;
}
/** Gauss–Kronrod on many uneven pieces, always halving the pieces with the largest errors, until the estimate is small
 *  or `cost` (the size of the formula) allows no more places. Null if f has no value somewhere or the estimate stays
 *  too large. */
export function reference(f: F, a: number, b: number, cost = 1): Reference | null {
  let left = Math.max(6000, Math.min(60_000, 1_000_000 / cost));
  let pieces = CUTS.slice(1).flatMap((c, i) =>
    Array.from({ length: PIECES }, (_, k) => {
      const at = (q: number) => a + (b - a) * (CUTS[i] + ((c - CUTS[i]) * q) / PIECES);
      return kronrod(f, at(k), at(k + 1));
    }),
  );
  left -= 15 * pieces.length;
  for (;;) {
    const [value, sum, all] = pieces.reduce(([v, e, s], p) => [v + p.v, e + p.e, s + p.s], [0, 0, 0]);
    if (!Number.isFinite(value) || !Number.isFinite(sum)) return null;
    const scale = all || 1;
    const room = Math.floor(left / 30);
    const fine = 1e-13 * scale;
    const rough = pieces.filter((p) => p.e > fine / pieces.length).sort((p, q) => q.e - p.e);
    if (sum <= fine || !rough.length || room < 1)
      return sum <= 1e-4 * scale ? { value, tol: Math.max(sum, fine) } : null;
    // the worst ones first: those whose errors are small against the largest can wait
    const worst = new Set(rough.filter((p) => p.e >= rough[0].e / 100).slice(0, room));
    pieces = pieces.flatMap((p) => {
      if (!worst.has(p)) return [p];
      const m = (p.lo + p.hi) / 2;
      left -= 30;
      return [kronrod(f, p.lo, m), kronrod(f, m, p.hi)];
    });
  }
}

/** What |f′|, |f″| and |f⁗| certainly do not exceed on [a, b]; null where no such number was found. */
export interface Slopes {
  d1: number | null;
  d2: number | null;
  d4: number | null;
}
const MAX_SIZE = 3000;
export function slopesOf(node: Node, a: number, b: number): Slopes {
  const d: (number | null)[] = [];
  let n: Node | null = node;
  for (let k = 1; k <= 4; k++) {
    n = n && size(n) <= MAX_SIZE ? derivative(n) : null;
    d.push(n && k !== 3 && size(n) <= MAX_SIZE ? largest(n, a, b) : null);
  }
  return { d1: d[0], d2: d[1], d4: d[3] };
}
/** The classical bound for the error of a rule with n parts. */
export function boundOf(rule: Rule, s: Slopes, a: number, b: number, n: number): number | null {
  const [w, h] = [b - a, (b - a) / n];
  switch (rule) {
    case 'left':
    case 'right':
      return s.d1 === null ? null : (w * h * s.d1) / 2;
    case 'mid':
      return s.d2 === null ? null : (w * h ** 2 * s.d2) / 24;
    case 'trapezoid':
      return s.d2 === null ? null : (w * h ** 2 * s.d2) / 12;
    case 'simpson':
      return s.d4 === null ? null : (w * h ** 4 * s.d4) / 180;
  }
}

// ---------------------------------------------------------------- comparison
export interface RuleRow {
  rule: Rule;
  value: number;
  /** value minus reference */
  error: number | null;
  bound: number | null;
}
export function compareRules(f: F, a: number, b: number, n: number, ref: number | null, s: Slopes): RuleRow[] {
  return RULES.map((rule) => {
    const value = integrate(f, a, b, n, rule);
    return { rule, value, error: ref === null ? null : value - ref, bound: boundOf(rule, s, a, b, n) };
  });
}
export interface OrderRow {
  n: number;
  error: number;
  /** log₂ of error(n/2) / error(n): 2 means that half the width gives a quarter of the error */
  order: number | null;
}
const MOST = 4 * MAX_PARTS;
/** Errors for n, 2n, 4n, 8n, up to 4000 parts. Below `floor` an error is only rounding, and no order is read from it. */
export function orders(f: F, a: number, b: number, n: number, rule: Rule, ref: number, floor: number): OrderRow[] {
  const rows: OrderRow[] = [];
  for (let k = 0; k < 4 && n * 2 ** k <= MOST; k++) {
    const m = n * 2 ** k;
    const error = integrate(f, a, b, m, rule) - ref;
    const before = rows[k - 1]?.error;
    const clear = before !== undefined && Math.abs(error) > floor && Math.abs(before) > floor;
    rows.push({ n: m, error, order: clear ? Math.log2(Math.abs(before / error)) : null });
  }
  return rows;
}

/** The parabolas of Simpson's rule, each closed down to the axis, for drawing what is summed. */
export function parabolas(f: F, a: number, b: number, n: number, parts = 16): Pt[][] {
  const h = (b - a) / n;
  return Array.from({ length: n / 2 }, (_, i) => {
    const x0 = a + 2 * i * h;
    const [p, q, r] = [f(x0), f(x0 + h), f(x0 + 2 * h)];
    const top = Array.from({ length: parts + 1 }, (_, k) => {
      const s = (2 * k) / parts;
      return { x: x0 + s * h, y: ((s - 1) * (s - 2) * p) / 2 - s * (s - 2) * q + (s * (s - 1) * r) / 2 };
    });
    return [{ x: x0, y: 0 }, ...top, { x: x0 + 2 * h, y: 0 }];
  });
}
