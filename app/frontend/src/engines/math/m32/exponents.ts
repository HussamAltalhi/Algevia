// Algevia 3.5 Release O (D-77): C25 exponents and logarithms — rational powers, exact logarithms, exponential equations
// with a common base, the laws of logarithms and logarithmic equations; exact rational answers (answer form "num").
// Purpose: move between powers, roots and logarithms exactly. Prerequisites: integer powers, fractions, linear and
// quadratic equations. Levels: 1 rational powers b^(p/q) of perfect q-th powers, 2 exact logarithms log_b x = n/m,
// 3 exponential equations reduced to one base, 4 the product/quotient/power laws giving an integer, 5 logarithmic
// equations log_b(x + s) + log_b(x + t) = k whose second root is rejected by the domain.
// Independent check (TypeScript): the answer is substituted back by exact powers (v^q = b^p, b^v = x by integer powers,
// the bases re-decomposed by a perfect-power search, a brute-force integer search of the log equation's domain) and
// cross-checked with floating-point logarithms. scripts/verify/m32/c25.py re-derives every step and checks the answer
// with SymPy (exact powers, solveset, 50-digit logarithms).
import { Rat } from '../../../core/rational.ts';
import { QN, isqrt } from '../../../core/qfield.ts';
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../common.ts';
import type { Form } from '../../../learning/forms.ts';
import { numForm } from '../algebra.ts';

export interface ExpoData {
  kind: 'ratPower' | 'exactLog' | 'expEquation' | 'logLaws' | 'logEquation';
  /** ratPower: (bn/bd)^(en/ed) */
  bn?: number;
  bd?: number;
  en?: number;
  ed?: number;
  /** exactLog: log_{r^m} r^n with r = c/cd; expEquation: (c^m1)^(a1 x + b1) = (c^m2)^(a2 x + b2) */
  c?: number;
  cd?: number;
  m?: number;
  n?: number;
  m1?: number;
  a1?: number;
  b1?: number;
  m2?: number;
  a2?: number;
  b2?: number;
  /** logLaws: e·log_base x + log_base y − log_base z; logEquation: log_base(x + s) + log_base(x + t) = k */
  base?: number;
  e?: number;
  x?: number;
  y?: number;
  z?: number;
  k?: number;
  s?: number;
  t?: number;
}
const SUB: Record<Difficulty, ExpoData['kind']> = {
  1: 'ratPower',
  2: 'exactLog',
  3: 'expEquation',
  4: 'logLaws',
  5: 'logEquation',
};
const INSTRUCTION: Record<ExpoData['kind'], string> = {
  ratPower: 'q.expo.ratPower',
  exactLog: 'q.expo.exactLog',
  expEquation: 'q.expo.expEquation',
  logLaws: 'q.expo.logLaws',
  logEquation: 'q.expo.logEquation',
};

const gcd = (a: number, b: number): number => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};
/** r^k for an integer k, exactly */
function rpow(r: Rat, k: number): Rat {
  let out = Rat.ONE;
  for (let i = 0; i < Math.abs(k); i++) out = out.mul(r);
  return k < 0 ? Rat.ONE.div(out) : out;
}
/** a·v + b as TeX: "2x + 1", "-x", "x - 3", "5" */
const lin = (a: number, b: number, v = 'x'): string => {
  const head = a === 0 ? '' : a === 1 ? v : a === -1 ? `-${v}` : `${a}${v}`;
  if (head === '') return `${b}`;
  return b === 0 ? head : `${head} ${b < 0 ? '-' : '+'} ${Math.abs(b)}`;
};
const coef = (m: number) => (m === 1 ? '' : m === -1 ? '-' : `${m}`);
/** a rational as a power base: integers bare, fractions in brackets */
const pb = (r: Rat) => (r.isInt() && r.sign() >= 0 ? r.tex() : `\\left(${r.tex()}\\right)`);
/** c^m as a number (m may be negative) */
const cpow = (c: number, m: number) => rpow(Rat.of(c), m);
const rootTex = (q: number, inner: string) => (q === 2 ? `\\sqrt{${inner}}` : `\\sqrt[${q}]{${inner}}`);
/** m·(L) in an exponent */
const mulLin = (m: number, L: string) => (m === 1 ? L : m === -1 ? `-(${L})` : `${m}(${L})`);
/** the factor (x + s); x alone when s = 0 */
const fac = (s: number) => (s === 0 ? 'x' : `(${lin(1, s)})`);
/** (x + u)(x + v) with a bare x written first */
const prod = (u: number, v: number) => (v === 0 && u !== 0 ? fac(v) + fac(u) : fac(u) + fac(v));
function quadTex(B: number, C: number): string {
  let out = 'x^{2}';
  if (B !== 0) out += ` ${B < 0 ? '-' : '+'} ${Math.abs(B) === 1 ? '' : Math.abs(B)}x`;
  if (C !== 0) out += ` ${C < 0 ? '-' : '+'} ${Math.abs(C)}`;
  return out;
}
const logB = (b: number | string) => `\\log_{${b}}`;

