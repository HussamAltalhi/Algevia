// Algevia 3.5 Release Q1: named probability distributions — exact pmfs against brute-force enumeration and closed
// forms, moments from the pmf against the textbook formulas, the normal CDF against Simpson integration of the density.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { Rat } from '../../src/core/rational.ts';
import {
  binom,
  binomialPmf,
  checkParams,
  discreteModel,
  erf,
  geometricEnd,
  geometricPmf,
  moments,
  normalCdf,
  normalPdf,
  parseP,
  poissonEnd,
  poissonPmf,
  ratPow,
  ratToNumber,
  rangeOk,
  rangeProb,
  sqrtRat,
  surdTex,
  uniformPmf,
  type DistParams,
} from '../../src/viz/distributions.ts';

const sum = (xs: Rat[]) => xs.reduce((s, x) => s.add(x), Rat.ZERO);
/** E[X] and Var(X) = E[X²] − E[X]² computed from a pmf on the given values. */
const pmfMoments = (xs: number[], ps: Rat[]) => {
  const m1 = ps.reduce((s, p, i) => s.add(p.mul(xs[i])), Rat.ZERO);
  const m2 = ps.reduce((s, p, i) => s.add(p.mul(xs[i] * xs[i])), Rat.ZERO);
  return { mean: m1, variance: m2.sub(m1.mul(m1)) };
};
const pArb = fc
  .integer({ min: 1, max: 20 })
  .chain((d) => fc.tuple(fc.integer({ min: 0, max: d }), fc.constant(d)))
  .map(([k, d]) => Rat.of(k, d));
const pPosArb = fc
  .integer({ min: 1, max: 20 })
  .chain((d) => fc.tuple(fc.integer({ min: 1, max: d }), fc.constant(d)))
  .map(([k, d]) => Rat.of(k, d));

describe('exact helpers', () => {
  it('binomial coefficients match Pascal’s rule', () => {
    for (let n = 1; n <= 40; n++)
      for (let k = 0; k <= n; k++) expect(binom(n, k)).toBe(binom(n - 1, k - 1) + binom(n - 1, k));
    expect(binom(40, 20)).toBe(137846528820n);
  });
  it('√r is an exact surd: coef² · rad = r, rad squarefree', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 5000 }), fc.integer({ min: 1, max: 5000 }), (n, d) => {
        const r = Rat.of(n, d);
        const s = sqrtRat(r);
        expect(s.coef.mul(s.coef).mul(Rat.of(s.rad)).eq(r)).toBe(true);
        for (let q = 2n; q * q <= s.rad; q++) expect(s.rad % (q * q)).not.toBe(0n);
      }),
    );
    expect(surdTex(sqrtRat(Rat.of(5, 2)))).toBe('\\tfrac{\\sqrt{10}}{2}');
    expect(surdTex(sqrtRat(Rat.of(9, 4)))).toBe('\\tfrac{3}{2}');
  });
  it('ratToNumber survives numerators and denominators beyond the double range', () => {
    const r = Rat.of(3n ** 900n, 3n ** 900n * 4n);
    expect(ratToNumber(r)).toBeCloseTo(0.25, 12);
    expect(ratToNumber(Rat.of(-7, 8))).toBe(-0.875);
  });
  it('parses p and validates parameters', () => {
    expect(parseP(1, 2)?.eq(Rat.of(1, 2))).toBe(true);
    expect(parseP(3, 2)).toBeNull();
    expect(parseP(1, 21)).toBeNull();
    expect(parseP(1, 0)).toBeNull();
    expect(parseP(1.5, 3)).toBeNull();
    expect(checkParams({ kind: 'binomial', n: 41, p: Rat.of(1, 2) })).toBe('n');
    expect(checkParams({ kind: 'binomial', n: 40, p: Rat.of(0) })).toBeNull();
    expect(checkParams({ kind: 'geometric', p: Rat.of(0) })).toBe('pGeom');
    expect(checkParams({ kind: 'uniform', a: 3, b: 2 })).toBe('uniform');
    expect(checkParams({ kind: 'poisson', lambda: 0.05 })).toBe('lambda');
    expect(checkParams({ kind: 'normal', mu: 0, sigma: 0 })).toBe('sigma');
    expect(checkParams({ kind: 'normal', mu: 2.5, sigma: 0.3 })).toBeNull();
  });
});

