// Algevia 3.5 Release Q: 3D vectors and the cross product — the exact model against independent methods (Levi-Civita
// sum, Leibniz determinant, brute-force surds, the Lagrange identity) and the projection against linearity.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  add3,
  cross3,
  crossTex,
  det3,
  dot3,
  norm2,
  parseComponent,
  project,
  sqrtSurd,
  surdFrac,
  surdTex,
  surdValue,
  triple,
  tripleDetTex,
  vec3Facts,
  type V3,
} from '../../src/viz/vec3.ts';
import { renderTex } from '../../src/ui/math.tsx';

const comp = fc.integer({ min: -9, max: 9 });
const vec = fc.tuple(comp, comp, comp) as fc.Arbitrary<V3>;
const RUNS = { numRuns: 400 };

/** Levi-Civita symbol ε_ijk */
const eps = (i: number, j: number, k: number) => ((i - j) * (j - k) * (k - i)) / 2;
const crossLC = (u: V3, v: V3): number[] =>
  [0, 1, 2].map((i) => {
    let s = 0;
    for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) s += eps(i, j, k) * u[j] * v[k];
    return s;
  });
/** Leibniz formula: sum over the six permutations */
const PERMS: [number, number, number, number][] = [
  [0, 1, 2, 1],
  [1, 2, 0, 1],
  [2, 0, 1, 1],
  [0, 2, 1, -1],
  [2, 1, 0, -1],
  [1, 0, 2, -1],
];
const detLeibniz = (a: V3, b: V3, c: V3) => PERMS.reduce((s, [p, q, r, sg]) => s + sg * a[p] * b[q] * c[r], 0);
const neg = (u: V3): number[] => u.map((x) => 0 - x);
const same = (a: readonly number[], b: readonly number[]) => a.every((x, i) => x === b[i]);

describe('cross product', () => {
  it('matches the Levi-Civita sum and is anti-commutative', () => {
    fc.assert(
      fc.property(vec, vec, (u, v) => same(cross3(u, v), crossLC(u, v)) && same(cross3(v, u), neg(cross3(u, v)))),
      RUNS,
    );
  });

  it('the determinant expansion shown evaluates to u × v', () => {
    fc.assert(
      fc.property(vec, vec, (u, v) => {
        const { expansion, result } = crossTex(u, v);
        // evaluate the three minors written in the expansion "(a\cdot b - c\cdot d)\,\mathbf{i} - (…)\,\mathbf{j} + (…)\,\mathbf{k}"
        const num = (s: string) => Number(s.replace(/[()]/g, ''));
        const minors = [
          ...expansion.matchAll(/\(([^\\]+)\\cdot ([^ ]+) - ([^\\]+)\\cdot ([^)]+\)?)\)\\,\\mathbf/g),
        ].map((m) => num(m[1]) * num(m[2]) - num(m[3]) * num(m[4]));
        const c = cross3(u, v);
        return (
          minors.length === 3 &&
          minors[0] === c[0] &&
          -minors[1] === c[1] &&
          minors[2] === c[2] &&
          result === `\\left(${c[0]},\\ ${c[1]},\\ ${c[2]}\\right)`
        );
      }),
      RUNS,
    );
    expect(cross3([1, 2, 0], [0, 1, 3])).toEqual([6, -3, 1]);
    expect(cross3([1, 0, 0], [0, 1, 0])).toEqual([0, 0, 1]); // i × j = k
  });

  it('is orthogonal to both factors', () => {
    fc.assert(
      fc.property(vec, vec, (u, v) => dot3(cross3(u, v), u) === 0 && dot3(cross3(u, v), v) === 0),
      RUNS,
    );
  });

  it('satisfies the Lagrange identity |u×v|² + (u·v)² = |u|²|v|²', () => {
    fc.assert(
      fc.property(vec, vec, (u, v) => norm2(cross3(u, v)) + dot3(u, v) ** 2 === norm2(u) * norm2(v)),
      RUNS,
    );
  });

  it('is bilinear', () => {
    fc.assert(
      fc.property(vec, vec, vec, (u, v, w) => same(cross3(add3(u, v), w), add3(cross3(u, w), cross3(v, w)))),
      RUNS,
    );
  });
});

