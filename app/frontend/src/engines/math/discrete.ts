// Algevia 3.0 Release C (D-63, D-65): C18 combinatorics, C19 eigenvalues, C20 inclusion–exclusion (extension
// dataset 3.0.0). Exact integer answers: {value} or, for eigenvalues, {values} in ascending order. Steps carry their
// numbers in `p` and TeX that scripts/verify/verify_steps.py re-derives; verify() uses different methods
// (Pascal's triangle, det(A − λI) = 0, explicit sets and brute-force counting).
import { Rat } from '../../core/rational.ts';
import type { Rng } from '../../core/rng.ts';
import { det as detM, mat } from '../../core/matrix.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../core/types.ts';
import { texMatrix, texParen } from '../../core/tex.ts';
import { runChecks, type CategoryEngine, type Draft } from './common.ts';

const value = (v: number) => ({ latex: String(v), plainText: String(v), value: { value: v } });
const fact = (n: number): number => (n <= 1 ? 1 : n * fact(n - 1));
const fallingProduct = (from: number, count: number) => Array.from({ length: count }, (_, i) => from - i);
export const binom = (n: number, r: number): number => {
  if (r < 0 || r > n) return 0;
  let v = 1;
  for (let i = 1; i <= r; i++) v = (v * (n - r + i)) / i;
  return Math.round(v);
};

// ------------------------------------------------------------------ C18 combinatorics
export interface CombData {
  kind: 'factorialQuotient' | 'permutations' | 'combinations' | 'arrangements' | 'atLeastOne';
  n: number;
  r?: number;
  m?: number;
  w?: number;
  counts?: number[];
  /** arrangements: the letters as shown */
  word?: string;
}
const COMB_SUB: Record<Difficulty, CombData['kind']> = {
  1: 'factorialQuotient',
  2: 'permutations',
  3: 'combinations',
  4: 'arrangements',
  5: 'atLeastOne',
};
const LETTERS = 'ABCDE';
export const COMB_FORMULA = {
  perm: 'P(n, r) = \\frac{n!}{(n-r)!}',
  comb: '\\binom{n}{r} = \\frac{n!}{r!\\,(n-r)!}',
  atLeastOne: '\\binom{m + w}{r} - \\binom{m}{r}',
};