/** The answer by the method the steps show. */
export function expoValue(d: ExpoData): Rat {
  switch (d.kind) {
    case 'ratPower': {
      // (r^q)^(p/q) = r^p with r the q-th root
      const base = Rat.of(d.bn!, d.bd!);
      const r = Rat.of(iroot(base.n, d.ed!), iroot(base.d, d.ed!));
      return rpow(r, d.en!);
    }
    case 'exactLog':
      return Rat.of(d.n!, d.m!);
    case 'expEquation':
      return Rat.of(d.m2! * d.b2! - d.m1! * d.b1!, d.m1! * d.a1! - d.m2! * d.a2!);
    case 'logLaws':
      return Rat.of(d.k!);
    case 'logEquation': {
      // (x + s)(x + t) = base^k: the larger root of the quadratic
      const N = d.base! ** d.k!;
      const B = d.s! + d.t!;
      const disc = BigInt(B * B - 4 * (d.s! * d.t! - N));
      const w = isqrt(disc);
      if (w * w !== disc) throw new RangeError('logEquation: the quadratic does not factor');
      return Rat.of(BigInt(-B) + w, 2n);
    }
  }
}
/** the exact integer q-th root of n (BigInt), or -1n when n is not a perfect q-th power */
function iroot(n: bigint, q: number): bigint {
  const r = BigInt(Math.round(Number(n) ** (1 / q))); // an estimate, confirmed exactly below
  for (const c of [r - 1n, r, r + 1n]) if (c >= 0n && c ** BigInt(q) === n) return c;
  return -1n;
}

/** Independent route: substitute the answer back with exact powers, a perfect-power search and integer brute force. */
export function expoChecks(d: ExpoData, v: Rat): [string, () => boolean][] {
  const near = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
  switch (d.kind) {
    case 'ratPower': {
      const base = Rat.of(d.bn!, d.bd!);
      return [
        ['positive', () => v.sign() > 0],
        // v = b^(p/q) ⇔ v^q = b^p for v > 0
        ['powerBack', () => rpow(v, d.ed!).eq(rpow(base, d.en!))],
        ['float', () => near(v.toNumber(), base.toNumber() ** (d.en! / d.ed!))],
      ];
    }
    case 'exactLog': {
      const b = rpow(Rat.of(d.c!, d.cd!), d.m!);
      const x = rpow(Rat.of(d.c!, d.cd!), d.n!);
      return [
        // b^(s/t) = x ⇔ b^s = x^t
        ['powerBack', () => rpow(b, Number(v.n)).eq(rpow(x, Number(v.d)))],
        ['float', () => near(v.toNumber(), Math.log(x.toNumber()) / Math.log(b.toNumber()))],
      ];
    }
    case 'expEquation': {
      const B1 = cpow(d.c!, d.m1!);
      const B2 = cpow(d.c!, d.m2!);
      // write each base as g^e with the smallest g, found by search (not from the stored c and m)
      const decompose = (B: Rat): [number, number] => {
        const big = B.cmp(1) > 0;
        const N = Number(big ? B.n : B.d);
        for (let g = 2; g <= N; g++) {
          let p = 1;
          let e = 0;
          while (p < N) {
            p *= g;
            e++;
          }
          if (p === N) return [g, big ? e : -e];
        }
        return [0, 0];
      };
      return [
        [
          'commonBaseSearch',
          () => {
            const [g1, e1] = decompose(B1);
            const [g2, e2] = decompose(B2);
            if (g1 !== g2 || g1 === 0) return false;
            const lhs = v.mul(d.a1!).add(d.b1!).mul(e1);
            const rhs = v.mul(d.a2!).add(d.b2!).mul(e2);
            return lhs.eq(rhs);
          },
        ],
        [
          'float',
          () => {
            const x = v.toNumber();
            return near((d.a1! * x + d.b1!) * Math.log(B1.toNumber()), (d.a2! * x + d.b2!) * Math.log(B2.toNumber()));
          },
        ],
      ];
    }
    case 'logLaws': {
      const { base, e, x, y, z } = d as Required<ExpoData>;
      return [
        // base^v · z = x^e · y in integers
        [
          'powerBack',
          () =>
            rpow(Rat.of(base), Number(v.n))
              .mul(z)
              .eq(rpow(Rat.of(x), e).mul(y)) && v.isInt(),
        ],
        ['float', () => near((e * Math.log(x) + Math.log(y) - Math.log(z)) / Math.log(base), v.toNumber())],
      ];
    }
    case 'logEquation': {
      const { base, k, s, t } = d as Required<ExpoData>;
      const N = base ** k;
      return [
        [
          'domainSearch',
          () => {
            // every integer solution in the domain: x + s ≥ 1 and (x + s)(x + t) = N force x + s ≤ N
            const found: number[] = [];
            for (let x = -s + 1; x <= -s + N; x++) if (x + t > 0 && (x + s) * (x + t) === N) found.push(x);
            return found.length === 1 && v.eq(found[0]);
          },
        ],
        [
          'otherRootRejected',
          () => {
            // Vieta: the two roots add up to −(s + t); the other one leaves the domain
            const w = Rat.of(-(s + t)).sub(v);
            return w.add(s).sign() <= 0 || w.add(t).sign() <= 0;
          },
        ],
        ['float', () => near((Math.log(v.toNumber() + s) + Math.log(v.toNumber() + t)) / Math.log(base), k)],
      ];
    }
  }
}