describe('scalar triple product', () => {
  it('equals the 3×3 determinant (cofactor and Leibniz) and is invariant under cyclic shifts', () => {
    fc.assert(
      fc.property(vec, vec, vec, (u, v, w) => {
        const t = triple(u, v, w);
        return (
          t === det3(u, v, w) &&
          t === detLeibniz(u, v, w) &&
          t === triple(v, w, u) &&
          t === triple(w, u, v) &&
          t === -triple(v, u, w)
        );
      }),
      RUNS,
    );
    expect(triple([1, 0, 0], [0, 1, 0], [0, 0, 1])).toBe(1);
    expect(triple([1, 2, 3], [2, 4, 6], [0, 1, 5])).toBe(0); // u ∥ v: coplanar
  });

  it('the determinant TeX renders', () => {
    const html = renderTex(tripleDetTex([1, -2, 3], [0, 1, 3], [4, 5, -6]), true);
    expect(html).not.toContain('katex-error');
  });
});

describe('surds', () => {
  const squareFree = (r: number) => {
    for (let j = 2; j * j <= r; j++) if (r % (j * j) === 0) return false;
    return true;
  };
  it('sqrtSurd takes the whole square part out (brute force, n ≤ 2000)', () => {
    expect(sqrtSurd(0)).toEqual({ k: 0, r: 1 });
    for (let n = 1; n <= 2000; n++) {
      let best = 1;
      for (let k = 1; k * k <= n; k++) if (n % (k * k) === 0) best = k;
      const s = sqrtSurd(n);
      expect(s.k, `n=${n}`).toBe(best);
      expect(s.k * s.k * s.r).toBe(n);
      expect(squareFree(s.r), `n=${n}`).toBe(true);
    }
    expect(() => sqrtSurd(-1)).toThrow(RangeError);
    expect(() => sqrtSurd(2.5)).toThrow(RangeError);
  });

  it('surdFrac is reduced and keeps its value', () => {
    fc.assert(
      fc.property(fc.integer({ min: -500, max: 500 }), fc.integer({ min: 1, max: 500 }), fc.nat(5000), (n, d, r) => {
        const s = surdFrac(n, d, r);
        const ok = Math.abs(surdValue(s) - (n / d) * Math.sqrt(r)) <= 1e-9 * Math.max(1, Math.abs(surdValue(s)));
        const reduced = s.n === 0 ? s.d === 1 && s.r === 1 : s.d > 0 && squareFree(s.r) && gcdN(s.n, s.d) === 1;
        return ok && reduced;
      }),
      RUNS,
    );
  });

  it('TeX forms', () => {
    expect(surdTex(surdFrac(1, 1, 20))).toBe('2\\sqrt{5}');
    expect(surdTex(surdFrac(1, 1, 49))).toBe('7');
    expect(surdTex(surdFrac(1, 1, 46))).toBe('\\sqrt{46}');
    expect(surdTex(surdFrac(2, 50, 50))).toBe('\\frac{\\sqrt{2}}{5}');
    expect(surdTex(surdFrac(-3, 4, 8))).toBe('-\\frac{3\\sqrt{2}}{2}');
    expect(surdTex(surdFrac(3, 4, 1))).toBe('\\frac{3}{4}');
    expect(surdTex(surdFrac(0, 7, 3))).toBe('0');
  });
});
const gcdN = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcdN(b, a % b));