function combDraft(rng: Rng, opts: GenOptions): Draft | null {
  const kind = COMB_SUB[opts.difficulty];
  const steps: Step[] = [];
  let data: CombData;
  let v: number;
  let latex: string;
  let instructionKey = 'q.comb.evaluate';
  if (kind === 'factorialQuotient') {
    const n = rng.int(5, 30);
    const m = n - rng.int(1, 4);
    const fs = fallingProduct(n, n - m);
    v = fs.reduce((p, x) => p * x, 1);
    data = { kind, n, m };
    latex = `\\frac{${n}!}{${m}!}`;
    steps.push({ k: 'comb.cancel', p: { n, m }, tex: fs.join('\\cdot ') }, { k: 'result', tex: `= ${v}` });
  } else if (kind === 'permutations') {
    const n = rng.int(6, 45);
    const r = rng.int(2, 4);
    const fs = fallingProduct(n, r);
    v = fs.reduce((p, x) => p * x, 1);
    data = { kind, n, r };
    latex = `P(${n}, ${r})`;
    steps.push(
      { k: 'comb.permFormula', tex: COMB_FORMULA.perm },
      { k: 'comb.cancel', p: { n, m: n - r }, tex: fs.join('\\cdot ') },
      { k: 'result', tex: `= ${v}` },
    );
  } else if (kind === 'combinations') {
    const n = rng.int(6, 40);
    const r = rng.int(2, Math.min(6, Math.floor(n / 2)));
    const num = fallingProduct(n, r);
    const den = fallingProduct(r, r);
    const N = num.reduce((p, x) => p * x, 1);
    const D = den.reduce((p, x) => p * x, 1);
    v = N / D;
    data = { kind, n, r };
    latex = `\\binom{${n}}{${r}}`;
    steps.push(
      { k: 'comb.combFormula', tex: COMB_FORMULA.comb },
      { k: 'comb.fraction', p: { n, r }, tex: `\\frac{${num.join('\\cdot ')}}{${den.join('\\cdot ')}}` },
      { k: 'comb.evaluate', p: { N, D }, tex: `= \\frac{${N}}{${D}}` },
      { k: 'result', tex: `= ${v}` },
    );
  } else if (kind === 'arrangements') {
    const parts = rng.int(2, 5);
    const counts = Array.from({ length: parts }, () => rng.int(1, 5)).sort((a, b) => b - a);
    const n = counts.reduce((s, c) => s + c, 0);
    if (n < 5 || n > 14 || counts.every((c) => c === 1)) return null;
    const word = rng.shuffle(counts.flatMap((c, i) => Array(c).fill(LETTERS[i]) as string[])).join('');
    const facts = counts.map(fact);
    v = fact(n) / facts.reduce((p, x) => p * x, 1);
    data = { kind, n, counts, word };
    latex = `\\mathtt{${word}}`;
    instructionKey = 'q.comb.arrangements';
    steps.push(
      {
        k: 'comb.counts',
        p: { n },
        tex: `n = ${n};\\; ${counts.map((c, i) => `\\mathtt{${LETTERS[i]}}: ${c}`).join(',\\; ')}`,
      },
      { k: 'comb.multiFormula', tex: `\\frac{${n}!}{${counts.map((c) => `${c}!`).join('\\,')}}` },
      { k: 'comb.factorials', tex: `= \\frac{${fact(n)}}{${facts.join('\\cdot ')}}` },
      { k: 'result', tex: `= ${v}` },
    );
  } else {
    const m = rng.int(3, 12);
    const w = rng.int(3, 12);
    const r = rng.int(3, Math.min(5, m));
    const total = binom(m + w, r);
    const none = binom(m, r);
    v = total - none;
    data = { kind, n: m + w, m, w, r };
    latex = `m = ${m},\\; w = ${w},\\; r = ${r}`;
    instructionKey = 'q.comb.atLeastOne';
    steps.push(
      { k: 'comb.complement', tex: COMB_FORMULA.atLeastOne },
      { k: 'comb.substitute', tex: `\\binom{${m + w}}{${r}} - \\binom{${m}}{${r}}` },
      { k: 'comb.values', p: { total, none }, tex: `= ${total} - ${none}` },
      { k: 'result', tex: `= ${v}` },
    );
  }
  if (!Number.isSafeInteger(v) || v <= 0) return null;
  return {
    subcategory: kind,
    difficulty: opts.difficulty,
    question: { latex, plainText: latex, instructionKey },
    data,
    answer: value(v),
    solutionSteps: steps,
    // arrangements: the same letter counts are the same problem whatever the order of the letters
    canonical: kind === 'arrangements' ? `arrangements|${data.counts!.join(',')}` : JSON.stringify(data),
  };
}

/** Pascal's triangle (additions only), independent of the multiplicative formula. */
function pascal(n: number): number[][] {
  const t: number[][] = [[1]];
  for (let i = 1; i <= n; i++)
    t.push(Array.from({ length: i + 1 }, (_, j) => (t[i - 1][j - 1] ?? 0) + (t[i - 1][j] ?? 0)));
  return t;
}
function combCheck(d: CombData): number {
  if (d.kind === 'factorialQuotient') {
    let p = 1n;
    for (let i = d.m! + 1; i <= d.n; i++) p *= BigInt(i);
    return Number(p);
  }
  if (d.kind === 'permutations') return pascal(d.n)[d.n][d.r!] * Number(fact(d.r!));
  if (d.kind === 'combinations') return pascal(d.n)[d.n][d.r!];
  if (d.kind === 'arrangements') {
    // multinomial as a product of binomials: C(n, c1)·C(n − c1, c2)·…
    const t = pascal(d.n);
    let left = d.n;
    let p = 1;
    for (const c of d.counts!) {
      p *= t[left][c];
      left -= c;
    }
    return p;
  }
  // at least one woman = Σ_{k ≥ 1} C(w, k)·C(m, r − k)
  const t = pascal(Math.max(d.m!, d.w!));
  let s = 0;
  for (let k = 1; k <= d.r!; k++) s += (t[d.w!][k] ?? 0) * (t[d.m!][d.r! - k] ?? 0);
  return s;
}

