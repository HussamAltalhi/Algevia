// Algevia 3.5 Release Q1: named probability distributions — binomial, geometric, discrete uniform, Poisson and normal.
// Pure model (no DOM). Binomial, geometric and uniform probabilities and moments are exact rationals on BigInt (Rat);
// the standard deviation is an exact surd r·√s / d. Poisson probabilities contain e^(−λ) and the normal CDF is
// transcendental, so those are floating-point decimals and the interface marks them "≈".
import { Rat } from '../core/rational.ts';
import { squarefree } from '../core/qfield.ts';

export type DistKind = 'binomial' | 'geometric' | 'uniform' | 'poisson' | 'normal';
export const DIST_KINDS: readonly DistKind[] = ['binomial', 'geometric', 'uniform', 'poisson', 'normal'];

/** Input limits (the interface reports an error outside them). */
export const LIMITS = {
  nMax: 40, // binomial trials 1 … 40
  denMax: 20, // p = k/d with 1 ≤ d ≤ 20
  uniformAbs: 100, // |a|, |b| ≤ 100
  uniformWidth: 100, // b − a ≤ 100
  lambdaMin: 0.1,
  lambdaMax: 20,
  muAbs: 1000,
  sigmaMax: 1000,
} as const;
/** Discrete supports of geometric and Poisson are shown until the remaining tail is below this. */
export const TAIL = Rat.of(1, 1000);

// ------------------------------------------------------------------ exact helpers
export function ratPow(r: Rat, k: number): Rat {
  if (!Number.isInteger(k) || k < 0) throw new RangeError('ratPow: k ≥ 0');
  return Rat.of(r.n ** BigInt(k), r.d ** BigInt(k));
}

/** C(n, k) as a BigInt (0 outside 0 ≤ k ≤ n). */
export function binom(n: number, k: number): bigint {
  if (k < 0 || k > n) return 0n;
  const kk = Math.min(k, n - k);
  let c = 1n;
  for (let i = 1; i <= kk; i++) c = (c * BigInt(n - kk + i)) / BigInt(i);
  return c;
}

/** A rational as a JavaScript number, also when numerator and denominator exceed the double range. */
export function ratToNumber(r: Rat): number {
  const sign = r.n < 0n ? -1 : 1;
  let n = r.n < 0n ? -r.n : r.n;
  let d = r.d;
  const bits = (x: bigint) => x.toString(2).length;
  const shift = Math.max(0, Math.max(bits(n), bits(d)) - 1000);
  if (shift) {
    n >>= BigInt(shift);
    d >>= BigInt(shift);
    if (d === 0n) return sign * Infinity;
  }
  return (sign * Number(n)) / Number(d);
}

/** √r for a rational r ≥ 0, exactly: coef·√rad with rational coef and squarefree integer rad (rad = 1: rational). */
export interface Surd {
  coef: Rat;
  rad: bigint;
}
export function sqrtRat(r: Rat): Surd {
  if (r.n < 0n) throw new RangeError('sqrtRat: r ≥ 0');
  if (r.n === 0n) return { coef: Rat.ZERO, rad: 1n };
  // √(n/d) = √(n·d) / d, and n·d = root²·s with s squarefree
  const { s, r: root } = squarefree(r.n * r.d);
  return { coef: Rat.of(root, r.d), rad: s };
}
export const surdToNumber = (x: Surd) => ratToNumber(x.coef) * Math.sqrt(Number(x.rad));

/** LaTeX of an exact rational; \tfrac for inline use. */
export function ratTex(r: Rat): string {
  if (r.d === 1n) return r.n.toString();
  const s = r.n < 0n ? '-' : '';
  return `${s}\\tfrac{${r.n < 0n ? -r.n : r.n}}{${r.d}}`;
}
export function surdTex(x: Surd): string {
  if (x.rad === 1n) return ratTex(x.coef);
  const n = x.coef.n;
  const num = (n === 1n ? '' : n.toString()) + `\\sqrt{${x.rad}}`;
  return x.coef.d === 1n ? num : `\\tfrac{${num}}{${x.coef.d}}`;
}
/** Number of decimal digits in numerator and denominator together (to decide whether a fraction fits in a line). */
export const ratDigits = (r: Rat) => (r.n < 0n ? -r.n : r.n).toString().length + r.d.toString().length;

// ------------------------------------------------------------------ parameters
export type DistParams =
  | { kind: 'binomial'; n: number; p: Rat }
  | { kind: 'geometric'; p: Rat }
  | { kind: 'uniform'; a: number; b: number }
  | { kind: 'poisson'; lambda: number }
  | { kind: 'normal'; mu: number; sigma: number };

