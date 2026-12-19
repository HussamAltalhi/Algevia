// Algevia 3.1 Release K (D-73): CS14 cryptographic mathematics — modular powers by repeated squaring, inverses by the
// extended Euclidean algorithm, toy RSA keys and messages, Diffie–Hellman and the Chinese remainder theorem.
// Educational sizes only, never real cryptography. The verifier recomputes by other routes: powers by plain repeated
// multiplication, inverses by search, RSA by checking that decryption inverts encryption.
import type { Rng } from '../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../math/common.ts';
import { valOf, value } from './common.ts';

export interface CryptoData {
  kind: 'modPow' | 'inverse' | 'rsaKey' | 'rsaEncrypt' | 'rsaDecrypt' | 'dh' | 'crt';
  /** modPow: a^b mod m · inverse: a^{-1} mod m */
  a?: number;
  b?: number;
  m?: number;
  /** RSA: primes p, q; public exponent e; modulus n; private exponent d; message or ciphertext x */
  p?: number;
  q?: number;
  e?: number;
  n?: number;
  d?: number;
  x?: number;
  /** Diffie–Hellman: generator g, private keys ka, kb (modulus p) */
  g?: number;
  ka?: number;
  kb?: number;
  /** CRT: x ≡ r[i] (mod mods[i]) */
  r?: number[];
  mods?: number[];
}
const SUB: Record<CryptoData['kind'], string> = {
  modPow: 'modularPower',
  inverse: 'modularInverse',
  rsaKey: 'rsaKeys',
  rsaEncrypt: 'rsaMessages',
  rsaDecrypt: 'rsaMessages',
  dh: 'diffieHellman',
  crt: 'chineseRemainder',
};

export const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));
export function isPrime(n: number): boolean {
  if (n < 2) return false;
  for (let k = 2; k * k <= n; k++) if (n % k === 0) return false;
  return true;
}
const PRIMES = Array.from({ length: 200 }, (_, i) => i).filter(isPrime);
/** Square-and-multiply; every intermediate stays below 2^53 for the moduli used here (< 4,000). */
export function powMod(a: number, b: number, m: number): number {
  let r = 1 % m;
  let s = a % m;
  for (let k = b; k > 0; k >>= 1) {
    if (k & 1) r = (r * s) % m;
    s = (s * s) % m;
  }
  return r;
}
/** Extended Euclid: the divisions shown and Bézout coefficients s, t with s·a + t·m = 1 (gcd 1 assumed). */
export function euclid(a: number, m: number): { lines: [number, number, number, number][]; s: number; t: number } {
  const lines: [number, number, number, number][] = [];
  let [r0, r1] = [m, a];
  let [s0, s1] = [0, 1];
  let [t0, t1] = [1, 0];
  while (r1 !== 0) {
    const q = Math.floor(r0 / r1);
    lines.push([r0, q, r1, r0 - q * r1]);
    [r0, r1] = [r1, r0 - q * r1];
    [s0, s1] = [s1, s0 - q * s1];
    [t0, t1] = [t1, t0 - q * t1];
  }
  return { lines, s: s0, t: t0 };
}
const mod = (v: number, m: number) => ((v % m) + m) % m;
const pmod = (m: number) => `\\pmod{${m}}`;
const signed = (v: number) => (v < 0 ? `(${v})` : String(v));

function euclidSteps(a: number, m: number): Step[] {
  const { lines, s, t } = euclid(a, m);
  return [
    ...lines.map(([x, q, y, r]) => ({ k: 'cry.euclid', tex: `${x} = ${q} \\cdot ${y} + ${r}` })),
    { k: 'cry.bezout', tex: `1 = ${signed(s)} \\cdot ${a} + ${signed(t)} \\cdot ${m}` },
  ];
}
/** Repeated squaring of base mod m, then the product of the squares the exponent's binary digits select. */
function powSteps(base: number, exp: number, m: number): Step[] {
  const bits = exp.toString(2);
  const squares: number[] = [];
  for (let j = 0, s = base % m; j < bits.length; j++, s = (s * s) % m) squares.push(s);
  const used = squares.filter((_, j) => bits[bits.length - 1 - j] === '1');
  return [
    { k: 'cry.binary', p: { bits }, tex: `${exp} = ${bits}_2` },
    {
      k: 'cry.squares',
      tex: `${squares.map((s, j) => `${base}^{${2 ** j}} \\equiv ${s}`).join(',\\; ')} ${pmod(m)}`,
    },
    {
      k: 'cry.combine',
      tex: `${base}^{${exp}} \\equiv ${used.join(' \\cdot ')} \\equiv ${powMod(base, exp, m)} ${pmod(m)}`,
    },
  ];
}
const popcount = (v: number) => v.toString(2).replace(/0/g, '').length;
/** Order of g modulo a prime p by repeated multiplication. */
function order(g: number, p: number): number {
  let k = 1;
  for (let x = g % p; x !== 1; x = (x * g) % p) k++;
  return k;
}

