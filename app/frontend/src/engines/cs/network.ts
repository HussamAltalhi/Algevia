// Algevia 3.1 Release K (D-73): CS15 networking and error detection — Hamming distance, Hamming(7,4) encoding and
// single-error correction, CRC remainders by polynomial division over GF(2), and Go-Back-N retransmissions.
// The verifier works another way: distances by bit loops, codes by the parity-check matrix, CRC by polynomial
// arithmetic on integers, Go-Back-N by an event simulation.
import type { Rng } from '../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions } from '../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../math/common.ts';
import { bin, mtt, sameSeq, seqOf, sequence, valOf, value } from './common.ts';

export interface NetData {
  kind: 'distance' | 'encode' | 'syndrome' | 'crc' | 'gbn';
  a?: number;
  b?: number;
  /** Hamming(7,4): data bits d1..d4, or the received word r1..r7 */
  bits?: number[];
  /** CRC: message bits and generator bits (leading 1) */
  msg?: number[];
  gen?: number[];
  /** Go-Back-N: frames, window size, the lost frame (once) */
  frames?: number;
  window?: number;
  lost?: number;
}
const SUB: Record<Difficulty, string> = {
  1: 'hammingDistance',
  2: 'hammingEncode',
  3: 'hammingCorrect',
  4: 'crcRemainder',
  5: 'goBackN',
};
const bitsTex = (xs: number[]) => mtt(xs.join(''));
const xorTex = (xs: number[]) => xs.join(' \\oplus ');

/** Hamming code with even parity: parity bits at positions 1, 2, 4, 8, …, data bits in the other positions in
 * order. 4 data bits give Hamming(7,4), 8 give Hamming(12,8). */
export const parityCount = (m: number) => (m <= 4 ? 3 : 4);
export const isPow2 = (p: number) => (p & (p - 1)) === 0;
/** Positions (1-based) covered by parity check j: those whose index has bit j set. */
export const checkPositions = (n: number, j: number) =>
  Array.from({ length: n }, (_, i) => i + 1).filter((p) => p & (1 << j));
export function hammingEncode(d: number[]): number[] {
  const n = d.length + parityCount(d.length);
  const code: number[] = Array(n).fill(0);
  let k = 0;
  for (let p = 1; p <= n; p++) if (!isPow2(p)) code[p - 1] = d[k++];
  for (let j = 0; 1 << j <= n; j++)
    code[(1 << j) - 1] = checkPositions(n, j)
      .filter((p) => p !== 1 << j)
      .reduce((acc, p) => acc ^ code[p - 1], 0);
  return code;
}
/** Remainder of msg·x^r divided by gen over GF(2), as r bits. */
export function crcRemainder(msg: number[], gen: number[]): { rem: number[]; rows: number[][] } {
  const r = gen.length - 1;
  const work = [...msg, ...Array(r).fill(0)];
  const rows: number[][] = [];
  for (let i = 0; i + r < work.length; i++) {
    if (work[i] === 0) continue;
    gen.forEach((g, j) => (work[i + j] ^= g));
    rows.push([...work]);
  }
  return { rem: work.slice(work.length - r), rows };
}
const gbnTotal = (n: number, w: number, k: number) => Math.min(k + w - 1, n) + (n - k + 1);