export type ParamError = 'n' | 'p' | 'pGeom' | 'uniform' | 'lambda' | 'mu' | 'sigma';

/** p = num/den from two integer inputs; null when not a probability within the limits. */
export function parseP(num: number, den: number): Rat | null {
  if (!Number.isInteger(num) || !Number.isInteger(den)) return null;
  if (den < 1 || den > LIMITS.denMax || num < 0 || num > den) return null;
  return Rat.of(num, den);
}

/** Validation of the parameters; returns the first problem, or null. */
export function checkParams(d: DistParams): ParamError | null {
  switch (d.kind) {
    case 'binomial':
      if (!Number.isInteger(d.n) || d.n < 1 || d.n > LIMITS.nMax) return 'n';
      if (d.p.n < 0n || d.p.cmp(1) > 0 || d.p.d > BigInt(LIMITS.denMax)) return 'p';
      return null;
    case 'geometric':
      if (d.p.n <= 0n || d.p.cmp(1) > 0 || d.p.d > BigInt(LIMITS.denMax)) return 'pGeom';
      return null;
    case 'uniform':
      if (
        !Number.isInteger(d.a) ||
        !Number.isInteger(d.b) ||
        d.a > d.b ||
        Math.abs(d.a) > LIMITS.uniformAbs ||
        Math.abs(d.b) > LIMITS.uniformAbs ||
        d.b - d.a > LIMITS.uniformWidth
      )
        return 'uniform';
      return null;
    case 'poisson':
      if (!Number.isFinite(d.lambda) || d.lambda < LIMITS.lambdaMin || d.lambda > LIMITS.lambdaMax) return 'lambda';
      return null;
    case 'normal':
      if (!Number.isFinite(d.mu) || Math.abs(d.mu) > LIMITS.muAbs) return 'mu';
      if (!Number.isFinite(d.sigma) || d.sigma <= 0 || d.sigma > LIMITS.sigmaMax) return 'sigma';
      return null;
  }
}

// ------------------------------------------------------------------ exact discrete distributions
/** P(X = k) for k = 0 … n, X ~ B(n, p): C(n, k) p^k (1 − p)^(n − k), exactly. */
export function binomialPmf(n: number, p: Rat): Rat[] {
  const q = Rat.ONE.sub(p);
  const out: Rat[] = [];
  for (let k = 0; k <= n; k++)
    out.push(
      Rat.of(binom(n, k))
        .mul(ratPow(p, k))
        .mul(ratPow(q, n - k)),
    );
  return out;
}

/** The last value K shown for a geometric distribution: the least K with P(X > K) = (1 − p)^K < 1/1000. */
export function geometricEnd(p: Rat): number {
  const q = Rat.ONE.sub(p);
  let K = 1;
  let tail = q;
  while (tail.cmp(TAIL) >= 0) {
    tail = tail.mul(q);
    K++;
  }
  return K;
}
/** P(X = x) for x = 1 … K, X the number of trials until the first success: (1 − p)^(x − 1) p. */
export function geometricPmf(p: Rat, K: number): Rat[] {
  const q = Rat.ONE.sub(p);
  const out: Rat[] = [];
  let w = Rat.ONE;
  for (let x = 1; x <= K; x++) {
    out.push(w.mul(p));
    w = w.mul(q);
  }
  return out;
}

/** P(X = x) = 1/(b − a + 1) for x = a … b. */
export const uniformPmf = (a: number, b: number): Rat[] =>
  Array.from({ length: b - a + 1 }, () => Rat.of(1, b - a + 1));

// ------------------------------------------------------------------ Poisson (floating point)
/** P(X = k) for k = 0 … K: e^(−λ) λ^k / k!, by the recurrence p_k = p_(k−1) · λ / k (decimals). */
export function poissonPmf(lambda: number, K: number): number[] {
  const out: number[] = [];
  let pk = Math.exp(-lambda);
  for (let k = 0; k <= K; k++) {
    if (k > 0) pk = (pk * lambda) / k;
    out.push(pk);
  }
  return out;
}
/** The last value K shown: the least K with P(X > K) < 1/1000. */
export function poissonEnd(lambda: number): number {
  let pk = Math.exp(-lambda);
  let cdf = pk;
  let k = 0;
  while (1 - cdf >= 1e-3 && k < 1000) {
    k++;
    pk = (pk * lambda) / k;
    cdf += pk;
  }
  return k;
}