describe('binomial', () => {
  it('pmf sums to exactly 1', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 40 }), pArb, (n, p) => {
        expect(sum(binomialPmf(n, p)).eq(1)).toBe(true);
      }),
      { numRuns: 60 },
    );
  });
  it('pmf equals brute-force enumeration of all 2^n outcomes (n ≤ 12, p = 1/2 and p = 1/3, weighted)', () => {
    for (const p of [Rat.of(1, 2), Rat.of(1, 3)]) {
      const q = Rat.ONE.sub(p);
      for (let n = 1; n <= 12; n++) {
        const acc: Rat[] = Array.from({ length: n + 1 }, () => Rat.ZERO);
        for (let mask = 0; mask < 1 << n; mask++) {
          let w = Rat.ONE;
          let k = 0;
          for (let i = 0; i < n; i++)
            if (mask & (1 << i)) {
              w = w.mul(p);
              k++;
            } else w = w.mul(q);
          acc[k] = acc[k].add(w);
        }
        const pmf = binomialPmf(n, p);
        acc.forEach((v, k) => expect(pmf[k].eq(v), `n=${n} k=${k} p=${p}`).toBe(true));
      }
    }
  });
  it('mean and variance from the pmf equal np and np(1 − p) exactly', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 40 }), pArb, (n, p) => {
        const pmf = binomialPmf(n, p);
        const m = pmfMoments(
          pmf.map((_, k) => k),
          pmf,
        );
        const mo = moments({ kind: 'binomial', n, p });
        if (!mo.exact) throw new Error('expected exact moments');
        expect(m.mean.eq(p.mul(n))).toBe(true);
        expect(m.variance.eq(p.mul(n).mul(Rat.ONE.sub(p)))).toBe(true);
        expect(mo.mean.eq(m.mean) && mo.variance.eq(m.variance)).toBe(true);
      }),
      { numRuns: 40 },
    );
  });
});

