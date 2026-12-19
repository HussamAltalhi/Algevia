// Algevia 3.5 Release O (D-77): C26 sequences and series — arithmetic and geometric sequences, their partial sums,
// infinite geometric series and repeating decimals; exact rational answers (answer form "num").
// Purpose: recognise arithmetic and geometric patterns and sum them exactly. Prerequisites: fractions, integer powers.
// Levels: 1 n-th term of an arithmetic sequence, 2 arithmetic partial sum S_n, 3 n-th term of a geometric sequence with
// a rational ratio, 4 geometric partial sum, 5 sum of a convergent infinite geometric series or a repeating decimal
// written as a fraction (through the geometric series of its repeating block).
// Independent check (TypeScript): the terms are generated one by one and added up (brute force, no closed formula);
// an infinite sum must satisfy S = a1 + r·S and match 200 partial-sum terms in floating point; a repeating decimal is
// expanded back by long division and checked by the shift method 10^(a+b)x − 10^a x. scripts/verify/m32/c26.py
// re-derives every step, and SymPy (summation, Rational) checks the answer again.
import { Rat } from '../../../core/rational.ts';
import { QN } from '../../../core/qfield.ts';
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../common.ts';
import type { Form } from '../../../learning/forms.ts';
import { numForm } from '../algebra.ts';

export interface SeqData {
  kind: 'arithTerm' | 'arithSum' | 'geoTerm' | 'geoSum' | 'infiniteSum' | 'repeatingDecimal';
  /** first term (geometric: an integer multiple of rd², so the first three terms are integers) */
  a1?: number;
  /** arithmetic common difference */
  d?: number;
  /** geometric ratio rn/rd (lowest terms, rd ≥ 1) */
  rn?: number;
  rd?: number;
  /** the term index or the number of terms */
  n?: number;
  /** repeating decimal whole.pre(rep)(rep)… */
  whole?: number;
  pre?: string;
  rep?: string;
}
const SUB: Record<Difficulty, SeqData['kind'][]> = {
  1: ['arithTerm'],
  2: ['arithSum'],
  3: ['geoTerm'],
  4: ['geoSum'],
  5: ['infiniteSum', 'repeatingDecimal'],
};
const INSTRUCTION: Record<SeqData['kind'], string> = {
  arithTerm: 'q.seq.arithTerm',
  arithSum: 'q.seq.arithSum',
  geoTerm: 'q.seq.geoTerm',
  geoSum: 'q.seq.geoSum',
  infiniteSum: 'q.seq.infiniteSum',
  repeatingDecimal: 'q.seq.repeatingDecimal',
};

const gcd = (a: number, b: number): number => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};
function rpow(r: Rat, k: number): Rat {
  let out = Rat.ONE;
  for (let i = 0; i < k; i++) out = out.mul(r);
  return out;
}
const par = (r: Rat) => (r.sign() < 0 ? `\\left(${r.tex()}\\right)` : r.tex());
/** a rational as a power base */
const pb = (r: Rat) => (r.isInt() && r.sign() >= 0 ? r.tex() : `\\left(${r.tex()}\\right)`);
/** x + y with the sign of y folded in */
const plus = (x: Rat, y: Rat) => `${x.tex()} ${y.sign() < 0 ? '-' : '+'} ${y.abs().tex()}`;
const list = (xs: Rat[]) => xs.map((x) => x.tex()).join(',\\; ');
const ratio = (d: SeqData) => Rat.of(d.rn!, d.rd!);
const pow10 = (k: number) => 10n ** BigInt(k);
/** whole.pre followed by the repeating block over a bar */
const decTex = (d: SeqData) => `${d.whole}.${d.pre}\\overline{${d.rep}}`;

/** The answer by the closed formulas the steps show. */
export function seqValue(d: SeqData): Rat {
  const a1 = Rat.of(d.a1 ?? 0);
  switch (d.kind) {
    case 'arithTerm':
      return a1.add((d.n! - 1) * d.d!);
    case 'arithSum': {
      const an = a1.add((d.n! - 1) * d.d!);
      return a1.add(an).mul(d.n!).div(2);
    }
    case 'geoTerm':
      return a1.mul(rpow(ratio(d), d.n! - 1));
    case 'geoSum': {
      const r = ratio(d);
      return a1.mul(Rat.ONE.sub(rpow(r, d.n!))).div(Rat.ONE.sub(r));
    }
    case 'infiniteSum':
      return a1.div(Rat.ONE.sub(ratio(d)));
    case 'repeatingDecimal': {
      const a = d.pre!.length;
      const b = d.rep!.length;
      const F = Rat.of(BigInt(d.whole!) * pow10(a) + BigInt(d.pre! || '0'), pow10(a));
      return F.add(Rat.of(BigInt(d.rep!), pow10(a) * (pow10(b) - 1n)));
    }
  }
}

