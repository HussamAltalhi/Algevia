// Laboratories and tools of batch math1 (Release W): matrices, optimisation, calculus, numerical methods, integration.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { det, equal, identity, inverse, mul, pow, rank, solve } from '../../src/core/matrix.ts';
import { Rat } from '../../src/core/rational.ts';
import { Rng } from '../../src/core/rng.ts';
import { numerEngine, numerValue, type NumerData } from '../../src/engines/math/m32/numerical.ts';
import { optEngine, optValue, type OptData } from '../../src/engines/math/m32/optimisation.ts';
import { padd, pderiv, peval, pmul, poly, psub, type Poly } from '../../src/engines/math/m32/poly.ts';
import { descend, levelCurves } from '../../src/labs/descent.ts';
import { detFrom, eliminate } from '../../src/labs/elimination.ts';
import { constant, dec, decTex, exactFunction, formula, ratFrom, ratNumber, roundUp } from '../../src/labs/formula.ts';
import { equalNodes, interpolate, nearValue, shortList, shortText, valueAt } from '../../src/labs/interpolation.ts';
import { awayFromZero, enclose, largest, size } from '../../src/labs/interval.ts';
import {
  across,
  clipTo,
  constraints,
  objective,
  simplex,
  solveTwo,
  standardRows,
  type Constraint,
  type Rel,
} from '../../src/labs/linear-programme.ts';
import {
  boundOf,
  compareRules,
  gapsOf,
  orders,
  parabolas,
  reference,
  RULES,
  slopesOf,
} from '../../src/labs/quadrature.ts';
import {
  bisection,
  fixedPoint,
  halvingBounds,
  newton,
  referenceZero,
  secant,
  zeroAccuracy,
} from '../../src/labs/root-finding.ts';
import { MAX_DEGREE, SERIES_OF, taylor, taylorBound, taylorError, type Series } from '../../src/labs/taylor.ts';
import { compile, derivative, parse } from '../../src/viz/expr.ts';
import { setSettings } from '../../src/settings/store.ts';
import type { Panel } from '../../src/ui/labs/kit.tsx';
import matrixCalculator from '../../src/ui/labs/items/matrix-calculator.tsx';
import optimization from '../../src/ui/labs/items/optimization.tsx';
import linearAlgebra from '../../src/ui/labs/items/linear-algebra.tsx';
import calculus from '../../src/ui/labs/items/calculus.tsx';
import numericalMethods from '../../src/ui/labs/items/numerical-methods.tsx';
import numericalIntegration from '../../src/ui/labs/items/numerical-integration.tsx';

// the settings hook has no value for rendering on a server
vi.mock('../../src/settings/store.ts', async (original) => {
  const store = await original<typeof import('../../src/settings/store.ts')>();
  return { ...store, useSettings: () => store.getSettings() };
});

const ARABIC = /[\u0600-\u06ff]/;
const R = (n: number, d = 1) => Rat.of(n, d);
const s = (r: Rat | null) => r?.toString() ?? null;
const f1 = (src: string) => compile(parse(src, ['x']));
const read = (z: string, lines: string, vars = ['x', 'y']) => {
  const [o, c] = [objective(vars)(z), constraints(vars)(lines)];
  if (!o.ok || !c.ok) throw new Error(`${z} / ${lines}`);
  return { z: o.value, cons: c.value };
};

describe('matrices', () => {
  const A = Array.from({ length: 5 }, (_, i) =>
    Array.from({ length: 5 }, (_, j) => R(((((i * i + 3 * j + 2 * i * j) % 7) + 7) % 7) - 3, 1 + ((i + j) % 3))),
  );
  it('agree with SymPy on a 5 × 5 matrix of fractions', () => {
    expect(s(det(A))).toBe('629/48');
    expect(s(detFrom(eliminate(A, 'echelon')).det)).toBe('629/48');
    expect(rank(A)).toBe(5);
    expect(inverse(A)!.map((r) => r.map(s).join(' '))).toEqual([
      '-656/1887 -386/1887 140/629 832/1887 -150/629',
      '-28/629 252/629 156/629 -302/629 372/629',
      '-154/1887 128/1887 286/629 1484/1887 -576/629',
      '230/1887 446/1887 112/629 -844/1887 -120/629',
      '101/629 -280/629 246/629 56/629 6/629',
    ]);
    expect(s(pow(A, 4)[2][3])).toBe('-83/4');
  });
  it('find the inverse by eliminating [A | I]', () => {
    const rng = new Rng('labs-math1-inverse');
    for (let k = 0; k < 60; k++) {
      const n = rng.int(1, 5);
      const M = Array.from({ length: n }, () => Array.from({ length: n }, () => R(rng.int(-4, 4), rng.int(1, 3))));
      const I = identity(n);
      const e = eliminate(
        M.map((r, i) => [...r, ...I[i]]),
        'reduced',
        n,
      );
      const last = e.steps[e.steps.length - 1].m.map((r) => r.slice(n));
      if (det(M).isZero()) expect(e.pivots.length).toBeLessThan(n);
      else expect(equal(mul(M, last), I) && equal(mul(last, M), I)).toBe(true);
    }
  });
});

/** Every point where two border lines meet, without the code under test. */
function bruteCorners(cons: Constraint[]) {
  const lines = [...cons.map((c) => [...c.a, c.c]), [R(1), R(0), R(0)], [R(0), R(1), R(0)]];
  const out: Rat[][] = [];
  for (let i = 0; i < lines.length; i++)
    for (let j = 0; j < i; j++) {
      const p = solve([lines[i].slice(0, 2), lines[j].slice(0, 2)], [lines[i][2], lines[j][2]]);
      if (
        p &&
        p.every((x) => x.sign() >= 0) &&
        cons.every((c) => {
          const k = c.a[0].mul(p[0]).add(c.a[1].mul(p[1])).cmp(c.c);
          return c.rel === '=' ? k === 0 : c.rel === '<=' ? k <= 0 : k >= 0;
        }) &&
        !out.some((q) => q[0].eq(p[0]) && q[1].eq(p[1]))
      )
        out.push(p);
    }
  return out;
}