describe('facts shown by the tool', () => {
  it('the default vectors', () => {
    const f = vec3Facts([1, 2, 0], [0, 1, 3]);
    expect(f.sum).toEqual([1, 3, 3]);
    expect(f.diff).toEqual([1, 1, -3]);
    expect(f.dot).toBe(2);
    expect(f.cross).toEqual([6, -3, 1]);
    expect(surdTex(f.crossNorm)).toBe('\\sqrt{46}');
    expect(surdTex(f.triangle)).toBe('\\frac{\\sqrt{46}}{2}');
    expect(surdTex(f.cos!)).toBe('\\frac{\\sqrt{2}}{5}'); // 2 / (√5 · √10)
    expect(f.angleDeg!.toFixed(1)).toBe('73.6');
    expect(f.angleExact).toBe(false);
    expect(f.perpendicular).toBe(false);
    expect(f.parallel).toBe(false);
  });

  it('cos θ is exact: cos²θ·|u|²|v|² = (u·v)², and θ agrees with acos', () => {
    fc.assert(
      fc.property(vec, vec, (u, v) => {
        const f = vec3Facts(u, v);
        const N = norm2(u) * norm2(v);
        if (N === 0) return f.cos === null && f.angleDeg === null;
        const c = f.cos!;
        // (n/d)² r = dot² / N  ⇔  n² r N = dot² d²
        const exact = c.n * c.n * c.r * N === f.dot * f.dot * c.d * c.d && Math.sign(c.n) === Math.sign(f.dot);
        // compare cosines, not angles: acos is ill-conditioned near ±1 (antiparallel u = −v gives 179.99999…° in
        // floating point, while the tool's exact 180° is right — CI counterexample [[-8,-2,6],[8,2,-6]])
        const ref = f.dot / Math.sqrt(norm2(u)) / Math.sqrt(norm2(v));
        const shown = Math.cos((f.angleDeg! * Math.PI) / 180);
        return exact && Math.abs(shown - ref) < 1e-12 && f.angleDeg! >= 0 && f.angleDeg! <= 180;
      }),
      RUNS,
    );
  });

  it('antiparallel and parallel vectors give exactly 180° and 0°', () => {
    expect(vec3Facts([-8, -2, 6], [8, 2, -6]).angleDeg).toBe(180);
    expect(vec3Facts([1, 2, 3], [2, 4, 6]).angleDeg).toBe(0);
    expect(vec3Facts([1, 0, 0], [0, 0, 5]).angleDeg).toBe(90);
  });

  it('areas: (parallelogram)² = |u×v|² and triangle = ½ parallelogram, exactly', () => {
    fc.assert(
      fc.property(vec, vec, (u, v) => {
        const f = vec3Facts(u, v);
        const p = f.crossNorm;
        const tr = f.triangle;
        return p.n * p.n * p.r === f.nc2 * p.d * p.d && 2 * tr.n * p.d === p.n * tr.d && tr.r === p.r;
      }),
      RUNS,
    );
  });

  it('perpendicular and parallel flags; exact angles', () => {
    expect(vec3Facts([1, 0, 0], [0, 5, 0])).toMatchObject({ perpendicular: true, angleDeg: 90, angleExact: true });
    expect(vec3Facts([1, 2, 3], [-2, -4, -6])).toMatchObject({ parallel: true, angleDeg: 180, angleExact: true });
    expect(vec3Facts([1, 2, 3], [2, 4, 6])).toMatchObject({ parallel: true, angleDeg: 0 });
    expect(vec3Facts([0, 0, 0], [1, 2, 3])).toMatchObject({ parallel: true, perpendicular: true, cos: null });
  });

  it('every TeX string the tool builds renders without a KaTeX error', () => {
    fc.assert(
      fc.property(vec, vec, (u, v) => {
        const { det, expansion, result } = crossTex(u, v);
        const f = vec3Facts(u, v);
        return [det, expansion, result, surdTex(f.crossNorm), surdTex(f.triangle), f.cos ? surdTex(f.cos) : '0'].every(
          (t) => !renderTex(t, true).includes('katex-error'),
        );
      }),
      { numRuns: 60 },
    );
  });
});

describe('orthographic projection', () => {
  const ang = fc.integer({ min: -180, max: 180 });
  const el = fc.integer({ min: -90, max: 90 });
  const close = (a: number, b: number) => Math.abs(a - b) < 1e-9;
  it('keeps the origin fixed', () => {
    fc.assert(
      fc.property(ang, el, (a, e) => {
        const o = project([0, 0, 0], a, e);
        return close(o.x, 0) && close(o.y, 0) && close(o.depth, 0);
      }),
    );
  });
  it('is linear and never lengthens a vector', () => {
    fc.assert(
      fc.property(vec, vec, comp, ang, el, (u, v, k, a, e) => {
        const pu = project(u, a, e);
        const pv = project(v, a, e);
        const ps = project([k * u[0] + v[0], k * u[1] + v[1], k * u[2] + v[2]], a, e);
        const len3 = Math.sqrt(norm2(u));
        return (
          close(ps.x, k * pu.x + pv.x) &&
          close(ps.y, k * pu.y + pv.y) &&
          close(ps.depth, k * pu.depth + pv.depth) &&
          Math.hypot(pu.x, pu.y) <= len3 + 1e-9 &&
          // an orthonormal frame: the three coordinates keep the length
          close(pu.x ** 2 + pu.y ** 2 + pu.depth ** 2, norm2(u))
        );
      }),
      RUNS,
    );
  });
  it('default view: z points up, x and y spread left and right', () => {
    const z = project([0, 0, 1], 35, 25);
    expect(z.x).toBeCloseTo(0, 12);
    expect(z.y).toBeGreaterThan(0);
    expect(project([1, 0, 0], 35, 25).x).toBeLessThan(0);
    expect(project([0, 1, 0], 35, 25).x).toBeGreaterThan(0);
  });
});

describe('typed components', () => {
  it('accepts integers and clamps them to −9…9', () => {
    expect(parseComponent('4')).toBe(4);
    expect(parseComponent(' -7 ')).toBe(-7);
    expect(parseComponent('−3')).toBe(-3);
    expect(parseComponent('25')).toBe(9);
    expect(parseComponent('-100')).toBe(-9);
    for (const bad of ['', '-', '1.5', '1e2', 'x', '2+3']) expect(parseComponent(bad), bad).toBeNull();
  });
});
