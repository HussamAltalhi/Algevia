// Algevia 3.5 Release O (D-77): C24 descriptive statistics — mean, median, mean of a frequency table, population and
// sample variance of small integer data; exact rational answers (answer form "num").
// Purpose: summarise data by its centre and spread. Prerequisites: fractions, ordering. Levels: 1 mean, 2 median,
// 3 mean of a frequency table, 4 population variance σ², 5 sample variance s² (by the computational formula).
// Independent check (TypeScript): Welford's one-pass algorithm for mean and variance and a counting median — not the
// formulas the steps use. SymPy and Python's `statistics` module re-derive the answer again (chk_c24), and every step
// is re-derived by scripts/verify/m32/c24.py.
import { Rat } from '../../../core/rational.ts';
import { QN } from '../../../core/qfield.ts';
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../common.ts';
import type { Form } from '../../../learning/forms.ts';
import { numForm } from '../algebra.ts';

export interface StatData {
  kind: 'mean' | 'median' | 'weightedMean' | 'pvariance' | 'svariance';
  /** the data as given (unsorted) */
  xs?: number[];
  /** frequency table: values and their frequencies */
  values?: number[];
  freqs?: number[];
}
const SUB: Record<Difficulty, StatData['kind']> = {
  1: 'mean',
  2: 'median',
  3: 'weightedMean',
  4: 'pvariance',
  5: 'svariance',
};
const list = (xs: number[]) => xs.map((x) => (x < 0 ? `-${-x}` : `${x}`)).join(',\\; ');
const sumTex = (xs: number[]) => xs.map((x, i) => (i === 0 ? `${x}` : x < 0 ? ` - ${-x}` : ` + ${x}`)).join('');
const par = (r: Rat) => (r.sign() < 0 ? `\\left(${r.tex()}\\right)` : r.tex());

/** The answer by the formulas the steps show. */
export function statValue(d: StatData): Rat {
  if (d.kind === 'weightedMean') {
    const n = d.freqs!.reduce((a, b) => a + b, 0);
    const s = d.values!.reduce((a, x, i) => a + x * d.freqs![i], 0);
    return Rat.of(s, n);
  }
  const xs = d.xs!;
  const n = xs.length;
  const S = xs.reduce((a, b) => a + b, 0);
  if (d.kind === 'mean') return Rat.of(S, n);
  if (d.kind === 'median') {
    const s = [...xs].sort((a, b) => a - b);
    return n % 2 ? Rat.of(s[(n - 1) / 2]) : Rat.of(s[n / 2 - 1] + s[n / 2], 2);
  }
  const Q = xs.reduce((a, x) => a + x * x, 0);
  const SS = Rat.of(Q).sub(Rat.of(S * S, n)); // Σx² − (Σx)²/n
  return d.kind === 'pvariance' ? SS.div(n) : SS.div(n - 1);
}

/** The same answer by another route: Welford's one-pass mean/variance, a counting median, an expanded table. */
export function statIndependent(d: StatData): Rat {
  const xs =
    d.kind === 'weightedMean' ? d.values!.flatMap((x, i) => Array.from({ length: d.freqs![i] }, () => x)) : d.xs!;
  if (d.kind === 'median') {
    // a median m has at least half of the data ≤ m and at least half ≥ m; with an even count, the mean of the two
    // middle order statistics found by counting
    const n = xs.length;
    const kth = (k: number) =>
      xs.find((x) => xs.filter((y) => y < x).length <= k && xs.filter((y) => y <= x).length > k)!;
    return n % 2 ? Rat.of(kth((n - 1) / 2)) : Rat.of(kth(n / 2 - 1) + kth(n / 2), 2);
  }
  let mean = Rat.ZERO;
  let m2 = Rat.ZERO;
  xs.forEach((x, i) => {
    const delta = Rat.of(x).sub(mean);
    mean = mean.add(delta.div(i + 1));
    m2 = m2.add(delta.mul(Rat.of(x).sub(mean)));
  });
  if (d.kind === 'mean' || d.kind === 'weightedMean') return mean;
  return d.kind === 'pvariance' ? m2.div(xs.length) : m2.div(xs.length - 1);
}

export function statQuestion(d: StatData): string {
  if (d.kind === 'weightedMean') return `x_{i} = ${list(d.values!)};\\quad f_{i} = ${list(d.freqs!)}`;
  return list(d.xs!);
}
const INSTRUCTION: Record<StatData['kind'], string> = {
  mean: 'q.stat.mean',
  median: 'q.stat.median',
  weightedMean: 'q.stat.weightedMean',
  pvariance: 'q.stat.pvariance',
  svariance: 'q.stat.svariance',
};