function expoQuestion(d: ExpoData): string {
  switch (d.kind) {
    case 'ratPower':
      return `${pb(Rat.of(d.bn!, d.bd!))}^{${Rat.of(d.en!, d.ed!).tex()}}`;
    case 'exactLog':
      return `${logB(rpow(Rat.of(d.c!, d.cd!), d.m!).tex())} ${rpow(Rat.of(d.c!, d.cd!), d.n!).tex()}`;
    case 'expEquation':
      return `${pb(cpow(d.c!, d.m1!))}^{${lin(d.a1!, d.b1!)}} = ${pb(cpow(d.c!, d.m2!))}^{${lin(d.a2!, d.b2!)}}`;
    case 'logLaws':
      return `${d.e! > 1 ? d.e : ''}${logB(d.base!)} ${d.x} + ${logB(d.base!)} ${d.y} - ${logB(d.base!)} ${d.z}`;
    case 'logEquation':
      return `${logB(d.base!)} ${fac(d.s!)} + ${logB(d.base!)} ${fac(d.t!)} = ${d.k}`;
  }
}

function expoSteps(d: ExpoData, v: Rat): Step[] {
  const q = expoQuestion(d);
  switch (d.kind) {
    case 'ratPower': {
      const base = Rat.of(d.bn!, d.bd!);
      const p = d.en!;
      const r = Rat.of(iroot(base.n, d.ed!), iroot(base.d, d.ed!));
      const root = rootTex(d.ed!, base.tex());
      const raise =
        p > 0 ? `${pb(r)}^{${p}} = ${v.tex()}` : `${pb(r)}^{${p}} = \\frac{1}{${pb(r)}^{${-p}}} = ${v.tex()}`;
      return [
        { k: 'expo.rootRule', tex: `${q} = \\left(${root}\\right)^{${p}}` },
        { k: 'expo.root', tex: `${root} = ${r.tex()}` },
        { k: 'expo.raise', tex: raise },
        { k: 'result', tex: `${q} = ${v.tex()}` },
      ];
    }
    case 'exactLog': {
      const { m, n } = d as Required<ExpoData>;
      const cr = Rat.of(d.c!, d.cd!);
      const c = pb(cr);
      const b = rpow(cr, m);
      const x = rpow(cr, n);
      return [
        { k: 'expo.powersOf', tex: `${b.tex()} = ${c}^{${m}},\\quad ${x.tex()} = ${c}^{${n}}` },
        {
          k: 'expo.logDef',
          tex: `${q} = y \\iff ${pb(b)}^{y} = ${x.tex()} \\iff ${c}^{${coef(m)}y} = ${c}^{${n}}`,
        },
        { k: 'expo.compare', tex: `${coef(m)}y = ${n}` },
        { k: 'result', tex: `${q} = ${v.tex()}` },
      ];
    }
    case 'expEquation': {
      const { c, m1, a1, b1, m2, a2, b2 } = d as Required<ExpoData>;
      const L1 = mulLin(m1, lin(a1, b1));
      const L2 = mulLin(m2, lin(a2, b2));
      const A = m1 * a1 - m2 * a2;
      const B = m2 * b2 - m1 * b1;
      return [
        {
          k: 'expo.powersOf',
          tex: `${cpow(c, m1).tex()} = ${c}^{${m1}},\\quad ${cpow(c, m2).tex()} = ${c}^{${m2}}`,
        },
        { k: 'expo.rewrite', tex: `${c}^{${L1}} = ${c}^{${L2}}` },
        { k: 'expo.equate', tex: `${L1} = ${L2}` },
        { k: 'expo.expand', tex: `${lin(m1 * a1, m1 * b1)} = ${lin(m2 * a2, m2 * b2)}` },
        { k: 'expo.collect', tex: `${lin(A, 0)} = ${B}` },
        { k: 'result', tex: `x = ${v.tex()}` },
      ];
    }
    case 'logLaws': {
      const { base, e, x, y, z, k } = d as Required<ExpoData>;
      const X = x ** e;
      const L = logB(base);
      const steps: Step[] = [];
      if (e > 1) steps.push({ k: 'expo.powerLaw', tex: `${e}${L} ${x} = ${L} ${x}^{${e}} = ${L} ${X}` });
      steps.push(
        {
          k: 'expo.combine',
          tex: `${L} ${X} + ${L} ${y} - ${L} ${z} = ${L} \\frac{${X} \\cdot ${y}}{${z}}`,
        },
        { k: 'expo.simplify', tex: `\\frac{${X} \\cdot ${y}}{${z}} = ${Rat.of(X * y, z).tex()} = ${base}^{${k}}` },
        { k: 'result', tex: `${L} ${base}^{${k}} = ${v.tex()}` },
      );
      return steps;
    }
    case 'logEquation': {
      const { base, k, s, t } = d as Required<ExpoData>;
      const N = base ** k;
      const r = v.toInt();
      const r2 = -(s + t) - r;
      const L = logB(base);
      return [
        {
          k: 'expo.domain',
          tex: `${lin(1, s)} > 0,\\; ${lin(1, t)} > 0 \\;\\Rightarrow\\; x > ${-s}`,
        },
        { k: 'expo.productLaw', tex: `${L}\\left(${prod(s, t)}\\right) = ${k}` },
        { k: 'expo.toExponential', tex: `${prod(s, t)} = ${base}^{${k}} = ${N}` },
        { k: 'expo.quadratic', tex: `${quadTex(s + t, s * t - N)} = 0` },
        {
          k: 'expo.factor',
          tex: `${prod(-r2, -r)} = 0 \\;\\Rightarrow\\; x = ${r2},\\; x = ${r}`,
        },
        {
          k: 'expo.reject',
          p: { x: r2 },
          tex: s === 0 ? `${r2} < 0` : `${r2} ${s < 0 ? '-' : '+'} ${Math.abs(s)} = ${r2 + s} < 0`,
        },
        { k: 'result', tex: `x = ${r}` },
      ];
    }
  }
}

