// Algevia 3.0 Release D (D-63, D-66): CS01 binary arithmetic, CS02 logic circuits, CS07 IP subnetting.
// Generators and verifiers use different methods (bit operators vs. per-bit loops and block arithmetic).
import type { Rng } from '../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../math/common.ts';
import { bin, dotted, list, mtt, sameSeq, seqOf, sequence, valOf, value } from './common.ts';

// ------------------------------------------------------------------ CS01 binary arithmetic
export interface BitsData {
  kind: 'add' | 'and' | 'or' | 'xor' | 'shl' | 'shr' | 'signed' | 'sub';
  a: number;
  b?: number;
  k?: number;
  /** bit width of a two's-complement pattern (8, 12 or 16; default 8) */
  width?: number;
}
const BITS_SUB: Record<Difficulty, string> = {
  1: 'binaryAddition',
  2: 'bitwise',
  3: 'shifts',
  4: 'twosComplement',
  5: 'twosSubtraction',
};
const OP_NAME = { and: 'AND', or: 'OR', xor: 'XOR' } as const;
const opTex = (op: keyof typeof OP_NAME) => `\\mathbin{\\mathrm{${OP_NAME[op]}}}`;
const bitOp = (op: keyof typeof OP_NAME, a: number, b: number) => (op === 'and' ? a & b : op === 'or' ? a | b : a ^ b);
const toDec = (v: number, width = 8): Step => ({
  k: 'bits.toDecimal',
  p: { bits: bin(v, width) },
  tex: `${mtt(bin(v, width))}_2 = ${v}`,
});

function bitsDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const base = { subcategory: BITS_SUB[L], difficulty: L };
  if (L === 1) {
    const a = rng.int(16, 127);
    const b = rng.int(16, 127);
    return {
      ...base,
      question: {
        latex: `${mtt(bin(a))}_2 + ${mtt(bin(b))}_2`,
        plainText: `${bin(a)}_2 + ${bin(b)}_2`,
        instructionKey: 'q.bits.addDecimal',
      },
      data: { kind: 'add', a, b } satisfies BitsData,
      answer: value(a + b),
      solutionSteps: [toDec(a), toDec(b), { k: 'result', tex: `${a} + ${b} = ${a + b}` }],
      canonical: `add|${Math.min(a, b)}|${Math.max(a, b)}`,
    };
  }
  if (L === 2) {
    const op = rng.pick(['and', 'or', 'xor'] as const);
    const a = rng.int(1, 255);
    const b = rng.int(1, 255);
    const r = bitOp(op, a, b);
    if (r === 0 || a === b) return null;
    return {
      ...base,
      question: {
        latex: `${mtt(bin(a))}_2 ${opTex(op)} ${mtt(bin(b))}_2`,
        plainText: `${bin(a)} ${OP_NAME[op]} ${bin(b)}`,
        instructionKey: 'q.bits.opDecimal',
      },
      data: { kind: op, a, b } satisfies BitsData,
      answer: value(r),
      solutionSteps: [
        { k: 'bits.op', p: { op: OP_NAME[op] }, tex: `${mtt(bin(a))} ${opTex(op)} ${mtt(bin(b))} = ${mtt(bin(r))}` },
        toDec(r),
      ],
      canonical: `${op}|${Math.min(a, b)}|${Math.max(a, b)}`,
    };
  }
  if (L === 3) {
    const kind = rng.pick(['shl', 'shr'] as const);
    const a = rng.int(1, 255);
    const k = rng.int(1, 3);
    const r = kind === 'shl' ? (a << k) & 255 : a >> k;
    if (r === 0) return null;
    const sym = kind === 'shl' ? '\\ll' : '\\gg';
    return {
      ...base,
      question: {
        latex: `${mtt(bin(a))}_2 ${sym} ${k}`,
        plainText: `${bin(a)} ${kind === 'shl' ? '<<' : '>>'} ${k}`,
        instructionKey: 'q.bits.shiftDecimal',
      },
      data: { kind, a, k } satisfies BitsData,
      answer: value(r),
      solutionSteps: [{ k: 'bits.shift', p: { k }, tex: `${mtt(bin(a))} ${sym} ${k} = ${mtt(bin(r))}` }, toDec(r)],
      canonical: `${kind}|${a}|${k}`,
    };
  }
  if (L === 4) {
    const width = rng.pick([8, 12, 16]);
    const top = 2 ** (width - 1);
    const a = rng.int(top + 1, 2 * top - 1);
    const low = a - top;
    return {
      ...base,
      question: { latex: `${mtt(bin(a, width))}_2`, plainText: `${bin(a, width)}_2`, instructionKey: 'q.bits.signed' },
      data: { kind: 'signed', a, width } satisfies BitsData,
      answer: value(a - 2 * top),
      solutionSteps: [
        { k: 'bits.weights', p: { width }, tex: `-2^{${width - 1}} + ${mtt(bin(low, width - 1))}_2` },
        toDec(low, width - 1),
        { k: 'result', tex: `-${top} + ${low} = ${a - 2 * top}` },
      ],
      canonical: `signed|${width}|${a}`,
    };
  }
  const a = rng.int(1, 127);
  const b = rng.int(1, 127);
  if (a === b) return null;
  const nb = 256 - b;
  const s = (a + nb) & 255;
  return {
    ...base,
    question: {
      latex: `${mtt(bin(a))}_2 - ${mtt(bin(b))}_2`,
      plainText: `${bin(a)}_2 - ${bin(b)}_2`,
      instructionKey: 'q.bits.subTwos',
    },
    data: { kind: 'sub', a, b } satisfies BitsData,
    answer: value(a - b),
    solutionSteps: [
      { k: 'bits.negate', p: { bits: bin(b) }, tex: `\\overline{${mtt(bin(b))}} + 1 = ${mtt(bin(nb))}` },
      { k: 'bits.add', tex: `${mtt(bin(a))} + ${mtt(bin(nb))} = ${mtt(bin(s))}` },
      { k: 'bits.signedValue', tex: `${mtt(bin(s))}_2 = ${a - b}` },
    ],
    canonical: `sub|${a}|${b}`,
  };
}

