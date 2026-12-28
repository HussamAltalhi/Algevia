// Algevia 3.0 Release E (D-63, D-67): graphing and visualisation — safe parsing, exact derivatives, numerical methods
// against known values, exact probability models, and graph / logic / automaton algorithms against brute force.
import { Rng } from '../../src/core/rng.ts';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { ExprError, MAX_LENGTH, compile, derivative, evaluate, parse, toTex } from '../../src/viz/expr.ts';
import {
  adaptiveSimpson,
  domainOver,
  eqTex,
  fmt,
  integrate,
  limitTable,
  roots,
  samplePieces,
  ticks,
  withinBand,
} from '../../src/viz/numeric.ts';
import {
  DFAS,
  angleDeg,
  apply,
  bfs,
  cross,
  det2,
  dfs,
  dijkstra,
  distribution,
  describe as describeSample,
  eigen2,
  exactMoments,
  parseBool,
  parseGraph,
  runDfa,
  simulate,
  truthTable,
  type M2,
} from '../../src/viz/models.ts';
import { renderTex } from '../../src/ui/kit.tsx';

const f = (src: string) => compile(parse(src));

describe('safe expression language', () => {
  it('evaluates the usual notation (precedence, implicit products, functions, constants, |x|)', () => {
    expect(f('2x^2 - 3x + 1')(2)).toBe(3);
    expect(f('-x^2')(3)).toBe(-9);
    expect(f('2^3^2')(0)).toBe(512); // right-associative
    expect(f('(x+1)(x-1)')(5)).toBe(24);
    expect(f('3sin(pi/2) + |x|')(-4)).toBeCloseTo(7, 12);
    expect(f('sqrt(16) + ln(e) + log(1000)')(0)).toBeCloseTo(8, 12);
    expect(f('x^(1/3)')(-8)).toBeCloseTo(-2, 12); // real cube root of a negative number
    expect(Number.isNaN(f('sqrt(x)')(-1))).toBe(true);
    expect(compile(parse('a x + b', ['x', 'a', 'b']))(2, { a: 3, b: 1 })).toBe(7);
  });
  it('rejects anything outside the whitelist — no names, properties or code reach JavaScript', () => {
    for (const bad of [
      'alert(1)',
      'constructor',
      'x.constructor',
      'process.exit()',
      'window',
      '__proto__',
      'toString(x)',
      'hasOwnProperty',
      'x; y',
      'x = 1',
      '`x`',
      "'x'",
      'import(x)',
      'eval(x)',
      'Function(x)',
      'y',
      '[1]',
      '{}',
    ])
      expect(() => parse(bad), bad).toThrow(ExprError);
  });
  it('reports errors by code and position, and bounds length, size and depth', () => {
    const code = (s: string) => {
      try {
        parse(s);
        return 'ok';
      } catch (e) {
        return (e as ExprError).code;
      }
    };
    expect(code('')).toBe('empty');
    expect(code('sin x')).toBe('missingParen');
    expect(code('(x+1')).toBe('missingParen');
    expect(code('2 +')).toBe('unexpected');
    expect(code('foo(x)')).toBe('unknownName');
    expect(code('x'.repeat(MAX_LENGTH + 1))).toBe('tooLong');
    expect(code('('.repeat(60) + 'x' + ')'.repeat(60))).toBe('tooComplex');
    expect(code('x+'.repeat(79) + 'x')).toBe('ok');
  });
  it('the symbolic derivative agrees with a central difference (random smooth functions)', () => {
    const forms = ['sin(x)x^2', 'exp(0.3x)/(1+x^2)', 'ln(x^2+1)', 'atan(x)cos(2x)', 'x^3 - 4x', 'sqrt(x^2+4)', '2^x'];
    fc.assert(
      fc.property(fc.constantFrom(...forms), fc.double({ min: -3, max: 3, noNaN: true }), (src, x) => {
        const n = parse(src);
        const d = compile(derivative(n));
        const g = compile(n);
        const h = 1e-5;
        const numeric = (g(x + h) - g(x - h)) / (2 * h);
        expect(Math.abs(d(x) - numeric)).toBeLessThan(1e-5 * (1 + Math.abs(numeric)));
      }),
      { numRuns: 300 },
    );
  });
  it('derivatives of known forms, shown in TeX that KaTeX renders', () => {
    const d = (s: string, x: number) => compile(derivative(parse(s)))(x);
    expect(d('x^3', 2)).toBe(12);
    expect(d('5', 1)).toBe(0);
    expect(d('sin(x)', 0)).toBe(1);
    expect(d('1/x', 2)).toBe(-0.25);
    for (const s of ['x^3 - 2x', 'sin(x)/x', '-(x+1)^2', 'sqrt(|x|)', 'log(x)e^x'])
      expect(() => renderTex(toTex(derivative(parse(s))))).not.toThrow();
  });
});

