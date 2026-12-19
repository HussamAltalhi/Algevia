// Algevia 3.1 Release K (D-73): CS11 complexity — how many times a statement runs for a given n (single, nested,
// logarithmic and geometric loops) and the Big-O class of a loop nest (multiple choice). Counts are re-derived by
// running the loops; the Big-O class is checked by measurement: the growth of the count between two sizes.
import type { Rng } from '../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../math/common.ts';
import { choice, choiceOf, codeTex, optionsTex, valOf, value, type ChoiceOption } from './common.ts';

export type LoopKind =
  | 'linearStep'
  | 'triangular'
  | 'doubling'
  | 'halving'
  | 'constant'
  | 'twoLoops'
  | 'linearLog'
  | 'nestedConst'
  | 'triple'
  | 'geometric'
  | 'harmonic'
  | 'seq';
export interface LoopData {
  kind: LoopKind;
  /** linearStep: start a, step s · doubling/halving: factor k · constant/nestedConst: c · triangular: variant v */
  a?: number;
  s?: number;
  k?: number;
  c?: number;
  v?: number;
  /** seq: two blocks run one after the other (the larger class dominates) */
  parts?: Omit<LoopData, 'code' | 'n'>[];
  /** the size the count is asked for; absent when the class is asked */
  n?: number;
  code: string[];
}
const SUB: Record<Difficulty, string> = {
  1: 'singleLoop',
  2: 'nestedLoops',
  3: 'logarithmicLoops',
  4: 'bigO',
  5: 'geometricHarmonic',
};
export const CLASSES: ChoiceOption[] = [
  { tex: 'O(1)', text: 'O(1)' },
  { tex: 'O(\\log n)', text: 'O(log n)' },
  { tex: 'O(n)', text: 'O(n)' },
  { tex: 'O(n \\log n)', text: 'O(n log n)' },
  { tex: 'O(n^{2})', text: 'O(n^2)' },
  { tex: 'O(n^{3})', text: 'O(n^3)' },
];
const CLASS_OF: Partial<Record<LoopKind, number>> = {
  constant: 0,
  doubling: 1,
  halving: 1,
  linearStep: 2,
  twoLoops: 2,
  nestedConst: 2,
  linearLog: 3,
  triangular: 4,
  triple: 5,
};
const BIGO_KINDS = [
  'constant',
  'doubling',
  'halving',
  'linearStep',
  'twoLoops',
  'nestedConst',
  'linearLog',
  'triangular',
  'triple',
] as const;
/** The class from the table (a sequence takes the larger class of its blocks). */
export const classOf = (d: Omit<LoopData, 'code' | 'n'>): number =>
  d.kind === 'seq' ? Math.max(...d.parts!.map(classOf)) : CLASS_OF[d.kind]!;
const INNER = ['range(i, n)', 'range(i)', 'range(i + 1, n)', 'range(i + 1)'];

export function codeOf(d: Omit<LoopData, 'code' | 'n'>): string[] {
  switch (d.kind) {
    case 'linearStep':
      return [`for i in range(${d.a}, n, ${d.s}):`, '    count += 1'];
    case 'triangular':
      return ['for i in range(n):', `    for j in ${INNER[d.v!]}:`, '        count += 1'];
    case 'doubling':
      return ['i = 1', 'while i < n:', `    i = i * ${d.k}`, '    count += 1'];
    case 'halving':
      return ['i = n', 'while i > 1:', `    i = i // ${d.k}`, '    count += 1'];
    case 'constant':
      return [`for i in range(${d.c}):`, '    count += 1'];
    case 'twoLoops':
      return ['for i in range(n):', '    count += 1', 'for j in range(n):', '    count += 1'];
    case 'linearLog':
      return ['for i in range(n):', '    j = 1', '    while j < n:', '        j = j * 2', '        count += 1'];
    case 'nestedConst':
      return ['for i in range(n):', `    for j in range(${d.c}):`, '        count += 1'];
    case 'triple':
      return ['for i in range(n):', '    for j in range(n):', '        for k in range(j):', '            count += 1'];
    case 'geometric':
      return ['i = 1', 'while i < n:', '    for j in range(i):', '        count += 1', '    i = i * 2'];
    case 'harmonic':
      return ['for i in range(1, n + 1):', '    for j in range(0, n, i):', '        count += 1'];
    case 'seq':
      return d.parts!.flatMap(codeOf);
  }
}

