// Algevia 3.1 Release J (D-72): quadratic equations (C21) and complex numbers (C22) — the first categories whose final
// answers are exact numbers in Q(i, √d) (answer forms, docs/ANSWER_FORMS.md). Dataset algevia-math-31 3.1.0.
// Independent checks: every root is substituted back into the equation in exact arithmetic (QN) and the number of
// distinct roots follows the discriminant; complex results are re-derived by a different route (z/w by w·result = z,
// powers by repeated multiplication, |z/w| by squaring). SymPy re-derives everything again
// (scripts/verify/verify_corpus_sympy.py, chk_quad / chk_cx) and every step (scripts/verify/steps_ext.py).
import { Rat } from '../../core/rational.ts';
import { QN, squarefree } from '../../core/qfield.ts';
import type { Rng } from '../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from './common.ts';
import type { Form } from '../../learning/forms.ts';

/** Integer in parentheses when negative (substitutions). */
const paren = (x: number) => (x < 0 ? `\\left(${x}\\right)` : `${x}`);
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

/** a·v + … with clean signs: polyTex([[3, 'x^{2}'], [-1, 'x'], [5, '']]) = "3x^{2} - x + 5"; all zero → "0". */
export function polyTex(terms: [number, string][]): string {
  let s = '';
  for (const [k, v] of terms) {
    if (k === 0) continue;
    const abs = Math.abs(k);
    const body = v ? (abs === 1 ? v : `${abs}${v}`) : `${abs}`;
    s += s ? ` ${k < 0 ? '-' : '+'} ${body}` : k < 0 ? `-${body}` : body;
  }
  return s || '0';
}
const quadTex = (a: number, b: number, c: number) =>
  polyTex([
    [a, 'x^{2}'],
    [b, 'x'],
    [c, ''],
  ]);

export const numForm = (x: QN): Form => ({ t: 'num', ...x.toJSON() });

// ------------------------------------------------------------------ C21 quadratic equations
export interface QuadData {
  kind: 'factor' | 'formula' | 'rearrange';
  a: number;
  b: number;
  c: number;
  /** rearrange: the equation as shown, p x² + q x + r = s x + t */
  shown?: [number, number, number, number, number];
}
const QUAD_SUB: Record<Difficulty, string> = {
  1: 'factorMonic',
  2: 'rationalRoots',
  3: 'irrationalRoots',
  4: 'complexRoots',
  5: 'rearrange',
};

/** √Δ written for the formula: an integer, k√m, ki or k√m i (Δ < 0); k = 1 is not written. */
function sqrtDiscTex(D: number): { tex: string; k: number; m: number } {
  const { s, r } = squarefree(BigInt(Math.abs(D)));
  const k = Number(r);
  const m = Number(s);
  const kk = k === 1 ? '' : `${k}`;
  if (D >= 0) return { tex: m === 1 ? `${k}` : `${kk}\\sqrt{${m}}`, k, m };
  return { tex: m === 1 ? `${kk}i` : `${kk}\\sqrt{${m}}\\,i`, k, m };
}

/** The roots of ax² + bx + c (a > 0): one when Δ = 0, else (−b − √Δ)/2a then (−b + √Δ)/2a. */
export function quadRoots(a: number, b: number, c: number): QN[] {
  const D = b * b - 4 * a * c;
  const S = QN.sqrt(Rat.of(D));
  const den = QN.rat(2 * a);
  const x1 = QN.rat(-b).sub(S)!.div(den)!;
  if (D === 0) return [x1];
  return [x1, QN.rat(-b).add(S)!.div(den)!];
}
const rootsTex = (xs: QN[]) =>
  xs.length === 1 ? `x = ${xs[0].tex()}` : xs.map((x, i) => `x_{${i + 1}} = ${x.tex()}`).join(',\\; ');

