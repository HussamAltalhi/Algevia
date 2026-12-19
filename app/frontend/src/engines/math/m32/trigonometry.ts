// Algevia 3.5 Release O (D-77): C29 trigonometry — ratios in a right triangle, exact values at special angles in
// degrees and radians, expressions of special values, basic trigonometric equations and double-angle formulas.
// Answers are exact: a + b√d with one squarefree d (answer form "num") or, for equations, the set of all solutions
// 0° ≤ x < 360° in degrees (answer form "set").
// Purpose: exact trigonometry without a calculator. Prerequisites: Pythagoras' theorem, surds, angle measure.
// Levels: 1 sin/cos/tan of an angle of a right triangle from two sides (rationalised), 2 the six functions at special
// angles in degrees or radians after reduction to [0°, 360°), 3 short expressions of special values in Q(√2) or Q(√3),
// 4 equations m·f(kx + φ) = m·c with f ∈ {sin, cos, tan} and a special value c, 5 sin 2θ, cos 2θ or tan 2θ from
// sin θ or cos θ given by a Pythagorean triple and the quadrant.
// Independent check (TypeScript): special values are recomputed by the half-angle formulas from the rational cos 2α
// (not the unit-circle table the steps use) and cross-checked in floating point; equations are solved again by a
// brute-force scan of every whole degree and a count of solutions per period; double angles by squaring cos θ + i sin θ.
// scripts/verify/m32/c29.py re-derives every step; SymPy (exact sin/cos/tan, atan2, solveset) checks the answer again.
import { Rat } from '../../../core/rational.ts';
import { QN } from '../../../core/qfield.ts';
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../common.ts';
import type { Form } from '../../../learning/forms.ts';
import { numForm } from '../algebra.ts';

export type TrigFn = 'sin' | 'cos' | 'tan' | 'csc' | 'sec' | 'cot';
export interface TrigTerm {
  /** integer coefficient */
  c: number;
  fn: TrigFn;
  deg: number;
  /** a second factor (a product of two values) */
  fn2?: TrigFn;
  deg2?: number;
  /** 2 for a square f²(θ) */
  pow?: number;
}
export interface TrigData {
  kind: 'rightTriangle' | 'specialDeg' | 'specialRad' | 'expression' | 'equation' | 'doubleAngle';
  /** rightTriangle: two of the sides a, b (legs opposite A, B) and c (hypotenuse) */
  a?: number;
  b?: number;
  c?: number;
  fn?: TrigFn;
  /** specialDeg / specialRad: the angle in degrees (shown in radians for specialRad) */
  deg?: number;
  terms?: TrigTerm[];
  /** equation m·fn(k x + phi°) = m·fn(arc°) */
  arc?: number;
  m?: number;
  k?: number;
  phi?: number;
  /** doubleAngle: given(θ) = p/r, θ in the quadrant, find ask(2θ) */
  given?: 'sin' | 'cos';
  p?: number;
  r?: number;
  quadrant?: number;
  ask?: 'sin' | 'cos' | 'tan';
}
const SUB: Record<Difficulty, TrigData['kind'][]> = {
  1: ['rightTriangle'],
  2: ['specialDeg', 'specialRad'],
  3: ['expression'],
  4: ['equation'],
  5: ['doubleAngle'],
};
const INSTRUCTION: Record<TrigData['kind'], string> = {
  rightTriangle: 'q.trig.rightTriangle',
  specialDeg: 'q.trig.specialDeg',
  specialRad: 'q.trig.specialRad',
  expression: 'q.trig.expression',
  equation: 'q.trig.equation',
  doubleAngle: 'q.trig.doubleAngle',
};