/** The same answer by brute force: build the terms one by one; the infinite cases by their defining properties. */
export function seqChecks(d: SeqData, v: Rat): [string, () => boolean][] {
  const terms = (count: number): Rat[] => {
    const out: Rat[] = [];
    let t = Rat.of(d.a1!);
    for (let i = 0; i < count; i++) {
      out.push(t);
      t = d.kind.startsWith('arith') ? t.add(d.d!) : t.mul(ratio(d));
    }
    return out;
  };
  const near = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
  switch (d.kind) {
    case 'arithTerm':
    case 'geoTerm':
      return [
        ['iterateTerms', () => terms(d.n!)[d.n! - 1].eq(v)],
        [
          'float',
          () =>
            near(
              d.kind === 'arithTerm' ? d.a1! + (d.n! - 1) * d.d! : d.a1! * (d.rn! / d.rd!) ** (d.n! - 1),
              v.toNumber(),
            ),
        ],
      ];
    case 'arithSum':
    case 'geoSum':
      return [
        [
          'addTerms',
          () =>
            terms(d.n!)
              .reduce((a, b) => a.add(b), Rat.ZERO)
              .eq(v),
        ],
        [
          'float',
          () =>
            near(
              terms(d.n!).reduce((a, b) => a + b.toNumber(), 0),
              v.toNumber(),
            ),
        ],
      ];
    case 'infiniteSum': {
      const r = ratio(d);
      return [
        ['convergent', () => r.abs().cmp(1) < 0],
        // the series equals its first term plus r times itself
        ['selfSimilar', () => v.eq(Rat.of(d.a1!).add(r.mul(v)))],
        [
          'partialSums',
          () => {
            let s = 0;
            let t = d.a1!;
            for (let i = 0; i < 200; i++) {
              s += t;
              t *= d.rn! / d.rd!;
            }
            return near(s, v.toNumber());
          },
        ],
      ];
    }
    case 'repeatingDecimal': {
      const a = d.pre!.length;
      const b = d.rep!.length;
      return [
        [
          'longDivision',
          () => {
            // expand v = N/D digit by digit and compare with whole.pre rep rep rep
            const N = v.n;
            const D = v.d;
            if (N / D !== BigInt(d.whole!)) return false;
            let rem = N % D;
            let digits = '';
            for (let i = 0; i < a + 3 * b; i++) {
              rem *= 10n;
              digits += (rem / D).toString();
              rem %= D;
            }
            return digits === d.pre! + d.rep!.repeat(3);
          },
        ],
        [
          'shiftMethod',
          () => {
            // 10^(a+b)·x − 10^a·x = whole.pre rep − whole.pre as integers
            const big = BigInt(`${d.whole}${d.pre}${d.rep}`);
            const small = BigInt(`${d.whole}${d.pre}`);
            return v.mul(Rat.of(pow10(a + b) - pow10(a))).eq(Rat.of(big - small));
          },
        ],
      ];
    }
  }
}

function seqQuestion(d: SeqData): string {
  switch (d.kind) {
    case 'arithTerm':
    case 'arithSum': {
      const ts = [0, 1, 2, 3].map((i) => Rat.of(d.a1! + i * d.d!));
      return `${list(ts)},\\; \\ldots;\\quad ${d.kind === 'arithTerm' ? 'a' : 'S'}_{${d.n}}`;
    }
    case 'geoTerm':
    case 'geoSum': {
      const ts = [0, 1, 2].map((i) => Rat.of(d.a1!).mul(rpow(ratio(d), i)));
      return `${list(ts)},\\; \\ldots;\\quad ${d.kind === 'geoTerm' ? 'a' : 'S'}_{${d.n}}`;
    }
    case 'infiniteSum': {
      const ts = [0, 1, 2].map((i) => Rat.of(d.a1!).mul(rpow(ratio(d), i)));
      return `${ts.map((t, i) => (i === 0 ? t.tex() : `${t.sign() < 0 ? ' - ' : ' + '}${t.abs().tex()}`)).join('')} ${ts[2].mul(ratio(d)).sign() < 0 ? '-' : '+'} \\cdots`;
    }
    case 'repeatingDecimal':
      return decTex(d);
  }
}