export const combEngine: CategoryEngine = {
  id: 'C18',
  version: '1.0.0',
  subcategories: Object.values(COMB_SUB),
  generate: (rng, opts) => combDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as CombData;
    const v = (ex.answer.value as { value: number }).value;
    return runChecks('pascal-count@1', [
      ['positiveInteger', () => Number.isSafeInteger(v) && v > 0],
      [
        'wordMatchesCounts',
        () =>
          d.kind !== 'arrangements' ||
          d.counts!.every((c, i) => [...d.word!].filter((x) => x === LETTERS[i]).length === c),
      ],
      ['independentCount', () => combCheck(d) === v],
    ]);
  },
};

// ------------------------------------------------------------------ C19 eigenvalues
export interface EigData {
  A: number[][];
  kind: 'triangular' | 'general' | 'block';
}
const EIG_LEVELS: Record<Difficulty, { sub: string; kind: EigData['kind']; lam: number; entry: number }> = {
  1: { sub: 'triangular2x2', kind: 'triangular', lam: 9, entry: 9 },
  2: { sub: 'general2x2Small', kind: 'general', lam: 5, entry: 9 },
  3: { sub: 'general2x2', kind: 'general', lam: 9, entry: 15 },
  4: { sub: 'general2x2Large', kind: 'general', lam: 12, entry: 25 },
  5: { sub: 'block3x3', kind: 'block', lam: 6, entry: 9 },
};
const divisorsWithin = (x: number, max: number) => {
  const out: number[] = [];
  for (let d = 1; d <= Math.min(Math.abs(x), max); d++) if (x % d === 0) out.push(d, -d);
  return out;
};
/** A 2×2 integer matrix with integer eigenvalues l1, l2 and both off-diagonal entries non-zero. */
function general2(rng: Rng, lam: number, entry: number): number[][] | null {
  const l1 = rng.int(-lam, lam);
  const l2 = rng.int(-lam, lam);
  const a = rng.int(-entry, entry);
  const d = l1 + l2 - a;
  const bc = a * d - l1 * l2;
  if (Math.abs(d) > entry || bc === 0) return null;
  const bs = divisorsWithin(bc, entry).filter((b) => Math.abs(bc / b) <= entry);
  if (!bs.length) return null;
  const b = rng.pick(bs);
  return [
    [a, b],
    [bc / b, d],
  ];
}
export const lambdaTerm = (x: number) => `${x} - \\lambda`;
/** λ² − Tλ + D = 0, written without zero terms or unit coefficients. */
export function charPolyTex(T: number, D: number): string {
  let s = '\\lambda^{2}';
  if (T !== 0) s += ` ${T > 0 ? '-' : '+'} ${Math.abs(T) === 1 ? '' : Math.abs(T)}\\lambda`;
  if (D !== 0) s += ` ${D > 0 ? '+' : '-'} ${Math.abs(D)}`;
  return `${s} = 0`;
}
function quadSteps(B: number[][], name: 'A' | 'B'): { steps: Step[]; roots: number[] } | null {
  const [[a, b], [c, d]] = B;
  const T = a + d;
  const D = a * d - b * c;
  const disc = T * T - 4 * D;
  const s = Math.round(Math.sqrt(disc));
  if (disc < 0 || s * s !== disc || (T + s) % 2 !== 0) return null;
  const roots = [(T - s) / 2, (T + s) / 2];
  return {
    roots,
    steps: [
      { k: 'eig.trace', p: { T }, tex: `\\operatorname{tr} ${name} = ${a} + ${texParen(d)} = ${T}` },
      {
        k: 'eig.det',
        p: { D },
        tex: `\\det ${name} = ${texParen(a)}\\cdot ${texParen(d)} - ${texParen(b)}\\cdot ${texParen(c)} = ${D}`,
      },
      { k: 'eig.charPoly', p: { T, D }, tex: charPolyTex(T, D) },
      { k: 'eig.discriminant', p: { disc }, tex: `\\Delta = ${texParen(T)}^{2} - 4\\cdot ${texParen(D)} = ${disc}` },
      { k: 'eig.roots', p: { s }, tex: `\\lambda = \\frac{${T} \\pm ${s}}{2}` },
    ],
  };
}
const eigResult = (xs: number[]) => xs.map((x, i) => `\\lambda_{${i + 1}} = ${x}`).join(',\\; ');

function eigDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = EIG_LEVELS[opts.difficulty];
  let A: number[][];
  let steps: Step[] = [{ k: 'eig.charEq', tex: '\\det(A - \\lambda I) = 0' }];
  let values: number[];
  if (L.kind === 'triangular') {
    const a = rng.int(-L.lam, L.lam);
    const d = rng.int(-L.lam, L.lam);
    const x = rng.nonzero(-L.entry, L.entry);
    A = rng.bool()
      ? [
          [a, x],
          [0, d],
        ]
      : [
          [a, 0],
          [x, d],
        ];
    values = [a, d].sort((p, q) => p - q);
    steps.push({
      k: 'eig.triangular',
      tex: `\\det(A - \\lambda I) = \\left(${lambdaTerm(a)}\\right)\\left(${lambdaTerm(d)}\\right)`,
    });
  } else if (L.kind === 'general') {
    const B = general2(rng, L.lam, L.entry);
    if (!B) return null;
    const q = quadSteps(B, 'A');
    if (!q) return null;
    A = B;
    values = q.roots;
    steps.push(...q.steps);
  } else {
    const B = general2(rng, L.lam, L.entry);
    if (!B) return null;
    const q = quadSteps(B, 'B');
    if (!q) return null;
    const a = rng.int(-L.lam, L.lam);
    A = [
      [a, rng.int(-5, 5), rng.int(-5, 5)],
      [0, B[0][0], B[0][1]],
      [0, B[1][0], B[1][1]],
    ];
    values = [a, ...q.roots].sort((p, r) => p - r);
    steps.push(
      {
        k: 'eig.expandCol',
        p: { a },
        tex: `\\det(A - \\lambda I) = \\left(${lambdaTerm(a)}\\right)\\cdot \\det(B - \\lambda I),\\quad B = ${texMatrix(B)}`,
      },
      ...q.steps,
    );
  }
  steps = [...steps, { k: 'result', tex: eigResult(values) }];
  return {
    subcategory: L.sub,
    difficulty: opts.difficulty,
    question: {
      latex: `A = ${texMatrix(A)}`,
      plainText: `A = ${JSON.stringify(A)}`,
      instructionKey: 'q.eig.values',
    },
    data: { A, kind: L.kind } satisfies EigData,
    answer: {
      latex: eigResult(values),
      plainText: values.join(', '),
      value: { values },
    },
    solutionSteps: steps,
    canonical: JSON.stringify(A),
    handwritingCells: A.length * A.length,
  };
}

export const eigEngine: CategoryEngine = {
  id: 'C19',
  version: '1.0.0',
  subcategories: Object.values(EIG_LEVELS).map((l) => l.sub),
  generate: (rng, opts) => eigDraft(rng, opts),
  verify(ex: Exercise) {
    const { A } = ex.data as EigData;
    const xs = (ex.answer.value as { values: number[] }).values;
    const n = A.length;
    const shifted = (l: number) => mat(A.map((r, i) => r.map((x, j) => (i === j ? x - l : x))));
    // the multiset must match: trace = Σλ, det = Πλ and, for 3×3, the sum of the principal 2×2 minors = Σ λiλj
    const minors2 = () => {
      let s = 0;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) s += A[i][i] * A[j][j] - A[i][j] * A[j][i];
      return s;
    };
    const pairs = () => {
      let s = 0;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) s += xs[i] * xs[j];
      return s;
    };
    return runChecks('characteristic-roots@1', [
      ['countMatchesSize', () => xs.length === n && xs.every(Number.isSafeInteger)],
      ['ascending', () => xs.every((x, i) => i === 0 || xs[i - 1] <= x)],
      ['detAminusLambdaIZero', () => xs.every((l) => detM(shifted(l)).eq(Rat.ZERO))],
      ['traceEqualsSum', () => A.reduce((s, r, i) => s + r[i], 0) === xs.reduce((s, x) => s + x, 0)],
      ['detEqualsProduct', () => detM(mat(A)).eq(Rat.of(xs.reduce((p, x) => p * x, 1)))],
      ['minorsEqualPairs', () => n === 2 || minors2() === pairs()],
    ]);
  },
};