// ---------- exact values ----------
const H = Rat.of(1, 2);
/** (cos, sin) of the reference angles of the unit circle */
const REF: Record<number, [QN, QN]> = {
  0: [QN.rat(1), QN.rat(0)],
  30: [QN.of(0, H, 3), QN.rat(H)],
  45: [QN.of(0, H, 2), QN.of(0, H, 2)],
  60: [QN.rat(H), QN.of(0, H, 3)],
  90: [QN.rat(0), QN.rat(1)],
};
const mod = (x: number, n: number) => ((x % n) + n) % n;
/** (cos, sin) of an angle that is a multiple of 30° or 45°, by quadrant and reference angle */
export function unitPoint(deg: number): [QN, QN] {
  const t = mod(deg, 360);
  if (t <= 90) return REF[t];
  if (t <= 180) return [REF[180 - t][0].neg(), REF[180 - t][1]];
  if (t < 270) return [REF[t - 180][0].neg(), REF[t - 180][1].neg()];
  return [REF[360 - t][0], REF[360 - t][1].neg()];
}
/** a function value from the point (x, y); null where it is undefined */
function fromPoint(fn: TrigFn, [x, y]: [QN, QN]): QN | null {
  const one = QN.rat(1);
  switch (fn) {
    case 'sin':
      return y;
    case 'cos':
      return x;
    case 'tan':
      return y.div(x);
    case 'csc':
      return one.div(y);
    case 'sec':
      return one.div(x);
    case 'cot':
      return x.div(y);
  }
}
export const trigValue = (fn: TrigFn, deg: number) => fromPoint(fn, unitPoint(deg));

/** Independent route: |sin α| = √((1 − cos 2α)/2), |cos α| = √((1 + cos 2α)/2), signs by the quadrant; cos 2α is one
 *  of the rational values at multiples of 60° and 90°. */
const COS2: Record<number, Rat> = {
  0: Rat.ONE,
  60: H,
  90: Rat.ZERO,
  120: H.neg(),
  180: Rat.of(-1),
  240: H.neg(),
  270: Rat.ZERO,
  300: H,
};
export function halfAngleValue(fn: TrigFn, deg: number): QN | null {
  const t = mod(deg, 360);
  const c2 = COS2[mod(2 * t, 360)];
  if (c2 === undefined) return null;
  const s = QN.sqrt(Rat.ONE.sub(c2).div(2));
  const c = QN.sqrt(Rat.ONE.add(c2).div(2));
  return fromPoint(fn, [t > 90 && t < 270 ? c.neg() : c, t > 180 ? s.neg() : s]);
}
const MATH: Record<TrigFn, (x: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  csc: (x) => 1 / Math.sin(x),
  sec: (x) => 1 / Math.cos(x),
  cot: (x) => Math.cos(x) / Math.sin(x),
};
const floatValue = (fn: TrigFn, deg: number) => MATH[fn]((deg * Math.PI) / 180);
const near = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
const real = (v: QN) => v.toComplex()[0];

// ---------- TeX ----------
const degTex = (deg: number) => `${deg}^{\\circ}`;
function radTex(deg: number): string {
  const r = Rat.of(deg, 180);
  if (r.isZero()) return '0';
  const sign = r.sign() < 0 ? '-' : '';
  const n = r.n < 0n ? -r.n : r.n;
  const core = n === 1n ? '\\pi' : `${n}\\pi`;
  return r.d === 1n ? `${sign}${core}` : `${sign}\\frac{${core}}{${r.d}}`;
}
const angTex = (deg: number, rad: boolean) => (rad ? radTex(deg) : degTex(deg));
/** fn applied to an angle, with brackets around a negative angle */
const apply = (fn: TrigFn, deg: number, rad: boolean) =>
  deg < 0 ? `\\${fn}\\left(${angTex(deg, rad)}\\right)` : `\\${fn} ${angTex(deg, rad)}`;
const qpar = (v: QN) => (v.tex().startsWith('-') ? `\\left(${v.tex()}\\right)` : v.tex());
const par = (r: Rat) => (r.sign() < 0 ? `\\left(${r.tex()}\\right)` : r.tex());
const pb = (r: Rat) => (r.isInt() && r.sign() >= 0 ? r.tex() : `\\left(${r.tex()}\\right)`);
/** sign of a value with at most one nonzero part (a rational or a multiple of √d) */
const msign = (v: QN) => (v.a.sign() !== 0 ? v.a.sign() : v.b.sign());