// ------------------------------------------------------------------ normal (floating point)
const SQRT_PI = Math.sqrt(Math.PI);
/**
 * erf(x): the Maclaurin series erf x = (2/√π) Σ (−1)^k x^(2k+1) / (k! (2k+1)) for |x| ≤ 3 (all terms summed until
 * they are below 1e−17 of the sum), and 1 − erfc(x) with the Laplace continued fraction
 * erfc x = e^(−x²)/√π · 1/(x + (1/2)/(x + 1/(x + (3/2)/(x + 2/(x + …))))) for |x| > 3, evaluated bottom-up with 80
 * levels. Both are accurate to about 1e−14 in double precision, far inside the 1e−7 required.
 */
export function erf(x: number): number {
  if (Number.isNaN(x)) return NaN;
  if (x < 0) return -erf(-x);
  if (x <= 3) {
    let term = x;
    let sum = x;
    for (let k = 1; k < 200; k++) {
      term *= (-x * x) / k;
      const add = term / (2 * k + 1);
      sum += add;
      if (Math.abs(add) < 1e-17 * Math.abs(sum)) break;
    }
    return (2 / SQRT_PI) * sum;
  }
  return 1 - erfc(x);
}
/** erfc(x) = 1 − erf(x), without cancellation for large x (continued fraction above 3). */
export function erfc(x: number): number {
  if (Number.isNaN(x)) return NaN;
  if (x < 3) return 1 - erf(x);
  let f = x;
  for (let k = 80; k >= 1; k--) f = x + k / 2 / f;
  return Math.exp(-x * x) / SQRT_PI / f;
}
/** Φ((x − μ)/σ): the normal CDF. */
export function normalCdf(x: number, mu = 0, sigma = 1): number {
  if (x === Infinity) return 1;
  if (x === -Infinity) return 0;
  const z = (x - mu) / (sigma * Math.SQRT2);
  return z < 0 ? 0.5 * erfc(-z) : 1 - 0.5 * erfc(z);
}
export const normalPdf = (x: number, mu = 0, sigma = 1) =>
  Math.exp(-0.5 * ((x - mu) / sigma) ** 2) / (sigma * Math.sqrt(2 * Math.PI));

// ------------------------------------------------------------------ the chart model
/** A discrete distribution ready to draw: values x and P(X = x), exact (Rat) or approximate (number). */
export interface DiscreteModel {
  kind: 'binomial' | 'geometric' | 'uniform' | 'poisson';
  xs: number[];
  /** exact probabilities (binomial, geometric, uniform), else null */
  exact: Rat[] | null;
  probs: number[];
}
export function discreteModel(d: DistParams): DiscreteModel | null {
  switch (d.kind) {
    case 'binomial': {
      const exact = binomialPmf(d.n, d.p);
      return { kind: d.kind, xs: exact.map((_, k) => k), exact, probs: exact.map(ratToNumber) };
    }
    case 'geometric': {
      const exact = geometricPmf(d.p, geometricEnd(d.p));
      return { kind: d.kind, xs: exact.map((_, i) => i + 1), exact, probs: exact.map(ratToNumber) };
    }
    case 'uniform': {
      const exact = uniformPmf(d.a, d.b);
      return { kind: d.kind, xs: exact.map((_, i) => d.a + i), exact, probs: exact.map(ratToNumber) };
    }
    case 'poisson': {
      const probs = poissonPmf(d.lambda, poissonEnd(d.lambda));
      return { kind: d.kind, xs: probs.map((_, k) => k), exact: null, probs };
    }
    case 'normal':
      return null;
  }
}

/** P(a ≤ X ≤ b): exact for binomial, geometric and uniform; a decimal for Poisson and normal. */
export type RangeProb = { exact: Rat; approx: number } | { exact: null; approx: number };
/** The interval ends of the discrete kinds are limited to |a|, |b| ≤ 1000 (the normal interval is free). */
export const RANGE_ABS = 1000;
export const rangeOk = (kind: DistKind, a: number, b: number) =>
  Number.isFinite(a) &&
  Number.isFinite(b) &&
  (kind === 'normal' || (Math.abs(a) <= RANGE_ABS && Math.abs(b) <= RANGE_ABS));