// ------------------------------------------------------------------ C20 inclusion–exclusion
export interface SetsData {
  kind: 'union2' | 'intersection2' | 'union3' | 'neither' | 'divisible';
  /** given values, by name: A, B, C, AB, AC, BC, ABC, AuB, U, N, divisors */
  given: Record<string, number | number[]>;
}
const SETS_SUB: Record<Difficulty, SetsData['kind']> = {
  1: 'union2',
  2: 'intersection2',
  3: 'union3',
  4: 'neither',
  5: 'divisible',
};
export const SETS_FORMULA = {
  union2: '|A \\cup B| = |A| + |B| - |A \\cap B|',
  intersection2: '|A \\cap B| = |A| + |B| - |A \\cup B|',
  union3: '|A \\cup B \\cup C| = |A| + |B| + |C| - |A \\cap B| - |A \\cap C| - |B \\cap C| + |A \\cap B \\cap C|',
  divisible: '|A_1 \\cup A_2 \\cup A_3| = \\sum |A_i| - \\sum |A_i \\cap A_j| + |A_1 \\cap A_2 \\cap A_3|',
};
const SETS_INSTRUCTION: Record<SetsData['kind'], string> = {
  union2: 'q.sets.union',
  intersection2: 'q.sets.intersection',
  union3: 'q.sets.unionThree',
  neither: 'q.sets.neither',
  divisible: 'q.sets.divisible',
};
const PRIMES = [2, 3, 5, 7, 11, 13];
export const floorTex = (N: number, d: number) => `\\left\\lfloor \\frac{${N}}{${d}} \\right\\rfloor`;
const SET_NAME: Record<string, string> = {
  A: '|A|',
  B: '|B|',
  C: '|C|',
  AB: '|A \\cap B|',
  AC: '|A \\cap C|',
  BC: '|B \\cap C|',
  ABC: '|A \\cap B \\cap C|',
  AuB: '|A \\cup B|',
  U: '|U|',
};
export const givenTex = (g: Record<string, number | number[]>, keys: string[]) =>
  keys.map((k) => `${SET_NAME[k]} = ${g[k] as number}`).join(',\\; ');

function setsDraft(rng: Rng, opts: GenOptions): Draft | null {
  const kind = SETS_SUB[opts.difficulty];
  const steps: Step[] = [];
  let given: SetsData['given'];
  let keys: string[];
  let v: number;
  const instructionKey = SETS_INSTRUCTION[kind];
  if (kind === 'divisible') {
    const divisors = rng
      .shuffle(PRIMES.slice())
      .slice(0, 3)
      .sort((a, b) => a - b);
    const N = rng.int(100, 2000);
    given = { N, divisors };
    const [p, q, r] = divisors;
    const ds = [p, q, r, p * q, p * r, q * r, p * q * r];
    const ks = ds.map((d) => Math.floor(N / d));
    steps.push({ k: 'sets.formula', tex: SETS_FORMULA.divisible });
    ds.forEach((d, i) => steps.push({ k: 'sets.floor', p: { N, d, k: ks[i] }, tex: `${floorTex(N, d)} = ${ks[i]}` }));
    v = ks[0] + ks[1] + ks[2] - ks[3] - ks[4] - ks[5] + ks[6];
    steps.push(
      { k: 'sets.substitute', tex: `= ${ks[0]} + ${ks[1]} + ${ks[2]} - ${ks[3]} - ${ks[4]} - ${ks[5]} + ${ks[6]}` },
      { k: 'result', tex: `= ${v}` },
    );
    const latex = `N = ${N};\\quad ${divisors.join(',\\; ')}`;
    return {
      subcategory: kind,
      difficulty: opts.difficulty,
      question: { latex, plainText: `N = ${N}; ${divisors.join(', ')}`, instructionKey },
      data: { kind, given } satisfies SetsData,
      answer: value(v),
      solutionSteps: steps,
      canonical: `${kind}|${N}|${divisors.join(',')}`,
    };
  }
  // Venn regions (non-negative), from which every given value is derived, so the data is always consistent
  const reg = () => rng.int(1, opts.difficulty >= 3 ? 30 : 60);
  if (kind === 'union3') {
    const [a, b, c, ab, ac, bc, abc] = Array.from({ length: 7 }, reg);
    given = {
      A: a + ab + ac + abc,
      B: b + ab + bc + abc,
      C: c + ac + bc + abc,
      AB: ab + abc,
      AC: ac + abc,
      BC: bc + abc,
      ABC: abc,
    };
    keys = ['A', 'B', 'C', 'AB', 'AC', 'BC', 'ABC'];
    v = a + b + c + ab + ac + bc + abc;
    const g = given as Record<string, number>;
    steps.push(
      { k: 'sets.formula', tex: SETS_FORMULA.union3 },
      { k: 'sets.substitute', tex: `= ${g.A} + ${g.B} + ${g.C} - ${g.AB} - ${g.AC} - ${g.BC} + ${g.ABC}` },
      { k: 'result', tex: `= ${v}` },
    );
  } else {
    const [a, b, ab] = [reg(), reg(), reg()];
    const AuB = a + b + ab;
    const A = a + ab;
    const B = b + ab;
    if (kind === 'union2') {
      given = { A, B, AB: ab };
      keys = ['A', 'B', 'AB'];
      v = AuB;
      steps.push(
        { k: 'sets.formula', tex: SETS_FORMULA.union2 },
        { k: 'sets.substitute', tex: `= ${A} + ${B} - ${ab}` },
        { k: 'result', tex: `= ${v}` },
      );
    } else if (kind === 'intersection2') {
      given = { A, B, AuB };
      keys = ['A', 'B', 'AuB'];
      v = ab;
      steps.push(
        { k: 'sets.formula', tex: SETS_FORMULA.intersection2 },
        { k: 'sets.substitute', tex: `= ${A} + ${B} - ${AuB}` },
        { k: 'result', tex: `= ${v}` },
      );
    } else {
      const outside = rng.int(0, 80);
      const U = AuB + outside;
      given = { U, A, B, AB: ab };
      keys = ['U', 'A', 'B', 'AB'];
      v = outside;
      steps.push(
        { k: 'sets.formula', tex: SETS_FORMULA.union2 },
        { k: 'sets.substitute', tex: `= ${A} + ${B} - ${ab} = ${AuB}` },
        { k: 'sets.complement', p: { AuB }, tex: `|U| - |A \\cup B| = ${U} - ${AuB}` },
        { k: 'result', tex: `= ${v}` },
      );
    }
  }
  return {
    subcategory: kind,
    difficulty: opts.difficulty,
    question: { latex: givenTex(given, keys), plainText: JSON.stringify(given), instructionKey },
    data: { kind, given } satisfies SetsData,
    answer: value(v),
    solutionSteps: steps,
    canonical: `${kind}|${keys.map((k) => given[k] as number).join(',')}`,
  };
}

