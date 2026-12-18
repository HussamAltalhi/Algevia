// Algevia 3.0 Release C (D-63, D-65): number-theory categories of the extension dataset 3.0.0 —
// C15 number bases, C16 modular arithmetic, C17 GCD and LCM (Euclid). Every final answer is one exact integer
// ({value}); every step carries its numbers in `p` and a TeX line that scripts/verify/verify_steps.py re-derives.
// The verifiers below use different methods from the generators (parseInt, brute-force search, divisor scans).
import type { Rng } from '../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../core/types.ts';
import { texParen } from '../../core/tex.ts';
import { runChecks, type CategoryEngine, type Draft } from './common.ts';

export const gcd = (a: number, b: number): number => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};
export const mod = (a: number, n: number) => ((a % n) + n) % n;
const value = (v: number) => ({ latex: String(v), plainText: String(v), value: { value: v } });

// ------------------------------------------------------------------ C15 number bases
const DIGITS = '0123456789ABCDEFGHIJ';
export interface BaseData {
  base: number;
  digits: string;
}
const BASE_LEVELS: Record<Difficulty, { sub: string; bases: number[]; len: [number, number] }> = {
  1: { sub: 'binary', bases: [2], len: [8, 10] },
  2: { sub: 'octal', bases: [8], len: [3, 4] },
  3: { sub: 'hexadecimal', bases: [16], len: [2, 3] },
  4: { sub: 'base3to7', bases: [3, 4, 5, 6, 7], len: [4, 6] },
  5: { sub: 'base9to13', bases: [9, 11, 12, 13], len: [4, 5] },
};
export const baseNumeralTex = (digits: string, base: number) => `\\left(\\mathtt{${digits}}\\right)_{${base}}`;

function baseDraft(rng: Rng, opts: GenOptions): Draft {
  const L = BASE_LEVELS[opts.difficulty];
  const base = rng.pick(L.bases);
  const len = rng.int(L.len[0], L.len[1]);
  const vals = Array.from({ length: len }, (_, i) => (i === 0 ? rng.int(1, base - 1) : rng.int(0, base - 1)));
  const digits = vals.map((d) => DIGITS[d]).join('');
  const powers = vals.map((_, i) => len - 1 - i);
  const terms = vals.map((d, i) => d * base ** powers[i]);
  const v = terms.reduce((s, t) => s + t, 0);
  const steps: Step[] = [
    { k: 'base.values', p: { base, digits }, tex: vals.join(',\\; ') },
    { k: 'base.expand', p: { base }, tex: vals.map((d, i) => `${d}\\cdot ${base}^{${powers[i]}}`).join(' + ') },
    { k: 'base.terms', tex: `= ${terms.join(' + ')}` },
    { k: 'result', tex: `= ${v}` },
  ];
  return {
    subcategory: L.sub,
    difficulty: opts.difficulty,
    question: {
      latex: baseNumeralTex(digits, base),
      plainText: `(${digits})_${base}`,
      instructionKey: 'q.base.toDecimal',
    },
    data: { base, digits } satisfies BaseData,
    answer: value(v),
    solutionSteps: steps,
    canonical: `${base}|${digits}`,
  };
}

export const baseEngine: CategoryEngine = {
  id: 'C15',
  version: '1.0.0',
  subcategories: Object.values(BASE_LEVELS).map((l) => l.sub),
  generate: (rng, opts) => baseDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as BaseData;
    const v = (ex.answer.value as { value: number }).value;
    return runChecks('positional-parse@1', [
      ['digitsBelowBase', () => [...d.digits].every((c) => DIGITS.indexOf(c) >= 0 && DIGITS.indexOf(c) < d.base)],
      ['leadingNonZero', () => d.digits[0] !== '0'],
      ['parseIntEqualsAnswer', () => parseInt(d.digits, d.base) === v],
      ['integerAnswer', () => Number.isSafeInteger(v)],
    ]);
  },
};

// ------------------------------------------------------------------ Euclid (shared by C16, C17)
export interface Division {
  a: number;
  b: number;
  q: number;
  r: number;
}
/** a = q·b + r repeated until the remainder is `stop` (0 for a gcd, 1 for an inverse). */
export function euclid(a: number, b: number, stop = 0): Division[] {
  const out: Division[] = [];
  for (;;) {
    const q = Math.floor(a / b);
    const r = a - q * b;
    out.push({ a, b, q, r });
    if (r === stop || r === 0) return out;
    [a, b] = [b, r];
  }
}
const divisionSteps = (ds: Division[]): Step[] =>
  ds.map((d) => ({ k: 'euclid.divide', p: { ...d }, tex: `${d.a} = ${d.q}\\cdot ${d.b} + ${d.r}` }));

