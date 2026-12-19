// Algevia 3.5 Release O (D-77): C28 integral calculus — definite integrals of small integer polynomials, the area
// between a parabola and a line, substitution and the average value of a function; exact rational answers (answer
// form "num").
// Purpose: evaluate definite integrals by the fundamental theorem of calculus and use them for areas and averages.
// Prerequisites: derivatives of polynomials (C27), fractions. Levels: 1 ∫ of a quadratic over integer limits,
// 2 ∫ of a cubic (negative limits too), 3 area between a parabola and a line between their integer intersections,
// 4 substitution ∫ k·x·(x² + c)^n dx, 5 average value of a polynomial on [a, b].
// Independent check (TypeScript): quadrature without an antiderivative — Simpson's rule and Simpson's 3/8 rule, both
// exact for polynomials of degree ≤ 3, evaluated on the integrand as given (for the area on f − g with the
// intersections checked); for the substitution level the integrand expanded and integrated term by term, and the
// closed form k(x² + c)^{n+1}/(2(n + 1)) differentiated back to the integrand. SymPy's integrate re-derives the answer
// again (chk in scripts/verify/m32/c28.py), which also re-derives every step.
import { Rat } from '../../../core/rational.ts';
import { QN } from '../../../core/qfield.ts';
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../common.ts';
import type { Form } from '../../../learning/forms.ts';
import { numForm } from '../algebra.ts';
import {
  coefTex,
  factoredTex,
  padd,
  pderiv,
  peval,
  pint,
  pmul,
  pn,
  poly,
  polyTex,
  ppow,
  pscale,
  psub,
  type Poly,
} from './poly.ts';

export interface IntegData {
  kind: 'definite' | 'cubic' | 'area' | 'substitution' | 'average';
  /** integrand / parabola, ascending coefficients */
  f?: number[];
  /** the line of the area level, ascending coefficients [t, s] */
  g?: number[];
  /** limits of integration */
  a?: number;
  b?: number;
  /** the intersections of the area level */
  x1?: number;
  x2?: number;
  /** substitution level: ∫ k·x·(x² + c)^n dx */
  k?: number;
  c?: number;
  n?: number;
}
const SUB: Record<Difficulty, IntegData['kind']> = {
  1: 'definite',
  2: 'cubic',
  3: 'area',
  4: 'substitution',
  5: 'average',
};

/** the integrand and limits as one polynomial integral (area: upper minus lower) */
function integrand(d: IntegData): [Poly, number, number] {
  if (d.kind === 'area') {
    const D = psub(poly(d.f!), poly(d.g!));
    return [D[2].sign() < 0 ? D : pscale(D, -1), d.x1!, d.x2!];
  }
  if (d.kind === 'substitution') return [pmul(poly([0, d.k!]), ppow(poly([d.c!, 0, 1]), d.n!)), d.a!, d.b!];
  return [poly(d.f!), d.a!, d.b!];
}

/** The answer by the antiderivative the steps show. */
export function integValue(d: IntegData): Rat {
  if (d.kind === 'substitution') {
    const K = Rat.of(d.k!, 2 * (d.n! + 1));
    const F = (u: number) => K.mul(Rat.of(u ** (d.n! + 1)));
    return F(d.b! * d.b! + d.c!).sub(F(d.a! * d.a! + d.c!));
  }
  const [h, a, b] = integrand(d);
  const F = pint(h);
  const I = peval(F, b).sub(peval(F, a));
  return d.kind === 'average' ? I.div(b - a) : I;
}

export function integQuestion(d: IntegData): string {
  if (d.kind === 'area') return `f(x) = ${polyTex(poly(d.f!))},\\quad g(x) = ${polyTex(poly(d.g!))}`;
  if (d.kind === 'substitution')
    return `\\int_{${d.a}}^{${d.b}} ${polyTex(poly([0, d.k!]))}\\left(${polyTex(poly([d.c!, 0, 1]))}\\right)^{${d.n}}\\,dx`;
  if (d.kind === 'average') return `f(x) = ${polyTex(poly(d.f!))},\\quad \\left[${d.a}, ${d.b}\\right]`;
  return `f(x) = ${polyTex(poly(d.f!))};\\quad \\int_{${d.a}}^{${d.b}} f(x)\\,dx`;
}
const INSTRUCTION: Record<IntegData['kind'], string> = {
  definite: 'q.integ.definite',
  cubic: 'q.integ.definite',
  area: 'q.integ.area',
  substitution: 'q.integ.substitution',
  average: 'q.integ.average',
};