/** Independent bit arithmetic: one bit at a time over the 8 positions. */
function perBit(a: number, b: number, f: (x: number, y: number) => number): number {
  let r = 0;
  for (let i = 0; i < 8; i++) r += f((a >> i) & 1, (b >> i) & 1) * 2 ** i;
  return r;
}
export const bitsEngine: CategoryEngine = {
  id: 'CS01',
  version: '1.0.0',
  subcategories: Object.values(BITS_SUB),
  generate: (rng, opts) => bitsDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as BitsData;
    const v = valOf(ex);
    const b = d.b ?? 0;
    const expect = (): number => {
      switch (d.kind) {
        case 'add':
          return parseInt(bin(d.a), 2) + parseInt(bin(b), 2);
        case 'and':
          return perBit(d.a, b, (x, y) => x * y);
        case 'or':
          return perBit(d.a, b, (x, y) => Math.max(x, y));
        case 'xor':
          return perBit(d.a, b, (x, y) => (x + y) % 2);
        case 'shl':
          return (d.a * 2 ** (d.k ?? 0)) % 256;
        case 'shr':
          return Math.floor(d.a / 2 ** (d.k ?? 0));
        case 'signed': {
          const w = d.width ?? 8;
          return d.a >= 2 ** (w - 1) ? d.a - 2 ** w : d.a;
        }
        case 'sub':
          return (((d.a + perBit(b, 255, (x, y) => (x + y) % 2) + 1) & 255) << 24) >> 24;
      }
    };
    return runChecks('bit-arith@1', [
      ['operandsInWidth', () => [d.a, b].every((x) => Number.isInteger(x) && x >= 0 && x < 2 ** (d.width ?? 8))],
      ['recomputedPerBit', () => expect() === v],
      ['integerAnswer', () => Number.isSafeInteger(v)],
    ]);
  },
};