describe('linear programmes', () => {
  // SymPy 1.x lpmax/lpmin on the 60 programmes this seed gives
  const SYMPY =
    'empty|unbounded|empty|40/3|0|empty|45/2|empty|empty|0|empty|18|empty|30|unbounded|52/9|unbounded|14/3|14|0|empty|empty|-55/6|0|-1|0|empty|18|unbounded|91/4|unbounded|-11|-10|-110/9|-15|-170/27|empty|empty|0|empty|unbounded|-15|0|-13|empty|0|empty|0|empty|-385/17|-8/3|unbounded|0|-77/15|empty|1/2|-2/3|-14|0|unbounded'.split(
      '|',
    );
  it('agree with SymPy on random programmes, and list exactly the corners', () => {
    const r = new Rng('labs-math1-lp');
    SYMPY.forEach((known, i) => {
      const n = r.int(1, 4);
      const cons: Constraint[] = [];
      for (let k = 0; k < n; k++) {
        const a = [R(r.int(-4, 6)), R(r.int(-4, 6))];
        const rel = r.pick(['<=', '<=', '>=', '=='].slice(0, i % 4 === 3 ? 4 : 3)).replace('==', '=') as Rel;
        cons.push({ a, rel, c: R(r.int(-3, 20)) });
      }
      const obj = [R(r.int(-5, 7)), R(r.int(-5, 7))];
      const got = solveTwo(obj, r.bool() ? 'max' : 'min', cons);
      expect(got.status === 'empty' || got.status === 'unbounded' ? got.status : s(got.best), `case ${i}`).toBe(known);
      const key = (p: Rat[]) => p.map(s).join();
      expect(got.corners.map((c) => key(c.p)).sort(), `case ${i}`).toEqual(bruteCorners(cons).map(key).sort());
    });
  });
  it('agree with the exercise engine C30', () => {
    let seen = 0;
    for (let i = 0; i < 120; i++) {
      const sub = i % 2 ? 'lpMax' : 'lpMin';
      const x = optEngine.generate(new Rng(`labs-math1-c30-${i}`), {
        difficulty: ((i % 5) + 1) as 1 | 2 | 3 | 4 | 5,
        subcategory: sub,
      });
      const d = x?.data as OptData | undefined;
      if (!d || (d.kind !== 'lpMax' && d.kind !== 'lpMin')) continue;
      seen++;
      const max = d.kind === 'lpMax';
      const cons = d.cons!.map(([a, b, c]) => ({ a: [R(a), R(b)], rel: (max ? '<=' : '>=') as Rel, c: R(c) }));
      expect(
        s(
          solveTwo(
            d.obj!.map((v) => R(v)),
            max ? 'max' : 'min',
            cons,
          ).best,
        ),
      ).toBe(s(optValue(d)));
    }
    expect(seen).toBeGreaterThan(10);
  });
  it('say which kind of optimum there is', () => {
    const kind = (goal: 'max' | 'min', z: string, lines: string) => {
      const p = read(z, lines);
      return solveTwo(p.z, goal, p.cons);
    };
    expect(kind('max', '2x + 2y', 'x + y <= 6\nx <= 4').status).toBe('edge');
    expect(kind('max', 'x + y', 'x - y <= 2').status).toBe('unbounded');
    expect(kind('max', 'x', '1/2x - 3/4y <= 2').rays.map((r) => r.map(s).join())).toEqual(['3,2', '0,1']);
    expect(kind('min', 'x', 'y >= 1').status).toBe('ray');
    expect(kind('max', 'x', 'x + y <= -1').status).toBe('empty');
    expect(kind('max', '0x', 'x + y <= 3').status).toBe('all');
    expect(kind('max', 'x', 'x + y <= 0')).toMatchObject({ status: 'one', at: [0] });
  });
  it('clip the region to the drawing', () => {
    const p = read('x', 'x + y <= 4\n2x + y >= 2');
    const box = { x0: -1, x1: 10, y0: -1, y1: 10 };
    const pts = clipTo(box, p.cons);
    // shoelace: triangle of area 8 minus triangle of area 1
    const area = pts.reduce((a, q, i) => {
      const r = pts[(i + 1) % pts.length];
      return a + (q.x * r.y - r.x * q.y) / 2;
    }, 0);
    expect(Math.abs(area)).toBeCloseTo(7, 9);
    expect(clipTo(box, read('x', 'x + y <= -1').cons)).toHaveLength(0);
  });
  it('draw every line of the plane where it crosses the window', () => {
    const rng = new Rng('labs-math1-line');
    for (let i = 0; i < 300; i++) {
      const box = { x0: -rng.int(1, 9), x1: rng.int(1, 9), y0: -rng.int(1, 9) / 10, y1: rng.int(1, 900) };
      const [a, b, c] = [rng.int(-9, 9), rng.int(-9, 9), rng.int(-20, 20)];
      if (!a && !b) continue;
      const pts = across(box, a, b, c);
      for (const p of pts) expect(Math.abs(a * p.x + b * p.y - c)).toBeLessThan(1e-9 * 9000);
      expect(b ? pts.map((p) => p.x) : pts.map((p) => p.y)).toEqual(b ? [box.x0, box.x1] : [box.y0, box.y1]);
    }
  });
  it('judge redundant, parallel and touching constraints rightly', () => {
    const solved = (goal: 'max' | 'min', z: string, lines: string) => {
      const p = read(z, lines);
      const r = solveTwo(p.z, goal, p.cons);
      return [r.status, s(r.best), r.corners.map((c) => `${s(c.p[0])},${s(c.p[1])}`).join(' ')];
    };
    // by hand: the same line twice, a line that only touches, parallel lines with and without room between them
    expect(solved('max', 'x + y', 'x + y <= 4\n2x + 2y <= 8\nx + y <= 9')).toEqual(['edge', '4', '0,0 4,0 0,4']);
    expect(solved('max', 'x', 'x + y <= 4\nx <= 4')).toEqual(['one', '4', '0,0 4,0 0,4']);
    expect(solved('max', 'x', 'x + y <= 3\nx + y >= 4')).toEqual(['empty', null, '']);
    expect(solved('max', 'x', 'x + y <= 4\nx + y >= 4')).toEqual(
      ['one', '4', '4,0 0,4'].map((x, k) => (k === 2 ? '0,4 4,0' : x)),
    );
    expect(solved('max', 'x - y', 'x - y >= 1\nx - y <= 2')).toEqual(['ray', '2', '1,0 2,0']);
    expect(solved('max', 'x', 'x - y <= 0\nx - y >= 0')).toEqual(['unbounded', null, '0,0']);
    expect(solved('min', '-x', 'x = 2\ny = 3')).toEqual(['one', '-2', '2,3']);
    expect(solved('max', 'x', '0x <= -1')).toEqual(['empty', null, '']);
    expect(solved('max', '-x - y', 'x >= -5')).toEqual(['one', '0', '0,0']);
  });
  it('are read strictly', () => {
    const c = constraints(['x', 'y']);
    expect(c('2x + y <= 8 - x')).toEqual({ ok: true, value: [{ a: [R(3), R(1)], rel: '<=', c: R(8) }] });
    expect(c('٢x ≥ ٣')).toEqual({ ok: true, value: [{ a: [R(2), R(0)], rel: '>=', c: R(3) }] });
    for (const x of [
      '',
      '\n;',
      'x < 3',
      'x',
      'x <= 1 <= 2',
      'x*y <= 1',
      'x^2 <= 1',
      'z <= 1',
      '1/0x <= 1',
      'x <= 9999999',
      'x\n'.repeat(400),
      'x <= 1\n'.repeat(7),
      'س <= 1',
      '('.repeat(500),
    ])
      expect(c(x).ok, x.slice(0, 20)).toBe(false);
    for (const x of ['', '3', 'x + 1', 'xy', '1e9x', 'alert(1)', '-', 'x +'])
      expect(objective(['x', 'y'])(x).ok, x).toBe(false);
  });
});