function formulaSteps(a: number, b: number, c: number): Step[] {
  const D = b * b - 4 * a * c;
  const steps: Step[] = [
    { k: 'qe.coeffs', p: { a, b, c }, tex: `a = ${a},\\; b = ${b},\\; c = ${c}` },
    {
      k: 'qe.discriminant',
      p: { D },
      tex: `\\Delta = b^{2} - 4ac = ${paren(b)}^{2} - 4\\cdot ${paren(a)}\\cdot ${paren(c)} = ${D}`,
    },
  ];
  if (D === 0) {
    steps.push({ k: 'qe.double', tex: `x = \\frac{-b}{2a} = \\frac{${-b}}{${2 * a}}` });
    return steps;
  }
  const S = sqrtDiscTex(D);
  const simplified = !(D > 0 && S.k === 1 && S.m !== 1); // √7 stays √7: no simplification to show
  steps.push({
    k: D > 0 ? 'qe.sqrt' : 'qe.sqrtNegative',
    p: { k: S.k, m: S.m },
    tex: simplified ? `\\sqrt{\\Delta} = \\sqrt{${D}} = ${S.tex}` : `\\sqrt{\\Delta} = \\sqrt{${D}}`,
  });
  steps.push({
    k: 'qe.formula',
    tex: `x = \\frac{-b \\pm \\sqrt{\\Delta}}{2a} = \\frac{${-b} \\pm ${S.tex}}{${2 * a}}`,
  });
  return steps;
}

function quadDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  let a: number, b: number, c: number;
  let data: QuadData;
  let steps: Step[];
  let latex: string;
  if (L === 1) {
    // x² + bx + c = (x − r₁)(x − r₂), non-zero integer roots
    const r1 = rng.nonzero(-20, 20);
    const r2 = rng.nonzero(-20, 20);
    const [p, q] = r1 <= r2 ? [r1, r2] : [r2, r1];
    [a, b, c] = [1, -(p + q), p * q];
    data = { kind: 'factor', a, b, c };
    latex = `${quadTex(a, b, c)} = 0`;
    const fac = (r: number) => `\\left(x ${r > 0 ? '-' : '+'} ${Math.abs(r)}\\right)`;
    steps = [{ k: 'qe.factor', tex: `${quadTex(a, b, c)} = ${fac(p)}${fac(q)}` }];
  } else if (L <= 4) {
    if (L === 2) {
      // (m x − n)(k x − l) with rational roots n/m, l/k
      const m = rng.int(1, 4);
      const k = rng.int(1, 4);
      if (m * k === 1) return null;
      const n = rng.nonzero(-9, 9);
      const l = rng.nonzero(-9, 9);
      [a, b, c] = [m * k, -(m * l + n * k), n * l];
    } else {
      a = rng.int(1, 6);
      b = rng.int(-14, 14);
      c = rng.nonzero(-14, 14);
    }
    const D = b * b - 4 * a * c;
    const s = Math.round(Math.sqrt(Math.abs(D)));
    const square = D >= 0 && s * s === D;
    if (L === 2 && !square) return null;
    if (L === 3 && (D <= 0 || square)) return null;
    if (L === 4 && D >= 0) return null;
    if (gcd(gcd(a, b), c) !== 1) return null; // a common factor would only scale the same equation
    data = { kind: 'formula', a, b, c };
    latex = `${quadTex(a, b, c)} = 0`;
    steps = formulaSteps(a, b, c);
  } else {
    // p x² + q x + r = s x + t  →  p x² + (q − s) x + (r − t) = 0
    const p = rng.int(1, 6);
    const q = rng.int(-12, 12);
    const r = rng.int(-12, 12);
    const s = rng.int(-12, 12);
    const t = rng.int(-12, 12);
    [a, b, c] = [p, q - s, r - t];
    if ((s === 0 && t === 0) || c === 0 || gcd(gcd(a, b), c) !== 1) return null;
    data = { kind: 'rearrange', a, b, c, shown: [p, q, r, s, t] };
    latex = `${quadTex(p, q, r)} = ${polyTex([
      [s, 'x'],
      [t, ''],
    ])}`;
    steps = [{ k: 'qe.rearrange', p: { a, b, c }, tex: `${quadTex(a, b, c)} = 0` }, ...formulaSteps(a, b, c)];
  }
  const roots = quadRoots(a, b, c);
  steps.push({ k: 'result', tex: rootsTex(roots) });
  const form: Form = { t: 'set', items: roots.map(numForm) };
  return {
    subcategory: QUAD_SUB[L],
    difficulty: L,
    question: { latex, plainText: latex, instructionKey: 'q.qe.solve' },
    data,
    answer: { latex: rootsTex(roots), plainText: roots.map((x) => x.toText()).join(', '), value: { form } },
    solutionSteps: steps,
    canonical: JSON.stringify(data),
  };
}