/** Builds explicit sets of integers from the given sizes (region by region) and counts with real set operations;
 * the divisibility case is counted by testing every integer from 1 to N. */
function setsCheck(d: SetsData): number {
  const g = d.given as Record<string, number>;
  if (d.kind === 'divisible') {
    const ds = d.given.divisors as number[];
    let n = 0;
    for (let x = 1; x <= g.N; x++) if (ds.some((p) => x % p === 0)) n++;
    return n;
  }
  let next = 0;
  const block = (size: number) => {
    if (!(size >= 0)) throw new Error('negative region');
    return Array.from({ length: size }, () => next++);
  };
  if (d.kind === 'union3') {
    const abc = block(g.ABC);
    const ab = block(g.AB - g.ABC);
    const ac = block(g.AC - g.ABC);
    const bc = block(g.BC - g.ABC);
    const A = new Set([...abc, ...ab, ...ac, ...block(g.A - g.AB - g.AC + g.ABC)]);
    const B = new Set([...abc, ...ab, ...bc, ...block(g.B - g.AB - g.BC + g.ABC)]);
    const C = new Set([...abc, ...ac, ...bc, ...block(g.C - g.AC - g.BC + g.ABC)]);
    return new Set([...A, ...B, ...C]).size;
  }
  const ab = d.kind === 'intersection2' ? g.A + g.B - g.AuB : g.AB;
  const both = block(ab);
  const A = new Set([...both, ...block(g.A - ab)]);
  const B = new Set([...both, ...block(g.B - ab)]);
  const union = new Set([...A, ...B]);
  if (d.kind === 'union2') return union.size;
  if (d.kind === 'intersection2') {
    if (union.size !== g.AuB) throw new Error('inconsistent');
    return [...A].filter((x) => B.has(x)).length;
  }
  const U = new Set([...union, ...block(g.U - union.size)]);
  return [...U].filter((x) => !union.has(x)).length;
}

export const setsEngine: CategoryEngine = {
  id: 'C20',
  version: '1.0.0',
  subcategories: Object.values(SETS_SUB),
  generate: (rng, opts) => setsDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as SetsData;
    const v = (ex.answer.value as { value: number }).value;
    return runChecks('explicit-sets@1', [
      ['nonNegativeInteger', () => Number.isSafeInteger(v) && v >= 0],
      ['explicitCount', () => setsCheck(d) === v],
    ]);
  },
};