describe('geometric', () => {
  it('partial sums equal 1 − (1 − p)^K exactly, and the shown support ends when the tail drops below 1/1000', () => {
    fc.assert(
      fc.property(pPosArb, (p) => {
        const K = geometricEnd(p);
        const q = Rat.ONE.sub(p);
        const pmf = geometricPmf(p, K);
        for (let k = 1; k <= K; k++) expect(sum(pmf.slice(0, k)).eq(Rat.ONE.sub(ratPow(q, k)))).toBe(true);
        expect(ratPow(q, K).cmp(Rat.of(1, 1000))).toBeLessThan(0);
        if (K > 1) expect(ratPow(q, K - 1).cmp(Rat.of(1, 1000))).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 60 },
    );
    expect(geometricEnd(Rat.ONE)).toBe(1);
    expect(geometricEnd(Rat.of(1, 2))).toBe(10); // 2^-10 < 1/1000 ≤ 2^-9
  });
  it('mean 1/p and variance (1 − p)/p² match the pmf moments: the truncated sums converge to them', () => {
    // E[X] over 1 … K equals 1/p − (1 − p)^K (K + 1/p) exactly (differentiate the geometric series)
    for (const p of [Rat.of(1, 2), Rat.of(1, 3), Rat.of(2, 7), Rat.of(1, 20), Rat.ONE]) {
      const K = 60;
      const pmf = geometricPmf(p, K);
      const xs = pmf.map((_, i) => i + 1);
      const q = Rat.ONE.sub(p);
      const { mean } = pmfMoments(xs, pmf);
      const inv = Rat.ONE.div(p);
      expect(mean.eq(inv.sub(ratPow(q, K).mul(inv.add(K))))).toBe(true);
      const mo = moments({ kind: 'geometric', p });
      if (!mo.exact) throw new Error('expected exact moments');
      expect(mo.mean.eq(inv)).toBe(true);
      expect(mo.variance.eq(q.div(p.mul(p)))).toBe(true);
      // over a long support (floating point, independent of the closed forms) the moments converge to them
      const pf = ratToNumber(p);
      let m1 = 0;
      let m2 = 0;
      for (let k = 1; k <= 2000; k++) {
        const w = pf * (1 - pf) ** (k - 1);
        m1 += k * w;
        m2 += k * k * w;
      }
      expect(Math.abs(m1 - ratToNumber(mo.mean))).toBeLessThan(1e-9);
      expect(Math.abs(m2 - m1 * m1 - ratToNumber(mo.variance))).toBeLessThan(1e-7);
    }
  });
});

describe('discrete uniform', () => {
  it('pmf sums to 1 and the moments equal (a + b)/2 and ((b − a + 1)² − 1)/12 exactly', () => {
    fc.assert(
      fc.property(fc.integer({ min: -100, max: 100 }), fc.integer({ min: 0, max: 100 }), (a, w) => {
        const b = Math.min(100, a + w);
        const pmf = uniformPmf(a, b);
        expect(sum(pmf).eq(1)).toBe(true);
        const m = pmfMoments(
          pmf.map((_, i) => a + i),
          pmf,
        );
        const mo = moments({ kind: 'uniform', a, b });
        if (!mo.exact) throw new Error('expected exact moments');
        expect(m.mean.eq(Rat.of(a + b, 2)) && mo.mean.eq(m.mean)).toBe(true);
        expect(m.variance.eq(Rat.of((b - a + 1) ** 2 - 1, 12)) && mo.variance.eq(m.variance)).toBe(true);
      }),
      { numRuns: 80 },
    );
  });
});

describe('interval probabilities of the discrete kinds equal the sum of the pmf', () => {
  it('binomial, geometric and uniform: exact', () => {
    const cases: DistParams[] = [
      { kind: 'binomial', n: 10, p: Rat.of(1, 2) },
      { kind: 'binomial', n: 17, p: Rat.of(3, 7) },
      { kind: 'binomial', n: 40, p: Rat.of(1, 3) },
      { kind: 'geometric', p: Rat.of(1, 3) },
      { kind: 'geometric', p: Rat.of(5, 6) },
      { kind: 'uniform', a: -4, b: 9 },
    ];
    for (const d of cases) {
      const m = discreteModel(d)!;
      fc.assert(
        fc.property(fc.integer({ min: -6, max: 45 }), fc.integer({ min: -6, max: 45 }), (a, b) => {
          const r = rangeProb(d, a, b);
          let s = Rat.ZERO;
          m.xs.forEach((x, i) => {
            if (x >= a && x <= b) s = s.add(m.exact![i]);
          });
          if (d.kind === 'geometric') {
            // the shown support is truncated: add the exact pmf for values beyond it
            const K = m.xs.length;
            const extra = geometricPmf(d.p, Math.max(K, b));
            for (let x = Math.max(K + 1, a); x <= b; x++) s = s.add(extra[x - 1]);
          }
          expect(r.exact?.eq(s), `${d.kind} [${a}, ${b}]`).toBe(true);
        }),
        { numRuns: 60 },
      );
      // non-integer ends take the integers inside
      const r = rangeProb(d, 2.5, 5.5);
      const full = d.kind === 'geometric' ? geometricPmf(d.p, 10) : m.exact!;
      const xs = d.kind === 'geometric' ? full.map((_, i) => i + 1) : m.xs;
      const s = xs.reduce((acc, x, i) => (x >= 3 && x <= 5 ? acc.add(full[i]) : acc), Rat.ZERO);
      expect(r.exact?.eq(s)).toBe(true);
    }
    expect(rangeProb({ kind: 'binomial', n: 10, p: Rat.of(1, 2) }, 3, 7).exact?.toString()).toBe('57/64'); // (120 + 210 + 252 + 210 + 120)/1024;
    expect(rangeProb({ kind: 'uniform', a: 1, b: 6 }, 2, 4).exact?.toString()).toBe('1/2');
    expect(rangeProb({ kind: 'geometric', p: Rat.of(1, 3) }, 1, 3).exact?.toString()).toBe('19/27');
  });
  it('discrete interval ends are limited to ±1000 (a huge power is never computed)', () => {
    expect(rangeOk('geometric', 1, 1000)).toBe(true);
    expect(rangeOk('geometric', 1, 1001)).toBe(false);
    expect(rangeOk('normal', -5000, 5000)).toBe(true);
    expect(rangeOk('normal', 0, Infinity)).toBe(false);
    expect(() => rangeProb({ kind: 'geometric', p: Rat.of(1, 20) }, 1, 1e9)).toThrow(RangeError);
    const q = Rat.of(19, 20);
    expect(rangeProb({ kind: 'geometric', p: Rat.of(1, 20) }, 1, 1000).exact?.eq(Rat.ONE.sub(ratPow(q, 1000)))).toBe(
      true,
    );
  });
  it('Poisson: the decimal sum of the pmf', () => {
    const r = rangeProb({ kind: 'poisson', lambda: 3 }, 2, 4);
    const pmf = poissonPmf(3, 4);
    expect(r.exact).toBeNull();
    expect(r.approx).toBeCloseTo(pmf[2] + pmf[3] + pmf[4], 14);
    expect(r.approx).toBeCloseTo(Math.exp(-3) * (9 / 2 + 27 / 6 + 81 / 24), 12);
  });
});

describe('Poisson', () => {
  it('pmf sums to ≈ 1 and has mean ≈ λ and variance ≈ λ', () => {
    for (const lambda of [0.1, 0.5, 1, 2.5, 7.3, 12, 20]) {
      const K = Math.ceil(lambda + 20 * Math.sqrt(lambda) + 30);
      const pmf = poissonPmf(lambda, K);
      const s = pmf.reduce((a, b) => a + b, 0);
      const m = pmf.reduce((a, p, k) => a + p * k, 0);
      const v = pmf.reduce((a, p, k) => a + p * k * k, 0) - m * m;
      expect(Math.abs(s - 1)).toBeLessThan(1e-12);
      expect(Math.abs(m - lambda)).toBeLessThan(1e-10);
      expect(Math.abs(v - lambda)).toBeLessThan(1e-9);
      // the shown support ends at the least K with P(X > K) < 1/1000
      const end = poissonEnd(lambda);
      const cdf = (k: number) => pmf.slice(0, k + 1).reduce((a, b) => a + b, 0);
      expect(1 - cdf(end)).toBeLessThan(1e-3);
      if (end > 0) expect(1 - cdf(end - 1)).toBeGreaterThanOrEqual(1e-3);
    }
  });
});

describe('normal', () => {
  const simpson = (f: (x: number) => number, a: number, b: number, n = 10_000) => {
    const h = (b - a) / n;
    let s = f(a) + f(b);
    for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * f(a + i * h);
    return (s * h) / 3;
  };
  it('the CDF matches Simpson integration of the density (10^4 steps) within 1e-6', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -50, max: 50, noNaN: true }),
        fc.double({ min: 0.1, max: 20, noNaN: true }),
        fc.double({ min: -6, max: 6, noNaN: true }),
        (mu, sigma, z) => {
          const x = mu + z * sigma;
          const lo = mu - 12 * sigma; // Φ(−12) < 1e-32
          const integral = simpson((t) => normalPdf(t, mu, sigma), lo, x);
          expect(Math.abs(normalCdf(x, mu, sigma) - integral)).toBeLessThan(1e-6);
        },
      ),
      { numRuns: 60 },
    );
  });
  it('is symmetric, monotone and has the known values', () => {
    fc.assert(
      fc.property(fc.double({ min: -9, max: 9, noNaN: true }), (z) => {
        expect(Math.abs(normalCdf(z) + normalCdf(-z) - 1)).toBeLessThan(1e-14);
        expect(normalCdf(z + 0.01)).toBeGreaterThanOrEqual(normalCdf(z));
      }),
    );
    expect(normalCdf(0)).toBe(0.5);
    expect(normalCdf(1) - normalCdf(-1)).toBeCloseTo(0.682689492137086, 12);
    expect(normalCdf(1.96)).toBeCloseTo(0.97500210485178, 12);
    expect(normalCdf(-3)).toBeCloseTo(0.00134989803163009, 14);
    expect(erf(0.5)).toBeCloseTo(0.520499877813047, 14);
    expect(erf(3)).toBeCloseTo(0.999977909503001, 12);
    expect(erf(3.5)).toBeCloseTo(0.999999256901628, 14);
    // both sides of the switch between the series and the continued fraction agree
    expect(Math.abs(erf(3 - 1e-9) - erf(3 + 1e-9))).toBeLessThan(1e-12);
    const r = rangeProb({ kind: 'normal', mu: 10, sigma: 2 }, 8, 12);
    expect(r.exact).toBeNull();
    expect(r.approx).toBeCloseTo(0.682689492137086, 12);
    expect(rangeProb({ kind: 'normal', mu: 0, sigma: 1 }, 1, -1).approx).toBe(0);
  });
  it('moments are decimals', () => {
    const m = moments({ kind: 'normal', mu: 3, sigma: 2 });
    expect(m).toEqual({ exact: false, mean: 3, variance: 4, sd: 2 });
  });
});