describe('simplex', () => {
  it('reaches the best corner in two variables', () => {
    const rng = new Rng('labs-math1-simplex-2');
    for (let i = 0; i < 200; i++) {
      const m = rng.int(1, 6);
      const a = Array.from({ length: m }, () => [R(rng.int(-3, 6)), R(rng.int(-3, 6))]);
      const b = a.map(() => R(rng.int(0, 15)));
      const c = [R(rng.int(-4, 7)), R(rng.int(-4, 7))];
      const two = solveTwo(
        c,
        'max',
        a.map((row, k) => ({ a: row, rel: '<=' as const, c: b[k] })),
      );
      const one = simplex(c, a, b, 'bland');
      expect(one.end.k).not.toBe('cycle');
      expect(one.end.k === 'unbounded').toBe(two.status === 'unbounded');
      if (one.end.k !== 'optimal') continue;
      expect(s(one.z)).toBe(s(two.best));
      expect(two.at.length).toBeGreaterThan(0);
      if (one.end.other === 'no') expect(two.status).toBe('one');
      if (one.end.other === 'yes') expect(two.status).not.toBe('one');
    }
  });
  it('gives the best basis of all in four variables', () => {
    const rng = new Rng('labs-math1-simplex-4');
    for (let i = 0; i < 25; i++) {
      const [n, m] = [rng.int(3, 4), rng.int(2, 3)];
      const a = Array.from({ length: m }, () => Array.from({ length: n }, () => R(rng.int(0, 5))));
      a[0] = a[0].map((x) => x.add(1)); // keeps the region bounded
      const b = a.map(() => R(rng.int(0, 20)));
      const c = Array.from({ length: n }, () => R(rng.int(-3, 8)));
      let best = R(0);
      const full = a.map((r, k) => [...r, ...a.map((_, j) => R(j === k ? 1 : 0))]);
      const choose = (from: number, set: number[]): void => {
        if (set.length === m) {
          const y = solve(
            full.map((r) => set.map((j) => r[j])),
            b,
          );
          if (!y || y.some((v) => v.sign() < 0)) return;
          const z = set.reduce((t, j, k) => (j < n ? t.add(c[j].mul(y[k])) : t), R(0));
          if (z.cmp(best) > 0) best = z;
          return;
        }
        for (let j = from; j < n + m; j++) choose(j + 1, [...set, j]);
      };
      choose(0, []);
      for (const rule of ['bland', 'largest'] as const) {
        const r = simplex(c, a, b, rule);
        if (r.end.k === 'cycle') continue;
        expect(s(r.z)).toBe(s(best));
        expect(s(r.x.reduce((t, x, j) => t.add(x.mul(c[j])), R(0)))).toBe(s(best));
      }
    }
  });
  it('notices the circle of Beale, which the smallest number avoids', () => {
    const p = read(
      '3/4x1 - 150x2 + 1/50x3 - 6x4',
      '1/4x1 - 60x2 - 1/25x3 + 9x4 <= 0\n1/2x1 - 90x2 - 1/50x3 + 3x4 <= 0\nx3 <= 1',
      ['x1', 'x2', 'x3', 'x4'],
    );
    const rows = standardRows(p.cons);
    if (!rows.ok) throw new Error('rows');
    expect(simplex(p.z, rows.a, rows.b, 'largest').end).toEqual({ k: 'cycle', back: 0 });
    const r = simplex(p.z, rows.a, rows.b, 'bland');
    expect([r.end.k, s(r.z)]).toEqual(['optimal', '1/20']);
  });
  it('decides a tie of the ratios by the smallest number', () => {
    const p = read('x + y', 'x <= 2\nx + y <= 2\ny <= 3');
    const rows = standardRows(p.cons);
    if (!rows.ok) throw new Error('rows');
    const r = simplex(p.z, rows.a, rows.b, 'bland');
    // both ratios are 2: s1 (number 2) leaves before s2 (number 3)
    expect([r.steps[0].ratios.map(s), r.steps[0].leave]).toEqual([['2', '2', null], 0]);
    expect([r.end, s(r.z)]).toEqual([{ k: 'optimal', other: 'yes' }, '2']);
  });
  it('refuses rows that do not allow the origin', () => {
    expect(standardRows(read('x', 'x <= 1\nx + y >= 2').cons)).toEqual({ ok: false, line: 2 });
    expect(standardRows(read('x', 'x = 0').cons)).toEqual({ ok: false, line: 1 });
    expect(standardRows(read('x', '-x >= -4').cons)).toEqual({ ok: true, a: [[R(1), R(0)]], b: [R(4)] });
  });
});

describe('gradient descent', () => {
  it('follows the closed form on a parabola', () => {
    for (const rate of [0.05, 0.2, 0.5, 0.9, 1.1]) {
      const d = descend(parse('x^2 - 4x + 5', ['x']), ['x'], [-1], rate, 30);
      d.rows.forEach((r, k) => expect(Math.abs(r.p[0] - (2 - 3 * (1 - 2 * rate) ** k))).toBeLessThan(1e-9 * 1.3 ** k));
      expect(d.rise).toBe(rate > 1 ? 1 : null);
    }
    expect(descend(parse('x^2 - 4x + 5', ['x']), ['x'], [-1], 0.5, 30)).toMatchObject({
      end: 'flat',
      rows: { length: 2 },
    });
  });
  it('follows the closed form in two variables and stops when it runs away or leaves the domain', () => {
    const d = descend(parse('(x^2 + 9y^2)/2', ['x', 'y']), ['x', 'y'], [6, 2], 0.2, 25);
    const last = d.rows[25].p;
    expect(last[0]).toBeCloseTo(6 * 0.8 ** 25, 10);
    expect(last[1]).toBeCloseTo(2 * (-0.8) ** 25, 10);
    expect(descend(parse('-x^4', ['x']), ['x'], [1], 1, 100).end).toBe('far');
    expect(descend(parse('ln(x)', ['x']), ['x'], [1], 2, 100).end).toBe('gap');
    expect(descend(parse('x^2', ['x']), ['x'], [5], 0.001, 1e9).rows).toHaveLength(101);
  });
  it('notices a step size exactly at the border of stability', () => {
    // x² − 4x + 5 with step size 1 goes −1, 5, −1, … and its value stays 10
    const d = descend(parse('x^2 - 4x + 5', ['x']), ['x'], [-1], 1, 30);
    expect(d).toMatchObject({ end: 'circle', rise: null });
    expect(d.rows.map((r) => [r.p[0], r.f])).toEqual([
      [-1, 10],
      [5, 10],
      [-1, 10],
    ]);
    const two = descend(parse('(x^2 + 9y^2)/2', ['x', 'y']), ['x', 'y'], [0, 2], 2 / 9, 30);
    expect(two.end).toBe('circle');
    expect(descend(parse('x^2 - 4x + 5', ['x']), ['x'], [-1], 0.99, 30).end).toBe('steps');
  });
  it('does not call a large value at the start a divergence', () => {
    expect(descend(parse('x^6', ['x']), ['x'], [1000], 1e-14, 100)).toMatchObject({ end: 'steps', rise: null });
    expect(descend(parse('1e15', ['x']), ['x'], [3], 1, 9)).toMatchObject({ end: 'flat', rows: { length: 1 } });
  });
  it('draws no level curve along a pole', () => {
    const box = { x0: -1.03, x1: 1, y0: -1, y1: 1 };
    const [line] = levelCurves((x) => 1 / x, box, [2]);
    expect(line).toHaveLength(1);
    for (const p of line[0]) expect(p.x).toBeCloseTo(0.5, 2);
    expect(levelCurves((x) => 1 / x, box, [0])[0]).toEqual([]);
  });
  it('draws level curves on the level', () => {
    const [circle, none] = levelCurves((x, y) => x * x + y * y, { x0: -2, x1: 2, y0: -2, y1: 2 }, [1, 9]);
    expect(none).toEqual([]);
    expect(circle).toHaveLength(1);
    expect(circle[0][0]).toEqual(circle[0][circle[0].length - 1]);
    for (const p of circle[0]) expect(Math.hypot(p.x, p.y)).toBeCloseTo(1, 2);
    expect(levelCurves((x, y) => x * y, { x0: -1, x1: 1, y0: -1, y1: 1 }, [0.25])[0]).toHaveLength(2);
  });
});

