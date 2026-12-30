// Statistics lab (B03) and statistics calculator (E04): the measures of a list of exact numbers, the least-squares line
// and seeded samples. One module for both entries; the exercise engine C24 is the reference of the tests.
import { lcmBig, Rat } from '../core/rational.ts';
import { Rng } from '../core/rng.ts';
import { newtonRoot } from './numbers.ts';
import { bad, latinDigits, ok, ratOf, say, type Read, type Reader } from './read.ts';

// ---------------------------------------------------------------- input
export const MAX_VALUES = 200;
export const MAX_TOTAL = 1000;
export const MAX_POINTS = 50;
const MAX_TEXT = 5000;
const ABS = 1e9;
/** Keeps every sum short: fractions of the data must have a common denominator up to this. */
const MAX_DENOMINATOR = 10n ** 9n;

const SPLIT = /[\s,;،؛]+/;
const tooMixed = () =>
  say(
    'These fractions have a common denominator above 1,000,000,000. Use simpler fractions or fewer decimal places.',
    'المقام المشترك لهذه الكسور أكبر من 1,000,000,000. استعمل كسورًا أبسط أو منازل عشرية أقل.',
  );
function numbers(parts: string[]): Read<Rat[]> {
  const out: Rat[] = [];
  let den = 1n;
  for (const x of parts) {
    const v = ratOf(x);
    if (!v) return bad('labs.err.item', { x: x.slice(0, 20) });
    if (Math.abs(v.toNumber()) > ABS) return bad('labs.err.range', { lo: -ABS, hi: ABS });
    den = lcmBig(den, v.d);
    if (den > MAX_DENOMINATOR) return tooMixed();
    out.push(v);
  }
  return ok(out);
}
/** Like ratList of read.ts, with room for the text of 200 numbers and a bound on the common denominator. */
export const dataList =
  (min: number, max: number): Reader<Rat[]> =>
  (text) => {
    if (text.length >= MAX_TEXT) return bad('labs.err.long', { n: MAX_TEXT - 1 });
    const parts = latinDigits(text).split(SPLIT).filter(Boolean);
    if (!parts.length) return bad('labs.err.empty');
    if (parts.length < min || parts.length > max) return bad('labs.err.count', { lo: min, hi: max, n: parts.length });
    return numbers(parts);
  };

export interface Point {
  x: Rat;
  y: Rat;
}
/** One point per line or separated by ";": "2, 5" or "2 5". */
export const pointList =
  (min: number, max: number): Reader<Point[]> =>
  (text) => {
    if (text.length >= MAX_TEXT) return bad('labs.err.long', { n: MAX_TEXT - 1 });
    const rows = latinDigits(text)
      .split(/[\n;؛]+/)
      .map((r) => r.replace(/[()]/g, ' ').trim())
      .filter(Boolean);
    if (!rows.length) return bad('labs.err.empty');
    if (rows.length < min || rows.length > max) return bad('labs.err.count', { lo: min, hi: max, n: rows.length });
    const pairs = rows.map((r) => r.split(SPLIT).filter(Boolean));
    const wrong = pairs.findIndex((p) => p.length !== 2);
    if (wrong >= 0)
      return say(
        `Point ${wrong + 1} needs exactly two numbers, such as 2, 5. Put every point on its own line.`,
        `تحتاج النقطة ${wrong + 1} إلى عددين اثنين مثل \u20662, 5\u2069. اكتب كل نقطة في سطر مستقل.`,
      );
    const xs = numbers(pairs.map((p) => p[0]));
    if (!xs.ok) return xs;
    const ys = numbers(pairs.map((p) => p[1]));
    if (!ys.ok) return ys;
    return ok(xs.value.map((x, i) => ({ x, y: ys.value[i] })));
  };

// ---------------------------------------------------------------- measures
export interface Measures {
  n: number;
  sorted: Rat[];
  sum: Rat;
  sumSq: Rat;
  /** Σ(x − mean)² */
  ss: Rat;
  mean: Rat;
  median: Rat;
  /** the most frequent values; empty when all different values occur equally often */
  modes: Rat[];
  /** how often a mode occurs */
  top: number;
  min: Rat;
  max: Rat;
  range: Rat;
  /** medians of the lower and upper half; an odd count leaves the middle value out of both. null for one value */
  q1: Rat | null;
  q3: Rat | null;
  iqr: Rat | null;
  /** values more than 1.5 interquartile ranges below q1 or above q3 */
  outliers: Rat[];
  pvar: Rat;
  /** null for one value: division by n − 1 = 0 */
  svar: Rat | null;
}
const total = (xs: Rat[]) => xs.reduce((a, b) => a.add(b), Rat.ZERO);
const middle = (s: Rat[]) => (s.length % 2 ? s[(s.length - 1) / 2] : s[s.length / 2 - 1].add(s[s.length / 2]).div(2));