type Made = { data: CryptoData; latex: string; plain: string; key: string; steps: Step[]; answer: number };
function make(rng: Rng, L: Difficulty): Made | null {
  if (L === 1) {
    const m = rng.int(11, 97);
    const a = rng.int(2, m - 1);
    const b = rng.int(10, 60);
    if (popcount(b) < 2 || gcd(a, m) !== 1) return null;
    const answer = powMod(a, b, m);
    if (answer <= 1) return null;
    return {
      data: { kind: 'modPow', a, b, m },
      latex: `${a}^{${b}} \\bmod ${m}`,
      plain: `${a}^${b} mod ${m}`,
      key: 'q.cry.modPow',
      steps: powSteps(a, b, m),
      answer,
    };
  }
  if (L === 2) {
    const m = rng.int(20, 200);
    const a = rng.int(3, m - 1);
    if (gcd(a, m) !== 1) return null;
    const answer = mod(euclid(a, m).s, m);
    if (answer === a) return null;
    return {
      data: { kind: 'inverse', a, m },
      latex: `${a}^{-1} \\bmod ${m}`,
      plain: `${a}^-1 mod ${m}`,
      key: 'q.cry.inverse',
      steps: [...euclidSteps(a, m), { k: 'result', tex: `${a}^{-1} \\equiv ${answer} ${pmod(m)}` }],
      answer,
    };
  }
  const pq = (lo: number, hi: number) => {
    const ps = PRIMES.filter((v) => v >= lo && v <= hi);
    const p = rng.pick(ps);
    const q = rng.pick(ps);
    return p === q ? null : ([p, q] as const);
  };
  if (L === 3) {
    const two = pq(11, 61);
    if (!two) return null;
    const [p, q] = two;
    const phi = (p - 1) * (q - 1);
    const e = rng.pick([3, 5, 7, 11, 13, 17, 19, 23]);
    if (gcd(e, phi) !== 1) return null;
    const d = mod(euclid(e, phi).s, phi);
    return {
      data: { kind: 'rsaKey', p, q, e },
      latex: `p = ${p},\\; q = ${q},\\; e = ${e}`,
      plain: `p = ${p}, q = ${q}, e = ${e}`,
      key: 'q.cry.rsaKey',
      steps: [
        { k: 'cry.modulus', tex: `n = ${p} \\cdot ${q} = ${p * q}` },
        { k: 'cry.phi', tex: `\\varphi(n) = (${p} - 1)(${q} - 1) = ${phi}` },
        ...euclidSteps(e, phi),
        { k: 'cry.check', tex: `${e} \\cdot ${d} = ${e * d} = ${(e * d - 1) / phi} \\cdot ${phi} + 1` },
        { k: 'result', tex: `d = ${d}` },
      ],
      answer: d,
    };
  }
  if (L === 4) {
    const two = pq(11, 47);
    if (!two) return null;
    const [p, q] = two;
    const n = p * q;
    const phi = (p - 1) * (q - 1);
    const e = rng.pick([3, 5, 7, 11, 13, 17]);
    if (gcd(e, phi) !== 1) return null;
    const msg = rng.int(2, n - 2);
    const c = powMod(msg, e, n);
    if (c === msg) return null;
    if (rng.int(0, 1) === 0) {
      return {
        data: { kind: 'rsaEncrypt', n, e, x: msg },
        latex: `n = ${n},\\; e = ${e},\\; m = ${msg}`,
        plain: `n = ${n}, e = ${e}, m = ${msg}`,
        key: 'q.cry.rsaEncrypt',
        steps: [{ k: 'cry.encrypt', tex: `c = ${msg}^{${e}} \\bmod ${n}` }, ...powSteps(msg, e, n)],
        answer: c,
      };
    }
    const d = mod(euclid(e, phi).s, phi);
    return {
      data: { kind: 'rsaDecrypt', n, d, x: c },
      latex: `n = ${n},\\; d = ${d},\\; c = ${c}`,
      plain: `n = ${n}, d = ${d}, c = ${c}`,
      key: 'q.cry.rsaDecrypt',
      steps: [{ k: 'cry.decrypt', tex: `m = ${c}^{${d}} \\bmod ${n}` }, ...powSteps(c, d, n)],
      answer: msg,
    };
  }
  if (rng.int(0, 1) === 0) {
    const p = rng.pick(PRIMES.filter((v) => v >= 23));
    const g = rng.int(2, p - 2);
    if (order(g, p) !== p - 1) return null;
    const ka = rng.int(2, p - 2);
    const kb = rng.int(2, p - 2);
    if (ka === kb) return null;
    const A = powMod(g, ka, p);
    const B = powMod(g, kb, p);
    const s = powMod(B, ka, p);
    if (s <= 1) return null;
    return {
      data: { kind: 'dh', p, g, ka, kb },
      latex: `p = ${p},\\; g = ${g},\\; a = ${ka},\\; b = ${kb}`,
      plain: `p = ${p}, g = ${g}, a = ${ka}, b = ${kb}`,
      key: 'q.cry.dh',
      steps: [
        { k: 'cry.public', p: { who: 'A' }, tex: `A = ${g}^{${ka}} \\bmod ${p} = ${A}` },
        { k: 'cry.public', p: { who: 'B' }, tex: `B = ${g}^{${kb}} \\bmod ${p} = ${B}` },
        { k: 'cry.shared', tex: `s = ${B}^{${ka}} \\bmod ${p} = ${A}^{${kb}} \\bmod ${p} = ${s}` },
      ],
      answer: s,
    };
  }
  const m1 = rng.int(3, 15);
  const m2 = rng.int(3, 15);
  if (m1 >= m2 || gcd(m1, m2) !== 1) return null;
  const r = [rng.int(0, m1 - 1), rng.int(0, m2 - 1)];
  if (r[0] === 0 && r[1] === 0) return null;
  const M = m1 * m2;
  const parts = [m1, m2].map((mi) => ({ mi, Mi: M / mi, yi: mod(euclid((M / mi) % mi, mi).s, mi) }));
  const x = mod(r[0] * parts[0].Mi * parts[0].yi + r[1] * parts[1].Mi * parts[1].yi, M);
  return {
    data: { kind: 'crt', r, mods: [m1, m2] },
    latex: `\\begin{cases} x \\equiv ${r[0]} ${pmod(m1)} \\\\ x \\equiv ${r[1]} ${pmod(m2)} \\end{cases}`,
    plain: `x ≡ ${r[0]} (mod ${m1}), x ≡ ${r[1]} (mod ${m2})`,
    key: 'q.cry.crt',
    steps: [
      { k: 'cry.crtModulus', tex: `M = ${m1} \\cdot ${m2} = ${M}` },
      ...parts.map((t, i) => ({
        k: 'cry.crtTerm',
        p: { i: i + 1 },
        tex: `M_{${i + 1}} = ${t.Mi},\\; y_{${i + 1}} = ${t.Mi}^{-1} \\bmod ${t.mi} = ${t.yi}`,
      })),
      {
        k: 'result',
        tex: `x = (${r[0]} \\cdot ${parts[0].Mi} \\cdot ${parts[0].yi} + ${r[1]} \\cdot ${parts[1].Mi} \\cdot ${parts[1].yi}) \\bmod ${M} = ${x}`,
      },
    ],
    answer: x,
  };
}