function statSteps(d: StatData, v: Rat): Step[] {
  if (d.kind === 'weightedMean') {
    const n = d.freqs!.reduce((a, b) => a + b, 0);
    const prods = d.values!.map((x, i) => x * d.freqs![i]);
    const s = prods.reduce((a, b) => a + b, 0);
    return [
      { k: 'stat.freqTotal', p: { n }, tex: `\\sum f_{i} = ${d.freqs!.join(' + ')} = ${n}` },
      {
        k: 'stat.weightedSum',
        p: { s },
        tex: `\\sum f_{i}x_{i} = ${d.values!.map((x, i) => `${d.freqs![i]}\\cdot ${x < 0 ? `(${x})` : x}`).join(' + ')} = ${s}`,
      },
      { k: 'result', tex: `\\bar{x} = \\frac{${s}}{${n}} = ${v.tex()}` },
    ];
  }
  const xs = d.xs!;
  const n = xs.length;
  const S = xs.reduce((a, b) => a + b, 0);
  if (d.kind === 'mean')
    return [
      { k: 'stat.sum', p: { s: S }, tex: `\\sum x_{i} = ${sumTex(xs)} = ${S}` },
      { k: 'result', tex: `\\bar{x} = \\frac{${S}}{${n}} = ${v.tex()}` },
    ];
  if (d.kind === 'median') {
    const s = [...xs].sort((a, b) => a - b);
    const mid: Step =
      n % 2
        ? { k: 'stat.middleOdd', p: { n, i: (n + 1) / 2 }, tex: `x_{(${(n + 1) / 2})} = ${s[(n - 1) / 2]}` }
        : {
            k: 'stat.middleEven',
            p: { n, i: n / 2, j: n / 2 + 1 },
            tex: `\\frac{x_{(${n / 2})} + x_{(${n / 2 + 1})}}{2} = \\frac{${s[n / 2 - 1]} + ${s[n / 2]}}{2}`,
          };
    return [{ k: 'stat.sorted', tex: list(s) }, mid, { k: 'result', tex: `\\tilde{x} = ${v.tex()}` }];
  }
  const mean = Rat.of(S, n);
  if (d.kind === 'pvariance') {
    const devs = xs.map((x) => Rat.of(x).sub(mean));
    const SS = devs.reduce((a, r) => a.add(r.mul(r)), Rat.ZERO);
    return [
      { k: 'stat.mean', tex: `\\mu = \\frac{${S}}{${n}} = ${mean.tex()}` },
      {
        k: 'stat.squaredDeviations',
        tex: `\\sum (x_{i} - \\mu)^{2} = ${devs.map((r) => `${par(r)}^{2}`).join(' + ')} = ${SS.tex()}`,
      },
      { k: 'result', tex: `\\sigma^{2} = \\frac{${SS.tex()}}{${n}} = ${v.tex()}` },
    ];
  }
  const Q = xs.reduce((a, x) => a + x * x, 0);
  const SS = Rat.of(Q).sub(Rat.of(S * S, n));
  return [
    { k: 'stat.sum', p: { s: S }, tex: `\\sum x_{i} = ${S}` },
    { k: 'stat.sumSquares', p: { q: Q }, tex: `\\sum x_{i}^{2} = ${Q}` },
    {
      k: 'stat.shortcut',
      tex: `S_{xx} = \\sum x_{i}^{2} - \\frac{\\left(\\sum x_{i}\\right)^{2}}{n} = ${Q} - \\frac{${S * S}}{${n}} = ${SS.tex()}`,
    },
    { k: 'result', tex: `s^{2} = \\frac{S_{xx}}{n - 1} = \\frac{${SS.tex()}}{${n - 1}} = ${v.tex()}` },
  ];
}

function statDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const kind = SUB[L];
  const data = (n: number, lo: number, hi: number) => Array.from({ length: n }, () => rng.int(lo, hi));
  let d: StatData;
  if (L === 1) d = { kind, xs: data(rng.int(4, 8), 1, 40) };
  else if (L === 2) d = { kind, xs: data(rng.int(5, 10), 1, 60) };
  else if (L === 3) {
    const k = rng.int(3, 6);
    const start = rng.int(0, 10);
    const step = rng.int(1, 5);
    d = { kind, values: Array.from({ length: k }, (_, i) => start + i * step), freqs: data(k, 1, 12) };
  } else if (L === 4) d = { kind, xs: data(rng.int(4, 7), -10, 20) };
  else d = { kind, xs: data(rng.int(5, 8), -15, 30) };
  const v = statValue(d);
  // spread questions need spread; a constant data set teaches nothing
  if ((L === 4 || L === 5) && v.isZero()) return null;
  const latex = statQuestion(d);
  return {
    subcategory: kind,
    difficulty: L,
    question: { latex, plainText: latex, instructionKey: INSTRUCTION[kind] },
    data: d,
    answer: { latex: v.tex(), plainText: v.toString(), value: { form: numForm(QN.rat(v)) } },
    solutionSteps: statSteps(d, v),
    // the order of the data does not change any of these statistics except as shown; keep it as part of the item
    canonical: JSON.stringify(d),
  };
}

export const statEngine: CategoryEngine = {
  id: 'C24',
  version: '1.0.0',
  subcategories: Object.values(SUB),
  generate: (rng, opts) => statDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as StatData;
    const form = (ex.answer.value as { form: Form }).form;
    const v = form.t === 'num' ? QN.fromJSON(form) : null;
    return runChecks('welford-and-counting@1', [
      ['rationalNumber', () => v !== null && v.isRational()],
      ['independentValue', () => statIndependent(d).eq(v!.a)],
      ['nonNegativeSpread', () => (d.kind === 'pvariance' || d.kind === 'svariance' ? v!.a.sign() > 0 : true)],
    ]);
  },
};