export function rangeProb(d: DistParams, a: number, b: number): RangeProb {
  if (!rangeOk(d.kind, a, b)) throw new RangeError('rangeProb: interval ends out of range');
  if (d.kind === 'normal') {
    const v = a > b ? 0 : Math.max(0, normalCdf(b, d.mu, d.sigma) - normalCdf(a, d.mu, d.sigma));
    return { exact: null, approx: v };
  }
  // integer values in [a, b]
  const lo = Math.ceil(a);
  const hi = Math.floor(b);
  if (d.kind === 'poisson') {
    if (lo > hi || hi < 0) return { exact: null, approx: 0 };
    const top = Math.min(hi, 1000);
    const pmf = poissonPmf(d.lambda, top);
    let s = 0;
    for (let k = Math.max(0, lo); k <= top; k++) s += pmf[k];
    return { exact: null, approx: Math.min(1, s) };
  }
  let exact: Rat;
  if (d.kind === 'binomial') {
    const pmf = binomialPmf(d.n, d.p);
    exact = Rat.ZERO;
    for (let k = Math.max(0, lo); k <= Math.min(d.n, hi); k++) exact = exact.add(pmf[k]);
  } else if (d.kind === 'geometric') {
    // P(lo ≤ X ≤ hi) = (1 − p)^(lo − 1) − (1 − p)^hi for 1 ≤ lo ≤ hi (the whole support, not only the shown part)
    const l = Math.max(1, lo);
    const q = Rat.ONE.sub(d.p);
    exact = l > hi ? Rat.ZERO : ratPow(q, l - 1).sub(ratPow(q, hi));
  } else {
    const l = Math.max(d.a, lo);
    const h = Math.min(d.b, hi);
    exact = l > h ? Rat.ZERO : Rat.of(h - l + 1, d.b - d.a + 1);
  }
  return { exact, approx: ratToNumber(exact) };
}

/** Mean, variance and standard deviation: exact (rational / surd) where they are, decimals otherwise. */
export type Moments =
  { exact: true; mean: Rat; variance: Rat; sd: Surd } | { exact: false; mean: number; variance: number; sd: number };
export function moments(d: DistParams): Moments {
  const ex = (mean: Rat, variance: Rat): Moments => ({ exact: true, mean, variance, sd: sqrtRat(variance) });
  switch (d.kind) {
    case 'binomial':
      return ex(d.p.mul(d.n), d.p.mul(d.n).mul(Rat.ONE.sub(d.p)));
    case 'geometric':
      return ex(Rat.ONE.div(d.p), Rat.ONE.sub(d.p).div(d.p.mul(d.p)));
    case 'uniform': {
      const m = d.b - d.a + 1;
      return ex(Rat.of(d.a + d.b, 2), Rat.of(m * m - 1, 12));
    }
    case 'poisson':
      return { exact: false, mean: d.lambda, variance: d.lambda, sd: Math.sqrt(d.lambda) };
    case 'normal':
      return { exact: false, mean: d.mu, variance: d.sigma * d.sigma, sd: d.sigma };
  }
}

/** The closed-form formulas (pmf / density, mean, variance) in LaTeX. */
export const FORMULAS: Record<DistKind, { pmf: string; mean: string; variance: string }> = {
  binomial: {
    pmf: 'P(X=k)=\\binom{n}{k}p^k(1-p)^{n-k},\\ k=0,\\dots,n',
    mean: 'E[X]=np',
    variance: '\\operatorname{Var}(X)=np(1-p)',
  },
  geometric: {
    pmf: 'P(X=k)=(1-p)^{k-1}p,\\ k=1,2,\\dots',
    mean: 'E[X]=\\dfrac{1}{p}',
    variance: '\\operatorname{Var}(X)=\\dfrac{1-p}{p^2}',
  },
  uniform: {
    pmf: 'P(X=k)=\\dfrac{1}{b-a+1},\\ k=a,\\dots,b',
    mean: 'E[X]=\\dfrac{a+b}{2}',
    variance: '\\operatorname{Var}(X)=\\dfrac{(b-a+1)^2-1}{12}',
  },
  poisson: {
    pmf: 'P(X=k)=\\dfrac{e^{-\\lambda}\\lambda^k}{k!},\\ k=0,1,\\dots',
    mean: 'E[X]=\\lambda',
    variance: '\\operatorname{Var}(X)=\\lambda',
  },
  normal: {
    pmf: 'f(x)=\\dfrac{1}{\\sigma\\sqrt{2\\pi}}e^{-\\frac{(x-\\mu)^2}{2\\sigma^2}}',
    mean: 'E[X]=\\mu',
    variance: '\\operatorname{Var}(X)=\\sigma^2',
  },
};

/** A fixed number of decimals, with a true minus sign. */
export const fixed = (v: number, places: number) => {
  const s = v.toFixed(places);
  return (/^-0\.?0*$/.test(s) ? s.slice(1) : s).replace('-', '−');
};