/** Runs the loops (the verifier's route): how many times `count += 1` executes for size n. */
export function run(d: Omit<LoopData, 'code' | 'n'>, n: number): number {
  let count = 0;
  switch (d.kind) {
    case 'linearStep':
      for (let i = d.a!; i < n; i += d.s!) count++;
      break;
    case 'triangular':
      for (let i = 0; i < n; i++) {
        const [lo, hi] = [
          [i, n],
          [0, i],
          [i + 1, n],
          [0, i + 1],
        ][d.v!];
        for (let j = lo; j < hi; j++) count++;
      }
      break;
    case 'doubling':
      for (let i = 1; i < n; i *= d.k!) count++;
      break;
    case 'halving':
      for (let i = n; i > 1; i = Math.floor(i / d.k!)) count++;
      break;
    case 'constant':
      for (let i = 0; i < d.c!; i++) count++;
      break;
    case 'twoLoops':
      for (let i = 0; i < n; i++) count++;
      for (let j = 0; j < n; j++) count++;
      break;
    case 'linearLog':
      for (let i = 0; i < n; i++) for (let j = 1; j < n; j *= 2) count++;
      break;
    case 'nestedConst':
      for (let i = 0; i < n; i++) for (let j = 0; j < d.c!; j++) count++;
      break;
    case 'triple':
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < j; k++) count++;
      break;
    case 'geometric':
      for (let i = 1; i < n; i *= 2) for (let j = 0; j < i; j++) count++;
      break;
    case 'harmonic':
      for (let i = 1; i <= n; i++) for (let j = 0; j < n; j += i) count++;
      break;
    case 'seq':
      for (const p of d.parts!) count += run(p, n);
      break;
  }
  return count;
}
/** The class read off measured growth: polynomial degree from n = 64 → 128, otherwise n = 2^10 → 2^16. */
export function measuredClass(d: Omit<LoopData, 'code' | 'n'>): number {
  const small = run(d, 128) / run(d, 64);
  if (small >= 6) return 5;
  if (small >= 3) return 4;
  const r = run(d, 65536) / run(d, 1024);
  if (r === 1) return 0;
  if (r < 8) return 1;
  if (r > 40 && r < 80) return 2;
  if (r >= 80 && r < 200) return 3;
  return -1;
}

