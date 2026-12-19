// Algevia 3.5 Release O (D-77): C31 numerical methods — root finding and numerical integration carried out exactly.
// Purpose: learn what a numerical method actually computes. Every iterate is an exact rational, and the answer is
// the exact value the method produces (not the true root or the true integral); answer form "num".
// Levels: 1 bisection (three midpoints of a quadratic or a monotone cubic), 2 Newton's method (two iterations on a
// monic quadratic), 3 the secant method (two steps on a monic quadratic), 4 the composite trapezoidal rule
// (n = 2, 3 or 4 on a polynomial of degree ≤ 3), 5 the composite Simpson rule (n = 2 or 4, degree ≤ 4).
// Prerequisites: fractions, evaluating polynomials, derivatives of polynomials, the definite integral.
// Independent check (TypeScript): bisection by the one quarter of [a, b] that holds the sign change; Newton and
// secant by their closed forms for a quadratic and by the tangent / chord vanishing at the new iterate; quadrature
// panel by panel and by the exact error identities (trapezoid: I − T = −h³/12·Σ f″(midpoints) for degree ≤ 3;
// Simpson: I − S = −(b − a)h⁴f⁗/180 for degree ≤ 4) against the exact antiderivative. SymPy re-derives the answer
// again (scripts/verify/m32/c31.py chk), and every step is re-derived by scripts/verify/m32/c31.py expect.
import { Rat } from '../../../core/rational.ts';
import { QN } from '../../../core/qfield.ts';
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../common.ts';
import type { Form } from '../../../learning/forms.ts';
import { numForm } from '../algebra.ts';

export interface NumerData {
  kind: 'bisection' | 'newton' | 'secant' | 'trapezoid' | 'simpson';
  /** integer coefficients of f, highest degree first */
  f: number[];
  /** the interval [a, b] (bisection and quadrature) */
  a?: number;
  b?: number;
  /** starting values (Newton: x0; secant: x0 and x1) */
  x0?: number;
  x1?: number;
  /** number of subintervals (quadrature) */
  n?: number;
}
const SUB: Record<Difficulty, NumerData['kind']> = {
  1: 'bisection',
  2: 'newton',
  3: 'secant',
  4: 'trapezoid',
  5: 'simpson',
};
const INSTRUCTION: Record<NumerData['kind'], string> = {
  bisection: 'q.numer.bisection',
  newton: 'q.numer.newton',
  secant: 'q.numer.secant',
  trapezoid: 'q.numer.trapezoid',
  simpson: 'q.numer.simpson',
};

const rt = (r: Rat) => r.tex();
const par = (r: Rat) => (r.sign() < 0 ? `\\left(${r.tex()}\\right)` : r.tex());
const sumTex = (xs: Rat[]) =>
  xs.map((x, i) => (i === 0 ? rt(x) : x.sign() < 0 ? ` - ${rt(x.neg())}` : ` + ${rt(x)}`)).join('');
const cmp0 = (r: Rat) => (r.sign() > 0 ? '> 0' : '< 0');

/** a polynomial with integer coefficients (highest degree first) in TeX */
export function polyTex(c: number[]): string {
  const deg = c.length - 1;
  let out = '';
  c.forEach((a, i) => {
    if (a === 0) return;
    const e = deg - i;
    const mon = e === 0 ? '' : e === 1 ? 'x' : `x^{${e}}`;
    const abs = Math.abs(a);
    const coef = e > 0 && abs === 1 ? '' : `${abs}`;
    out += out === '' ? `${a < 0 ? '-' : ''}${coef}${mon}` : `${a < 0 ? ' - ' : ' + '}${coef}${mon}`;
  });
  return out || '0';
}
/** Horner's rule, exactly */
export const evalPoly = (c: number[], x: Rat): Rat => c.reduce((acc, a) => acc.mul(x).add(a), Rat.ZERO);
export const deriv = (c: number[]): number[] => c.slice(0, -1).map((a, i) => a * (c.length - 1 - i));
const fAt = (x: Rat) => `f\\left(${rt(x)}\\right)`;

interface Bisect {
  i: number;
  lo: Rat;
  hi: Rat;
  m: Rat;
  fm: Rat;
  nlo: Rat;
  nhi: Rat;
}
/** two bisection steps and the third midpoint; null when f vanishes at a midpoint */
function bisection(f: number[], a: number, b: number): { steps: Bisect[]; lo: Rat; hi: Rat; m3: Rat } | null {
  let lo = Rat.of(a);
  let hi = Rat.of(b);
  const steps: Bisect[] = [];
  for (let i = 1; i <= 2; i++) {
    const m = lo.add(hi).div(2);
    const fm = evalPoly(f, m);
    if (fm.isZero()) return null;
    const [nlo, nhi] = fm.sign() === evalPoly(f, lo).sign() ? [m, hi] : [lo, m];
    steps.push({ i, lo, hi, m, fm, nlo, nhi });
    [lo, hi] = [nlo, nhi];
  }
  return { steps, lo, hi, m3: lo.add(hi).div(2) };
}