// ---------- level 1: right triangle ----------
const NEEDS: Record<'sin' | 'cos' | 'tan', ['a' | 'b', 'b' | 'c']> = {
  sin: ['a', 'c'],
  cos: ['b', 'c'],
  tan: ['a', 'b'],
};
type Side = 'a' | 'b' | 'c';
function triangle(d: TrigData) {
  const sq: Record<Side, number> = {
    a: d.a !== undefined ? d.a * d.a : d.c! * d.c! - d.b! * d.b!,
    b: d.b !== undefined ? d.b * d.b : d.c! * d.c! - d.a! * d.a!,
    c: d.c !== undefined ? d.c * d.c : d.a! * d.a! + d.b! * d.b!,
  };
  const missing = (['a', 'b', 'c'] as Side[]).find((s) => d[s] === undefined)!;
  const side = (s: Side) => (s === missing ? QN.sqrt(Rat.of(sq[s])) : QN.rat(d[s]!));
  return { sq, missing, side };
}
function triangleValue(d: TrigData): QN {
  const { side } = triangle(d);
  const [u, w] = NEEDS[d.fn as 'sin' | 'cos' | 'tan'];
  return side(u).div(side(w))!;
}
function triangleSteps(d: TrigData, v: QN): Step[] {
  const { sq, missing, side } = triangle(d);
  const fn = d.fn as 'sin' | 'cos' | 'tan';
  const [u, w] = NEEDS[fn];
  const steps: Step[] = [];
  if (u === missing || w === missing) {
    const N = sq[missing];
    const root = side(missing).tex();
    const tail = root === `\\sqrt{${N}}` ? '' : ` = ${root}`;
    const rule =
      missing === 'c'
        ? `c = \\sqrt{a^{2} + b^{2}} = \\sqrt{${d.a}^{2} + ${d.b}^{2}}`
        : missing === 'a'
          ? `a = \\sqrt{c^{2} - b^{2}} = \\sqrt{${d.c}^{2} - ${d.b}^{2}}`
          : `b = \\sqrt{c^{2} - a^{2}} = \\sqrt{${d.c}^{2} - ${d.a}^{2}}`;
    steps.push({ k: 'trig.pythagoras', tex: `${rule} = \\sqrt{${N}}${tail}` });
  }
  const frac = `\\frac{${side(u).tex()}}{${side(w).tex()}}`;
  steps.push({ k: 'trig.ratio', tex: `\\${fn} A = \\frac{${u}}{${w}} = ${frac}` });
  const den = side(w);
  if (!den.isRational())
    steps.push({
      k: 'trig.rationalise',
      tex: `${frac} \\cdot \\frac{\\sqrt{${den.d}}}{\\sqrt{${den.d}}} = ${v.tex()}`,
    });
  steps.push({ k: 'result', tex: `\\${fn} A = ${v.tex()}` });
  return steps;
}
const triangleQuestion = (d: TrigData) =>
  `${(['a', 'b', 'c'] as Side[])
    .filter((s) => d[s] !== undefined)
    .map((s) => `${s} = ${d[s]}`)
    .join(',\\; ')};\\quad \\${d.fn} A`;

// ---------- level 2: special angles ----------
function specialSteps(d: TrigData, v: QN): Step[] {
  const rad = d.kind === 'specialRad';
  const fn = d.fn!;
  const deg = d.deg!;
  const A = (x: number) => angTex(x, rad);
  const red = mod(deg, 360);
  const turns = (deg - red) / 360;
  const steps: Step[] = [];
  if (turns !== 0) {
    const n = Math.abs(turns);
    const shift = rad ? `${2 * n}\\pi` : `${n === 1 ? '' : `${n} \\cdot `}360^{\\circ}`;
    steps.push({
      k: 'trig.reduce',
      tex: `${A(deg)} = ${A(red)} ${turns < 0 ? '-' : '+'} ${shift} \\;\\Rightarrow\\; ${apply(fn, deg, rad)} = ${apply(fn, red, rad)}`,
    });
  }
  if (red > 90 && red % 90 !== 0) {
    const q = Math.floor(red / 90) + 1;
    const tex =
      q === 2
        ? `${A(red)} = ${A(180)} - ${A(180 - red)}`
        : q === 3
          ? `${A(red)} = ${A(180)} + ${A(red - 180)}`
          : `${A(red)} = ${A(360)} - ${A(360 - red)}`;
    steps.push({ k: 'trig.reference', p: { q }, tex });
  }
  const [x, y] = unitPoint(red);
  steps.push({
    k: 'trig.unitPoint',
    tex: `\\left(\\cos ${A(red)},\\; \\sin ${A(red)}\\right) = \\left(${x.tex()},\\; ${y.tex()}\\right)`,
  });
  const F = apply(fn, red, rad);
  const def: Partial<Record<TrigFn, string>> = {
    tan: `${F} = \\frac{\\sin ${A(red)}}{\\cos ${A(red)}} = ${y.tex()} \\div ${qpar(x)}`,
    cot: `${F} = \\frac{\\cos ${A(red)}}{\\sin ${A(red)}} = ${x.tex()} \\div ${qpar(y)}`,
    csc: `${F} = \\frac{1}{\\sin ${A(red)}} = 1 \\div ${qpar(y)}`,
    sec: `${F} = \\frac{1}{\\cos ${A(red)}} = 1 \\div ${qpar(x)}`,
  };
  if (def[fn]) steps.push({ k: 'trig.definition', tex: def[fn] });
  steps.push({ k: 'result', tex: `${apply(fn, deg, rad)} = ${v.tex()}` });
  return steps;
}