// ------------------------------------------------------------------ CS02 logic circuits
export type LExpr =
  | { op: 'var'; v: string }
  | { op: 'not'; x: LExpr }
  | { op: 'and' | 'or' | 'xor' | 'nand' | 'nor'; l: LExpr; r: LExpr };
export interface LogicData {
  kind: 'eval' | 'table' | 'count';
  vars: string[];
  expr: LExpr;
  inputs?: number[];
}
const BIN_OPS = ['and', 'or', 'xor', 'nand', 'nor'] as const;
export function evalL(e: LExpr, env: Record<string, number>): number {
  switch (e.op) {
    case 'var':
      return env[e.v];
    case 'not':
      return 1 - evalL(e.x, env);
    default: {
      const l = evalL(e.l, env);
      const r = evalL(e.r, env);
      const v = e.op === 'and' || e.op === 'nand' ? l & r : e.op === 'xor' ? l ^ r : l | r;
      return e.op === 'nand' || e.op === 'nor' ? 1 - v : v;
    }
  }
}
const isBin = (e: LExpr) => e.op !== 'var' && e.op !== 'not';
const BIN_TEX = { and: '\\cdot', or: '+', xor: '\\oplus', nand: '\\cdot', nor: '+' } as const;
export function texL(e: LExpr): string {
  const p = (c: LExpr) => (isBin(c) && !(c.op === 'nand' || c.op === 'nor') ? `(${texL(c)})` : texL(c));
  if (e.op === 'var') return e.v;
  if (e.op === 'not') return `\\overline{${texL(e.x)}}`;
  const inner = `${p(e.l)} ${BIN_TEX[e.op]} ${p(e.r)}`;
  return e.op === 'nand' || e.op === 'nor' ? `\\overline{${inner}}` : inner;
}
export function plainL(e: LExpr): string {
  const p = (c: LExpr) => (isBin(c) ? `(${plainL(c)})` : plainL(c));
  if (e.op === 'var') return e.v;
  if (e.op === 'not') return `NOT ${p(e.x)}`;
  return `${p(e.l)} ${e.op.toUpperCase()} ${p(e.r)}`;
}
/** One node evaluated from its children's values, e.g. "\overline{1 \cdot 0}". */
export function nodeTex(e: LExpr, env: Record<string, number>): string {
  if (e.op === 'var') return String(env[e.v]);
  if (e.op === 'not') return `\\overline{${evalL(e.x, env)}}`;
  const inner = `${evalL(e.l, env)} ${BIN_TEX[e.op]} ${evalL(e.r, env)}`;
  return e.op === 'nand' || e.op === 'nor' ? `\\overline{${inner}}` : inner;
}
const varsIn = (e: LExpr, acc = new Set<string>()): Set<string> => {
  if (e.op === 'var') acc.add(e.v);
  else if (e.op === 'not') varsIn(e.x, acc);
  else {
    varsIn(e.l, acc);
    varsIn(e.r, acc);
  }
  return acc;
};
function randExpr(rng: Rng, vars: string[], depth: number): LExpr {
  if (depth === 0) return { op: 'var', v: rng.pick(vars) };
  if (rng.bool(0.15)) {
    const x = randExpr(rng, vars, depth - 1);
    return x.op === 'not' ? x : { op: 'not', x };
  }
  const l = randExpr(rng, vars, depth - 1);
  const r = randExpr(rng, vars, rng.bool(0.4) ? 0 : depth - 1);
  return { op: rng.pick(BIN_OPS), l, r };
}
/** Non-variable sub-expressions, children first, each once. */
export function postOrder(e: LExpr, out: LExpr[] = [], seen = new Set<string>()): LExpr[] {
  if (e.op === 'var') return out;
  if (e.op === 'not') postOrder(e.x, out, seen);
  else {
    postOrder(e.l, out, seen);
    postOrder(e.r, out, seen);
  }
  const key = texL(e);
  if (!seen.has(key)) {
    seen.add(key);
    out.push(e);
  }
  return out;
}
export const rowsOf = (n: number) =>
  Array.from({ length: 2 ** n }, (_, i) => Array.from({ length: n }, (_, j) => (i >> (n - 1 - j)) & 1));