/** Newton's iterates x0, x1, x2 (null when f′ vanishes at an iterate) */
function newtonIterates(f: number[], x0: number): Rat[] | null {
  const xs = [Rat.of(x0)];
  const fp = deriv(f);
  for (let i = 0; i < 2; i++) {
    const d = evalPoly(fp, xs[i]);
    if (d.isZero()) return null;
    xs.push(xs[i].sub(evalPoly(f, xs[i]).div(d)));
  }
  return xs;
}
/** secant iterates x0, x1, x2, x3 (null when two consecutive values of f agree) */
function secantIterates(f: number[], x0: number, x1: number): Rat[] | null {
  const xs = [Rat.of(x0), Rat.of(x1)];
  for (let i = 1; i < 3; i++) {
    const df = evalPoly(f, xs[i]).sub(evalPoly(f, xs[i - 1]));
    if (df.isZero()) return null;
    xs.push(
      xs[i].sub(
        evalPoly(f, xs[i])
          .mul(xs[i].sub(xs[i - 1]))
          .div(df),
      ),
    );
  }
  return xs;
}

const nodes = (d: NumerData) => {
  const h = Rat.of(d.b! - d.a!, d.n!);
  return { h, xs: Array.from({ length: d.n! + 1 }, (_, i) => h.mul(i).add(d.a!)) };
};
const total = (xs: Rat[]) => xs.reduce((s, x) => s.add(x), Rat.ZERO);

/** The answer by the method as the steps apply it. */
export function numerValue(d: NumerData): Rat | null {
  if (d.kind === 'bisection') return bisection(d.f, d.a!, d.b!)?.m3 ?? null;
  if (d.kind === 'newton') return newtonIterates(d.f, d.x0!)?.[2] ?? null;
  if (d.kind === 'secant') return secantIterates(d.f, d.x0!, d.x1!)?.[3] ?? null;
  const { h, xs } = nodes(d);
  const ys = xs.map((x) => evalPoly(d.f, x));
  const n = d.n!;
  if (d.kind === 'trapezoid') return h.div(2).mul(ys[0].add(total(ys.slice(1, n)).mul(2)).add(ys[n]));
  const odd = total(ys.filter((_, i) => i % 2 === 1));
  const even = total(ys.filter((_, i) => i % 2 === 0 && i > 0 && i < n));
  return h.div(3).mul(ys[0].add(odd.mul(4)).add(even.mul(2)).add(ys[n]));
}

/** exact ∫_a^b f */
function integral(f: number[], a: number, b: number): Rat {
  const deg = f.length - 1;
  const F = (x: Rat) => f.reduce((s, c, i) => s.add(Rat.of(c, deg - i + 1).mul(powR(x, deg - i + 1))), Rat.ZERO);
  return F(Rat.of(b)).sub(F(Rat.of(a)));
}
const powR = (x: Rat, e: number) => Array.from({ length: e }, () => x).reduce((p, y) => p.mul(y), Rat.ONE);