function draft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const made = make(rng, L);
  if (!made) return null;
  return {
    subcategory: SUB[made.data.kind],
    difficulty: L,
    question: { latex: made.latex, plainText: made.plain, instructionKey: made.key },
    data: made.data,
    answer: value(made.answer),
    solutionSteps: made.steps,
    canonical: `${made.data.kind}|${JSON.stringify(made.data)}`,
  };
}

/** Independent recomputation: powers by plain repeated multiplication, inverses and CRT by search. */
const slowPow = (a: number, b: number, m: number) => {
  let r = 1 % m;
  for (let k = 0; k < b; k++) r = (r * a) % m;
  return r;
};
const searchInverse = (a: number, m: number) => {
  for (let x = 1; x < m; x++) if ((a * x) % m === 1) return x;
  return -1;
};
export function recompute(d: CryptoData): number {
  switch (d.kind) {
    case 'modPow':
      return slowPow(d.a!, d.b!, d.m!);
    case 'inverse':
      return searchInverse(d.a!, d.m!);
    case 'rsaKey':
      return searchInverse(d.e!, (d.p! - 1) * (d.q! - 1));
    case 'rsaEncrypt':
      return slowPow(d.x!, d.e!, d.n!);
    case 'rsaDecrypt':
      return slowPow(d.x!, d.d!, d.n!);
    case 'dh':
      return slowPow(slowPow(d.g!, d.kb!, d.p!), d.ka!, d.p!);
    case 'crt': {
      const [m1, m2] = d.mods!;
      for (let x = 0; x < m1 * m2; x++) if (x % m1 === d.r![0] && x % m2 === d.r![1]) return x;
      return -1;
    }
  }
}
export const cryptoEngine: CategoryEngine = {
  id: 'CS14',
  version: '1.0.0',
  subcategories: [...new Set(Object.values(SUB))],
  generate: draft,
  verify(ex: Exercise) {
    const d = ex.data as CryptoData;
    const v = valOf(ex);
    return runChecks('repeated-multiplication@1', [
      ['recomputed', () => recompute(d) === v],
      ['primesPrime', () => (d.p === undefined || isPrime(d.p)) && (d.q === undefined || isPrime(d.q))],
      [
        'rsaRoundTrip',
        () => {
          if (d.kind !== 'rsaKey') return true;
          const n = d.p! * d.q!;
          return [2, 3, 5].every((msg) => slowPow(slowPow(msg, d.e!, n), v, n) === msg % n);
        },
      ],
    ]);
  },
};
