// Algevia 3.1 Release J (D-72): probability (C23) with exact fractional answers (answer form "num", rational).
// Independent check: every probability is recounted by enumerating the sample space (all outcomes of the dice, all
// ordered draws from the bag, all success/failure sequences of the trials) and summing exact weights — never by the
// formula the steps use. SymPy re-derives it again (chk_prob) and every step is re-derived (steps_ext.py).
import { Rat } from '../../core/rational.ts';
import { QN } from '../../core/qfield.ts';
import type { Rng } from '../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from './common.ts';
import type { Form } from '../../learning/forms.ts';
import { numForm } from './algebra.ts';

export interface ProbData {
  kind: 'single' | 'dice' | 'twoDraws' | 'atLeastOne' | 'eitherOf' | 'binomial';
  /** balls by colour: red, green, blue */
  bag?: [number, number, number];
  /** single: the colour drawn; twoDraws: both of `colour`, or one each of `colour` and `other` */
  colour?: 0 | 1 | 2;
  other?: 0 | 1 | 2;
  /** dice: faces of each die and the event */
  faces?: [number, number];
  event?: 'sumEq' | 'sumAtLeast' | 'sumAtMost' | 'diffEq';
  value?: number;
  /** trials: success probability "a/b" (and a second one for eitherOf), number of trials, successes */
  p?: string;
  q?: string;
  n?: number;
  k?: number;
}
const PROB_SUB: Record<Difficulty, string> = {
  1: 'singleDraw',
  2: 'twoDice',
  3: 'twoDraws',
  4: 'independentEvents',
  5: 'binomial',
};
const COLOUR = ['R', 'G', 'B'] as const;
const EVENT_TEX: Record<NonNullable<ProbData['event']>, string> = {
  sumEq: 'X_{1} + X_{2} =',
  sumAtLeast: 'X_{1} + X_{2} \\ge',
  sumAtMost: 'X_{1} + X_{2} \\le',
  diffEq: '\\left|X_{1} - X_{2}\\right| =',
};

const holds = (e: NonNullable<ProbData['event']>, x: number, y: number, v: number) =>
  e === 'sumEq'
    ? x + y === v
    : e === 'sumAtLeast'
      ? x + y >= v
      : e === 'sumAtMost'
        ? x + y <= v
        : Math.abs(x - y) === v;

/** Fractions a/b in lowest terms with 1 ≤ a < b ≤ 12. */
const FRACTIONS: Rat[] = [];
for (let b = 2; b <= 12; b++)
  for (let a = 1; a < b; a++) if (Rat.of(a, b).d === BigInt(b)) FRACTIONS.push(Rat.of(a, b));

function binom(n: number, k: number): number {
  let r = 1;
  for (let j = 1; j <= k; j++) r = (r * (n - k + j)) / j;
  return r;
}
const pw = (x: Rat, k: number) => {
  let r = Rat.ONE;
  for (let j = 0; j < k; j++) r = r.mul(x);
  return r;
};
/** "= \frac{p}{q}" then "= \frac{p'}{q'}" when the fraction reduces. */
const fracResult = (num: number, den: number): string => {
  const v = Rat.of(num, den);
  const raw = `\\frac{${num}}{${den}}`;
  return v.d === BigInt(den) ? `= ${raw}` : `= ${raw} = ${v.tex()}`;
};