describe('numerical methods (documented approximations)', () => {
  it('roots of a cubic, a touching root, and no false root across a pole', () => {
    const r = roots(f('x^3 - x'), -3, 3);
    expect(r).toHaveLength(3);
    [-1, 0, 1].forEach((v, i) => expect(r[i]).toBeCloseTo(v, 10));
    const t = roots(f('(x-0.3)^2'), -2, 2);
    expect(t).toHaveLength(1);
    expect(t[0]).toBeCloseTo(0.3, 4);
    expect(roots(f('1/x'), -2, 2)).toEqual([]);
    expect(roots(f('tan(x)'), -1.5, 1.5).map((x) => +x.toFixed(9))).toEqual([0]);
  });
  it('touching roots are judged at the scale of the function (D-75), found through the parser too', () => {
    // released rule (|f| < 1e-9 at the minimum): missed the first, called the last two roots
    const big = roots(f('100000000x^2 - 60000000x + 9000000'), -10, 10);
    expect(big).toHaveLength(1);
    expect(big[0]).toBeCloseTo(0.3, 6);
    expect(roots(f('(x - 1)^6'), -10, 10).map((x) => +x.toFixed(6))).toEqual([1]);
    expect(roots(f('10000000 sin(x)^2'), -4, 4).map((x) => +x.toFixed(9))).toEqual([-3.141592654, 0, 3.141592654]);
    expect(roots(f('x^2/1000000 + 0.0000000001'), -10, 10)).toEqual([]);
    expect(roots(f('x^2 + 0.000000000001'), -10, 10)).toEqual([]);
    expect(roots(f('(x - 1)^2 + 0.000001'), -10, 10)).toEqual([]);
  });

  it('touching and crossing roots at random scales and positions (3,000 cases, both written forms)', () => {
    const rng = new Rng('roots-sweep');
    for (let t = 0; t < 3000; t++) {
      const k = 10 ** rng.int(-6, 8);
      const r = Math.round((rng.int(-900, 900) / 100 + rng.int(0, 999) / 1e5) * 1e5) / 1e5;
      const s = r + ((rng.bool(0.5) ? 1 : -1) * rng.int(50, 300)) / 100;
      const sq = rng.bool(0.5) ? (x: number) => k * x * x - 2 * k * r * x + k * r * r : (x: number) => k * (x - r) ** 2;
      const kind = t % 3; // touching root; touching and crossing roots; a positive minimum
      const g =
        kind === 0 ? sq : kind === 1 ? (x: number) => sq(x) * (x - s) : (x: number) => k * (x - r) ** 2 + k * 1e-6;
      const want = kind === 0 ? [r] : kind === 1 ? [r, s].filter((v) => v >= -10 && v <= 10).sort((a, b) => a - b) : [];
      const got = roots(g, -10, 10);
      expect(got.length, `case ${t}`).toBe(want.length);
      want.forEach((w, i) =>
        expect(Math.abs(got[i] - w), `case ${t}`).toBeLessThanOrEqual(1e-6 * Math.max(1, Math.abs(w))),
      );
    }
  });

  it('Simpson is exact for cubics; the rules converge at their known orders', () => {
    const cubic = f('x^3 - 2x + 1');
    expect(integrate(cubic, 0, 2, 2, 'simpson')).toBeCloseTo(2, 12); // ∫₀² = 4 − 4 + 2
    const g = f('exp(x)');
    const exact = Math.E - 1;
    const err = (rule: Parameters<typeof integrate>[4], n: number) => Math.abs(integrate(g, 0, 1, n, rule) - exact);
    expect(err('left', 1000)).toBeLessThan(1e-3);
    expect(err('trapezoid', 20) / err('trapezoid', 40)).toBeCloseTo(4, 1); // O(h²)
    expect(err('mid', 20) / err('mid', 40)).toBeCloseTo(4, 1);
    expect(err('simpson', 10) / err('simpson', 20)).toBeCloseTo(16, 0); // O(h⁴)
    expect(adaptiveSimpson(g, 0, 1)).toBeCloseTo(exact, 10);
    expect(adaptiveSimpson(f('sin(x)'), 0, Math.PI)).toBeCloseTo(2, 10);
    expect(Number.isNaN(adaptiveSimpson(f('ln(x)'), -1, 1))).toBe(true);
  });
  it('a limit table approaches sin(x)/x → 1 at 0, where the function itself is undefined', () => {
    const g = f('sin(x)/x');
    expect(Number.isNaN(g(0))).toBe(true);
    const tab = limitTable(g, 0, 6);
    expect(Math.abs(tab[5].left - 1)).toBeLessThan(1e-10);
    expect(Math.abs(tab[5].right - 1)).toBeLessThan(1e-10);
  });
  it('sampling breaks the curve at a pole and where it is undefined', () => {
    expect(samplePieces(f('1/x'), -1, 1, 600, 50).length).toBe(2);
    expect(samplePieces(f('sqrt(x)'), -1, 1, 600).length).toBe(1);
  });
  it('ticks and number formatting', () => {
    expect(ticks(-10, 10, 4)).toEqual([-10, -5, 0, 5, 10]);
    expect(ticks(0, 1, 5)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
    expect(fmt(-0.0000000000001)).toBe('0');
    expect(fmt(-2.5)).toBe('−2.5');
    expect(fmt(NaN)).toBe('—');
  });
});

describe('linear algebra', () => {
  it('determinant = signed area of the image of the unit square; cross product = signed area', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -9, max: 9 }), { minLength: 4, maxLength: 4 }), (a) => {
        const m = a as M2;
        const e1 = apply(m, [1, 0]);
        const e2 = apply(m, [0, 1]);
        expect(cross(e1, e2)).toBe(det2(m));
      }),
    );
    expect(angleDeg([1, 0], [0, 2])).toBeCloseTo(90, 12);
    expect(angleDeg([0, 0], [1, 1])).toBeNull();
  });
  it('eigenpairs satisfy A·v = λ·v; complex pairs when the discriminant is negative', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -9, max: 9 }), { minLength: 4, maxLength: 4 }), (a) => {
        const m = a as M2;
        const e = eigen2(m);
        for (const { lambda, vector } of e.real) {
          if (!vector) continue;
          const av = apply(m, vector);
          expect(Math.abs(av[0] - lambda * vector[0]) + Math.abs(av[1] - lambda * vector[1])).toBeLessThan(1e-9);
        }
        if (e.complex) {
          expect(e.disc).toBeLessThan(0);
          expect(2 * e.complex.re).toBeCloseTo(m[0] + m[3], 12);
        }
      }),
    );
    expect(eigen2([2, 0, 0, 2]).real).toEqual([{ lambda: 2, vector: null }]);
  });
});