const ceilDiv = (a: number, b: number) => Math.floor((a + b - 1) / b);
function draft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const base = { subcategory: SUB[L], difficulty: L };
  let d: Omit<LoopData, 'code' | 'n'>;
  if (L === 4) {
    const one = (): Omit<LoopData, 'code' | 'n'> => {
      const kind = rng.pick(BIGO_KINDS);
      return kind === 'constant' || kind === 'nestedConst'
        ? { kind, c: kind === 'constant' ? rng.int(5, 50) * 10 : rng.int(2, 9) * 10 }
        : kind === 'doubling' || kind === 'halving'
          ? { kind, k: rng.int(2, 3) }
          : kind === 'linearStep'
            ? { kind, a: rng.int(0, 3), s: rng.int(2, 5) }
            : kind === 'triangular'
              ? { kind, v: rng.int(0, 3) }
              : { kind };
    };
    d = one();
    if (rng.bool(0.65)) {
      // two blocks in sequence: the class of the sum is the larger class; both routes must agree
      const second = one();
      if (d.kind === 'constant' && second.kind === 'constant') return null;
      d = { kind: 'seq', parts: [d, second] };
    }
    const right = classOf(d);
    if (right !== measuredClass(d)) return null;
    const others = rng.shuffle(CLASSES.map((_, i) => i).filter((i) => i !== right)).slice(0, 3);
    const shown = [right, ...others].sort((a, b) => a - b);
    const options = shown.map((i) => CLASSES[i]);
    const code = codeOf(d);
    return {
      ...base,
      question: {
        latex: `\\begin{array}{c}${codeTex(code)}\\\\[6pt]${optionsTex(options)}\\end{array}`,
        plainText: `${code.map((l) => l.trim()).join(' | ')} — ${options.map((o) => o.text).join(' / ')}`,
        instructionKey: 'q.cplx.bigO',
      },
      data: { ...d, code } satisfies LoopData,
      answer: choice(options, shown.indexOf(right)),
      solutionSteps: [
        { k: `cplx.why.${d.kind}`, tex: COST_TEX[d.kind](d) },
        { k: 'result', tex: CLASSES[right].tex },
      ],
      canonical: `bigO|${JSON.stringify(d)}`, // the same code is one exercise, whatever options are shown
    };
  }
  let n: number;
  let steps: Step[];
  if (L === 1) {
    d = { kind: 'linearStep', a: rng.int(0, 5), s: rng.int(2, 7) };
    n = rng.int(20, 120);
    const cnt = ceilDiv(n - d.a!, d.s!);
    if (cnt < 3) return null;
    const last = d.a! + (cnt - 1) * d.s!;
    steps = [
      { k: 'cplx.values', tex: `i \\in \\{${d.a}, ${d.a! + d.s!}, \\ldots, ${last}\\}` },
      { k: 'result', tex: `\\left\\lceil \\frac{${n} - ${d.a}}{${d.s}} \\right\\rceil = ${cnt}` },
    ];
  } else if (L === 2) {
    d = { kind: 'triangular', v: rng.int(0, 3) };
    n = rng.int(6, 80);
    const inner = (i: number) => [n - i, i, n - i - 1, i + 1][d.v!];
    const plus = d.v === 0 || d.v === 3;
    const cnt = run(d, n);
    steps = [
      { k: 'cplx.inner', tex: `${inner(0)} + ${inner(1)} + \\cdots + ${inner(n - 1)}` },
      { k: 'result', tex: `\\frac{${n} \\cdot ${plus ? n + 1 : n - 1}}{2} = ${cnt}` },
    ];
  } else if (L === 3) {
    const kind = rng.pick(['doubling', 'halving'] as const);
    d = { kind, k: rng.int(2, 4) };
    n = rng.int(20, 5000);
    const seen: number[] = [];
    if (kind === 'doubling') for (let i = 1; i < n; i *= d.k!) seen.push(i);
    else for (let i = n; i > 1; i = Math.floor(i / d.k!)) seen.push(i);
    if (seen.length < 3) return null;
    steps = [
      { k: 'cplx.values', tex: `i \\in \\{${seen.join(', ')}\\}` },
      { k: 'result', tex: `${seen.length}` },
    ];
  } else {
    const kind = rng.pick(['geometric', 'harmonic'] as const);
    d = { kind };
    n = kind === 'geometric' ? rng.int(10, 3000) : rng.int(5, 14);
    const terms: number[] = [];
    if (kind === 'geometric') for (let i = 1; i < n; i *= 2) terms.push(i);
    else for (let i = 1; i <= n; i++) terms.push(ceilDiv(n, i));
    const cnt = terms.reduce((s, t) => s + t, 0);
    steps = [
      { k: kind === 'geometric' ? 'cplx.values' : 'cplx.inner', tex: terms.join(' + ') },
      { k: 'result', tex: `${cnt}` },
    ];
  }
  const code = codeOf(d);
  const cnt = run(d, n);
  return {
    ...base,
    question: {
      latex: `\\begin{array}{c}${codeTex(code)}\\\\[6pt] n = ${n}\\end{array}`,
      plainText: `${code.map((l) => l.trim()).join(' | ')} — n = ${n}`,
      instructionKey: 'q.cplx.count',
    },
    data: { ...d, n, code } satisfies LoopData,
    answer: value(cnt),
    solutionSteps: steps,
    canonical: `count|${JSON.stringify(d)}|${n}`,
  };
}

/** One line of reasoning per template, used as the Big-O step. */
const COST_TEX: Record<LoopKind, (d: Omit<LoopData, 'code' | 'n'>) => string> = {
  constant: (d) => `T(n) = ${d.c}`,
  doubling: (d) => `T(n) = \\lceil \\log_{${d.k}} n \\rceil`,
  halving: (d) => `T(n) \\approx \\log_{${d.k}} n`,
  linearStep: (d) => `T(n) \\approx \\frac{n}{${d.s}}`,
  twoLoops: () => `T(n) = n + n = 2n`,
  nestedConst: (d) => `T(n) = ${d.c}n`,
  linearLog: () => `T(n) = n \\lceil \\log_{2} n \\rceil`,
  triangular: () => `T(n) \\approx \\frac{n^{2}}{2}`,
  triple: () => `T(n) = n \\cdot \\frac{n(n - 1)}{2}`,
  geometric: () => `T(n) < 2n`,
  harmonic: () => `T(n) \\approx n \\ln n`,
  seq: (d) => `${d.parts!.map((p) => CLASSES[classOf(p)].tex).join(' + ')} = ${CLASSES[classOf(d)].tex}`,
};

export const complexityEngine: CategoryEngine = {
  id: 'CS11',
  version: '1.0.0',
  subcategories: Object.values(SUB),
  generate: draft,
  verify(ex: Exercise) {
    const d = ex.data as LoopData;
    const checks: [string, () => boolean][] = [['codeMatchesData', () => codeOf(d).join('\n') === d.code.join('\n')]];
    if (d.n === undefined) {
      const form = (ex.answer.value as { form: { options: ChoiceOption[] } }).form;
      checks.push(['measuredGrowth', () => form.options[choiceOf(ex)].tex === CLASSES[measuredClass(d)]?.tex]);
    } else checks.push(['loopsRun', () => run(d, d.n!) === valOf(ex)]);
    return runChecks('loop-run-growth@1', checks);
  },
};