/** The same answer by other routes; true when the stored value v agrees with all of them. */
export function numerIndependent(d: NumerData, v: Rat): [string, () => boolean][] {
  const f = d.f;
  if (d.kind === 'bisection') {
    // f has exactly one root in [a, b]; after two halvings it lies in one quarter, whose midpoint is m3
    const w = Rat.of(d.b! - d.a!);
    const q = Array.from({ length: 5 }, (_, k) => w.mul(k).div(4).add(d.a!));
    const changes = [0, 1, 2, 3].filter((k) => evalPoly(f, q[k]).sign() * evalPoly(f, q[k + 1]).sign() < 0);
    return [
      ['signChangeAtEnds', () => evalPoly(f, q[0]).sign() * evalPoly(f, q[4]).sign() < 0],
      ['oneQuarterBrackets', () => changes.length === 1],
      [
        'midpointOfThatQuarter',
        () =>
          q[changes[0]]
            .add(q[changes[0] + 1])
            .div(2)
            .eq(v),
      ],
    ];
  }
  if (d.kind === 'newton' || d.kind === 'secant') {
    // closed forms for f = x² + px + q: Newton x' = (x² − q)/(2x + p); secant x'' = (x x' − q)/(x + x' + p)
    const [, p, q] = f;
    const xs = [Rat.of(d.x0!)];
    if (d.kind === 'newton') for (let i = 0; i < 2; i++) xs.push(xs[i].mul(xs[i]).sub(q).div(xs[i].mul(2).add(p)));
    else {
      xs.push(Rat.of(d.x1!));
      for (let i = 1; i < 3; i++)
        xs.push(
          xs[i - 1]
            .mul(xs[i])
            .sub(q)
            .div(xs[i - 1].add(xs[i]).add(p)),
        );
    }
    const last = xs.length - 1;
    const fp = deriv(f);
    return [
      ['quadratic', () => f.length === 3 && f[0] === 1],
      ['closedForm', () => xs[last].eq(v)],
      [
        // the tangent at x1 (Newton) or the chord through x1, x2 (secant) vanishes at the answer
        'lineVanishes',
        () =>
          d.kind === 'newton'
            ? evalPoly(f, xs[1])
                .add(evalPoly(fp, xs[1]).mul(v.sub(xs[1])))
                .isZero()
            : evalPoly(f, xs[1])
                .mul(xs[2].sub(v))
                .sub(evalPoly(f, xs[2]).mul(xs[1].sub(v)))
                .isZero(),
      ],
    ];
  }
  const { h, xs } = nodes(d);
  const ys = xs.map((x) => evalPoly(f, x));
  const n = d.n!;
  const I = integral(f, d.a!, d.b!);
  if (d.kind === 'trapezoid') {
    const f2 = deriv(deriv(f));
    const panels = total(ys.slice(1).map((y, i) => ys[i].add(y).mul(h).div(2)));
    const curv = total(xs.slice(1).map((x, i) => evalPoly(f2, xs[i].add(x).div(2))));
    return [
      ['panelByPanel', () => panels.eq(v)],
      ['errorIdentity', () => f.length <= 4 && I.sub(v).eq(h.mul(h).mul(h).mul(curv).div(-12))],
    ];
  }
  let panels = Rat.ZERO;
  for (let i = 0; i < n; i += 2)
    panels = panels.add(
      ys[i]
        .add(ys[i + 1].mul(4))
        .add(ys[i + 2])
        .mul(h)
        .div(3),
    );
  const c4 = f.length === 5 ? f[0] : 0;
  return [
    ['evenCount', () => n % 2 === 0],
    ['panelByPanel', () => panels.eq(v)],
    [
      'errorIdentity',
      () =>
        f.length <= 5 &&
        I.sub(v).eq(
          Rat.of(d.b! - d.a!)
            .mul(powR(h, 4))
            .mul(24 * c4)
            .div(-180),
        ),
    ],
  ];
}

export function numerQuestion(d: NumerData): string {
  const fx = `f(x) = ${polyTex(d.f)}`;
  if (d.kind === 'bisection') return `${fx},\\quad [a, b] = [${d.a}, ${d.b}]`;
  if (d.kind === 'newton') return `${fx},\\quad x_{0} = ${d.x0}`;
  if (d.kind === 'secant') return `${fx},\\quad x_{0} = ${d.x0},\\quad x_{1} = ${d.x1}`;
  return `\\int_{${d.a}}^{${d.b}} \\left(${polyTex(d.f)}\\right) dx,\\quad n = ${d.n}`;
}