describe('probability (exact models, seeded simulation)', () => {
  it('two dice: 36 outcomes, P(7) = 6/36, mean 7, variance 35/6', () => {
    const d = distribution({ kind: 'dice', count: 2, sides: 6 });
    expect(d.total).toBe(36);
    expect(d.values).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(d.counts).toEqual([1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1]);
    expect(exactMoments({ kind: 'dice', count: 2, sides: 6 })).toEqual({
      mean: { n: 7, d: 1 },
      variance: { n: 35, d: 6 },
    });
  });
  it('coins follow the binomial distribution; every distribution sums to its total', () => {
    const c = distribution({ kind: 'coins', count: 5 });
    expect(c.counts).toEqual([1, 5, 10, 10, 5, 1]);
    expect(exactMoments({ kind: 'coins', count: 10 })).toEqual({ mean: { n: 5, d: 1 }, variance: { n: 5, d: 2 } });
    for (const e of [
      { kind: 'dice' as const, count: 4, sides: 6 },
      { kind: 'dice' as const, count: 3, sides: 8 },
      { kind: 'coins' as const, count: 20 },
    ]) {
      const d = distribution(e);
      expect(d.counts.reduce((s, x) => s + x, 0)).toBe(d.total);
    }
  });
  it('simulation is reproducible from its seed and close to the exact mean (law of large numbers)', () => {
    const e = { kind: 'dice' as const, count: 2, sides: 6 };
    expect(simulate(e, 50, 's1')).toEqual(simulate(e, 50, 's1'));
    expect(simulate(e, 50, 's1')).not.toEqual(simulate(e, 50, 's2'));
    const s = describeSample(simulate(e, 100_000, 'big'))!;
    expect(Math.abs(s.mean - 7)).toBeLessThan(0.05);
    expect(Math.abs(s.variance - 35 / 6)).toBeLessThan(0.1);
    expect(describeSample([3, 1, 2, 2])).toMatchObject({ median: 2, modes: [2], min: 1, max: 3, mean: 2 });
  });
});