/** Bézout coefficients s, t with s·a + t·n = 1 from the divisions of n by a (gcd = 1), by back-substitution. */
export function bezout(a: number, n: number): [number, number] {
  // extended Euclid on (n, a): track coefficients of n and a
  let [r0, r1] = [n, a];
  let [s0, s1] = [0, 1]; // coefficient of a
  let [t0, t1] = [1, 0]; // coefficient of n
  while (r1 !== 0) {
    const q = Math.floor(r0 / r1);
    [r0, r1] = [r1, r0 - q * r1];
    [s0, s1] = [s1, s0 - q * s1];
    [t0, t1] = [t1, t0 - q * t1];
  }
  if (r0 !== 1) throw new Error('not invertible');
  return [s0, t0];
}

// ------------------------------------------------------------------ C16 modular arithmetic
export interface ModData {
  kind: 'reduce' | 'product' | 'power' | 'inverse' | 'congruence';
  n: number;
  a: number;
  b?: number;
  k?: number;
}
const MOD_SUB: Record<Difficulty, ModData['kind']> = {
  1: 'reduce',
  2: 'product',
  3: 'power',
  4: 'inverse',
  5: 'congruence',
};
const pmod = (n: number) => `\\pmod{${n}}`;

function inverseSteps(a: number, n: number): { steps: Step[]; inv: number } {
  const ds = euclid(n, a, 1);
  const [s, t] = bezout(a, n);
  const inv = mod(s, n);
  const steps: Step[] = [
    ...divisionSteps(ds),
    { k: 'mod.bezout', p: { s, t }, tex: `1 = ${texParen(s)}\\cdot ${a} + ${texParen(t)}\\cdot ${n}` },
    {
      k: 'mod.inverse',
      p: { inv },
      tex: s === inv ? `${a}^{-1} \\equiv ${inv} ${pmod(n)}` : `${a}^{-1} \\equiv ${s} \\equiv ${inv} ${pmod(n)}`,
    },
  ];
  return { steps, inv };
}

