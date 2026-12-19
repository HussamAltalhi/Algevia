// Algevia 3.5 Release O (D-77): C27 differential calculus — the exact value of a derivative at a point; exact rational
// answers (answer form "num"; Level 5 the tangent line as the tuple (m, k) of y = mx + k).
// Purpose: apply the rules of differentiation to small integer functions and read off rates of change and tangents.
// Prerequisites: polynomials, evaluating expressions, fractions. Levels: 1 polynomial of degree 2–4 (power rule),
// 2 product rule (ax + b)(cx² + dx + e), 3 quotient rule (ax + b)/(cx + d), 4 chain rule (ax² + bx + c)^n,
// 5 tangent line to a cubic at x₀.
// Independent check (TypeScript): the tangent line T(x) = f(x₀) + m(x − x₀) must touch f at x₀ — the polynomial
// u(x) − v(x)·T(x) (f = u/v; v = 1 for polynomials) is divisible by (x − x₀)², tested by synthetic division and not by
// differentiating; for polynomial-valued functions also Richardson extrapolation of symmetric difference quotients of
// the unexpanded function (exact for polynomials), for the quotient the exact Möbius difference-quotient identity.
// SymPy's diff re-derives the answer again (chk in scripts/verify/m32/c27.py), which also re-derives every step.
import { Rat } from '../../../core/rational.ts';
import { QN } from '../../../core/qfield.ts';
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../common.ts';
import type { Form } from '../../../learning/forms.ts';
import { numForm } from '../algebra.ts';
import {
  divLinear,
  pderiv,
  peval,
  pmul,
  pn,
  pb,
  poly,
  polyTex,
  ppow,
  psub,
  richardsonDerivative,
  shiftTex,
  substTex,
  type Poly,
} from './poly.ts';

export interface DiffData {
  kind: 'poly' | 'product' | 'quotient' | 'chain' | 'tangent';
  /** polynomial f (poly, tangent), ascending coefficients */
  f?: number[];
  /** factors / inner function, ascending coefficients */
  u?: number[];
  v?: number[];
  /** exponent of the chain rule */
  n?: number;
  x0: number;
}
const SUB: Record<Difficulty, DiffData['kind']> = { 1: 'poly', 2: 'product', 3: 'quotient', 4: 'chain', 5: 'tangent' };

/** f as an exact numerator/denominator pair (v = 1 for polynomial-valued functions) */
function fraction(d: DiffData): [Poly, Poly] {
  if (d.kind === 'product') return [pmul(poly(d.u!), poly(d.v!)), [Rat.ONE]];
  if (d.kind === 'quotient') return [poly(d.u!), poly(d.v!)];
  if (d.kind === 'chain') return [ppow(poly(d.u!), d.n!), [Rat.ONE]];
  return [poly(d.f!), [Rat.ONE]];
}
/** f(x) evaluated from its given (unexpanded) form */
function evalGiven(d: DiffData, x: Rat): Rat {
  if (d.kind === 'product') return peval(poly(d.u!), x).mul(peval(poly(d.v!), x));
  if (d.kind === 'quotient') return peval(poly(d.u!), x).div(peval(poly(d.v!), x));
  if (d.kind === 'chain') {
    const u = peval(poly(d.u!), x);
    let r = Rat.ONE;
    for (let i = 0; i < d.n!; i++) r = r.mul(u);
    return r;
  }
  return peval(poly(d.f!), x);
}