/** The exact probability, by the formula the solution uses. */
export function probValue(d: ProbData): Rat {
  if (d.kind === 'single') {
    const [r, g, b] = d.bag!;
    return Rat.of(d.bag![d.colour!], r + g + b);
  }
  if (d.kind === 'dice') {
    let k = 0;
    const [m, n] = d.faces!;
    for (let x = 1; x <= m; x++) for (let y = 1; y <= n; y++) if (holds(d.event!, x, y, d.value!)) k++;
    return Rat.of(k, m * n);
  }
  if (d.kind === 'twoDraws') {
    const N = d.bag!.reduce((s, x) => s + x, 0);
    const a = d.bag![d.colour!];
    if (d.other === undefined) return Rat.of(a * (a - 1), N * (N - 1));
    return Rat.of(2 * a * d.bag![d.other], N * (N - 1));
  }
  const p = Rat.parse(d.p!);
  if (d.kind === 'atLeastOne') return Rat.ONE.sub(pw(Rat.ONE.sub(p), d.n!));
  if (d.kind === 'eitherOf') {
    const q = Rat.parse(d.q!);
    return p.add(q).sub(p.mul(q));
  }
  return Rat.of(binom(d.n!, d.k!))
    .mul(pw(p, d.k!))
    .mul(pw(Rat.ONE.sub(p), d.n! - d.k!));
}

/** The same probability by enumerating the sample space (independent of probValue). */
export function probByEnumeration(d: ProbData): Rat {
  if (d.kind === 'single' || d.kind === 'twoDraws') {
    const balls = d.bag!.flatMap((c, i) => Array.from({ length: c }, () => i));
    if (d.kind === 'single') return Rat.of(balls.filter((x) => x === d.colour).length, balls.length);
    let fav = 0;
    let all = 0;
    for (let i = 0; i < balls.length; i++)
      for (let j = 0; j < balls.length; j++) {
        if (i === j) continue;
        all++;
        const [x, y] = [balls[i], balls[j]];
        if (
          d.other === undefined
            ? x === d.colour && y === d.colour
            : new Set([x, y]).size === 2 && [x, y].includes(d.colour!) && [x, y].includes(d.other)
        )
          fav++;
      }
    return Rat.of(fav, all);
  }
  if (d.kind === 'dice') {
    const [m, n] = d.faces!;
    const out: [number, number][] = [];
    for (let x = 1; x <= m; x++) for (let y = 1; y <= n; y++) out.push([x, y]);
    return Rat.of(out.filter(([x, y]) => holds(d.event!, x, y, d.value!)).length, out.length);
  }
  // trials: sum the weights of every success/failure sequence
  const p = Rat.parse(d.p!);
  if (d.kind === 'eitherOf') {
    const q = Rat.parse(d.q!);
    let s = Rat.ZERO;
    for (const [x, y] of [
      [1, 1],
      [1, 0],
      [0, 1],
    ])
      s = s.add((x ? p : Rat.ONE.sub(p)).mul(y ? q : Rat.ONE.sub(q)));
    return s;
  }
  const n = d.n!;
  let s = Rat.ZERO;
  for (let mask = 0; mask < 1 << n; mask++) {
    let succ = 0;
    let w = Rat.ONE;
    for (let j = 0; j < n; j++) {
      const hit = (mask >> j) & 1;
      succ += hit;
      w = w.mul(hit ? p : Rat.ONE.sub(p));
    }
    if (d.kind === 'atLeastOne' ? succ >= 1 : succ === d.k) s = s.add(w);
  }
  return s;
}

export function probQuestion(d: ProbData): string {
  const bag = () => d.bag!.map((c, i) => `${COLOUR[i]} = ${c}`).join(',\\; ');
  if (d.kind === 'single') return `${bag()};\\quad P(${COLOUR[d.colour!]})`;
  if (d.kind === 'dice')
    return `X_{1} \\in \\{1, \\dots, ${d.faces![0]}\\},\\; X_{2} \\in \\{1, \\dots, ${d.faces![1]}\\};\\quad P(${EVENT_TEX[d.event!]} ${d.value})`;
  if (d.kind === 'twoDraws') {
    const ev =
      d.other === undefined ? `${COLOUR[d.colour!]}${COLOUR[d.colour!]}` : `${COLOUR[d.colour!]}${COLOUR[d.other]}`;
    return `${bag()};\\quad P(\\{${ev}\\})`;
  }
  const p = Rat.parse(d.p!).tex();
  if (d.kind === 'atLeastOne') return `p = ${p},\\; n = ${d.n};\\quad P(X \\ge 1)`;
  if (d.kind === 'eitherOf') return `P(A) = ${p},\\; P(B) = ${Rat.parse(d.q!).tex()};\\quad P(A \\cup B)`;
  return `X \\sim B\\left(${d.n}, ${p}\\right);\\quad P(X = ${d.k})`;
}