// ---------- level 3: expressions ----------
const termBody = (t: TrigTerm) =>
  t.fn2
    ? `\\${t.fn} ${degTex(t.deg)} \\${t.fn2} ${degTex(t.deg2!)}`
    : t.pow === 2
      ? `\\${t.fn}^{2} ${degTex(t.deg)}`
      : `\\${t.fn} ${degTex(t.deg)}`;
const termSubst = (t: TrigTerm) => {
  const v1 = `\\left(${trigValue(t.fn, t.deg)!.tex()}\\right)`;
  return t.fn2 ? `${v1}\\left(${trigValue(t.fn2, t.deg2!)!.tex()}\\right)` : t.pow === 2 ? `${v1}^{2}` : v1;
};
/** coefficient-prefixed terms joined with signs: 2f − g + 3h */
const joinTerms = (terms: TrigTerm[], body: (t: TrigTerm) => string) =>
  terms
    .map((t, i) => {
      const a = Math.abs(t.c);
      const c = a === 1 ? '' : `${a}`;
      if (i === 0) return `${t.c < 0 ? '-' : ''}${c}${body(t)}`;
      return ` ${t.c < 0 ? '-' : '+'} ${c}${body(t)}`;
    })
    .join('');
const termValue = (t: TrigTerm): QN => {
  const v1 = trigValue(t.fn, t.deg)!;
  const f = t.fn2 ? v1.mul(trigValue(t.fn2, t.deg2!)!)! : t.pow === 2 ? v1.mul(v1)! : v1;
  return f.mul(QN.rat(t.c))!;
};
function exprValue(terms: TrigTerm[]): QN | null {
  let s: QN | null = QN.rat(0);
  for (const t of terms) s = s && s.add(termValue(t));
  return s;
}
function exprSteps(d: TrigData, v: QN): Step[] {
  const terms = d.terms!;
  const pairs: [TrigFn, number][] = [];
  for (const t of terms)
    for (const pr of [[t.fn, t.deg], ...(t.fn2 ? [[t.fn2, t.deg2!]] : [])] as [TrigFn, number][])
      if (!pairs.some(([f, g]) => f === pr[0] && g === pr[1])) pairs.push(pr);
  const tvs = terms.map(termValue);
  return [
    {
      k: 'trig.values',
      tex: pairs.map(([f, g]) => `\\${f} ${degTex(g)} = ${trigValue(f, g)!.tex()}`).join(',\\quad '),
    },
    { k: 'trig.substitute', tex: joinTerms(terms, termSubst) },
    {
      k: 'trig.termValues',
      tex: tvs.map((x, i) => (i === 0 ? x.tex() : msign(x) < 0 ? ` - ${x.neg().tex()}` : ` + ${x.tex()}`)).join(''),
    },
    { k: 'result', tex: `${joinTerms(terms, termBody)} = ${v.tex()}` },
  ];
}

// ---------- level 4: equations ----------
function argTex(k: number, phi: number): string {
  const kx = k === 1 ? 'x' : `${k}x`;
  return phi === 0 ? kx : `${kx} ${phi < 0 ? '-' : '+'} ${degTex(Math.abs(phi))}`;
}
const applyArg = (fn: TrigFn, k: number, phi: number) =>
  phi === 0 ? `\\${fn} ${argTex(k, phi)}` : `\\${fn}\\left(${argTex(k, phi)}\\right)`;