describe('discrete mathematics', () => {
  it('truth tables: notations agree, rows in binary order, minterms', () => {
    const a = truthTable(parseBool("A'B + AB'"));
    const b = truthTable(parseBool('A xor B'));
    const c = truthTable(parseBool('(!A & B) | (A & ~B)'));
    expect(a.minterms).toEqual([1, 2]);
    expect(b.minterms).toEqual(a.minterms);
    expect(c.minterms).toEqual(a.minterms);
    expect(truthTable(parseBool('A ⊕ B ⊕ C')).minterms).toEqual([1, 2, 4, 7]);
    expect(truthTable(parseBool('AB + C')).rows.map((r) => r.f)).toEqual([0, 1, 0, 1, 0, 1, 1, 1]);
    for (const bad of ['A +', 'E', '(A', 'A & & B', 'x'.repeat(121), 'alert(1)'])
      expect(() => parseBool(bad)).toThrow();
  });
  it('graph search and Dijkstra agree with brute force (Floyd–Warshall) on random graphs', () => {
    const names = 'ABCDEFG'.split('');
    fc.assert(
      fc.property(
        fc.array(
          fc.tuple(fc.integer({ min: 0, max: 6 }), fc.integer({ min: 0, max: 6 }), fc.integer({ min: 1, max: 20 })),
          {
            minLength: 1,
            maxLength: 15,
          },
        ),
        fc.boolean(),
        (raw, directed) => {
          const items = raw
            .filter(([u, v]) => u !== v)
            .map(([u, v, w]) => `${names[u]}${directed ? '>' : '-'}${names[v]} ${w}`);
          if (!items.length) return;
          const g = parseGraph(items.join(', '));
          const s = g.nodes[0];
          const idx = new Map(g.nodes.map((n, i) => [n, i]));
          const n = g.nodes.length;
          const D = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)));
          for (const e of g.edges) {
            const [i, j] = [idx.get(e.u)!, idx.get(e.v)!];
            D[i][j] = Math.min(D[i][j], e.w);
            if (!g.directed) D[j][i] = Math.min(D[j][i], e.w);
          }
          for (let k = 0; k < n; k++)
            for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) D[i][j] = Math.min(D[i][j], D[i][k] + D[k][j]);
          const r = dijkstra(g, s);
          for (const t of g.nodes) {
            expect(r.dist.get(t)).toBe(D[0][idx.get(t)!]);
            const p = r.path(t);
            if (p) {
              // the path is real and has the reported length
              let len = 0;
              for (let k = 1; k < p.length; k++) {
                const ws = g.edges
                  .filter(
                    (e) => (e.u === p[k - 1] && e.v === p[k]) || (!g.directed && e.v === p[k - 1] && e.u === p[k]),
                  )
                  .map((e) => e.w);
                len += Math.min(...ws);
              }
              expect(len).toBe(r.dist.get(t));
            }
          }
          // BFS and DFS visit exactly the reachable nodes, each once, starting at s
          const reach = g.nodes.filter((t) => D[0][idx.get(t)!] < Infinity).sort();
          for (const order of [bfs(g, s), dfs(g, s)]) {
            expect(order[0]).toBe(s);
            expect([...order].sort()).toEqual(reach);
          }
        },
      ),
      { numRuns: 300 },
    );
    expect(bfs(parseGraph('A-B, A-C, B-D, C-D'), 'A')).toEqual(['A', 'B', 'C', 'D']);
    expect(dfs(parseGraph('A-B, A-C, B-D, C-D'), 'A')).toEqual(['A', 'B', 'D', 'C']);
    for (const bad of ['A-A 3', 'A-B, B>C', 'a-b', 'A-B 0', 'A-B 1000']) expect(() => parseGraph(bad)).toThrow();
  });
  it('each automaton accepts exactly its language (every string up to length 8)', () => {
    for (const d of DFAS)
      for (let len = 0; len <= 8; len++)
        for (let m = 0; m < 2 ** len; m++) {
          const w = Array.from({ length: len }, (_, k) => ((m >> k) & 1 ? 'b' : 'a')).join('');
          const run = runDfa(d, w)!;
          expect(run).toHaveLength(len + 1);
          expect(d.accept.includes(run[len]), `${d.id} ${w}`).toBe(d.test(w));
        }
    expect(runDfa(DFAS[0], 'abc')).toBeNull();
  });
});