function seqSteps(d: SeqData, v: Rat): Step[] {
  const n = d.n!;
  const a1 = Rat.of(d.a1 ?? 0);
  if (d.kind === 'arithTerm' || d.kind === 'arithSum') {
    const a2 = a1.add(d.d!);
    const diff: Step = { k: 'seq.difference', tex: `d = ${a2.tex()} - ${par(a1)} = ${d.d}` };
    const step = Rat.of((n - 1) * d.d!);
    if (d.kind === 'arithTerm')
      return [
        diff,
        {
          k: 'seq.arithTerm',
          tex: `a_{n} = a_{1} + (n - 1)d \\;\\Rightarrow\\; a_{${n}} = ${a1.tex()} + ${n - 1} \\cdot ${par(Rat.of(d.d!))}`,
        },
        { k: 'result', tex: `a_{${n}} = ${a1.tex()} + ${par(step)} = ${v.tex()}` },
      ];
    const an = a1.add(step);
    return [
      diff,
      { k: 'seq.lastTerm', tex: `a_{${n}} = ${a1.tex()} + ${n - 1} \\cdot ${par(Rat.of(d.d!))} = ${an.tex()}` },
      { k: 'seq.arithSum', tex: `S_{n} = \\frac{n}{2}\\left(a_{1} + a_{n}\\right)` },
      { k: 'result', tex: `S_{${n}} = \\frac{${n}}{2}\\left(${plus(a1, an)}\\right) = ${v.tex()}` },
    ];
  }
  if (d.kind === 'repeatingDecimal') {
    const a = d.pre!.length;
    const b = d.rep!.length;
    const B = BigInt(d.rep!);
    const tail = `0.${'0'.repeat(a)}\\overline{${d.rep}}`;
    const S = Rat.of(B, pow10(a) * (pow10(b) - 1n));
    const split = d.whole! > 0 || a > 0;
    const F = Rat.of(BigInt(d.whole!) * pow10(a) + BigInt(d.pre! || '0'), pow10(a));
    const steps: Step[] = [];
    if (split) steps.push({ k: 'seq.decimalSplit', tex: `${decTex(d)} = ${d.whole}${a ? `.${d.pre}` : ''} + ${tail}` });
    steps.push(
      {
        k: 'seq.decimalSeries',
        tex: `${tail} = \\frac{${B}}{${pow10(a + b)}} + \\frac{${B}}{${pow10(a + 2 * b)}} + \\cdots`,
      },
      { k: 'seq.identify', tex: `a_{1} = \\frac{${B}}{${pow10(a + b)}},\\quad r = \\frac{1}{${pow10(b)}}` },
      {
        k: 'seq.infiniteSum',
        tex: `S = \\frac{a_{1}}{1 - r} = \\frac{${B}}{${pow10(a + b)}} \\div \\frac{${pow10(b) - 1n}}{${pow10(b)}} = ${S.tex()}`,
      },
      {
        k: 'result',
        tex: split ? `${decTex(d)} = ${F.tex()} + ${S.tex()} = ${v.tex()}` : `${decTex(d)} = ${v.tex()}`,
      },
    );
    return steps;
  }
  const r = ratio(d);
  const a2 = a1.mul(r);
  const rat: Step = { k: 'seq.ratio', tex: `r = \\frac{a_{2}}{a_{1}} = \\frac{${a2.tex()}}{${a1.tex()}} = ${r.tex()}` };
  if (d.kind === 'geoTerm') {
    const rp = rpow(r, n - 1);
    return [
      rat,
      {
        k: 'seq.geoTerm',
        tex: `a_{n} = a_{1}r^{n - 1} \\;\\Rightarrow\\; a_{${n}} = ${a1.tex()} \\cdot ${pb(r)}^{${n - 1}}`,
      },
      { k: 'seq.power', tex: `${pb(r)}^{${n - 1}} = ${rp.tex()}` },
      { k: 'result', tex: `a_{${n}} = ${a1.tex()} \\cdot ${par(rp)} = ${v.tex()}` },
    ];
  }
  if (d.kind === 'geoSum') {
    const rp = rpow(r, n);
    const X = Rat.ONE.sub(rp);
    const Y = Rat.ONE.sub(r);
    return [
      rat,
      {
        k: 'seq.geoSum',
        tex: `S_{n} = a_{1}\\frac{1 - r^{n}}{1 - r} \\;\\Rightarrow\\; S_{${n}} = ${a1.tex()} \\cdot \\frac{1 - ${pb(r)}^{${n}}}{1 - ${par(r)}}`,
      },
      {
        k: 'seq.geoParts',
        tex: `1 - ${pb(r)}^{${n}} = 1 - ${par(rp)} = ${X.tex()},\\quad 1 - ${par(r)} = ${Y.tex()}`,
      },
      { k: 'result', tex: `S_{${n}} = ${a1.tex()} \\cdot ${par(X)} \\div ${par(Y)} = ${v.tex()}` },
    ];
  }
  const Y = Rat.ONE.sub(r);
  return [
    rat,
    { k: 'seq.converges', tex: `\\left|r\\right| = ${r.abs().tex()} < 1` },
    { k: 'seq.infiniteSum', tex: `S = \\frac{a_{1}}{1 - r} = \\frac{${a1.tex()}}{1 - ${par(r)}}` },
    { k: 'result', tex: `S = ${a1.tex()} \\div ${Y.tex()} = ${v.tex()}` },
  ];
}