/** Value of ax² + bx + c at x, exactly. */
const quadAt = (a: number, b: number, c: number, x: QN) =>
  QN.rat(a).mul(x.pow(2)!)!.add(QN.rat(b).mul(x)!)!.add(QN.rat(c))!;

export const quadEngine: CategoryEngine = {
  id: 'C21',
  version: '1.0.0',
  subcategories: Object.values(QUAD_SUB),
  generate: (rng, opts) => quadDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as QuadData;
    const form = (ex.answer.value as { form: Form }).form;
    const roots = form.t === 'set' ? form.items.map((f) => QN.fromJSON(f as { d: number; c: string[] })) : [];
    const D = d.b * d.b - 4 * d.a * d.c;
    return runChecks('qfield-substitution@1', [
      ['setOfNumbers', () => form.t === 'set' && form.items.every((f) => f.t === 'num')],
      ['leadingPositive', () => Number.isInteger(d.a) && d.a > 0],
      [
        'shownEquationReduces',
        () => {
          if (d.kind !== 'rearrange') return d.shown === undefined;
          const [p, q, r, s, t] = d.shown!;
          return d.a === p && d.b === q - s && d.c === r - t;
        },
      ],
      ['rootCountFromDiscriminant', () => roots.length === (D === 0 ? 1 : 2)],
      ['distinctRoots', () => roots.length < 2 || !roots[0].eq(roots[1])],
      ['rootsSatisfyEquation', () => roots.every((x) => quadAt(d.a, d.b, d.c, x).isZero())],
      ['realityFromDiscriminant', () => roots.every((x) => x.isReal() === D >= 0)],
    ]);
  },
};

// ------------------------------------------------------------------ C22 complex numbers
export interface CxData {
  kind: 'add' | 'sub' | 'mul' | 'div' | 'pow' | 'modQuot';
  z: [number, number];
  w?: [number, number];
  n?: number;
}
const CX_SUB: Record<Difficulty, string> = {
  1: 'addSubtract',
  2: 'multiply',
  3: 'divide',
  4: 'powers',
  5: 'modulusQuotient',
};
const cx = ([a, b]: [number, number]) => QN.of(a, 0, 1, b);
const cxTex = (z: [number, number]) => cx(z).tex();
const pz = (z: [number, number]) => `\\left(${cxTex(z)}\\right)`;

/** The exact value of a C22 exercise, by the direct definitions. */
export function cxValue(d: CxData): QN {
  const z = cx(d.z);
  if (d.kind === 'add') return z.add(cx(d.w!))!;
  if (d.kind === 'sub') return z.sub(cx(d.w!))!;
  if (d.kind === 'mul') return z.mul(cx(d.w!))!;
  if (d.kind === 'div') return z.div(cx(d.w!))!;
  if (d.kind === 'pow') return z.pow(d.n!)!;
  const [a, b] = d.z;
  const [c, e] = d.w!;
  return QN.sqrt(Rat.of(a * a + b * b, c * c + e * e));
}