describe('Taylor polynomials', () => {
  const N = MAX_DEGREE;
  const cut = (p: Poly, n = N) => poly(p.slice(0, n + 1));
  it('have the coefficients SymPy gives', () => {
    const known: Record<Series, string> = {
      sin: '0 1 0 -1/6 0 1/120 0 -1/5040 0 1/362880 0 -1/39916800',
      cos: '1 0 -1/2 0 1/24 0 -1/720 0 1/40320 0 -1/3628800 0 1/479001600',
      exp: '1 1 1/2 1/6 1/24 1/120 1/720 1/5040 1/40320 1/362880 1/3628800 1/39916800 1/479001600',
      ln: '0 1 -1/2 1/3 -1/4 1/5 -1/6 1/7 -1/8 1/9 -1/10 1/11 -1/12',
      geo: '1 1 1 1 1 1 1 1 1 1 1 1 1',
    };
    for (const [k, v] of Object.entries(known))
      expect(
        taylor(k as Series, N)
          .map(s)
          .join(' '),
        k,
      ).toBe(v);
  });
  it('satisfy the identities of their functions up to the degree', () => {
    const [sin, cos, exp, ln, geo] = (['sin', 'cos', 'exp', 'ln', 'geo'] as const).map((k) => taylor(k, N));
    expect(cut(padd(pmul(sin, sin), pmul(cos, cos))).map(s)).toEqual(['1']);
    expect(cut(pmul(geo, poly([1, -1]))).map(s)).toEqual(['1']);
    expect(pderiv(sin).map(s)).toEqual(cut(cos, N - 1).map(s));
    expect(cut(pderiv(exp)).map(s)).toEqual(cut(exp, N - 1).map(s));
    expect(cut(pmul(pderiv(ln), poly([1, 1])), N - 1).map(s)).toEqual(['1']);
  });
  it('miss the function by the stated error, which stays below the bound', () => {
    for (const k of ['sin', 'cos', 'exp', 'ln', 'geo'] as const)
      for (let n = 0; n <= N; n++)
        for (const x of [-6, -2, -0.9, -0.3, 0, 0.1, 0.5, 0.99, 1, 1.5, 6]) {
          const y = SERIES_OF[k].f(x);
          if (!Number.isFinite(y)) continue;
          const e = taylorError(k, n, x);
          const p = taylor(k, n).reduceRight((v, c) => v * x + c.toNumber(), 0);
          const at = `${k} ${n} ${x}`;
          expect(Math.abs(p - y - e), at).toBeLessThan(1e-9 * (1 + Math.abs(p) + Math.abs(y)));
          const bound = taylorBound(k, n, x);
          if (bound !== null) expect(Math.abs(e), at).toBeLessThanOrEqual(bound * (1 + 1e-9) + 1e-300);
        }
    expect(taylorBound('ln', 3, 1.5)).toBeNull();
    expect(taylorBound('geo', 3, 0.5)).toBeNull();
  });
});