/** The answer by the rules the steps show: f'(x0), and for a tangent also k. */
export function diffValue(d: DiffData): Rat[] {
  const x0 = d.x0;
  if (d.kind === 'product') {
    const u = poly(d.u!);
    const v = poly(d.v!);
    return [
      peval(pderiv(u), x0)
        .mul(peval(v, x0))
        .add(peval(u, x0).mul(peval(pderiv(v), x0))),
    ];
  }
  if (d.kind === 'quotient') {
    const [a, b, c, dd] = [d.u![1], d.u![0], d.v![1], d.v![0]];
    const V = c * x0 + dd;
    return [Rat.of(a * dd - b * c, V * V)];
  }
  if (d.kind === 'chain') {
    const u = poly(d.u!);
    const U = peval(u, x0);
    let r = Rat.of(d.n!);
    for (let i = 0; i < d.n! - 1; i++) r = r.mul(U);
    return [r.mul(peval(pderiv(u), x0))];
  }
  const f = poly(d.f!);
  const m = peval(pderiv(f), x0);
  return d.kind === 'tangent' ? [m, peval(f, x0).sub(m.mul(x0))] : [m];
}

export function diffQuestion(d: DiffData): string {
  const at = `,\\quad x_{0} = ${d.x0}`;
  if (d.kind === 'product')
    return `f(x) = \\left(${polyTex(poly(d.u!))}\\right)\\left(${polyTex(poly(d.v!))}\\right)${at}`;
  if (d.kind === 'quotient') return `f(x) = \\frac{${polyTex(poly(d.u!))}}{${polyTex(poly(d.v!))}}${at}`;
  if (d.kind === 'chain') return `f(x) = \\left(${polyTex(poly(d.u!))}\\right)^{${d.n}}${at}`;
  return `f(x) = ${polyTex(poly(d.f!))}${at}`;
}
const INSTRUCTION: Record<DiffData['kind'], string> = {
  poly: 'q.diff.poly',
  product: 'q.diff.product',
  quotient: 'q.diff.quotient',
  chain: 'q.diff.chain',
  tangent: 'q.diff.tangent',
};

/** k·(inner): 1 → (inner), −1 → −(inner) */
const scaled = (k: number, inner: string) => `${k === 1 ? '' : k === -1 ? '-' : k}\\left(${inner}\\right)`;