function numerSteps(d: NumerData, v: Rat): Step[] {
  const f = d.f;
  if (d.kind === 'bisection') {
    const r = bisection(f, d.a!, d.b!)!;
    const fa = evalPoly(f, Rat.of(d.a!));
    const fb = evalPoly(f, Rat.of(d.b!));
    return [
      {
        k: 'numer.signChange',
        tex: `f(${d.a}) = ${rt(fa)} ${cmp0(fa)},\\quad f(${d.b}) = ${rt(fb)} ${cmp0(fb)}`,
      },
      ...r.steps.map((s): Step => ({
        k: 'numer.bisect',
        p: { i: s.i },
        tex:
          `m_{${s.i}} = \\frac{1}{2}\\left(${rt(s.lo)} + ${par(s.hi)}\\right) = ${rt(s.m)},\\quad ` +
          `f(m_{${s.i}}) = ${rt(s.fm)} ${cmp0(s.fm)}\\quad\\Rightarrow\\quad \\left[${rt(s.nlo)}, ${rt(s.nhi)}\\right]`,
      })),
      { k: 'result', tex: `m_{3} = \\frac{1}{2}\\left(${rt(r.lo)} + ${par(r.hi)}\\right) = ${rt(v)}` },
    ];
  }
  if (d.kind === 'newton') {
    const xs = newtonIterates(f, d.x0!)!;
    const fp = deriv(f);
    const steps: Step[] = [{ k: 'numer.derivative', tex: `f'(x) = ${polyTex(fp)}` }];
    for (let i = 0; i < 2; i++) {
      const F = evalPoly(f, xs[i]);
      const D = evalPoly(fp, xs[i]);
      steps.push({
        k: 'numer.newtonEval',
        tex: `f(x_{${i}}) = ${fAt(xs[i])} = ${rt(F)},\\quad f'(x_{${i}}) = ${rt(D)}`,
      });
      const tex =
        `x_{${i + 1}} = x_{${i}} - \\frac{f(x_{${i}})}{f'(x_{${i}})} = ` +
        `${rt(xs[i])} - ${par(F.div(D))} = ${rt(xs[i + 1])}`;
      steps.push(i === 0 ? { k: 'numer.newtonStep', p: { i: 1 }, tex } : { k: 'result', tex });
    }
    return steps;
  }
  if (d.kind === 'secant') {
    const xs = secantIterates(f, d.x0!, d.x1!)!;
    const F = xs.map((x) => evalPoly(f, x));
    const steps: Step[] = [
      {
        k: 'numer.secantEval',
        tex: `f(x_{0}) = ${fAt(xs[0])} = ${rt(F[0])},\\quad f(x_{1}) = ${fAt(xs[1])} = ${rt(F[1])}`,
      },
    ];
    for (let i = 1; i < 3; i++) {
      if (i === 2) steps.push({ k: 'numer.secantEval', tex: `f(x_{2}) = ${fAt(xs[2])} = ${rt(F[2])}` });
      const ratio = xs[i].sub(xs[i - 1]).div(F[i].sub(F[i - 1]));
      const tex =
        `x_{${i + 1}} = x_{${i}} - f(x_{${i}})\\,\\frac{x_{${i}} - x_{${i - 1}}}{f(x_{${i}}) - f(x_{${i - 1}})} = ` +
        `${rt(xs[i])} - ${par(F[i])}\\cdot ${par(ratio)} = ${rt(xs[i + 1])}`;
      steps.push(i === 1 ? { k: 'numer.secantStep', p: { i: 2 }, tex } : { k: 'result', tex });
    }
    return steps;
  }
  const n = d.n!;
  const { h, xs } = nodes(d);
  const ys = xs.map((x) => evalPoly(f, x));
  const steps: Step[] = [
    {
      k: 'numer.width',
      p: { n },
      tex: `h = \\frac{b - a}{n} = \\frac{${d.b} - ${par(Rat.of(d.a!))}}{${n}} = ${rt(h)}`,
    },
    ...xs.map((x, i): Step => ({ k: 'numer.value', p: { i }, tex: `f(x_{${i}}) = ${fAt(x)} = ${rt(ys[i])}` })),
  ];
  if (d.kind === 'trapezoid') {
    const inner = ys.slice(1, n);
    const S = total(inner);
    if (n >= 3)
      steps.push({
        k: 'numer.interiorSum',
        tex: `${inner.map((_, i) => `f(x_{${i + 1}})`).join(' + ')} = ${sumTex(inner)} = ${rt(S)}`,
      });
    steps.push({
      k: 'result',
      tex:
        `T_{${n}} = \\frac{h}{2}\\left[f(x_{0}) + 2\\sum_{i=1}^{${n - 1}} f(x_{i}) + f(x_{${n}})\\right] = ` +
        `${rt(h.div(2))}\\cdot\\left[${rt(ys[0])} + 2\\cdot ${par(S)} + ${par(ys[n])}\\right] = ${rt(v)}`,
    });
    return steps;
  }
  if (n === 2) {
    steps.push({
      k: 'result',
      tex:
        `S_{2} = \\frac{h}{3}\\left[f(x_{0}) + 4f(x_{1}) + f(x_{2})\\right] = ` +
        `${rt(h.div(3))}\\cdot\\left[${rt(ys[0])} + 4\\cdot ${par(ys[1])} + ${par(ys[2])}\\right] = ${rt(v)}`,
    });
    return steps;
  }
  const odd = [ys[1], ys[3]];
  const S1 = total(odd);
  steps.push({ k: 'numer.oddSum', tex: `f(x_{1}) + f(x_{3}) = ${sumTex(odd)} = ${rt(S1)}` });
  steps.push({
    k: 'result',
    tex:
      `S_{4} = \\frac{h}{3}\\left[f(x_{0}) + 4\\left(f(x_{1}) + f(x_{3})\\right) + 2f(x_{2}) + f(x_{4})\\right] = ` +
      `${rt(h.div(3))}\\cdot\\left[${rt(ys[0])} + 4\\cdot ${par(S1)} + 2\\cdot ${par(ys[2])} + ${par(ys[4])}\\right] = ${rt(v)}`,
  });
  return steps;
}