export function cxQuestion(d: CxData): string {
  if (d.kind === 'add' || d.kind === 'sub') return `${pz(d.z)} ${d.kind === 'add' ? '+' : '-'} ${pz(d.w!)}`;
  if (d.kind === 'mul') return `${pz(d.z)}${pz(d.w!)}`;
  if (d.kind === 'div') return `\\frac{${cxTex(d.z)}}{${cxTex(d.w!)}}`;
  if (d.kind === 'pow') return `${pz(d.z)}^{${d.n}}`;
  return `\\left|\\frac{${cxTex(d.z)}}{${cxTex(d.w!)}}\\right|`;
}

/** (a + bi)(c + ei) expanded term by term, then i² = −1. */
function mulSteps([a, b]: [number, number], [c, e]: [number, number]): Step[] {
  return [
    {
      k: 'cx.expand',
      tex: `= ${paren(a)}\\cdot ${paren(c)} + ${paren(a)}\\cdot ${paren(e)}i + ${paren(b)}\\cdot ${paren(c)}i + ${paren(b)}\\cdot ${paren(e)}i^{2}`,
    },
    {
      k: 'cx.iSquared',
      p: { re: a * c - b * e, im: a * e + b * c },
      tex: `= \\left(${a * c} - ${paren(b * e)}\\right) + \\left(${a * e} + ${paren(b * c)}\\right)i`,
    },
  ];
}

function cxSteps(d: CxData, v: QN): Step[] {
  const [a, b] = d.z;
  const res: Step = { k: 'result', tex: `= ${v.tex()}` };
  if (d.kind === 'add' || d.kind === 'sub') {
    const [c, e] = d.w!;
    const op = d.kind === 'add' ? '+' : '-';
    return [
      { k: 'cx.group', tex: `= \\left(${a} ${op} ${paren(c)}\\right) + \\left(${b} ${op} ${paren(e)}\\right)i` },
      res,
    ];
  }
  if (d.kind === 'mul') return [...mulSteps(d.z, d.w!), res];
  if (d.kind === 'div') {
    const [c, e] = d.w!;
    const conj: [number, number] = [c, -e];
    const num = cx(d.z).mul(cx(conj))!;
    return [
      { k: 'cx.conjugate', tex: `= \\frac{${pz(d.z)}${pz(conj)}}{${pz(d.w!)}${pz(conj)}}` },
      { k: 'cx.numerator', tex: `${pz(d.z)}${pz(conj)} = ${num.tex()}` },
      { k: 'cx.denominator', p: { n: c * c + e * e }, tex: `${paren(c)}^{2} + ${paren(e)}^{2} = ${c * c + e * e}` },
      { k: 'result', tex: `= \\frac{${num.tex()}}{${c * c + e * e}} = ${v.tex()}` },
    ];
  }
  if (d.kind === 'pow') {
    // (a + bi)² = a² + 2abi + b²i²; for the cube, (a + bi)³ = (a + bi)²(a + bi) multiplied out
    const sq: [number, number] = [a * a - b * b, 2 * a * b];
    const steps: Step[] = [
      {
        k: 'cx.square',
        tex: `${pz(d.z)}^{2} = ${paren(a)}^{2} + 2\\cdot ${paren(a)}\\cdot ${paren(b)}i + ${paren(b)}^{2}i^{2}`,
      },
      {
        k: 'cx.iSquared',
        p: { re: sq[0], im: sq[1] },
        tex: `= \\left(${a * a} - ${b * b}\\right) + ${paren(sq[1])}i`,
      },
    ];
    if (d.n === 3) steps.push({ k: 'cx.cube', tex: `${pz(d.z)}^{3} = ${pz(sq)}${pz(d.z)}` }, ...mulSteps(sq, d.z));
    return [...steps, res];
  }
  const [c, e] = d.w!;
  const N1 = a * a + b * b;
  const N2 = c * c + e * e;
  return [
    { k: 'cx.modQuotient', tex: `\\left|\\frac{z}{w}\\right| = \\frac{|z|}{|w|}` },
    {
      k: 'cx.modulus',
      p: { n: N1 },
      tex: `\\left|${cxTex(d.z)}\\right| = \\sqrt{${paren(a)}^{2} + ${paren(b)}^{2}} = \\sqrt{${N1}}`,
    },
    {
      k: 'cx.modulus',
      p: { n: N2 },
      tex: `\\left|${cxTex(d.w!)}\\right| = \\sqrt{${paren(c)}^{2} + ${paren(e)}^{2}} = \\sqrt{${N2}}`,
    },
    { k: 'result', tex: `= \\frac{\\sqrt{${N1}}}{\\sqrt{${N2}}} = \\sqrt{${Rat.of(N1, N2).tex()}} = ${v.tex()}` },
  ];
}

function cxDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const part = (m: number) => rng.int(-m, m);
  const both = (m: number): [number, number] | null => {
    const z: [number, number] = [part(m), part(m)];
    return z[0] === 0 || z[1] === 0 ? null : z; // both parts present: a genuine complex number
  };
  let d: CxData;
  if (L === 1) {
    const z = both(12);
    const w = both(12);
    if (!z || !w) return null;
    d = { kind: rng.bool() ? 'add' : 'sub', z, w };
  } else if (L === 2) {
    const z = both(9);
    const w = both(9);
    if (!z || !w) return null;
    d = { kind: 'mul', z, w };
  } else if (L === 3) {
    const z = both(9);
    const w = both(6);
    if (!z || !w) return null;
    d = { kind: 'div', z, w };
  } else if (L === 4) {
    const n = rng.bool() ? 2 : 3;
    const z = both(n === 2 ? 9 : 5);
    if (!z) return null;
    d = { kind: 'pow', z, n };
  } else {
    const z = both(9);
    const w = both(9);
    if (!z || !w) return null;
    const [a, b] = z;
    const [c, e] = w;
    if (a * a + b * b === c * c + e * e) return null; // modulus 1: nothing to compute
    d = { kind: 'modQuot', z, w };
  }
  const v = cxValue(d);
  const latex = cxQuestion(d);
  return {
    subcategory: CX_SUB[L],
    difficulty: L,
    question: { latex, plainText: latex, instructionKey: d.kind === 'modQuot' ? 'q.cx.modulus' : 'q.cx.simplify' },
    data: d,
    answer: { latex: v.tex(), plainText: v.toText(), value: { form: numForm(v) } },
    solutionSteps: cxSteps(d, v),
    canonical: JSON.stringify(d),
  };
}

export const cxEngine: CategoryEngine = {
  id: 'C22',
  version: '1.0.0',
  subcategories: Object.values(CX_SUB),
  generate: (rng, opts) => cxDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as CxData;
    const form = (ex.answer.value as { form: Form }).form;
    const v = form.t === 'num' ? QN.fromJSON(form) : null;
    const z = cx(d.z);
    const w = d.w ? cx(d.w) : null;
    return runChecks('qfield-inverse-operations@1', [
      ['numberForm', () => v !== null],
      [
        'inverseOperation',
        () => {
          if (d.kind === 'add') return v!.sub(w!)!.eq(z); // (z + w) − w = z
          if (d.kind === 'sub') return v!.add(w!)!.eq(z);
          if (d.kind === 'mul') return !w!.isZero() && v!.div(w!)!.eq(z);
          if (d.kind === 'div') return v!.mul(w!)!.eq(z); // w · (z / w) = z
          if (d.kind === 'pow') {
            let p = QN.rat(1);
            for (let k = 0; k < d.n!; k++) p = p.mul(z)!;
            return p.eq(v!);
          }
          // |z/w|² = (a² + b²)/(c² + e²) and |z/w| ≥ 0 real
          const sq = v!.mul(v!)!;
          const [a, b] = d.z;
          const [c, e] = d.w!;
          return v!.isReal() && v!.toComplex()[0] > 0 && sq.eq(QN.rat(Rat.of(a * a + b * b, c * c + e * e)));
        },
      ],
    ]);
  },
};