const envOf = (vars: string[], bits: number[]) => Object.fromEntries(vars.map((v, i) => [v, bits[i]]));
const LOGIC: Record<Difficulty, { sub: string; kind: LogicData['kind']; vars: string[]; depth: [number, number] }> = {
  1: { sub: 'evaluateTwo', kind: 'eval', vars: ['A', 'B'], depth: [2, 2] },
  2: { sub: 'evaluateThree', kind: 'eval', vars: ['A', 'B', 'C'], depth: [3, 3] },
  3: { sub: 'truthTableTwo', kind: 'table', vars: ['A', 'B'], depth: [2, 3] },
  4: { sub: 'truthTableThree', kind: 'table', vars: ['A', 'B', 'C'], depth: [3, 3] },
  5: { sub: 'countFour', kind: 'count', vars: ['A', 'B', 'C', 'D'], depth: [3, 4] },
};
function logicDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = LOGIC[opts.difficulty];
  const expr = randExpr(rng, L.vars, rng.int(L.depth[0], L.depth[1]));
  if (varsIn(expr).size !== L.vars.length) return null;
  const col = rowsOf(L.vars.length).map((r) => evalL(expr, envOf(L.vars, r)));
  if (col.every((x) => x === col[0])) return null; // constant functions are degenerate
  const base = { subcategory: L.sub, difficulty: opts.difficulty };
  const F = `F = ${texL(expr)}`;
  if (L.kind === 'eval') {
    const inputs = L.vars.map(() => rng.int(0, 1));
    const env = envOf(L.vars, inputs);
    const given = L.vars.map((v, i) => `${v} = ${inputs[i]}`).join(',\\ ');
    const steps: Step[] = postOrder(expr).map((s) => ({
      k: 'logic.eval',
      tex: `${texL(s)} = ${nodeTex(s, env)} = ${evalL(s, env)}`,
    }));
    return {
      ...base,
      question: {
        latex: `${F}\\quad (${given})`,
        plainText: `F = ${plainL(expr)}; ${L.vars.map((v, i) => `${v}=${inputs[i]}`).join(', ')}`,
        instructionKey: 'q.logic.eval',
      },
      data: { kind: 'eval', vars: L.vars, expr, inputs } satisfies LogicData,
      answer: value(evalL(expr, env)),
      solutionSteps: steps,
      canonical: `eval|${plainL(expr)}|${inputs.join('')}`,
    };
  }
  const rows = rowsOf(L.vars.length);
  if (L.kind === 'table') {
    return {
      ...base,
      question: { latex: F, plainText: `F = ${plainL(expr)}`, instructionKey: 'q.logic.table' },
      data: { kind: 'table', vars: L.vars, expr } satisfies LogicData,
      answer: sequence(col),
      solutionSteps: rows.map((r, i) => ({
        k: 'logic.row',
        p: { row: r.join('') },
        tex: `${L.vars.map((v, j) => `${v}=${r[j]}`).join(',\\ ')}:\\ F = ${col[i]}`,
      })),
      canonical: `table|${plainL(expr)}`,
    };
  }
  const ones = col.flatMap((x, i) => (x ? [i] : []));
  return {
    ...base,
    question: { latex: F, plainText: `F = ${plainL(expr)}`, instructionKey: 'q.logic.count' },
    data: { kind: 'count', vars: L.vars, expr } satisfies LogicData,
    answer: value(ones.length),
    solutionSteps: [
      { k: 'logic.minterms', p: { m: list(ones) }, tex: `m(${ones.join(', ')})` },
      { k: 'result', tex: `${ones.length}` },
    ],
    canonical: `count|${plainL(expr)}`,
  };
}
/** Independent evaluation: the expression is rewritten as boolean JS logic without bitwise operators. */
function evalBool(e: LExpr, env: Record<string, number>): boolean {
  switch (e.op) {
    case 'var':
      return env[e.v] === 1;
    case 'not':
      return !evalBool(e.x, env);
    case 'and':
      return evalBool(e.l, env) && evalBool(e.r, env);
    case 'or':
      return evalBool(e.l, env) || evalBool(e.r, env);
    case 'xor':
      return evalBool(e.l, env) !== evalBool(e.r, env);
    case 'nand':
      return !(evalBool(e.l, env) && evalBool(e.r, env));
    case 'nor':
      return !(evalBool(e.l, env) || evalBool(e.r, env));
  }
}
export const logicEngine: CategoryEngine = {
  id: 'CS02',
  version: '1.0.0',
  subcategories: Object.values(LOGIC).map((l) => l.sub),
  generate: (rng, opts) => logicDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as LogicData;
    const col = rowsOf(d.vars.length).map((r) => (evalBool(d.expr, envOf(d.vars, r)) ? 1 : 0));
    return runChecks('truth-enum@1', [
      ['allVariablesUsed', () => varsIn(d.expr).size === d.vars.length],
      ['notConstant', () => col.some((x) => x !== col[0])],
      [
        'recomputed',
        () =>
          d.kind === 'eval'
            ? valOf(ex) === (evalBool(d.expr, envOf(d.vars, d.inputs ?? [])) ? 1 : 0)
            : d.kind === 'table'
              ? sameSeq(seqOf(ex), col)
              : valOf(ex) === col.filter((x) => x === 1).length,
      ],
    ]);
  },
};