/** a digit string of the given length */
const digits = (rng: Rng, len: number) => Array.from({ length: len }, () => rng.int(0, 9)).join('');
/** true when s is a repetition of a shorter block */
const periodic = (s: string) => {
  for (let p = 1; p < s.length; p++) if (s.length % p === 0 && s.slice(0, p).repeat(s.length / p) === s) return true;
  return false;
};

/** ratios rn/rd in lowest terms: |rn| ≤ 6, rd ≤ 5, r ≠ ±1 (levels 3–4); 0 < |r| < 1 with rd ≤ 9 (level 5) */
const ratios = (maxN: number, maxD: number, convergent: boolean): [number, number][] => {
  const out: [number, number][] = [];
  for (let rd = 1; rd <= maxD; rd++)
    for (let rn = -maxN; rn <= maxN; rn++)
      if (rn !== 0 && gcd(rn, rd) === 1 && Math.abs(rn) !== rd && (!convergent || Math.abs(rn) < rd))
        out.push([rn, rd]);
  return out;
};
const RATIOS = ratios(6, 5, false);
const CONVERGENT = ratios(8, 9, true);

function seqData(rng: Rng, L: Difficulty): SeqData | null {
  const kind = rng.pick(SUB[L]);
  if (L === 1) return { kind, a1: rng.int(-30, 30), d: rng.nonzero(-12, 12), n: rng.int(5, 60) };
  if (L === 2) return { kind, a1: rng.int(-30, 30), d: rng.nonzero(-10, 10), n: rng.int(5, 50) };
  if (kind === 'repeatingDecimal') {
    const pre = digits(rng, rng.pick([0, 0, 1, 1, 2]));
    const rep = digits(rng, rng.pick([1, 2, 2, 3]));
    // a terminating block, 0.999… = 1, a repeated sub-block or a shiftable last digit would not be the shortest form
    if (/^0+$/.test(rep) || /^9+$/.test(rep) || periodic(rep)) return null;
    if (pre.length && pre[pre.length - 1] === rep[rep.length - 1]) return null;
    return { kind, whole: rng.pick([0, 0, 0, rng.int(1, 9)]), pre, rep };
  }
  // geometric: ratio rn/rd, the first term a multiple of rd² so the first three terms are integers
  const [rn, rd] = rng.pick(L === 5 ? CONVERGENT : RATIOS);
  const a1 = rng.nonzero(-12, 12) * rd * rd;
  const d: SeqData = L === 5 ? { kind, a1, rn, rd } : { kind, a1, rn, rd, n: rng.int(4, L === 3 ? 10 : 8) };
  if (L !== 5) {
    const last = Rat.of(a1).mul(rpow(ratio(d), d.n! - 1));
    if (last.n > 10n ** 7n || -last.n > 10n ** 7n || last.d > 10n ** 7n) return null;
  }
  return d;
}

function seqDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const d = seqData(rng, L);
  if (!d) return null;
  const v = seqValue(d);
  const latex = seqQuestion(d);
  return {
    subcategory: d.kind,
    difficulty: L,
    question: { latex, plainText: latex, instructionKey: INSTRUCTION[d.kind] },
    data: d,
    answer: { latex: v.tex(), plainText: v.toString(), value: { form: numForm(QN.rat(v)) } },
    solutionSteps: seqSteps(d, v),
    canonical: JSON.stringify(d),
  };
}

export const seqEngine: CategoryEngine = {
  id: 'C26',
  version: '1.0.0',
  subcategories: Object.values(SUB).flat(),
  generate: (rng, opts) => seqDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as SeqData;
    const form = (ex.answer.value as { form: Form }).form;
    const q = form.t === 'num' ? QN.fromJSON(form) : null;
    const v = q !== null && q.isRational() ? q.a : null;
    return runChecks('brute-force-terms@1', [['rationalNumber', () => v !== null], ...seqChecks(d, v ?? Rat.ZERO)]);
  },
};