describe('evaluation never runs code', () => {
  it('a parsed tree holds only data (numbers, whitelisted names, operators)', () => {
    const n = parse('sin(x)^2 + cos(x)^2');
    expect(JSON.parse(JSON.stringify(n))).toEqual(n);
    expect(evaluate(n, { x: 1.234 })).toBeCloseTo(1, 12);
    expect(evaluate(parse('x'), { constructor: 1 } as Record<string, number>)).toBeNaN();
  });
});

describe('domain over the view (Release Q, D-79)', () => {
  const dom = (src: string, x0 = -10, x1 = 10) => domainOver(f(src), x0, x1, 800, (x1 - x0) * 2);
  const text = (src: string, x0?: number, x1?: number) =>
    dom(src, x0, x1)
      .pieces.map((p) => `${p.closedLo ? '[' : '('}${p.lo}, ${p.hi}${p.closedHi ? ']' : ')'}`)
      .join(' ∪ ');
  it('square roots, logarithms and inverse sine: the exact boundary, included or not', () => {
    expect(text('sqrt(x-2)')).toBe('[2, 10]');
    expect(text('ln(x)')).toBe('(0, 10]');
    expect(text('sqrt(4-x^2)')).toBe('[-2, 2]');
    expect(text('asin(x)')).toBe('[-1, 1]');
    expect(text('ln(x^2-1)')).toBe('[-10, -1) ∪ (1, 10]');
    expect(text('x^2')).toBe('[-10, 10]');
    expect(dom('x^2').pieces[0]).toMatchObject({ edgeLo: true, edgeHi: true });
    expect(dom('sqrt(4-x^2)').pieces[0]).toMatchObject({ edgeLo: false, edgeHi: false });
  });
  it('poles are excluded and reported, whether or not they fall on a sample', () => {
    expect(text('1/x')).toBe('[-10, 0) ∪ (0, 10]');
    expect(dom('1/x').poles).toEqual([0]);
    expect(text('1/(x-0.3)')).toBe('[-10, 0.3) ∪ (0.3, 10]');
    expect(dom('1/(x-0.3)').poles).toEqual([0.3]);
    const t = dom('tan(x)', -5, 5).poles;
    expect(t.map((x) => +x.toFixed(9))).toEqual([-1.5, -0.5, 0.5, 1.5].map((k) => +(k * Math.PI).toFixed(9)));
    expect(dom('abs(x)/x').poles).toEqual([]); // a jump with a hole, not an asymptote
    expect(text('abs(x)/x')).toBe('[-10, 0) ∪ (0, 10]');
  });
  it('property: every sample inside a reported piece is defined, every sample outside is not', () => {
    const srcs = ['sqrt(x-a)', 'ln(x-a)', '1/(x-a)', 'sqrt(a^2-x^2)', 'ln(abs(x-a))'];
    fc.assert(
      fc.property(fc.constantFrom(...srcs), fc.integer({ min: -80, max: 80 }), (src, k) => {
        const a = k / 10;
        const g = (x: number) => compile(parse(src, ['x', 'a']))(x, { a });
        const d = domainOver(g, -10, 10, 800, 40);
        for (let i = 0; i < 400; i++) {
          const x = -10 + (20 * i) / 400 + 1e-7;
          const inside = d.pieces.some((p) => x > p.lo && x < p.hi);
          if (Math.abs(x - a) < 1e-3 || Math.abs(Math.abs(x) - Math.abs(a)) < 1e-3) continue;
          expect(inside).toBe(Number.isFinite(g(x)));
        }
      }),
      { numRuns: 120 },
    );
  });
});