// ------------------------------------------------------------------ CS07 IP subnetting
export interface NetData {
  kind: 'network' | 'broadcast' | 'lastHost' | 'split';
  ip: number[];
  prefix: number;
  parts?: number;
  index?: number;
}
const NET_SUB: Record<Difficulty, string> = {
  1: 'networkByteBoundary',
  2: 'networkAddress',
  3: 'broadcastAddress',
  4: 'lastUsableHost',
  5: 'equalSubnets',
};
export const toInt = (ip: number[]) => ip.reduce((s, o) => s * 256 + o, 0);
export const fromInt = (n: number) => [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256);
export const maskInt = (p: number) => 2 ** 32 - 2 ** (32 - p);
const partialPrefix = (rng: Rng, hi: number) => {
  for (;;) {
    const p = rng.int(17, hi);
    if (p !== 24) return p;
  }
};
function netDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const base = { subcategory: NET_SUB[L], difficulty: L };
  if (L === 5) {
    const ip = [rng.int(10, 223), rng.int(0, 255), rng.int(0, 255), 0];
    const s = rng.int(2, 4);
    const parts = 2 ** s;
    const block = 256 / parts;
    const index = rng.int(1, parts);
    const answer = [ip[0], ip[1], ip[2], index * block - 1];
    const pre = `${ip[0]}.${ip[1]}.${ip[2]}`;
    return {
      ...base,
      question: {
        latex: `${pre}.0/24 \\;\\to\\; ${parts} \\times /${24 + s},\\quad \\#${index}`,
        plainText: `${pre}.0/24 -> ${parts} x /${24 + s}, #${index}`,
        instructionKey: 'q.net.split',
      },
      data: { kind: 'split', ip, prefix: 24, parts, index } satisfies NetData,
      answer: dotted(answer),
      solutionSteps: [
        { k: 'net.split', p: { s }, tex: `/24 + ${s} = /${24 + s},\\ 2^{${8 - s}} = ${block}` },
        {
          k: 'net.range',
          p: { index },
          tex: `${pre}.${(index - 1) * block} - ${pre}.${index * block - 1}`,
        },
        { k: 'result', tex: answer.join('.') },
      ],
      canonical: `split|${pre}|${s}|${index}`,
    };
  }
  const prefix = L === 1 ? rng.pick([8, 16, 24]) : partialPrefix(rng, L === 4 ? 29 : 30);
  const ip = [rng.int(1, 223), rng.int(0, 255), rng.int(0, 255), rng.int(0, 255)];
  const kind: NetData['kind'] = L <= 2 ? 'network' : L === 3 ? 'broadcast' : 'lastHost';
  const m = maskInt(prefix);
  const net = toInt(ip) - (toInt(ip) % 2 ** (32 - prefix));
  const bcast = net + 2 ** (32 - prefix) - 1;
  const answer = fromInt(kind === 'network' ? net : kind === 'broadcast' ? bcast : bcast - 1);
  const maskOct = fromInt(m);
  const steps: Step[] = [{ k: 'net.mask', p: { prefix }, tex: `/${prefix} \\Rightarrow ${maskOct.join('.')}` }];
  if (prefix % 8) {
    const i = Math.floor(prefix / 8);
    const mo = maskOct[i];
    steps.push({ k: 'net.octet', p: { octet: i + 1 }, tex: `${ip[i]} = ${mtt(bin(ip[i]))}_2` });
    if (kind === 'network') {
      const r = ip[i] & mo;
      steps.push({ k: 'net.and', tex: `${mtt(bin(ip[i]))} \\land ${mtt(bin(mo))} = ${mtt(bin(r))} = ${r}` });
    } else {
      const r = ip[i] | (255 - mo);
      steps.push({ k: 'net.or', tex: `${mtt(bin(ip[i]))} \\lor ${mtt(bin(255 - mo))} = ${mtt(bin(r))} = ${r}` });
    }
  }
  if (kind === 'lastHost') steps.push({ k: 'net.lastHost', tex: `${fromInt(bcast).join('.')} - 1` });
  steps.push({ k: 'result', tex: answer.join('.') });
  return {
    ...base,
    question: {
      latex: `${ip.join('.')}/${prefix}`,
      plainText: `${ip.join('.')}/${prefix}`,
      instructionKey:
        kind === 'network' ? 'q.net.network' : kind === 'broadcast' ? 'q.net.broadcast' : 'q.net.lastHost',
    },
    data: { kind, ip, prefix } satisfies NetData,
    answer: dotted(answer),
    solutionSteps: steps,
    canonical: `${kind}|${ip.join('.')}|${prefix}`,
  };
}
/** Independent check per octet: an octet inside the host part is rounded down to its block. */
function netByOctets(d: NetData): number[] {
  if (d.kind === 'split') {
    const block = 256 / (d.parts ?? 1);
    return [d.ip[0], d.ip[1], d.ip[2], (d.index ?? 0) * block - 1];
  }
  const out = d.ip.map((o, i) => {
    const hostBits = Math.min(8, Math.max(0, 32 - d.prefix - 8 * (3 - i)));
    const size = 2 ** hostBits;
    return d.kind === 'network' ? o - (o % size) : o - (o % size) + size - 1;
  });
  if (d.kind === 'lastHost') out[3] -= 1;
  return out;
}
export const netEngine: CategoryEngine = {
  id: 'CS07',
  version: '1.0.0',
  subcategories: Object.values(NET_SUB),
  generate: (rng, opts) => netDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as NetData;
    return runChecks('octet-blocks@1', [
      ['validAddress', () => d.ip.length === 4 && d.ip.every((o) => Number.isInteger(o) && o >= 0 && o < 256)],
      ['prefixRange', () => d.prefix >= 8 && d.prefix <= 30],
      ['recomputedPerOctet', () => sameSeq(seqOf(ex), netByOctets(d))],
    ]);
  },
};