/** the solutions of fn(u) = fn(arc) in one period, increasing */
function baseAngles(fn: TrigFn, arc: number): number[] {
  const out =
    fn === 'tan'
      ? [mod(arc, 180)]
      : fn === 'sin'
        ? [mod(arc, 360), mod(180 - arc, 360)]
        : [mod(arc, 360), mod(-arc, 360)];
  return [...new Set(out)].sort((a, b) => a - b);
}
function equationSolutions(d: TrigData): { us: number[]; xs: number[] } {
  const { fn, arc, k, phi } = d as Required<TrigData>;
  const P = fn === 'tan' ? 180 : 360;
  const us: number[] = [];
  for (const a of baseAngles(fn, arc))
    for (let u = a + P * Math.ceil((phi - a) / P); u < 360 * k + phi; u += P) us.push(u);
  us.sort((a, b) => a - b);
  return { us, xs: us.map((u) => (u - phi) / k) };
}
const degSet = (xs: number[]) => `\\left\\{${xs.map(degTex).join(',\\; ')}\\right\\}`;
function equationQuestion(d: TrigData): string {
  const { fn, arc, m, k, phi } = d as Required<TrigData>;
  return `${m > 1 ? m : ''}${applyArg(fn, k, phi)} = ${trigValue(fn, arc)!.mul(QN.rat(m))!.tex()}`;
}
function equationSteps(d: TrigData): Step[] {
  const { fn, arc, m, k, phi } = d as Required<TrigData>;
  const c = trigValue(fn, arc)!;
  const arg = argTex(k, phi);
  const P = fn === 'tan' ? 180 : 360;
  const { us, xs } = equationSolutions(d);
  const steps: Step[] = [];
  if (m > 1) steps.push({ k: 'trig.isolate', tex: `${applyArg(fn, k, phi)} = ${c.tex()}` });
  steps.push({
    k: 'trig.generalSolution',
    tex: `${baseAngles(fn, arc)
      .map((a) => `${arg} = ${degTex(a)} + ${degTex(P)}n`)
      .join(',\\quad ')},\\quad n \\in \\mathbb{Z}`,
  });
  if (arg !== 'x') {
    steps.push({
      k: 'trig.interval',
      tex: `0^{\\circ} \\le x < 360^{\\circ} \\;\\Rightarrow\\; ${degTex(phi)} \\le ${arg} < ${degTex(360 * k + phi)}`,
    });
    steps.push({ k: 'trig.argValues', tex: `${arg} \\in ${degSet(us)}` });
  }
  steps.push({ k: 'result', tex: `x \\in ${degSet(xs)}` });
  return steps;
}