describe('lines that leave the drawing (Release W)', () => {
  it('keep their slope inside: every point added or kept inside lies on the line', () => {
    for (const k of [0.5, -3, 40, -900, 1e7]) {
      const at = (x: number) => 5 + k * (x - 1);
      const out = withinBand(
        [-10, 10].map((x) => ({ x, y: at(x) })),
        -20,
        20,
      );
      const inside = out.filter((p) => p.x > -10 && p.x < 10);
      for (const p of inside) expect(Math.abs(p.y - at(p.x))).toBeLessThan(1e-6 * Math.max(1, Math.abs(k)));
      expect(inside.map((p) => Math.abs(p.y))).toEqual(
        Math.abs(k) * 9 > 25 ? [20, 20] : Math.abs(k) * 11 > 25 ? [20] : [],
      );
      expect(out.every((p) => Math.abs(p.y) <= 20)).toBe(true);
      expect(out.map((p) => p.x)).toEqual(out.map((p) => p.x).sort((a, b) => a - b));
    }
  });
  it('leaves a line inside the drawing as it is and survives points that are not finite', () => {
    const pts = [
      { x: 0, y: 1 },
      { x: 1, y: -2 },
      { x: 2, y: 3 },
    ];
    expect(withinBand(pts, -5, 5)).toEqual(pts);
    expect(
      withinBand(
        [
          { x: 0, y: 0 },
          { x: 1, y: Infinity },
        ],
        -5,
        5,
      ),
    ).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 5 },
    ]);
  });
  it('shown numbers have no empty digits, and say whether digits were lost', () => {
    expect([1e-5, -1.2e-7, 2e6, 1.5, 123456789].map((v) => fmt(v))).toEqual([
      '1e−5',
      '−1.2e−7',
      '2e+6',
      '1.5',
      '1.23457e+8',
    ]);
    expect([5, 0.1 + 0.2, Math.sqrt(5), 1234567, 0, 1e-14].map((v) => eqTex(v))).toEqual([
      '=',
      '=',
      '\\approx',
      '\\approx',
      '=',
      '\\approx',
    ]);
  });
  it('a constant divisor stays outside the derivative', () => {
    expect(toTex(derivative(parse('x^2/2')))).not.toContain('2^{2}');
    expect(evaluate(derivative(parse('sin(x)/4')), { x: 1 })).toBeCloseTo(Math.cos(1) / 4, 12);
  });
});