const ROOT_MAX: Record<number, [number, number]> = { 2: [50, 20], 3: [25, 12], 4: [10, 6], 5: [7, 4] };
/** common roots of exact logarithms: integers that are not perfect powers, and proper fractions of them */
const LOG_C: [number, number][] = [
  ...[2, 3, 5, 6, 7, 10, 11, 12, 13, 14, 15].map((c): [number, number] => [c, 1]),
  ...([
    [2, 3],
    [2, 5],
    [3, 4],
    [3, 5],
    [4, 5],
    [2, 7],
    [3, 7],
    [4, 7],
    [5, 7],
    [5, 6],
    [6, 7],
  ] as [number, number][]),
];
const EQ_C = [2, 3, 5, 6, 7, 10];
const LAW_B = [2, 3, 5, 6, 7, 10];
const EQN_B = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 18, 20];
/** largest e ≥ 0 with c^e ≤ lim */
const maxExp = (c: number, lim: number) => {
  let e = 0;
  while (c ** (e + 1) <= lim) e++;
  return e;
};
const pickNonzero = (rng: Rng, lo: number, hi: number, not: number[] = []): number | null => {
  const opts: number[] = [];
  for (let i = lo; i <= hi; i++) if (i !== 0 && !not.includes(i)) opts.push(i);
  return opts.length ? rng.pick(opts) : null;
};