describe('zeros', () => {
  const evalAt = (c: number[]) => (x: number) => c.reduce((a, b) => a * x + b, 0);
  const slope = (c: number[]) => c.slice(0, -1).map((a, i) => a * (c.length - 1 - i));
  it('agree with the exercise engine C31', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const x = numerEngine.generate(new Rng(`labs-math1-c31-${i}`), { difficulty: ((i % 3) + 1) as 1 | 2 | 3 });
      const d = x?.data as NumerData | undefined;
      const v = d && numerValue(d);
      if (!d || !v) continue;
      const f = evalAt(d.f);
      const got =
        d.kind === 'bisection'
          ? bisection(f, d.a!, d.b!, 10).xs[2]
          : d.kind === 'newton'
            ? newton(f, evalAt(slope(d.f)), d.x0!, 10).xs[2]
            : d.kind === 'secant'
              ? secant(f, d.x0!, d.x1!, 10).xs[3]
              : undefined;
      if (got === undefined) continue;
      seen.add(d.kind);
      expect(got, JSON.stringify(d)).toBeCloseTo(v.toNumber(), 9);
    }
    expect([...seen].sort()).toEqual(['bisection', 'newton', 'secant']);
  });
  it('reach the zero SymPy finds, bisection within its bound', () => {
    const z = 1.37879670012955;
    const f = f1('x^3 + x - 4');
    const b = bisection(f, 1, 2, 50);
    b.xs.forEach((x, k) => {
      const [lo, hi] = b.intervals[k];
      expect(hi - lo).toBe(2 ** -k);
      expect(Math.abs(x - z)).toBeLessThanOrEqual((hi - lo) / 2 + 1e-15);
    });
    const all = [newton(f, f1('3x^2 + 1'), 1, 50), secant(f, 1, 2, 50), fixedPoint(f1('(4 - x)^(1/3)'), 1, 50)];
    for (const t of all) {
      expect(t.end).toBe('zero');
      expect(t.xs[t.xs.length - 1]).toBeCloseTo(z, 13);
    }
    expect(referenceZero(f, 1, 2, [])).toBeCloseTo(z, 13);
  });
  it('never promise more than the bracket shows when rounding hides the sign', () => {
    // (x − 1)³ and (x − 1)⁵ written out: the calculated value is 0 far away from the zero 1
    for (const [src, a, b] of [
      ['x^3 - 3x^2 + 3x - 1', 0, 3.1],
      ['x^3 - 3x^2 + 3x - 1', -2, 1.7],
      ['x^5 - 5x^4 + 10x^3 - 10x^2 + 5x - 1', 0.3, 3],
    ] as const) {
      const node = parse(src, ['x']);
      const h = bisection(compile(node), a, b, 50);
      const bounds = halvingBounds(h, (x) => awayFromZero(node, x));
      expect(bounds[0]).toBe((b - a) / 2);
      h.xs.forEach((x, k) => expect(Math.abs(x - 1), `${src} ${k}`).toBeLessThanOrEqual(bounds[k]!));
      const half = h.intervals[h.intervals.length - 1];
      expect(bounds[bounds.length - 1]!).toBeGreaterThanOrEqual((half[1] - half[0]) / 2);
    }
    const f = parse('x^3 + x - 4', ['x']);
    const h = bisection(compile(f), 1, 2, 20);
    expect(halvingBounds(h, (x) => awayFromZero(f, x))).toEqual(h.xs.map((_, k) => 2 ** -(k + 1)));
    expect(halvingBounds(h, () => false).every((x) => x === null)).toBe(true);
  });
  it('know how closely a zero is known', () => {
    const known = (src: string, z: number) => {
      const n = parse(src, ['x']);
      return zeroAccuracy(compile(n), z, (x) => awayFromZero(n, x))!;
    };
    expect(known('x^2 - 2', Math.SQRT2)).toBeLessThan(1e-12);
    const n = newton(f1('x^2 - 2x + 1'), f1('2x - 2'), 2, 50);
    const z = n.xs[n.xs.length - 1];
    expect(n.end).toBe('zero');
    expect(z).not.toBe(1);
    expect(known('x^2 - 2x + 1', z)).toBeGreaterThan(Math.abs(z - 1));
    expect(known('0*x', 1)).toBeNull();
    expect(known('sqrt(x)', 0)).toBeLessThan(1e-12);
  });
  it('do not take a value that stopped changing for a zero', () => {
    const slope = (src: string) => compile(derivative(parse(src, ['x'])));
    expect(newton(f1('sqrt(x) + 1'), slope('sqrt(x) + 1'), 0, 20)).toEqual({ xs: [0, 0], end: 'stuck' });
    expect(secant(f1('exp(-20x) - 0.5'), -30, 1, 20).end).toBe('stuck');
    expect(newton(f1('x^2 - 4'), f1('2x'), 2, 20)).toEqual({ xs: [2], end: 'zero' });
    expect(secant(f1('x^2 - 2'), 1, Math.SQRT2, 20).end).toBe('zero');
  });
  it('say where the jump is, not where the last half was', () => {
    expect(bisection(f1('1/(x - 1)'), 0, 3, 1).at).toBeCloseTo(1, 10);
    expect(bisection(f1('x*sqrt(x^2 - 1)'), -2, 2, 9)).toMatchObject({ end: 'jump', at: 0 });
    expect(bisection(f1('x'), 0, 3, 9)).toEqual({ xs: [0], intervals: [], end: 'zero' });
  });
  it('say why a method fails', () => {
    expect(newton(f1('x^2 - 2'), f1('2x'), 0, 20)).toEqual({ xs: [0], end: 'flat' });
    expect(newton(f1('x^3 - 2x + 2'), f1('3x^2 - 2'), 0, 20)).toMatchObject({ xs: [0, 1, 0], end: 'cycle', period: 2 });
    expect(bisection(f1('x^2'), -1, 2, 20)).toMatchObject({ xs: [], end: 'noChange' });
    expect(bisection(f1('1/(x - 1)'), 0, 3, 20).end).toBe('jump');
    expect(bisection(f1('ln(x)'), -1, 3, 20).end).toBe('gap');
    expect(secant(f1('x^2'), -1, 1, 20).end).toBe('flat');
    expect(fixedPoint(f1('x^2'), 3, 20).end).toBe('far');
    expect(fixedPoint(f1('sqrt(x - 1)'), 1, 20).end).toBe('gap');
    expect(fixedPoint(f1('x + 1'), 0, 1e9).xs).toHaveLength(51);
    expect(referenceZero(f1('1/(x - 1)'), 0, 3, [])).toBeNull();
    expect(referenceZero(f1('x^2 + 1'), 0, 3, [])).toBeNull();
  });
});

describe('interpolation', () => {
  it('gives back a polynomial and agrees with Lagrange', () => {
    const rng = new Rng('labs-math1-interpolation');
    for (let i = 0; i < 40; i++) {
      const n = rng.int(1, 11);
      const p = poly(Array.from({ length: n }, () => R(rng.int(-9, 9), rng.int(1, 5))));
      const xs: Rat[] = [];
      while (xs.length < n) {
        const x = R(rng.int(-20, 20), rng.int(1, 4));
        if (!xs.some((y) => y.eq(x))) xs.push(x);
      }
      const back = interpolate(
        xs,
        xs.map((x) => peval(p, x)),
      );
      expect(psub(back.p, p).every((c) => c.isZero())).toBe(true);
      const ys = xs.map(() => R(rng.int(-30, 30), rng.int(1, 6)));
      const r = interpolate(xs, ys);
      const x0 = R(rng.int(-50, 50), 7);
      const lagrange = xs.reduce(
        (sum, a, j) => sum.add(xs.reduce((t, b, k) => (k === j ? t : t.mul(x0.sub(b)).div(a.sub(b))), ys[j])),
        R(0),
      );
      expect(s(valueAt(r, x0))).toBe(s(lagrange));
      // the Newton form itself
      const horner = r.c.reduceRight((t, c, k) => c.add(k < n - 1 ? t.mul(x0.sub(xs[k])) : R(0)), R(0));
      expect(s(horner)).toBe(s(lagrange));
    }
  });
  it('draws the polynomial where the expanded form has lost all digits', () => {
    const xs = Array.from({ length: 11 }, (_, i) => R(1000 + i));
    const r = interpolate(
      xs,
      xs.map((_, i) => R((i * i * 7) % 11, 3)),
    );
    const near = nearValue(r, xs);
    for (let i = 0; i < 40; i++) {
      const x = R(4000 + i, 4);
      const v = ratNumber(valueAt(r, x));
      expect(Math.abs(near(x.toNumber()) - v)).toBeLessThan(1e-9 * (1 + Math.abs(v)));
    }
    expect(nearValue(interpolate([R(2)], [R(5)]), [R(2)])(7)).toBe(5);
  });
  it('takes only values that its own field accepts', () => {
    const list = shortList(1, 11);
    for (const v of [Math.E, Math.exp(5), -Math.exp(12), 1e-9, 0, -0.00012345678, 999999.7, 9.9999999]) {
      const t = shortText(null, v)!;
      const got = list(t);
      expect(got.ok, t).toBe(true);
      if (got.ok)
        expect(Math.abs(got.value[0].toNumber() - v)).toBeLessThanOrEqual(Math.max(5.1e-6 * Math.abs(v), 5e-7));
    }
    expect(shortText(R(4, 29), 4 / 29)).toBe('4/29');
    expect(shortText(R(1, 12345678), 1 / 12345678)).toBe('0');
    for (const v of [NaN, Infinity, 3e6, 1e30]) expect(shortText(null, v)).toBeNull();
  });
  it('finds equal nodes and reads lists strictly', () => {
    expect(equalNodes([R(1), R(2), R(2, 2)])).toEqual([0, 2]);
    expect(equalNodes([R(1), R(2)])).toBeNull();
    const list = shortList(1, 11);
    expect(list('1/2, -0.25, ٣')).toEqual({ ok: true, value: [R(1, 2), R(-1, 4), R(3)] });
    for (const x of ['', ',', '1/0', 'x', '1234567', '1 '.repeat(12), '9'.repeat(9999), 'س'])
      expect(list(x).ok, x.slice(0, 9)).toBe(false);
  });
});