function modDraft(rng: Rng, opts: GenOptions): Draft | null {
  const kind = MOD_SUB[opts.difficulty];
  let data: ModData;
  let steps: Step[];
  let v: number;
  let latex: string;
  let instructionKey: string;
  if (kind === 'reduce') {
    const n = rng.int(3, 19);
    const a = rng.int(20, 999);
    const q = Math.floor(a / n);
    v = a - q * n;
    data = { kind, n, a };
    latex = `${a} \\bmod ${n}`;
    instructionKey = 'q.mod.evaluate';
    steps = [
      { k: 'mod.divide', p: { a, n, q, r: v }, tex: `${a} = ${q}\\cdot ${n} + ${v}` },
      { k: 'result', tex: `${a} \\bmod ${n} = ${v}` },
    ];
  } else if (kind === 'product') {
    const n = rng.int(5, 23);
    const a = rng.int(12, 99);
    const b = rng.int(12, 99);
    const [ra, rb] = [a % n, b % n];
    const P = ra * rb;
    const q = Math.floor(P / n);
    v = P - q * n;
    data = { kind, n, a, b };
    latex = `\\left(${a}\\cdot ${b}\\right) \\bmod ${n}`;
    instructionKey = 'q.mod.evaluate';
    steps = [
      { k: 'mod.reduceEach', p: { ra, rb }, tex: `${a} \\equiv ${ra},\\quad ${b} \\equiv ${rb} ${pmod(n)}` },
      { k: 'mod.multiply', p: { P }, tex: `${ra}\\cdot ${rb} = ${P}` },
      { k: 'mod.divide', p: { a: P, n, q, r: v }, tex: `${P} = ${q}\\cdot ${n} + ${v}` },
      { k: 'result', tex: `\\left(${a}\\cdot ${b}\\right) \\bmod ${n} = ${v}` },
    ];
  } else if (kind === 'power') {
    const n = rng.int(7, 60);
    const a = rng.int(2, 40);
    const k = rng.int(5, 60);
    if (a % n === 0) return null;
    const exps: number[] = [];
    for (let e = 5; e >= 0; e--) if (k & (1 << e)) exps.push(e);
    const maxE = exps[0];
    const res: number[] = [a % n];
    steps = [
      { k: 'mod.powBits', p: { k }, tex: `${k} = ${exps.map((e) => `2^{${e}}`).join(' + ')}` },
      { k: 'mod.powBase', p: { r: res[0] }, tex: `${a}^{1} \\equiv ${res[0]} ${pmod(n)}` },
    ];
    for (let i = 1; i <= maxE; i++) {
      const prev = res[i - 1];
      const sq = prev * prev;
      res.push(sq % n);
      steps.push({
        k: 'mod.square',
        p: { i, prev, sq, r: res[i] },
        tex: `${a}^{${2 ** i}} \\equiv ${prev}^{2} = ${sq} \\equiv ${res[i]} ${pmod(n)}`,
      });
    }
    const factors = exps.map((e) => res[e]);
    const prod = factors.reduce((s, f) => s * f, 1);
    v = prod % n;
    steps.push({
      k: 'mod.combine',
      p: { prod },
      tex:
        factors.length === 1
          ? `${a}^{${k}} \\equiv ${v} ${pmod(n)}`
          : `${a}^{${k}} \\equiv ${factors.join('\\cdot ')} = ${prod} \\equiv ${v} ${pmod(n)}`,
    });
    steps.push({ k: 'result', tex: `${a}^{${k}} \\bmod ${n} = ${v}` });
    data = { kind, n, a, k };
    latex = `${a}^{${k}} \\bmod ${n}`;
    instructionKey = 'q.mod.evaluate';
  } else {
    const n = rng.int(11, 97);
    const a = rng.int(2, n - 1);
    if (gcd(a, n) !== 1) return null;
    const inv = inverseSteps(a, n);
    if (kind === 'inverse') {
      v = inv.inv;
      const P = a * v;
      const q = Math.floor(P / n);
      steps = [
        ...inv.steps,
        { k: 'mod.check', p: { P, q }, tex: `${a}\\cdot ${v} = ${P} = ${q}\\cdot ${n} + 1` },
        { k: 'result', tex: `${a}^{-1} \\bmod ${n} = ${v}` },
      ];
      data = { kind, n, a };
      latex = `${a}^{-1} \\bmod ${n}`;
      instructionKey = 'q.mod.inverse';
    } else {
      const b = rng.int(1, n - 1);
      const P = inv.inv * b;
      v = P % n;
      const P2 = a * v;
      const q = Math.floor(P2 / n);
      if (P2 - q * n !== b) return null;
      steps = [
        ...inv.steps,
        { k: 'mod.solveX', p: { P }, tex: `x \\equiv ${inv.inv}\\cdot ${b} = ${P} \\equiv ${v} ${pmod(n)}` },
        { k: 'mod.check', p: { P: P2, q }, tex: `${a}\\cdot ${v} = ${P2} = ${q}\\cdot ${n} + ${b}` },
        { k: 'result', tex: `x = ${v}` },
      ];
      data = { kind, n, a, b };
      latex = `${a}x \\equiv ${b} ${pmod(n)}`;
      instructionKey = 'q.mod.congruence';
    }
  }
  return {
    subcategory: kind,
    difficulty: opts.difficulty,
    question: { latex, plainText: latex.replace(/\\[a-z]+|[{}]/g, ' ').replace(/\s+/g, ' '), instructionKey },
    data,
    answer: value(v),
    solutionSteps: steps,
    canonical: JSON.stringify(data),
  };
}

/** Brute force: a^k mod n by k single multiplications (no squaring), x by search over 0..n−1. */
function modBrute(d: ModData): number {
  if (d.kind === 'reduce') return mod(d.a, d.n);
  if (d.kind === 'product') return mod(d.a * d.b!, d.n);
  if (d.kind === 'power') {
    let r = 1;
    for (let i = 0; i < d.k!; i++) r = (r * d.a) % d.n;
    return r;
  }
  const target = d.kind === 'inverse' ? 1 : d.b!;
  const xs: number[] = [];
  for (let x = 0; x < d.n; x++) if ((d.a * x) % d.n === target) xs.push(x);
  return xs.length === 1 ? xs[0] : NaN;
}

export const modEngine: CategoryEngine = {
  id: 'C16',
  version: '1.0.0',
  subcategories: Object.values(MOD_SUB),
  generate: (rng, opts) => modDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as ModData;
    const v = (ex.answer.value as { value: number }).value;
    return runChecks('modular-search@1', [
      ['modulusAtLeast2', () => d.n >= 2],
      ['answerInRange', () => Number.isSafeInteger(v) && v >= 0 && v < d.n],
      ['bruteForceUnique', () => modBrute(d) === v],
    ]);
  },
};

// ------------------------------------------------------------------ C17 GCD and LCM
export interface GcdData {
  kind: 'gcd' | 'lcm';
  nums: number[];
}
const GCD_LEVELS: Record<Difficulty, { sub: string; kind: GcdData['kind']; count: 2 | 3; range: [number, number] }> = {
  1: { sub: 'gcdTwoDigit', kind: 'gcd', count: 2, range: [12, 99] },
  2: { sub: 'gcdThreeDigit', kind: 'gcd', count: 2, range: [100, 999] },
  3: { sub: 'lcmTwo', kind: 'lcm', count: 2, range: [6, 120] },
  4: { sub: 'gcdThree', kind: 'gcd', count: 3, range: [60, 600] },
  5: { sub: 'lcmThree', kind: 'lcm', count: 3, range: [4, 60] },
};
export const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;
const gcdTex = (xs: number[]) => `\\gcd(${xs.join(', ')})`;
const lcmTex = (xs: number[]) => `\\operatorname{lcm}(${xs.join(', ')})`;