function draft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const base = { subcategory: SUB[L], difficulty: L };
  if (L === 1) {
    const a = rng.int(1, 255);
    const b = rng.int(1, 255);
    const x = a ^ b;
    const dist = bin(x).replace(/0/g, '').length;
    if (a >= b || dist < 2) return null;
    return {
      ...base,
      question: {
        latex: `${mtt(bin(a))},\\; ${mtt(bin(b))}`,
        plainText: `${bin(a)}, ${bin(b)}`,
        instructionKey: 'q.net.distance',
      },
      data: { kind: 'distance', a, b } satisfies NetData,
      answer: value(dist),
      solutionSteps: [
        { k: 'net.xor', tex: `${mtt(bin(a))} \\oplus ${mtt(bin(b))} = ${mtt(bin(x))}` },
        { k: 'net.countOnes', tex: `d = ${dist}` },
      ],
      canonical: `distance|${a}|${b}`,
    };
  }
  if (L === 2 || L === 3) {
    const m = rng.bool(0.15) ? 4 : 8;
    const d = Array.from({ length: m }, () => rng.int(0, 1));
    const c = hammingEncode(d);
    const n = c.length;
    const r = parityCount(m);
    if (L === 2) {
      return {
        ...base,
        question: { latex: `d = ${bitsTex(d)}`, plainText: `d = ${d.join('')}`, instructionKey: 'q.net.encode' },
        data: { kind: 'encode', bits: d } satisfies NetData,
        answer: sequence(c),
        solutionSteps: [
          ...Array.from({ length: r }, (_, j) => {
            const vals = checkPositions(n, j)
              .filter((p) => p !== 1 << j)
              .map((p) => c[p - 1]);
            return { k: 'net.parity', p: { i: 1 << j }, tex: `p_{${1 << j}} = ${xorTex(vals)} = ${c[(1 << j) - 1]}` };
          }),
          { k: 'result', tex: `${bitsTex(c)}` },
        ],
        canonical: `encode|${d.join('')}`,
      };
    }
    const e = rng.int(1, n);
    const recv = [...c];
    recv[e - 1] ^= 1;
    const s = Array.from({ length: r }, (_, j) => checkPositions(n, j).reduce((acc, p) => acc ^ recv[p - 1], 0));
    return {
      ...base,
      question: { latex: `r = ${bitsTex(recv)}`, plainText: `r = ${recv.join('')}`, instructionKey: 'q.net.syndrome' },
      data: { kind: 'syndrome', bits: recv } satisfies NetData,
      answer: value(e),
      solutionSteps: [
        ...s.map((sj, j) => ({
          k: 'net.check',
          p: { i: j + 1 },
          tex: `s_{${j + 1}} = ${xorTex(checkPositions(n, j).map((p) => recv[p - 1]))} = ${sj}`,
        })),
        {
          k: 'net.syndrome',
          tex: `${s.map((_, j) => `s_{${r - j}}`).join('')} = ${mtt([...s].reverse().join(''))}_2 = ${e}`,
        },
      ],
      canonical: `syndrome|${recv.join('')}`,
    };
  }
  if (L === 4) {
    const gen = rng.pick([
      [1, 0, 1, 1],
      [1, 1, 0, 1],
      [1, 0, 0, 1, 1],
      [1, 1, 0, 0, 1],
    ]);
    const n = rng.int(6, 9);
    const msg = [1, ...Array.from({ length: n - 1 }, () => rng.int(0, 1))];
    const { rem, rows } = crcRemainder(msg, gen);
    if (rem.every((b) => b === 0)) return null;
    const r = gen.length - 1;
    return {
      ...base,
      question: {
        latex: `M = ${bitsTex(msg)},\\; G = ${bitsTex(gen)}`,
        plainText: `M = ${msg.join('')}, G = ${gen.join('')}`,
        instructionKey: 'q.net.crc',
      },
      data: { kind: 'crc', msg, gen } satisfies NetData,
      answer: sequence(rem),
      solutionSteps: [
        { k: 'net.append', p: { r }, tex: `${bitsTex([...msg, ...Array(r).fill(0)])}` },
        ...rows.map((row) => ({ k: 'net.divide', tex: bitsTex(row) })),
        { k: 'result', tex: `${bitsTex(rem)}` },
      ],
      canonical: `crc|${msg.join('')}|${gen.join('')}`,
      handwritingCells: rows.length * (msg.length + r),
    };
  }
  const frames = rng.int(6, 15);
  const window = rng.int(3, 7);
  const lost = rng.int(1, frames - 1);
  if (window >= frames) return null;
  const sentFirst = Math.min(lost + window - 1, frames);
  const total = gbnTotal(frames, window, lost);
  return {
    ...base,
    question: {
      latex: `N = ${frames},\\; W = ${window},\\; k = ${lost}`,
      plainText: `N = ${frames}, W = ${window}, k = ${lost}`,
      instructionKey: 'q.net.gbn',
    },
    data: { kind: 'gbn', frames, window, lost } satisfies NetData,
    answer: value(total),
    solutionSteps: [
      { k: 'net.firstPass', tex: `\\min(${lost} + ${window} - 1,\\; ${frames}) = ${sentFirst}` },
      { k: 'net.resend', tex: `${frames} - ${lost} + 1 = ${frames - lost + 1}` },
      { k: 'result', tex: `${sentFirst} + ${frames - lost + 1} = ${total}` },
    ],
    canonical: `gbn|${frames}|${window}|${lost}`,
  };
}