function integSteps(d: IntegData, v: Rat): Step[] {
  if (d.kind === 'substitution') {
    const [a, b, k, c, n] = [d.a!, d.b!, d.k!, d.c!, d.n!];
    const [Ua, Ub] = [a * a + c, b * b + c];
    const F = poly([...Array.from({ length: n + 1 }, () => 0), Rat.of(k, 2 * (n + 1))]);
    const [Fb, Fa] = [peval(F, Ub), peval(F, Ua)];
    return [
      { k: 'integ.substitution', tex: `u = ${polyTex(poly([c, 0, 1]))},\\quad du = 2x\\,dx` },
      { k: 'integ.newLimits', tex: `u(${a}) = ${Ua},\\quad u(${b}) = ${Ub}` },
      {
        k: 'integ.transformed',
        tex: `\\int_{${a}}^{${b}} ${polyTex(poly([0, k]))}\\left(${polyTex(poly([c, 0, 1]))}\\right)^{${n}}\\,dx = ${coefTex(Rat.of(k, 2))}\\int_{${Ua}}^{${Ub}} u^{${n}}\\,du`,
      },
      { k: 'integ.antiderivative', tex: `F(u) = ${polyTex(F, 'u')}` },
      { k: 'integ.values', tex: `F(${Ub}) = ${Fb.tex()},\\quad F(${Ua}) = ${Fa.tex()}` },
      { k: 'result', tex: `F(${Ub}) - F(${Ua}) = ${Fb.tex()} - ${pn(Fa)} = ${v.tex()}` },
    ];
  }
  const [h, a, b] = integrand(d);
  const F = pint(h);
  const [Fb, Fa] = [peval(F, b), peval(F, a)];
  const anti: Step = { k: 'integ.antiderivative', tex: `F(x) = ${polyTex(F)}` };
  const vals: Step = { k: 'integ.values', tex: `F(${b}) = ${Fb.tex()},\\quad F(${a}) = ${Fa.tex()}` };
  const diff = `F(${b}) - F(${a}) = ${Fb.tex()} - ${pn(Fa)}`;
  if (d.kind === 'area') {
    const D = psub(poly(d.f!), poly(d.g!));
    const top = D[2].sign() < 0 ? 'f(x) - g(x)' : 'g(x) - f(x)';
    return [
      {
        k: 'integ.intersections',
        tex: `f(x) - g(x) = ${polyTex(D)} = ${factoredTex(D[2], [a, b])} = 0 \\;\\Rightarrow\\; x_{1} = ${a},\\; x_{2} = ${b}`,
      },
      { k: 'integ.difference', tex: `${top} = ${polyTex(h)}` },
      anti,
      vals,
      { k: 'result', tex: `A = \\int_{${a}}^{${b}} \\left(${top}\\right)dx = ${diff} = ${v.tex()}` },
    ];
  }
  if (d.kind === 'average') {
    const I = Fb.sub(Fa);
    return [
      anti,
      vals,
      { k: 'integ.integralValue', tex: `\\int_{${a}}^{${b}} f(x)\\,dx = ${diff} = ${I.tex()}` },
      {
        k: 'result',
        tex: `\\bar{f} = \\frac{1}{b - a}\\int_{a}^{b} f(x)\\,dx = \\frac{1}{${b - a}}\\cdot ${pn(I)} = ${v.tex()}`,
      },
    ];
  }
  return [anti, vals, { k: 'result', tex: `\\int_{${a}}^{${b}} f(x)\\,dx = ${diff} = ${v.tex()}` }];
}

function integDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const kind = SUB[L];
  const lead = (m: number) => (rng.bool() ? 1 : -1) * rng.int(1, m);
  let d: IntegData;
  if (L === 1) {
    const a = rng.int(-2, 3);
    d = { kind, f: [rng.int(-9, 9), rng.int(-9, 9), lead(6)], a, b: rng.int(a + 1, Math.min(a + 3, 4)) };
  } else if (L === 2) {
    const a = rng.int(-3, 2);
    d = {
      kind,
      f: [rng.int(-6, 6), rng.int(-6, 6), rng.int(-6, 6), lead(4)],
      a,
      b: rng.int(a + 1, Math.min(a + 3, 3)),
    };
  } else if (L === 3) {
    const x1 = rng.int(-3, 2);
    const x2 = rng.int(x1 + 1, Math.min(x1 + 4, 3));
    const p = lead(3);
    const g = [rng.int(-9, 9), rng.int(-5, 5)];
    // f − g = p(x − x1)(x − x2)
    const f = padd(poly(g), pscale(poly([x1 * x2, -(x1 + x2), 1]), p)).map((r) => r.toInt());
    while (f.length < 3) f.push(0);
    if (Math.abs(f[1]) > 12 || Math.abs(f[0]) > 20) return null;
    d = { kind, f, g, x1, x2 };
  } else if (L === 4) {
    const n = rng.int(2, 3);
    const a = rng.int(-2, 2);
    const b = rng.int(a + 1, 3);
    // a symmetric interval gives 0 by oddness
    if (a === -b) return null;
    // keep the powers hand-workable: |u| ≤ U at both limits, i.e. −U − min(a², b²) ≤ c ≤ U − max(a², b²)
    const U = n === 3 ? 7 : 12;
    const [lo, hi] = [Math.max(-U - a * a, -U - b * b), Math.min(U - a * a, U - b * b)];
    d = { kind, k: lead(8), c: rng.int(Math.max(lo, -6), Math.min(hi, 6)), n, a, b };
  } else {
    const a = rng.int(-3, 2);
    const cubic = rng.bool();
    const f = cubic
      ? [rng.int(-6, 6), rng.int(-6, 6), rng.int(-6, 6), lead(3)]
      : [rng.int(-9, 9), rng.int(-9, 9), lead(6)];
    d = { kind, f, a, b: a + rng.int(2, 4) };
  }
  const v = integValue(d);
  if (v.isZero()) return null;
  const latex = integQuestion(d);
  return {
    subcategory: kind,
    difficulty: L,
    question: { latex, plainText: latex, instructionKey: INSTRUCTION[kind] },
    data: d,
    answer: { latex: v.tex(), plainText: v.toString(), value: { form: numForm(QN.rat(v)) } },
    solutionSteps: integSteps(d, v),
    canonical: JSON.stringify(d),
  };
}

/** the integrand evaluated as given (product form for substitution, f − g for the area) */
function given(d: IntegData, x: Rat): Rat {
  if (d.kind === 'substitution') {
    const u = x.mul(x).add(d.c!);
    let r = x.mul(d.k!);
    for (let i = 0; i < d.n!; i++) r = r.mul(u);
    return r;
  }
  const f = peval(poly(d.f!), x);
  return d.kind === 'area' ? f.sub(peval(poly(d.g!), x)) : f;
}
const simpson = (fx: (x: Rat) => Rat, a: number, b: number) =>
  fx(Rat.of(a))
    .add(fx(Rat.of(a + b, 2)).mul(4))
    .add(fx(Rat.of(b)))
    .mul(Rat.of(b - a, 6));
const threeEighths = (fx: (x: Rat) => Rat, a: number, b: number) => {
  const h = Rat.of(b - a, 3);
  return fx(Rat.of(a))
    .add(fx(h.add(a)).mul(3))
    .add(fx(h.mul(2).add(a)).mul(3))
    .add(fx(Rat.of(b)))
    .mul(Rat.of(b - a, 8));
};

export const integEngine: CategoryEngine = {
  id: 'C28',
  version: '1.0.0',
  subcategories: Object.values(SUB),
  generate: (rng, opts) => integDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as IntegData;
    const form = (ex.answer.value as { form: Form }).form;
    const q = form.t === 'num' ? QN.fromJSON(form) : null;
    const v = q && q.isRational() ? q.a : null;
    const [a, b] = d.kind === 'area' ? [d.x1!, d.x2!] : [d.a!, d.b!];
    // the quantity to compare a quadrature with: the integral itself (area: ±, average: times the length)
    const integralOf = (I: Rat) => (d.kind === 'area' ? I.abs() : d.kind === 'average' ? I.div(b - a) : I);
    if (d.kind === 'substitution') {
      const expanded = pmul(poly([0, d.k!]), ppow(poly([d.c!, 0, 1]), d.n!));
      const closed = pscale(ppow(poly([d.c!, 0, 1]), d.n! + 1), Rat.of(d.k!, 2 * (d.n! + 1)));
      return runChecks('expanded-and-differentiated@1', [
        ['rationalNumber', () => v !== null],
        [
          'expandedTermByTerm',
          () =>
            peval(pint(expanded), b)
              .sub(peval(pint(expanded), a))
              .eq(v!),
        ],
        [
          'closedFormDerivative',
          () => psub(pderiv(closed), expanded).length === 0 && peval(closed, b).sub(peval(closed, a)).eq(v!),
        ],
      ]);
    }
    return runChecks('newton-cotes@1', [
      ['rationalNumber', () => v !== null],
      [
        'intersections',
        () => d.kind !== 'area' || (given(d, Rat.of(a)).isZero() && given(d, Rat.of(b)).isZero() && a < b),
      ],
      ['simpsonRule', () => integralOf(simpson((x) => given(d, x), a, b)).eq(v!)],
      ['simpsonThreeEighths', () => integralOf(threeEighths((x) => given(d, x), a, b)).eq(v!)],
    ]);
  },
};