/** Euclid on two numbers (larger first) and the gcd line. */
function gcdSteps(x: number, y: number): { steps: Step[]; g: number } {
  const [a, b] = x >= y ? [x, y] : [y, x];
  const ds = euclid(a, b);
  const g = ds[ds.length - 1].b;
  return { steps: [...divisionSteps(ds), { k: 'euclid.gcd', p: { g }, tex: `${gcdTex([x, y])} = ${g}` }], g };
}
function lcmSteps(x: number, y: number): { steps: Step[]; l: number } {
  const { steps, g } = gcdSteps(x, y);
  const P = x * y;
  const l = P / g;
  steps.push({
    k: 'lcm.formula',
    p: { P, l },
    tex: `${lcmTex([x, y])} = \\frac{${x}\\cdot ${y}}{${g}} = \\frac{${P}}{${g}} = ${l}`,
  });
  return { steps, l };
}

function gcdDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = GCD_LEVELS[opts.difficulty];
  let nums: number[];
  if (L.kind === 'gcd') {
    // a common factor most of the time, so the answer is not always 1
    const g = rng.bool(0.8) ? rng.int(2, Math.floor(L.range[1] / 8)) : 1;
    nums = Array.from({ length: L.count }, () => g * rng.int(Math.ceil(L.range[0] / g), Math.floor(L.range[1] / g)));
  } else nums = Array.from({ length: L.count }, () => rng.int(L.range[0], L.range[1]));
  if (new Set(nums).size !== nums.length || nums.some((x) => x < L.range[0] || x > L.range[1])) return null;
  let steps: Step[];
  let v: number;
  if (L.kind === 'gcd') {
    const first = gcdSteps(nums[0], nums[1]);
    steps = first.steps;
    v = first.g;
    if (L.count === 3) {
      steps.push({ k: 'euclid.three', p: { g: first.g }, tex: `${gcdTex(nums)} = ${gcdTex([first.g, nums[2]])}` });
      const second = gcdSteps(first.g, nums[2]);
      steps.push(...second.steps);
      v = second.g;
    }
    steps.push({ k: 'result', tex: `${gcdTex(nums)} = ${v}` });
  } else {
    const first = lcmSteps(nums[0], nums[1]);
    steps = first.steps;
    v = first.l;
    if (L.count === 3) {
      steps.push({ k: 'lcm.three', p: { l: first.l }, tex: `${lcmTex(nums)} = ${lcmTex([first.l, nums[2]])}` });
      const second = lcmSteps(first.l, nums[2]);
      steps.push(...second.steps);
      v = second.l;
    }
    steps.push({ k: 'result', tex: `${lcmTex(nums)} = ${v}` });
  }
  const latex = L.kind === 'gcd' ? gcdTex(nums) : lcmTex(nums);
  return {
    subcategory: L.sub,
    difficulty: opts.difficulty,
    question: { latex, plainText: `${L.kind}(${nums.join(', ')})`, instructionKey: 'q.gcd.evaluate' },
    data: { kind: L.kind, nums } satisfies GcdData,
    answer: value(v),
    solutionSteps: steps,
    canonical: `${L.kind}|${[...nums].sort((a, b) => a - b).join(',')}`,
  };
}

export const gcdEngine: CategoryEngine = {
  id: 'C17',
  version: '1.0.0',
  subcategories: Object.values(GCD_LEVELS).map((l) => l.sub),
  generate: (rng, opts) => gcdDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as GcdData;
    const v = (ex.answer.value as { value: number }).value;
    // gcd: the largest number dividing all (scan down); lcm: the smallest positive multiple of the largest number
    // that every number divides (scan up)
    const scanGcd = () => {
      for (let k = Math.min(...d.nums); k >= 1; k--) if (d.nums.every((x) => x % k === 0)) return k;
      return 0;
    };
    const scanLcm = () => {
      const m = Math.max(...d.nums);
      for (let k = m; k <= d.nums.reduce((p, x) => p * x, 1); k += m) if (d.nums.every((x) => k % x === 0)) return k;
      return 0;
    };
    return runChecks('divisor-scan@1', [
      ['positiveIntegers', () => d.nums.every((x) => Number.isSafeInteger(x) && x > 0)],
      ['scanEqualsAnswer', () => (d.kind === 'gcd' ? scanGcd() : scanLcm()) === v],
    ]);
  },
};