describe('numerical integration', () => {
  // SymPy, 15 digits
  const KNOWN: [string, number, number, number][] = [
    ['sin(x)', 0, Math.PI / 2, 1],
    ['exp(-x^2)', -1, 2, 1.62890552357485],
    ['1/(1 + x^2)', 0, 1, 0.785398163397448],
    ['ln(x)', 1, 3, 1.29583686600433],
    ['x^5 - 4x^2 + 1', -2, 3, 69.1666666666667],
    ['sqrt(x)', 0, 1, 2 / 3],
    ['1/(2 + cos(x))', 0, 2 * Math.PI, 3.62759872846844],
    ['x*sin(3x)', 0, 2, -0.671159690900125],
  ];
  it('finds the known values, with errors below every bound that is stated', () => {
    for (const [src, a, b, known] of KNOWN) {
      const node = parse(src, ['x']);
      const f = compile(node);
      const ref = reference(f, a, b)!;
      expect(Math.abs(ref.value - known), src).toBeLessThan(10 * ref.tol);
      expect(gapsOf(node, f, a, b), src).toEqual({ points: [], intervals: [] });
      const slopes = slopesOf(node, a, b);
      if (src !== 'sqrt(x)') expect(Object.values(slopes), src).not.toContain(null);
      for (const n of [2, 6, 40, 1000])
        for (const r of compareRules(f, a, b, n, known, slopes))
          if (r.bound !== null)
            expect(Math.abs(r.error!), `${src} ${r.rule} ${n}`).toBeLessThanOrEqual(
              r.bound + 1e-13 * (1 + Math.abs(known)),
            );
    }
    expect(slopesOf(parse('sqrt(x)', ['x']), 0, 1)).toEqual({ d1: null, d2: null, d4: null });
    expect(slopesOf(parse('abs(x)', ['x']), -1, 1).d1).toBeNull();
  });
  it('agrees with the exercise engine C31', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 80; i++) {
      const x = numerEngine.generate(new Rng(`labs-math1-quad-${i}`), { difficulty: i % 2 ? 4 : 5 });
      const d = x?.data as NumerData | undefined;
      if (!d || (d.kind !== 'trapezoid' && d.kind !== 'simpson')) continue;
      seen.add(d.kind);
      const f = (v: number) => d.f.reduce((a, c) => a * v + c, 0);
      const row = compareRules(f, d.a!, d.b!, d.n!, null, { d1: null, d2: null, d4: null }).find(
        (r) => r.rule === d.kind,
      )!;
      const known = numerValue(d)!.toNumber();
      expect(Math.abs(row.value - known)).toBeLessThan(1e-10 * (1 + Math.abs(known)));
    }
    expect(seen.size).toBe(2);
  });
  it('keeps its estimate above the true error', () => {
    // mpmath, 30 digits
    const known: [string, number, number, number][] = [
      ['x^x', 0, 2, 2.83387674524686],
      ['sin(1/x)', 0.001, 1, 0.504066497877487],
      ['1/(1 + 25x^2)', -1, 1, 0.549360306778006],
      ['1/(1e-6 + x^2)', -1, 2, 3140.09265396479],
      ['abs(x - 0.3)^0.5', 0, 1, 0.499985857216935],
      ['sin(1000x)*exp(sin(x))', 0, 20, -0.00102561997966],
      ['x^22', -1, 1, 2 / 23],
    ];
    for (const [src, a, b, v] of known) {
      const n = parse(src, ['x']);
      const r = reference(compile(n), a, b, size(n))!;
      expect(Math.abs(r.value - v), src).toBeLessThanOrEqual(r.tol + 1e-14 * (1 + Math.abs(v)));
    }
    expect(reference(f1('1/x'), 0, 1)).toBeNull();
    expect(reference(f1('abs(sin(500x))*sqrt(abs(cos(300x)))'), 0, 1000)).toBeNull();
  });
  it('does not step over a narrow peak', () => {
    const peak = reference(f1('exp(-1000(x - 3)^2)'), 0, 20)!;
    expect(peak.value).toBeCloseTo(Math.sqrt(Math.PI / 1000), 10);
    const kinks = reference(f1('abs(sin(50x))'), 0, 20)!;
    // 318 whole arches of area 2/50 and the rest of the last one
    const rest = 20 - (318 * Math.PI) / 50;
    expect(Math.abs(kinks.value - (318 / 25 + (1 - Math.cos(50 * rest)) / 50))).toBeLessThan(10 * kinks.tol);
  });
  it('shows the orders 1, 1, 2, 2, 4 and stops reading them at the rounding level', () => {
    const f = f1('exp(x)');
    const known = Math.E - 1;
    RULES.forEach((rule, i) => {
      const o = orders(f, 0, 1, 8, rule, known, 1e-14);
      expect(o.map((r) => r.n)).toEqual([8, 16, 32, 64]);
      expect(o[0].order).toBeNull();
      expect(o[3].order!, rule).toBeCloseTo([1, 1, 2, 2, 4][i], 1);
    });
    expect(orders(f1('x^3'), 0, 1, 2, 'simpson', 0.25, 1e-14).every((r) => r.order === null)).toBe(true);
  });
  it('draws the parabolas that Simpson adds up', () => {
    const f = f1('exp(x)');
    const area = parabolas(f, 0, 1, 4, 2000)
      .flatMap((p) => p.slice(1, -2).map((q, i) => ((p[i + 2].x - q.x) * (p[i + 2].y + q.y)) / 2))
      .reduce((x, y) => x + y);
    const simpson = compareRules(f, 0, 1, 4, null, { d1: null, d2: null, d4: null })[4].value;
    expect(area).toBeCloseTo(simpson, 6);
  });
  it('reports the places without a value', () => {
    const g = (src: string, a: number, b: number) => {
      const n = parse(src, ['x']);
      return gapsOf(n, compile(n), a, b);
    };
    const one = (src: string, a: number, b: number, at: number) => {
      const r = g(src, a, b);
      expect(r.intervals, src).toEqual([]);
      expect(r.points, src).toHaveLength(1);
      expect(r.points[0], src).toBeCloseTo(at, 7);
    };
    one('1/x', -1, 2, 0);
    one('1/(x - 0.3333)', 0, 1, 0.3333);
    one('sin(x)/x', -1, 2, 0);
    one('tan(x)', 0, 3, Math.PI / 2);
    one('ln(x)', 0, 1, 0);
    one('x^(-2)', -1, 3, 0);
    one('1/(x - pi)^2', 3, 4, Math.PI);
    expect(g('tan(x)', 0, 9).points).toHaveLength(3);
    const half = g('sqrt(x)', -1, 1).intervals;
    expect(half).toHaveLength(1);
    expect(half[0][0]).toBe(-1);
    expect(half[0][1]).toBeCloseTo(0, 6);
    expect(g('ln(x)', -2, -1).intervals).toEqual([[-2, -1]]);
    expect(g('sqrt(x^2)', -1, 1)).toEqual({ points: [], intervals: [] });
  });
  it('bounds a formula from above and below on an interval', () => {
    const rng = new Rng('labs-math1-interval');
    const sources = [
      'sin(3x) + x^2',
      'exp(-x)*cos(x)',
      'x^3 - 2x',
      '1/(x^2 + 1)',
      'atan(x)/(2 + sin(x))',
      'abs(x) - x^4',
      'tanh(x)*cosh(x)',
      'sqrt(x^2 + 1)',
      '(x^2 + 1)^(1/3)',
      '2^x',
      'tan(x/4)',
    ];
    for (const src of sources) {
      const n = parse(src, ['x']);
      const f = compile(n);
      for (let k = 0; k < 40; k++) {
        const lo = rng.int(-300, 300) / 100;
        const hi = lo + rng.int(1, 200) / 100;
        const e = enclose(n, [lo, hi]);
        if (!e) continue;
        for (let i = 0; i <= 50; i++) {
          const y = f(lo + ((hi - lo) * i) / 50);
          expect(y >= e[0] - 1e-13 && y <= e[1] + 1e-13, `${src} ${lo} ${hi}`).toBe(true);
        }
      }
      expect(largest(n, -1, 1), src).not.toBeNull();
    }
    expect(enclose(parse('1/x', ['x']), [-1, 1])).toBeNull();
    expect(enclose(parse('sin(x)', ['x']), [1, 2])![1]).toBeGreaterThanOrEqual(1);
  });
  it('encloses roots of negative numbers and small values of the cosine', () => {
    const at = (src: string, lo: number, hi: number) => enclose(parse(src, ['x']), [lo, hi]);
    const near = (r: [number, number] | null, lo: number, hi: number) => {
      expect(r![0]).toBeLessThanOrEqual(lo);
      expect(r![1]).toBeGreaterThanOrEqual(hi);
      expect(r![1] - r![0]).toBeLessThan((hi - lo) * 1.001 + 1e-12);
    };
    near(at('x^(1/3)', -8, 1), -2, 1);
    near(at('x^(2/3)', -8, 1), 0, 4);
    expect(at('x^(-1/3)', -8, 1)).toBeNull();
    expect(at('x^(1/2)', -1, 1)).toBeNull();
    near(at('cos(x)', 0, 4), -1, 1);
    // 20001 quarter turns: the cosine there is about 10⁻¹², not exactly 0
    const x = (20001 * Math.PI) / 2;
    near(at('cos(x)', x, x), Math.cos(x), Math.cos(x));
    expect(awayFromZero(parse('x - 1/3', ['x']), 1 / 3)).toBe(false);
  });
  it('states no bound without the derivative', () => {
    for (const r of RULES) expect(boundOf(r, { d1: null, d2: null, d4: null }, 0, 1, 4)).toBeNull();
  });
});