export function measures(xs: Rat[]): Measures {
  const n = xs.length;
  if (!n) throw new RangeError('measures: no data');
  const sorted = [...xs].sort((a, b) => a.cmp(b));
  const sum = total(xs);
  const sumSq = total(xs.map((x) => x.mul(x)));
  const ss = sumSq.sub(sum.mul(sum).div(n));
  const freq = new Map<string, { v: Rat; c: number }>();
  for (const v of sorted) {
    const f = freq.get(v.toString());
    if (f) f.c++;
    else freq.set(v.toString(), { v, c: 1 });
  }
  const counts = [...freq.values()];
  const top = Math.max(...counts.map((f) => f.c));
  const level = counts.length > 1 && counts.every((f) => f.c === top);
  const half = Math.floor(n / 2);
  const q1 = half ? middle(sorted.slice(0, half)) : null;
  const q3 = half ? middle(sorted.slice(n - half)) : null;
  const iqr = q1 && q3 && q3.sub(q1);
  const reach = iqr && iqr.mul(Rat.of(3, 2));
  return {
    n,
    sorted,
    sum,
    sumSq,
    ss,
    mean: sum.div(n),
    median: middle(sorted),
    modes: level ? [] : counts.filter((f) => f.c === top).map((f) => f.v),
    top,
    min: sorted[0],
    max: sorted[n - 1],
    range: sorted[n - 1].sub(sorted[0]),
    q1,
    q3,
    iqr,
    outliers: reach ? sorted.filter((x) => x.cmp(q1!.sub(reach)) < 0 || x.cmp(q3!.add(reach)) > 0) : [],
    pvar: ss.div(n),
    svar: n > 1 ? ss.div(n - 1) : null,
  };
}

// ---------------------------------------------------------------- the least-squares line
export interface Regression {
  n: number;
  mx: Rat;
  my: Rat;
  sxx: Rat;
  syy: Rat;
  sxy: Rat;
  /** null when all x are equal: no line y = wx + b */
  slope: Rat | null;
  intercept: Rat | null;
  /** null when x or y does not vary */
  r2: Rat | null;
  /** y − ŷ, in the order of the points */
  residuals: Rat[] | null;
  sse: Rat | null;
}
export function regression(ps: Point[]): Regression {
  const n = ps.length;
  const mx = total(ps.map((p) => p.x)).div(n);
  const my = total(ps.map((p) => p.y)).div(n);
  const dx = ps.map((p) => p.x.sub(mx));
  const dy = ps.map((p) => p.y.sub(my));
  const dot = (a: Rat[], b: Rat[]) => total(a.map((x, i) => x.mul(b[i])));
  const [sxx, syy, sxy] = [dot(dx, dx), dot(dy, dy), dot(dx, dy)];
  const slope = sxx.isZero() ? null : sxy.div(sxx);
  const intercept = slope && my.sub(slope.mul(mx));
  const residuals = slope && ps.map((p) => p.y.sub(slope.mul(p.x)).sub(intercept!));
  return {
    n,
    mx,
    my,
    sxx,
    syy,
    sxy,
    slope,
    intercept,
    r2: sxx.isZero() || syy.isZero() ? null : sxy.mul(sxy).div(sxx.mul(syy)),
    residuals,
    sse: residuals && dot(residuals, residuals),
  };
}

// ---------------------------------------------------------------- samples
/** Critical values of the normal distribution in thousandths. */
export const LEVELS = { 90: 1645, 95: 1960, 99: 2576 } as const;
export type Level = keyof typeof LEVELS;
export interface Samples {
  /** the sum of each sample; its mean is sum / n */
  sums: number[];
  /** does x̄ ± z·σ/√n contain the mean of the population? decided in whole numbers */
  hit: boolean[];
  hits: number;
}
/** `count` samples of `n` values each, drawn with replacement from whole numbers. */
export function drawSamples(pop: number[], n: number, count: number, seed: number, level: Level): Samples {
  const N = pop.length;
  const T = pop.reduce((a, b) => a + b, 0);
  const Q = pop.reduce((a, b) => a + b * b, 0);
  // |S/n − T/N| ≤ z·σ/√n with σ² = (NQ − T²)/N² is |NS − nT| ≤ √(z²·n·(NQ − T²))
  const z = BigInt(LEVELS[level]);
  const reach = Number(newtonRoot((z * z * BigInt(n) * (BigInt(N) * BigInt(Q) - BigInt(T) * BigInt(T))) / 1_000_000n));
  const rng = new Rng(`labs|sampling|${seed}`);
  const sums: number[] = [];
  const hit: boolean[] = [];
  for (let k = 0; k < count; k++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += pop[rng.int(0, N - 1)];
    sums.push(s);
    hit.push(Math.abs(N * s - n * T) <= reach);
  }
  return { sums, hit, hits: hit.filter(Boolean).length };
}
export interface Bin {
  /** first and last possible sum in the bin */
  lo: number;
  hi: number;
  count: number;
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
/** Groups sums so that every bin covers equally many possible sums: a bin width off that grid would draw false gaps. */
export function binSums(sums: number[], pop: number[], n: number, most = 25): { bins: Bin[]; step: number } {
  const low = Math.min(...pop);
  const step = pop.reduce((g, x) => gcd(g, x - low), 0) || 1;
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of sums) {
    if (s < lo) lo = s;
    if (s > hi) hi = s;
  }
  const places = (hi - lo) / step + 1;
  const width = Math.max(1, Math.ceil(places / most)) * step;
  const bins: Bin[] = Array.from({ length: Math.ceil((places * step) / width) }, (_, i) => ({
    lo: lo + i * width,
    hi: Math.min(lo + (i + 1) * width - step, n * Math.max(...pop)),
    count: 0,
  }));
  for (const s of sums) bins[Math.floor((s - lo) / width)].count++;
  return { bins, step };
}