/** Event simulation of Go-Back-N: frames go out while the window has room, acknowledgements arrive in order, and
 * when the lost frame's timer expires the sender restarts from that frame. */
export function simulateGbn(n: number, w: number, k: number): number {
  let sent = 0;
  let base = 1;
  let next = 1;
  let lostOnce = false;
  while (base <= n) {
    while (next < base + w && next <= n) {
      sent++;
      next++;
    }
    if (!lostOnce && k >= base && k < next) {
      // frames before k are acknowledged and the window slides up to k; then k's timer expires
      if (base < k) base = k;
      else {
        lostOnce = true;
        next = k;
      }
      continue;
    }
    base = next;
  }
  return sent;
}
const deg = (x: number) => 31 - Math.clz32(x);
const polyMod = (a: number, g: number) => {
  while (a > 0 && deg(a) >= deg(g)) a ^= g << (deg(a) - deg(g));
  return a;
};
const toInt = (xs: number[]) => xs.reduce((v, b) => v * 2 + b, 0);
export const networkEngine: CategoryEngine = {
  id: 'CS15',
  version: '1.0.0',
  subcategories: Object.values(SUB),
  generate: draft,
  verify(ex: Exercise) {
    const d = ex.data as NetData;
    const checks: [string, () => boolean][] = [];
    if (d.kind === 'distance') {
      checks.push([
        'bitLoop',
        () => {
          let c = 0;
          for (let i = 0; i < 8; i++) if (((d.a! >> i) & 1) !== ((d.b! >> i) & 1)) c++;
          return c === valOf(ex);
        },
      ]);
    } else if (d.kind === 'encode' || d.kind === 'syndrome') {
      // the parity-check matrix: row j has a 1 in every column whose index has bit j set
      const zeroSyndrome = (w: number[]) =>
        [0, 1, 2, 3].every((j) => w.reduce((acc, b, i) => ((i + 1) & (1 << j) ? acc ^ b : acc), 0) === 0);
      if (d.kind === 'encode') {
        const w = seqOf(ex);
        checks.push(
          [
            'dataPositions',
            () =>
              sameSeq(
                w.filter((_, i) => ((i + 1) & i) !== 0),
                d.bits!,
              ),
          ],
          ['parityChecksZero', () => w.length === d.bits!.length + parityCount(d.bits!.length) && zeroSyndrome(w)],
        );
      } else
        checks.push([
          'correctedIsCodeword',
          () => {
            const fixed = [...d.bits!];
            fixed[valOf(ex) - 1] ^= 1;
            return zeroSyndrome(fixed) && !zeroSyndrome(d.bits!);
          },
        ]);
    } else if (d.kind === 'crc') {
      checks.push([
        'polynomialRemainder',
        () => {
          const r = d.gen!.length - 1;
          const rem = polyMod(toInt(d.msg!) * 2 ** r, toInt(d.gen!));
          return sameSeq(seqOf(ex), bin(rem, r).split('').map(Number));
        },
      ]);
    } else {
      checks.push(['simulated', () => simulateGbn(d.frames!, d.window!, d.lost!) === valOf(ex)]);
    }
    return runChecks('parity-check-matrix@1', checks);
  },
};