function diffSteps(d: DiffData, ans: Rat[]): Step[] {
  const x0 = d.x0;
  const v = ans[0];
  if (d.kind === 'poly' || d.kind === 'tangent') {
    const f = poly(d.f!);
    const df = pderiv(f);
    const first: Step = { k: 'diff.derivative', tex: `f'(x) = ${polyTex(df)}` };
    if (d.kind === 'poly') return [first, { k: 'result', tex: `f'(${x0}) = ${substTex(df, x0)} = ${v.tex()}` }];
    const y0 = peval(f, x0);
    const k = ans[1];
    const rhs =
      x0 === 0
        ? polyTex(poly([0, v]))
        : v.isZero()
          ? '0'
          : `${v.eq(1) ? '' : v.eq(-1) ? '-' : v.tex()}\\left(${shiftTex('x', x0)}\\right)`;
    return [
      first,
      { k: 'diff.slope', tex: `m = f'(${x0}) = ${substTex(df, x0)} = ${v.tex()}` },
      { k: 'diff.pointValue', tex: `f(${x0}) = ${substTex(f, x0)} = ${y0.tex()}` },
      { k: 'diff.tangentLine', tex: `${shiftTex('y', y0)} = ${rhs}` },
      { k: 'result', tex: `y = ${polyTex(poly([k, v]))}` },
    ];
  }
  if (d.kind === 'product') {
    const u = poly(d.u!);
    const w = poly(d.v!);
    const [U, U1, V, V1] = [peval(u, x0), peval(pderiv(u), x0), peval(w, x0), peval(pderiv(w), x0)];
    return [
      { k: 'diff.factors', tex: `u(x) = ${polyTex(u)},\\quad v(x) = ${polyTex(w)}` },
      { k: 'diff.factorDerivs', tex: `u'(x) = ${polyTex(pderiv(u))},\\quad v'(x) = ${polyTex(pderiv(w))}` },
      {
        k: 'diff.valuesAt',
        p: { x: x0 },
        tex: `u(${x0}) = ${U.tex()},\\quad u'(${x0}) = ${U1.tex()},\\quad v(${x0}) = ${V.tex()},\\quad v'(${x0}) = ${V1.tex()}`,
      },
      {
        k: 'result',
        tex: `f'(${x0}) = u'(${x0})v(${x0}) + u(${x0})v'(${x0}) = ${pn(U1)}\\cdot ${pn(V)} + ${pn(U)}\\cdot ${pn(V1)} = ${v.tex()}`,
      },
    ];
  }
  if (d.kind === 'quotient') {
    const [a, c] = [d.u![1], d.v![1]];
    const uT = polyTex(poly(d.u!));
    const vT = polyTex(poly(d.v!));
    const K = a * d.v![0] - d.u![0] * c;
    const V = c * x0 + d.v![0];
    const second = c > 0 ? ` - ${scaled(c, uT)}` : ` + ${scaled(-c, uT)}`;
    return [
      { k: 'diff.factors', tex: `u(x) = ${uT},\\quad v(x) = ${vT}` },
      { k: 'diff.factorDerivs', tex: `u'(x) = ${a},\\quad v'(x) = ${c}` },
      {
        k: 'diff.quotientRule',
        tex: `f'(x) = \\frac{u'(x)v(x) - u(x)v'(x)}{v(x)^{2}} = \\frac{${scaled(a, vT)}${second}}{\\left(${vT}\\right)^{2}} = \\frac{${K}}{\\left(${vT}\\right)^{2}}`,
      },
      { k: 'result', tex: `f'(${x0}) = \\frac{${K}}{${pb(V)}^{2}} = ${v.tex()}` },
    ];
  }
  // chain
  const u = poly(d.u!);
  const du = pderiv(u);
  const n = d.n!;
  const e = n - 1 > 1 ? `^{${n - 1}}` : '';
  const [U, U1] = [peval(u, x0), peval(du, x0)];
  return [
    { k: 'diff.inner', tex: `u(x) = ${polyTex(u)},\\quad u'(x) = ${polyTex(du)}` },
    { k: 'diff.chainRule', tex: `f'(x) = ${n}\\left(${polyTex(u)}\\right)${e}\\left(${polyTex(du)}\\right)` },
    { k: 'diff.valuesAt', p: { x: x0 }, tex: `u(${x0}) = ${U.tex()},\\quad u'(${x0}) = ${U1.tex()}` },
    { k: 'result', tex: `f'(${x0}) = ${n}\\cdot ${pb(U)}${e}\\cdot ${pn(U1)} = ${v.tex()}` },
  ];
}

function diffDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const kind = SUB[L];
  const lead = (m: number) => (rng.bool() ? 1 : -1) * rng.int(1, m);
  let d: DiffData;
  if (L === 1) {
    const n = rng.int(2, 4);
    const f = Array.from({ length: n }, () => rng.int(-9, 9));
    f.push(lead(n === 4 ? 3 : 5));
    d = { kind, f, x0: rng.int(-3, 3) };
  } else if (L === 2) {
    d = {
      kind,
      u: [rng.int(-9, 9), lead(5)],
      v: [rng.int(-9, 9), rng.int(-9, 9), lead(4)],
      x0: rng.int(-3, 3),
    };
  } else if (L === 3) {
    d = { kind, u: [rng.int(-9, 9), lead(6)], v: [rng.int(-9, 9), lead(5)], x0: rng.int(-4, 4) };
    const [b, a, dd, c] = [d.u![0], d.u![1], d.v![0], d.v![1]];
    // a constant quotient (ad = bc) or a pole at x0 is not a question
    if (a * dd === b * c || c * d.x0 + dd === 0) return null;
  } else if (L === 4) {
    const n = rng.int(2, 4);
    d = { kind, u: [rng.int(-6, 6), rng.int(-5, 5), lead(3)], n, x0: rng.int(-2, 2) };
    const U = Math.abs(peval(poly(d.u!), d.x0).toInt());
    if (U > (n === 2 ? 20 : n === 3 ? 10 : 5)) return null;
  } else {
    d = { kind, f: [rng.int(-9, 9), rng.int(-6, 6), rng.int(-6, 6), lead(4)], x0: rng.int(-3, 3) };
  }
  const ans = diffValue(d);
  // a zero derivative (outside the tangent level) teaches little
  if (L !== 5 && ans[0].isZero()) return null;
  const latex = diffQuestion(d);
  const answer =
    L === 5
      ? {
          latex: `\\left(${ans[0].tex()}, ${ans[1].tex()}\\right)`,
          plainText: `(${ans[0].toString()}, ${ans[1].toString()})`,
          value: { form: { t: 'tuple', items: ans.map((r) => numForm(QN.rat(r))) } as Form },
        }
      : { latex: ans[0].tex(), plainText: ans[0].toString(), value: { form: numForm(QN.rat(ans[0])) } };
  return {
    subcategory: kind,
    difficulty: L,
    question: { latex, plainText: latex, instructionKey: INSTRUCTION[kind] },
    data: d,
    answer,
    solutionSteps: diffSteps(d, ans),
    canonical: JSON.stringify(d),
  };
}