describe('reading and writing numbers', () => {
  it('reads formulas and constants, and refuses everything else', () => {
    const c = constant(-10, 10);
    expect(c('pi/2')).toEqual({ ok: true, value: Math.PI / 2 });
    expect(c('٣')).toEqual({ ok: true, value: 3 });
    for (const x of ['', '11', '1/0', 'x', 'sqrt(-1)', '9'.repeat(10_000), '('.repeat(5000), 'م'])
      expect(c(x).ok, x.slice(0, 9)).toBe(false);
    for (const x of ['', 'y', 'alert(1)', 'x..constructor', '__proto__', '('.repeat(5000), 'x+'.repeat(5000)])
      expect(formula(['x'])(x).ok, x.slice(0, 9)).toBe(false);
  });
  it('evaluates quotients of polynomials exactly, and only those', () => {
    const f = exactFunction('1/(1 + 25x^2)')!;
    expect(s(f(R(1, 2)))).toBe('4/29');
    expect(exactFunction('1/x')!(R(0))).toBeNull();
    for (const x of ['sqrt(x)', 'x^1000', '(x^50)^50', 'sin(x)', '2^x', '']) expect(exactFunction(x), x).toBeNull();
  });
  it('turns a decimal of the computer into the same fraction', () => {
    for (const v of [0, 3, -0.375, 0.1, 1e6 + 2 ** -30, 2 ** -60]) expect(ratFrom(v).toNumber()).toBe(v);
    expect(s(ratFrom(0.1))).toBe('3602879701896397/36028797018963968');
  });
  it('never shows a bound below its value or a small error as none', () => {
    const rng = new Rng('labs-math1-round');
    for (let i = 0; i < 2000; i++) {
      const v = (rng.int(1, 999_999_999) / 7) * 10 ** rng.int(-25, 10);
      const u = roundUp(v);
      expect(u).toBeGreaterThanOrEqual(v);
      expect(u).toBeLessThanOrEqual(v * 1.0011);
    }
    expect([roundUp(0), roundUp(1), roundUp(0.99999)]).toEqual([0, 1, 1]);
    expect(dec(3e-15)).toBe('3e−15');
    expect(decTex(-1.5e-14)).toBe('-1.5\\cdot 10^{-14}');
    expect(ratNumber(R(3).div(Rat.of(7)))).toBe(3 / 7);
    const big = new Rng('x').int(3, 9);
    let r = R(big, big + 1);
    for (let i = 0; i < 10; i++) r = r.mul(r);
    expect(ratNumber(r) / (big / (big + 1)) ** 1024).toBeCloseTo(1, 9);
  });
});