// ---------- level 5: double angles ----------
const QUAD: Record<number, [number, number]> = { 1: [0, 90], 2: [90, 180], 3: [180, 270], 4: [270, 360] };
function doubleParts(d: TrigData) {
  const { given, p, r, quadrant } = d as Required<TrigData>;
  const g = Rat.of(p, r);
  const other2 = Rat.ONE.sub(g.mul(g));
  const otherAbs = QN.sqrt(other2).a; // a rational: (p, q, r) is a Pythagorean triple
  const negOther = given === 'sin' ? quadrant === 2 || quadrant === 3 : quadrant === 3 || quadrant === 4;
  const other = negOther ? otherAbs.neg() : otherAbs;
  const [s, c] = given === 'sin' ? [g, other] : [other, g];
  return { g, other2, other, negOther, s, c };
}
function doubleValue(d: TrigData): Rat {
  const { s, c } = doubleParts(d);
  if (d.ask === 'sin') return s.mul(c).mul(2);
  if (d.ask === 'cos') return c.mul(c).sub(s.mul(s));
  const t = s.div(c);
  return t.mul(2).div(Rat.ONE.sub(t.mul(t)));
}
const doubleQuestion = (d: TrigData) => {
  const [lo, hi] = QUAD[d.quadrant!];
  return `\\${d.given}\\theta = ${Rat.of(d.p!, d.r!).tex()},\\quad ${degTex(lo)} < \\theta < ${degTex(hi)};\\quad \\${d.ask} 2\\theta`;
};
function doubleSteps(d: TrigData, v: Rat): Step[] {
  const { g, other2, other, negOther, s, c } = doubleParts(d);
  const o = d.given === 'sin' ? 'cos' : 'sin';
  const steps: Step[] = [
    {
      k: 'trig.pythagoreanIdentity',
      tex: `\\${o}^{2}\\theta = 1 - \\${d.given}^{2}\\theta = 1 - ${pb(g)}^{2} = ${other2.tex()}`,
    },
    {
      k: 'trig.quadrantSign',
      p: { q: d.quadrant! },
      tex: `\\${o}\\theta = ${negOther ? '-' : ''}\\sqrt{${other2.tex()}} = ${other.tex()}`,
    },
  ];
  if (d.ask === 'sin')
    steps.push({
      k: 'trig.sinDouble',
      tex: `\\sin 2\\theta = 2\\sin\\theta\\cos\\theta = 2 \\cdot ${par(s)} \\cdot ${par(c)}`,
    });
  else if (d.ask === 'cos')
    steps.push({
      k: 'trig.cosDouble',
      tex: `\\cos 2\\theta = \\cos^{2}\\theta - \\sin^{2}\\theta = ${c.mul(c).tex()} - ${s.mul(s).tex()}`,
    });
  else {
    const t = s.div(c);
    steps.push(
      {
        k: 'trig.tanValue',
        tex: `\\tan\\theta = \\frac{\\sin\\theta}{\\cos\\theta} = ${par(s)} \\div ${par(c)} = ${t.tex()}`,
      },
      {
        k: 'trig.tanDouble',
        tex: `\\tan 2\\theta = \\frac{2\\tan\\theta}{1 - \\tan^{2}\\theta} = \\frac{${t.mul(2).tex()}}{${Rat.ONE.sub(t.mul(t)).tex()}}`,
      },
    );
  }
  steps.push({ k: 'result', tex: `\\${d.ask} 2\\theta = ${v.tex()}` });
  return steps;
}

// ---------- independent verification ----------
function trigChecks(d: TrigData, form: Form): [string, () => boolean][] {
  const one = () => {
    if (form.t !== 'num') throw new Error('a number');
    const v = QN.fromJSON(form);
    if (!v.isReal()) throw new Error('a real number');
    return v;
  };
  switch (d.kind) {
    case 'rightTriangle': {
      const { sq } = triangle(d);
      const [u, w] = NEEDS[d.fn as 'sin' | 'cos' | 'tan'];
      return [
        ['positive', () => real(one()) > 0],
        // the square of the ratio from the squared sides alone (no square roots)
        [
          'squaredRatio',
          () =>
            one()
              .mul(one())!
              .eq(QN.rat(Rat.of(sq[u], sq[w]))),
        ],
        [
          'float',
          () => {
            const A = Math.atan2(Math.sqrt(sq.a), Math.sqrt(sq.b));
            return near(real(one()), MATH[d.fn!](A));
          },
        ],
      ];
    }
    case 'specialDeg':
    case 'specialRad':
      return [
        ['halfAngle', () => halfAngleValue(d.fn!, d.deg!)!.eq(one())],
        ['float', () => near(real(one()), floatValue(d.fn!, d.deg!))],
      ];
    case 'expression':
      return [
        [
          'halfAngle',
          () => {
            let s = QN.rat(0);
            for (const t of d.terms!) {
              const v1 = halfAngleValue(t.fn, t.deg)!;
              const f = t.fn2 ? v1.mul(halfAngleValue(t.fn2, t.deg2!)!)! : t.pow === 2 ? v1.mul(v1)! : v1;
              s = s.add(f.mul(QN.rat(t.c))!)!;
            }
            return s.eq(one());
          },
        ],
        [
          'float',
          () => {
            const s = d.terms!.reduce((acc, t) => {
              const v1 = floatValue(t.fn, t.deg);
              return acc + t.c * (t.fn2 ? v1 * floatValue(t.fn2, t.deg2!) : t.pow === 2 ? v1 * v1 : v1);
            }, 0);
            return near(real(one()), s);
          },
        ],
      ];
    case 'equation': {
      const { fn, arc, k, phi } = d as Required<TrigData>;
      const xs = () => {
        if (form.t !== 'set') throw new Error('a set');
        return form.items.map((f) => {
          const q = QN.fromJSON(f as { d: number; c: string[] });
          if (!q.isRational() || !q.a.isInt()) throw new Error('whole degrees');
          return q.a.toInt();
        });
      };
      const c = halfAngleValue(fn, arc)!;
      return [
        ['increasing', () => xs().every((x, i, a) => x >= 0 && x < 360 && (i === 0 || a[i - 1] < x))],
        // every answer satisfies the equation exactly (values by the half-angle route)
        ['substitute', () => xs().every((x) => halfAngleValue(fn, k * x + phi)?.eq(c) === true)],
        [
          'scanDegrees',
          () => {
            const cf = real(c);
            const found: number[] = [];
            for (let x = 0; x < 360; x++) {
              const u = ((k * x + phi) * Math.PI) / 180;
              if (fn === 'tan' && Math.abs(Math.cos(u)) < 1e-12) continue;
              if (Math.abs(MATH[fn](u) - cf) < 1e-9) found.push(x);
            }
            return found.join(',') === xs().join(',');
          },
        ],
        [
          'countPerPeriod',
          () => {
            // sin/cos take a value twice per 360° (once at ±1), tan once per 180°; x covers k periods of 360°
            const per = fn === 'tan' || Math.abs(real(c)) !== 1 ? 2 : 1;
            return xs().length === per * k;
          },
        ],
      ];
    }
    case 'doubleAngle': {
      const { s, c } = doubleParts(d);
      return [
        ['unitCircle', () => s.mul(s).add(c.mul(c)).eq(1)],
        [
          'deMoivre',
          () => {
            // (cos θ + i sin θ)² = cos 2θ + i sin 2θ
            const z = QN.of(c, 0, 1, s);
            const z2 = z.mul(z)!;
            const want = d.ask === 'sin' ? z2.c : d.ask === 'cos' ? z2.a : z2.c.div(z2.a);
            return one().eq(QN.rat(want));
          },
        ],
        [
          'float',
          () => {
            const th = Math.atan2(s.toNumber(), c.toNumber());
            const [lo, hi] = QUAD[d.quadrant!];
            const deg = mod((th * 180) / Math.PI, 360);
            return deg > lo && deg < hi && near(real(one()), MATH[d.ask!](2 * th));
          },
        ],
      ];
    }
  }
}