function expoData(rng: Rng, L: Difficulty): ExpoData | null {
  const kind = SUB[L];
  if (L === 1) {
    const q = rng.pick([2, 2, 2, 2, 3, 3, 3, 4, 5]);
    const [maxInt, maxFrac] = ROOT_MAX[q];
    let rn: number;
    let rd: number;
    if (rng.bool(0.5)) {
      rn = rng.int(2, maxInt);
      rd = 1;
    } else {
      rd = rng.int(2, maxFrac);
      const ns: number[] = [];
      for (let i = 1; i <= maxFrac; i++) if (i !== rd && gcd(i, rd) === 1) ns.push(i);
      rn = rng.pick(ns);
    }
    const ps: number[] = [];
    for (let p = -7; p <= 7; p++) if (p !== 0 && gcd(p, q) === 1) ps.push(p);
    const p = rng.pick(ps);
    if (rn ** q > 1e5 || rd ** q > 1e5 || rn ** Math.abs(p) > 1e6 || rd ** Math.abs(p) > 1e6) return null;
    return { kind, bn: rn ** q, bd: rd ** q, en: p, ed: q };
  }
  if (L === 2) {
    const [c, cd] = rng.pick(LOG_C);
    const top = Math.max(c, cd);
    const Mb = Math.min(6, maxExp(top, 1e4));
    const Mx = Math.min(10, maxExp(top, 1e5));
    const m = pickNonzero(rng, -Math.min(3, Mb), Mb);
    if (m === null) return null;
    const n = pickNonzero(rng, -Mx, Mx, [m]);
    if (n === null) return null;
    return { kind, c, cd, m, n };
  }
  if (L === 3) {
    const c = rng.pick(EQ_C);
    const M = Math.min(5, maxExp(c, 1e4));
    const m1 = pickNonzero(rng, -Math.min(3, M), M);
    if (m1 === null) return null;
    const m2 = pickNonzero(rng, -Math.min(3, M), M, [m1]);
    if (m2 === null) return null;
    const a1 = rng.nonzero(-5, 5);
    const a2 = rng.nonzero(-5, 5);
    const b1 = rng.int(-9, 9);
    const b2 = rng.int(-9, 9);
    if (m1 * a1 === m2 * a2) return null; // no single solution
    return { kind, c, m1, a1, b1, m2, a2, b2 };
  }
  if (L === 4) {
    const base = rng.pick(LAW_B);
    const e = rng.pick([1, 1, 2, 2, 3]);
    const x = rng.int(2, 12);
    const ks = [-2, -1, 1, 2, 3, 4].filter((k) => base ** Math.abs(k) <= 1000);
    const k = rng.pick(ks);
    // y/z = base^k / x^e in lowest terms, scaled by t
    const r = cpow(base, k).div(Rat.of(x ** e));
    const u = Number(r.n);
    const w = Number(r.d);
    const tMax = Math.min(12, Math.floor(999 / Math.max(u, w)));
    const tMin = u === 1 || w === 1 ? 2 : 1;
    if (tMax < tMin || u === w) return null;
    const t = rng.int(tMin, tMax);
    return { kind, base, e, x, y: u * t, z: w * t, k };
  }
  const base = rng.pick(EQN_B);
  const k = rng.int(1, Math.max(1, maxExp(base, 144)));
  const N = base ** k;
  const divs: number[] = [];
  for (let P = 1; P * P < N; P++) if (N % P === 0) divs.push(P);
  if (!divs.length) return null;
  const P = rng.pick(divs);
  const Q = N / P;
  const r = rng.int(-20, 20);
  return { kind, base, k, s: P - r, t: Q - r };
}

function expoDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const d = expoData(rng, L);
  if (!d) return null;
  const v = expoValue(d);
  const latex = expoQuestion(d);
  return {
    subcategory: d.kind,
    difficulty: L,
    question: { latex, plainText: latex, instructionKey: INSTRUCTION[d.kind] },
    data: d,
    answer: { latex: v.tex(), plainText: v.toString(), value: { form: numForm(QN.rat(v)) } },
    solutionSteps: expoSteps(d, v),
    // the question shows every parameter; two data records that print the same question are the same exercise
    canonical: `${d.kind}|${latex}`,
  };
}

export const expoEngine: CategoryEngine = {
  id: 'C25',
  version: '1.0.0',
  subcategories: Object.values(SUB),
  generate: (rng, opts) => expoDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as ExpoData;
    const form = (ex.answer.value as { form: Form }).form;
    const q = form.t === 'num' ? QN.fromJSON(form) : null;
    const v = q !== null && q.isRational() ? q.a : null;
    return runChecks('substitute-back@1', [['rationalNumber', () => v !== null], ...expoChecks(d, v ?? Rat.ZERO)]);
  },
};