describe('views', () => {
  const items = {
    linearAlgebra,
    matrixCalculator,
    optimization,
    calculus,
    numericalMethods,
    numericalIntegration,
  } as Record<string, Panel[]>;
  const texts = (x: unknown): { en: string; ar: string }[] =>
    x && typeof x === 'object'
      ? 'en' in x && 'ar' in x
        ? [x as { en: string; ar: string }]
        : Object.values(x).flatMap(texts)
      : [];
  /** “f(1) = undefined” is a statement of the tool of calculus */
  const plain = (html: string) => html.replace(/(= |: )undefined</g, '<');
  /** signs of a value that was never calculated or a text that was never filled in */
  const WRONG = /NaN|>undefined|undefined<|"undefined|Infinity<|katex-error|#cc0000|[ >$]\{\w\}/;
  it.each(['ar', 'en'] as const)('draw every panel and example in %s', (language) => {
    setSettings({ language });
    for (const [name, panels] of Object.entries(items))
      for (const p of panels) {
        if (p.id !== 'space') expect(p.presets.length, p.id).toBeGreaterThanOrEqual(2);
        expect(p.presets.length, p.id).toBeLessThanOrEqual(5);
        for (const b of texts([p.title, p.how, p.exact, p.presets.map((x) => x.title)])) {
          expect(b.en).not.toMatch(ARABIC);
          if (/[a-z]{3}/i.test(b.en) && !/^(sin|cos)/.test(b.en)) expect(b.ar, b.en).toMatch(ARABIC);
        }
        for (const x of p.presets) {
          const from = performance.now();
          const html = renderToStaticMarkup(createElement(p.View, { start: x.start }));
          const at = `${name} ${p.id} ${x.title.en}`;
          expect(performance.now() - from, at).toBeLessThan(1500);
          expect(html.length, at).toBeGreaterThan(500);
          expect(WRONG.exec(plain(html))?.[0], at).toBeUndefined();
          expect(html, at).not.toContain('data-testid="fix-input"');
        }
      }
  });
  it('survive hostile and extreme input in every field', () => {
    setSettings({ language: 'en' });
    const draw = (panels: Panel[], id: string, start: unknown) =>
      renderToStaticMarkup(createElement(panels.find((p) => p.id === id)!.View, { start: start as never }));
    const bad = [
      '',
      ' ',
      ',',
      '0',
      '-',
      '1/0',
      '1/x',
      'x',
      'y',
      '9'.repeat(900),
      '9'.repeat(10_000),
      '('.repeat(5000),
      '<img src=x>',
      '__proto__',
      '\u202e1',
      'م',
      '٣',
      'exp(exp(x))',
      'x^x',
      'sin(1/x)',
      '1e6*x^9',
      '1,1',
      'x <= 0',
      '0x + 0y <= 0',
    ];
    for (const x of bad) {
      const M = [
        [x, '1'],
        ['0', x],
      ];
      const out = [
        draw(matrixCalculator, 'two', { op: 'mul', A: M, B: M, k: x }),
        draw(matrixCalculator, 'one', { A: M, k: 3 }),
        draw(optimization, 'linear-programme', { goal: 'max', z: x, lines: 'x + y <= 3' }),
        draw(optimization, 'linear-programme', { goal: 'min', z: 'x', lines: x }),
        draw(optimization, 'simplex', { rule: 'bland', z: x, lines: 'x1 <= 3' }),
        draw(optimization, 'simplex', { rule: 'largest', z: 'x1', lines: x }),
        draw(optimization, 'descent', { src: x, x: '1', y: '1', rate: '0.1', steps: 100 }),
        draw(optimization, 'descent', { src: 'x^2 + y^2', x, y: x, rate: x, steps: 5 }),
        draw(calculus, 'taylor', { s: 'ln', degree: 12, x }),
        draw(calculus, 'integral', { mode: 'integral', src: x, a: 0, b: 1, n: 4, rule: 'left' }),
        draw(numericalMethods, 'roots', { f: x, g: x, a: '-1', b: '2', x0: '1', steps: 50 }),
        draw(numericalMethods, 'roots', { f: 'x^3 - 2', g: 'x', a: x, b: '5', x0: x, steps: 50 }),
        draw(numericalMethods, 'interpolation', { xs: x, ys: '1', at: x, f: x }),
        draw(numericalMethods, 'interpolation', { xs: '0, 1, 2', ys: '1, 5, 2', at: '3', f: x }),
        draw(numericalMethods, 'gauss-seidel', [
          [x, '1', '2'],
          ['1', '3', x],
        ]),
        draw(numericalIntegration, 'compare', { f: x, a: '-1', b: '2', n: 1000, rule: 'simpson' }),
        draw(numericalIntegration, 'compare', { f: 'x', a: x, b: '5', n: 2, rule: 'mid' }),
      ];
      out.forEach((html, i) => {
        expect(
          /NaN|>undefined|undefined<|"undefined|<img/.exec(plain(html))?.[0],
          `${i} ${x.slice(0, 20)}`,
        ).toBeUndefined();
      });
    }
  }, 60_000);
  it('say only what is true', () => {
    setSettings({ language: 'en' });
    const draw = (panels: Panel[], id: string, start: unknown) =>
      renderToStaticMarkup(createElement(panels.find((p) => p.id === id)!.View, { start: start as never }));
    const roots = (start: object) =>
      draw(numericalMethods, 'roots', { f: 'x', g: 'x', a: '0', b: '3', x0: '1', steps: 50, ...start });
    // the zero found is 1.000005 and not 1
    expect(roots({ f: 'x^3 - 3x^2 + 3x - 1', b: '3.1' })).toMatch(/certainly at most/);
    expect(roots({ f: 'x^3 - 3x^2 + 3x - 1', b: '3.1' })).not.toMatch(/exactly/);
    expect(roots({ f: 'x^2 - 4', b: '4' })).toMatch(/is exactly/);
    expect(roots({ f: 'ln(x)', a: '1/2', x0: '-1' })).not.toMatch(/NaN/);
    expect(draw(optimization, 'descent', { src: 'x^2 - 4x + 5', x: '-1', rate: '1', steps: 20 })).toMatch(/repeats/);
    expect(draw(numericalIntegration, 'compare', { f: 'exp(exp(x))', a: '0', b: '10', n: 4, rule: 'mid' })).toMatch(
      /beyond/,
    );
    expect(draw(optimization, 'simplex', { rule: 'bland', z: 'x1', lines: 'x1 - x2 <= 0\nx2 <= 3' })).toMatch(
      /only the basis changes/,
    );
    expect(draw(linearAlgebra, 'system', [['1'], ['2']])).toContain('system-columns');
    const fill = draw(numericalMethods, 'interpolation', { xs: '0, 1', ys: '1, 2', at: '1', f: 'ln(x)' });
    expect(fill).toMatch(/has no value/);
  });
  it('answer the slowest input quickly', () => {
    setSettings({ language: 'en' });
    const long = Array.from({ length: 13 }, (_, i) => `sin(${i + 1}x)*x`).join('+');
    const slow = (panels: Panel[], id: string, start: unknown) => {
      const from = performance.now();
      renderToStaticMarkup(createElement(panels.find((p) => p.id === id)!.View, { start: start as never }));
      return performance.now() - from;
    };
    expect(formula(['x'])(long).ok).toBe(true);
    const times = {
      integral: slow(numericalIntegration, 'compare', { f: long, a: '0', b: '20', n: 1000, rule: 'mid' }),
      kink: slow(numericalIntegration, 'compare', { f: 'abs(sin(50x))', a: '0', b: '20', n: 1000, rule: 'mid' }),
      roots: slow(numericalMethods, 'roots', { f: long, g: long, a: '1', b: '4', x0: '1', steps: 50 }),
      descent: slow(optimization, 'descent', {
        src: '(1 - x)^2 + 100(y - x^2)^2',
        x: '-1',
        y: '1',
        rate: '0.001',
        steps: 100,
      }),
      points: slow(numericalMethods, 'interpolation', {
        xs: Array.from({ length: 11 }, (_, i) => `${100003 + 2 * i}/${100019 + 6 * i}`).join(','),
        ys: Array.from({ length: 11 }, (_, i) => `${100103 + 2 * i}/${100129 + 6 * i}`).join(','),
        at: '1/3',
        f: long,
      }),
    };
    console.log(
      Object.entries(times)
        .map(([k, v]) => `${k} ${v.toFixed(0)} ms`)
        .join(' · '),
    );
    for (const [k, v] of Object.entries(times)) expect(v, k).toBeLessThan(3000);
  });
});