const INSTRUCTION: Record<ProbData['kind'], string> = {
  single: 'q.prob.single',
  dice: 'q.prob.dice',
  twoDraws: 'q.prob.twoDraws',
  atLeastOne: 'q.prob.atLeastOne',
  eitherOf: 'q.prob.eitherOf',
  binomial: 'q.prob.binomial',
};

function probSteps(d: ProbData, v: Rat): Step[] {
  if (d.kind === 'single') {
    const [r, g, b] = d.bag!;
    const N = r + g + b;
    return [
      { k: 'prob.total', p: { n: N }, tex: `n = ${r} + ${g} + ${b} = ${N}` },
      { k: 'result', tex: `P(${COLOUR[d.colour!]}) ${fracResult(d.bag![d.colour!], N)}` },
    ];
  }
  if (d.kind === 'dice') {
    const [m, n] = d.faces!;
    let k = 0;
    for (let x = 1; x <= m; x++) for (let y = 1; y <= n; y++) if (holds(d.event!, x, y, d.value!)) k++;
    return [
      { k: 'prob.outcomes', p: { n: m * n }, tex: `|\\Omega| = ${m}\\cdot ${n} = ${m * n}` },
      { k: 'prob.favourable', p: { k }, tex: `|A| = ${k}` },
      { k: 'result', tex: `P(A) = \\frac{|A|}{|\\Omega|} ${fracResult(k, m * n)}` },
    ];
  }
  if (d.kind === 'twoDraws') {
    const N = d.bag!.reduce((s, x) => s + x, 0);
    const A = COLOUR[d.colour!];
    const a = d.bag![d.colour!];
    if (d.other === undefined)
      return [
        { k: 'prob.first', tex: `P(${A}_{1}) = \\frac{${a}}{${N}}` },
        { k: 'prob.second', tex: `P(${A}_{2} \\mid ${A}_{1}) = \\frac{${a - 1}}{${N - 1}}` },
        {
          k: 'result',
          tex: `P = \\frac{${a}}{${N}}\\cdot \\frac{${a - 1}}{${N - 1}} ${fracResult(a * (a - 1), N * (N - 1))}`,
        },
      ];
    const B = COLOUR[d.other];
    const b = d.bag![d.other];
    return [
      { k: 'prob.twoOrders', tex: `P = P(${A}_{1}${B}_{2}) + P(${B}_{1}${A}_{2})` },
      {
        k: 'prob.substitute',
        tex: `= \\frac{${a}}{${N}}\\cdot \\frac{${b}}{${N - 1}} + \\frac{${b}}{${N}}\\cdot \\frac{${a}}{${N - 1}}`,
      },
      { k: 'result', tex: `${fracResult(2 * a * b, N * (N - 1))}` },
    ];
  }
  const p = Rat.parse(d.p!);
  if (d.kind === 'atLeastOne') {
    const q = Rat.ONE.sub(p);
    const num = Number(q.n) ** d.n!;
    const den = Number(q.d) ** d.n!;
    return [
      { k: 'prob.complement', tex: `P(X \\ge 1) = 1 - P(X = 0) = 1 - (1 - p)^{${d.n}}` },
      { k: 'prob.substitute', tex: `= 1 - \\left(${q.tex()}\\right)^{${d.n}} = 1 - \\frac{${num}}{${den}}` },
      { k: 'result', tex: `= ${v.tex()}` },
    ];
  }
  if (d.kind === 'eitherOf') {
    const q = Rat.parse(d.q!);
    return [
      { k: 'prob.unionIndependent', tex: `P(A \\cup B) = P(A) + P(B) - P(A)P(B)` },
      { k: 'prob.substitute', tex: `= ${p.tex()} + ${q.tex()} - ${p.tex()}\\cdot ${q.tex()}` },
      { k: 'result', tex: `= ${v.tex()}` },
    ];
  }
  const n = d.n!;
  const k = d.k!;
  const q = Rat.ONE.sub(p);
  const C = binom(n, k);
  const num = C * Number(p.n) ** k * Number(q.n) ** (n - k);
  const den = Number(p.d) ** n;
  return [
    {
      k: 'prob.binomialFormula',
      tex: `P(X = ${k}) = \\binom{${n}}{${k}}\\left(${p.tex()}\\right)^{${k}}\\left(${q.tex()}\\right)^{${n - k}}`,
    },
    { k: 'prob.binomialCoefficient', p: { C }, tex: `\\binom{${n}}{${k}} = ${C}` },
    { k: 'result', tex: `${fracResult(num, den)}` },
  ];
}

function probDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  let d: ProbData;
  const bag = (lo: number, hi: number): [number, number, number] => [rng.int(lo, hi), rng.int(lo, hi), rng.int(lo, hi)];
  if (L === 1) d = { kind: 'single', bag: bag(1, 15), colour: rng.int(0, 2) as 0 | 1 | 2 };
  else if (L === 2) {
    const sizes = [4, 6, 8, 10, 12];
    const faces = [rng.pick(sizes), rng.pick(sizes)].sort((x, y) => x - y) as [number, number];
    const event = rng.pick(['sumEq', 'sumAtLeast', 'sumAtMost', 'diffEq'] as const);
    const value = event === 'diffEq' ? rng.int(0, faces[1] - 1) : rng.int(3, faces[0] + faces[1] - 1);
    d = { kind: 'dice', faces, event, value };
  } else if (L === 3) {
    const b = bag(1, 12);
    const colour = rng.int(0, 2) as 0 | 1 | 2;
    if (rng.bool()) {
      if (b[colour] < 2) return null;
      d = { kind: 'twoDraws', bag: b, colour };
    } else {
      const other = ((colour + rng.int(1, 2)) % 3) as 0 | 1 | 2;
      const [c1, c2] = colour < other ? [colour, other] : [other, colour];
      d = { kind: 'twoDraws', bag: b, colour: c1, other: c2 };
    }
  } else if (L === 4) {
    const p = rng.pick(FRACTIONS);
    if (rng.bool()) d = { kind: 'atLeastOne', p: p.toString(), n: rng.int(2, 6) };
    else d = { kind: 'eitherOf', p: p.toString(), q: rng.pick(FRACTIONS).toString() };
  } else {
    const n = rng.int(3, 8);
    d = { kind: 'binomial', p: rng.pick(FRACTIONS.filter((x) => x.d <= 6n)).toString(), n, k: rng.int(0, n) };
  }
  const v = probValue(d);
  if (v.isZero() || v.eq(Rat.ONE)) return null; // certain or impossible events teach nothing here
  const latex = probQuestion(d);
  return {
    subcategory: PROB_SUB[L],
    difficulty: L,
    question: { latex, plainText: latex, instructionKey: INSTRUCTION[d.kind] },
    data: d,
    answer: { latex: v.tex(), plainText: v.toString(), value: { form: numForm(QN.rat(v)) } },
    solutionSteps: probSteps(d, v),
    canonical: JSON.stringify(d),
  };
}

export const probEngine: CategoryEngine = {
  id: 'C23',
  version: '1.0.0',
  subcategories: Object.values(PROB_SUB),
  generate: (rng, opts) => probDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as ProbData;
    const form = (ex.answer.value as { form: Form }).form;
    const v = form.t === 'num' ? QN.fromJSON(form) : null;
    return runChecks('sample-space-enumeration@1', [
      ['rationalNumber', () => v !== null && v.isRational()],
      ['strictlyBetween0and1', () => v!.a.sign() > 0 && v!.a.cmp(Rat.ONE) < 0],
      ['enumeratedProbability', () => probByEnumeration(d).eq(v!.a)],
    ]);
  },
};