// ---------- generation ----------
const FNS: TrigFn[] = ['sin', 'cos', 'tan', 'csc', 'sec', 'cot'];
const SPECIAL: number[] = [];
for (let deg = -1440; deg < 1800; deg += 15) if (deg % 30 === 0 || deg % 45 === 0) SPECIAL.push(deg);
const ARCS: Record<'sin' | 'cos' | 'tan', number[]> = {
  sin: [-90, -60, -45, -30, 0, 30, 45, 60, 90],
  cos: [0, 30, 45, 60, 90, 120, 135, 150, 180],
  tan: [-60, -45, -30, 0, 30, 45, 60],
};
/** primitive Pythagorean triples (x, y, z), z ≤ 100 (denominators of sin 2θ at most 100²), by Euclid's formula */
const TRIPLES: [number, number, number][] = [];
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
for (let u = 2; u <= 14; u++)
  for (let w = 1; w < u; w++)
    if ((u - w) % 2 === 1 && gcd(u, w) === 1 && u * u + w * w <= 100)
      TRIPLES.push([u * u - w * w, 2 * u * w, u * u + w * w]);

function trigData(rng: Rng, L: Difficulty): TrigData | null {
  const kind = rng.pick(SUB[L]);
  if (L === 1) {
    const fn = rng.pick(['sin', 'cos', 'tan'] as const);
    if (rng.bool(0.4)) return { kind, a: rng.int(1, 20), b: rng.int(1, 20), fn };
    const c = rng.int(2, 25);
    const leg = rng.int(1, c - 1);
    return rng.bool() ? { kind, a: leg, c, fn } : { kind, b: leg, c, fn };
  }
  if (L === 2) {
    const deg = rng.pick(SPECIAL);
    const fn = rng.pick(FNS.filter((f) => trigValue(f, deg) !== null));
    return { kind, fn, deg };
  }
  if (L === 3) {
    const step = rng.pick([30, 45]);
    const angles = Array.from({ length: 360 / step }, (_, i) => i * step);
    const pickFA = (): [TrigFn, number] => {
      const fn = rng.pick(['sin', 'cos', 'tan'] as TrigFn[]);
      const ok = angles.filter((a) => trigValue(fn, a) !== null);
      return [fn, rng.pick(ok)];
    };
    const terms: TrigTerm[] = [];
    const n = rng.int(2, 3);
    for (let i = 0; i < n; i++) {
      const c = rng.nonzero(-4, 4);
      const [fn, deg] = pickFA();
      const shape = rng.int(0, 2);
      if (shape === 0) terms.push({ c, fn, deg });
      else if (shape === 1) terms.push({ c, fn, deg, pow: 2 });
      else {
        const [fn2, deg2] = pickFA();
        terms.push({ c, fn, deg, fn2, deg2 });
      }
    }
    // keep at least one value that is not rational, so the expression is about surds
    if (terms.every((t) => trigValue(t.fn, t.deg)!.isRational() && (!t.fn2 || trigValue(t.fn2, t.deg2!)!.isRational())))
      return null;
    return { kind, terms };
  }
  if (L === 4) {
    const fn = rng.pick(['sin', 'cos', 'tan'] as const);
    const arc = rng.pick(ARCS[fn]);
    const k = rng.pick([1, 1, 2, 3]);
    // with k = 2 the angle φ must have the parity of the base angles so that every x is a whole degree
    const odd = mod(arc, 90) === 45 ? 1 : 0;
    let phi = rng.bool(0.15) ? 0 : 15 * rng.int(-8, 8);
    if (k === 2 && mod(phi / 15, 2) !== odd) phi += 15;
    const m = trigValue(fn, arc)!.isZero() ? 1 : rng.int(1, 3);
    return { kind, fn, arc, m, k, phi };
  }
  const [x, y, z] = rng.pick(TRIPLES);
  const leg = rng.bool() ? x : y;
  const given = rng.pick(['sin', 'cos'] as const);
  const quadrant = rng.int(1, 4);
  const positive = given === 'sin' ? quadrant <= 2 : quadrant === 1 || quadrant === 4;
  return { kind, given, p: positive ? leg : -leg, r: z, quadrant, ask: rng.pick(['sin', 'cos', 'tan'] as const) };
}

function trigDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const d = trigData(rng, L);
  if (!d) return null;
  let latex: string;
  let answer: Draft['answer'];
  let steps: Step[];
  if (d.kind === 'equation') {
    latex = equationQuestion(d);
    const { xs } = equationSolutions(d);
    if (!xs.every((x) => Number.isInteger(x)) || xs.length < 1 || xs.length > 12) return null;
    const form: Form = { t: 'set', items: xs.map((x) => numForm(QN.rat(x))) };
    answer = { latex: degSet(xs), plainText: xs.join(', '), value: { form } };
    steps = equationSteps(d);
  } else if (d.kind === 'doubleAngle') {
    latex = doubleQuestion(d);
    const v = doubleValue(d);
    answer = { latex: v.tex(), plainText: v.toString(), value: { form: numForm(QN.rat(v)) } };
    steps = doubleSteps(d, v);
  } else {
    let v: QN | null;
    if (d.kind === 'rightTriangle') {
      latex = triangleQuestion(d);
      v = triangleValue(d);
    } else if (d.kind === 'expression') {
      latex = joinTerms(d.terms!, termBody);
      v = exprValue(d.terms!);
    } else {
      latex = apply(d.fn!, d.deg!, d.kind === 'specialRad');
      v = trigValue(d.fn!, d.deg!);
    }
    if (!v) return null;
    answer = { latex: v.tex(), plainText: v.toText(), value: { form: numForm(v) } };
    steps =
      d.kind === 'rightTriangle' ? triangleSteps(d, v) : d.kind === 'expression' ? exprSteps(d, v) : specialSteps(d, v);
  }
  return {
    subcategory: d.kind,
    difficulty: L,
    question: { latex, plainText: latex, instructionKey: INSTRUCTION[d.kind] },
    data: d,
    answer,
    solutionSteps: steps,
    canonical: JSON.stringify(d),
  };
}

export const trigEngine: CategoryEngine = {
  id: 'C29',
  version: '1.0.0',
  subcategories: Object.values(SUB).flat(),
  generate: (rng, opts) => trigDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as TrigData;
    const form = (ex.answer.value as { form: Form }).form;
    return runChecks('half-angle-and-scan@1', trigChecks(d, form));
  },
};