/** m must make u − v·T divisible by (x − x0)², T(x) = f(x0) + m(x − x0): the defining property of the tangent. */
function touches(d: DiffData, m: Rat): boolean {
  const [u, v] = fraction(d);
  const y0 = evalGiven(d, Rat.of(d.x0));
  const T = poly([y0.sub(m.mul(d.x0)), m]);
  const N = psub(u, pmul(v, T));
  const [q, r1] = divLinear(N, d.x0);
  const [, r2] = divLinear(q, d.x0);
  return r1.isZero() && r2.isZero();
}

export const diffEngine: CategoryEngine = {
  id: 'C27',
  version: '1.0.0',
  subcategories: Object.values(SUB),
  generate: (rng, opts) => diffDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as DiffData;
    const form = (ex.answer.value as { form: Form }).form;
    const items = form.t === 'tuple' ? form.items : [form];
    const vals = items.map((f) => (f.t === 'num' ? QN.fromJSON(f) : null));
    const ok = vals.every((q) => q !== null && q.isRational()) && vals.length === (d.kind === 'tangent' ? 2 : 1);
    const m = ok ? vals[0]!.a : Rat.ZERO;
    return runChecks('tangent-double-root@1', [
      ['rationalAnswer', () => ok],
      ['tangentDoubleRoot', () => touches(d, m)],
      [
        d.kind === 'quotient' ? 'mobiusDifferenceQuotient' : 'richardsonLimit',
        () => {
          if (d.kind === 'quotient') {
            // for f = (ax + b)/(cx + d): (f(x0 + t) − f(x0))/t · v(x0 + t)/v(x0) is the same for every t ≠ 0 with
            // v(x0 + t) ≠ 0, so it equals its limit f'(x0); test two values of t
            const vp = poly(d.v!);
            const ts = [1, 2, 3, -1, -2].filter((t) => !peval(vp, d.x0 + t).isZero()).slice(0, 2);
            const f0 = evalGiven(d, Rat.of(d.x0));
            return (
              ts.length === 2 &&
              ts.every((t) =>
                evalGiven(d, Rat.of(d.x0 + t))
                  .sub(f0)
                  .div(t)
                  .mul(peval(vp, d.x0 + t))
                  .div(peval(vp, d.x0))
                  .eq(m),
              )
            );
          }
          const [u] = fraction(d);
          return richardsonDerivative((x) => evalGiven(d, x), d.x0, u.length - 1).eq(m);
        },
      ],
      [
        'tangentIntercept',
        () => (d.kind === 'tangent' ? vals[1]!.a.eq(evalGiven(d, Rat.of(d.x0)).sub(m.mul(d.x0))) : true),
      ],
    ]);
  },
};