const isSquare = (k: number) => k >= 0 && Math.round(Math.sqrt(k)) ** 2 === k;
/** integer intervals [t, t + 1] on which the monic quadratic changes sign */
function brackets(f: number[]): number[] {
  const out: number[] = [];
  for (let t = -8; t < 8; t++) if (evalPoly(f, Rat.of(t)).sign() * evalPoly(f, Rat.of(t + 1)).sign() < 0) out.push(t);
  return out;
}
const readable = (r: Rat) => r.d <= 600n && (r.n < 0n ? -r.n : r.n) <= 6000n;
/** (b − a, n) with a step width h whose denominator is at most 2 */
const WIDTHS: [number, number][] = [];
for (let w = 1; w <= 4; w++) for (let n = 2; n <= 4; n++) if ((2 * w) % n === 0) WIDTHS.push([w, n]);

function numerDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const kind = SUB[L];
  let d: NumerData;
  if (L === 1) {
    const cubic = rng.bool();
    const p = rng.int(-8, 8);
    const q = rng.int(-20, 20);
    const f = cubic ? [1, 0, p, q] : [1, p, q];
    const w = rng.int(1, 2);
    // a monotone cubic (f′ = 3x² + p > 0 inside) has exactly one root on [a, b]; so does a quadratic with a sign change
    const starts = Array.from({ length: 12 }, (_, i) => i - 6).filter(
      (a) =>
        evalPoly(f, Rat.of(a)).sign() * evalPoly(f, Rat.of(a + w)).sign() < 0 &&
        (!cubic || p >= 0 || ((a > 0 || a + w < 0) && 3 * Math.min(a * a, (a + w) * (a + w)) + p > 0)),
    );
    if (starts.length === 0) return null;
    const a = rng.pick(starts);
    const b = a + w;
    d = { kind, f, a, b };
  } else if (L === 2 || L === 3) {
    const p = rng.int(-8, 8);
    // p² − 4q > 0 and not a square: two irrational roots, which the method only approximates
    const q = rng.int(-20, Math.min(12, Math.floor((p * p - 1) / 4)));
    if (isSquare(p * p - 4 * q)) return null;
    const f = [1, p, q];
    const bs = brackets(f);
    if (bs.length === 0) return null;
    const t = rng.pick(bs);
    if (L === 2) d = { kind, f, x0: t + rng.int(0, 1) };
    else d = rng.bool() ? { kind, f, x0: t, x1: t + 1 } : { kind, f, x0: t + 1, x1: t };
  } else {
    const deg = L === 4 ? rng.int(2, 3) : rng.int(2, 4);
    const lead = deg === 4 ? rng.nonzero(-2, 2) : rng.nonzero(-3, 3);
    const f = [lead, ...Array.from({ length: deg }, () => rng.int(-4, 4))];
    const choices = L === 4 ? WIDTHS : WIDTHS.filter(([, n]) => n !== 3);
    const [w, n] = rng.pick(choices);
    // nodes inside [−3, 3] keep the values of f small
    const a = rng.int(-3, 3 - w);
    d = { kind, f, a, b: a + w, n };
  }
  const v = numerValue(d);
  if (v === null || !readable(v)) return null;
  const latex = numerQuestion(d);
  return {
    subcategory: kind,
    difficulty: L,
    question: { latex, plainText: latex, instructionKey: INSTRUCTION[kind] },
    data: d,
    answer: { latex: v.tex(), plainText: v.toString(), value: { form: numForm(QN.rat(v)) } },
    solutionSteps: numerSteps(d, v),
    canonical: JSON.stringify(d),
  };
}

export const numerEngine: CategoryEngine = {
  id: 'C31',
  version: '1.0.0',
  subcategories: Object.values(SUB),
  generate: (rng, opts) => numerDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as NumerData;
    const form = (ex.answer.value as { form: Form }).form;
    const v = form.t === 'num' ? QN.fromJSON(form) : null;
    return runChecks('closed-forms-and-error-identities@1', [
      ['rationalNumber', () => v !== null && v.isRational()],
      ...numerIndependent(d, v?.a ?? Rat.ZERO),
    ]);
  },
};
