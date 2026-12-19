// Algevia 3.0 Release D (D-63, D-66): CS08 finite automata and CS09 code tracing (including loop counts as a
// complexity measure). Programs are small syntax trees interpreted with an operation budget; no text is ever
// evaluated, and the verifiers use brute force or closed forms instead of the interpreter.
import type { Rng } from '../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../math/common.ts';
import { list, mtt, valOf, value } from './common.ts';

// ------------------------------------------------------------------ CS08 finite automata
export interface DfaData {
  kind: 'run' | 'prefixes' | 'count';
  delta: number[][]; // delta[state][symbol], symbols a = 0, b = 1
  accept: number[];
  w?: string;
  len?: number;
}
const SYM = ['a', 'b'];
const DFA: Record<Difficulty, { sub: string; kind: DfaData['kind']; n: number[]; len: [number, number] }> = {
  1: { sub: 'runThreeStates', kind: 'run', n: [3], len: [4, 6] },
  2: { sub: 'runFourStates', kind: 'run', n: [4], len: [6, 8] },
  3: { sub: 'acceptedPrefixes', kind: 'prefixes', n: [3, 4], len: [6, 8] },
  4: { sub: 'countThreeStates', kind: 'count', n: [3], len: [3, 5] },
  5: { sub: 'countFourStates', kind: 'count', n: [4], len: [6, 8] },
};
export function dfaTable(d: Pick<DfaData, 'delta' | 'accept'>): string {
  const name = (s: number) => `q_{${s}}${d.accept.includes(s) ? '^{*}' : ''}`;
  const rows = d.delta.map((r, s) => `${s === 0 ? '\\to ' : ''}${name(s)} & q_{${r[0]}} & q_{${r[1]}}`);
  return `\\begin{array}{c|cc} & ${mtt('a')} & ${mtt('b')}\\\\\\hline ${rows.join('\\\\')}\\end{array}`;
}
const reachable = (delta: number[][]) => {
  const seen = new Set([0]);
  const todo = [0];
  while (todo.length)
    for (const t of delta[todo.pop() as number])
      if (!seen.has(t)) {
        seen.add(t);
        todo.push(t);
      }
  return seen.size === delta.length;
};
export function runStates(delta: number[][], w: string): number[] {
  const states = [0];
  for (const c of w) states.push(delta[states[states.length - 1]][SYM.indexOf(c)]);
  return states;
}
function dfaDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = DFA[opts.difficulty];
  const n = rng.pick(L.n);
  const delta = Array.from({ length: n }, () => [rng.int(0, n - 1), rng.int(0, n - 1)]);
  const accept = Array.from({ length: n }, (_, i) => i).filter(() => rng.bool(0.4));
  if (!reachable(delta) || accept.length === 0 || accept.length === n) return null;
  const len = rng.int(L.len[0], L.len[1]);
  const base = { subcategory: L.sub, difficulty: opts.difficulty };
  const table = dfaTable({ delta, accept });
  if (L.kind === 'count') {
    let counts: number[] = Array.from({ length: n }, (_, s) => (s === 0 ? 1 : 0));
    const steps: Step[] = [];
    for (let i = 1; i <= len; i++) {
      const next = new Array<number>(n).fill(0);
      counts.forEach((c, s) => delta[s].forEach((t) => (next[t] += c)));
      counts = next;
      steps.push({ k: 'dfa.layer', p: { i }, tex: `i=${i}:\\ (${counts.join(', ')})` });
    }
    const total = accept.reduce((s, q) => s + counts[q], 0);
    if (total === 0 || total === 2 ** len) return null;
    steps.push({ k: 'dfa.sum', tex: `${accept.map((q) => counts[q]).join(' + ')} = ${total}` });
    return {
      ...base,
      question: {
        latex: `${table}\\quad |w| = ${len}`,
        plainText: `DFA ${JSON.stringify(delta)} F=${list(accept)} |w|=${len}`,
        instructionKey: 'q.dfa.count',
      },
      data: { kind: 'count', delta, accept, len } satisfies DfaData,
      answer: value(total),
      solutionSteps: steps,
      canonical: `count|${JSON.stringify(delta)}|${list(accept)}|${len}`,
      handwritingCells: n * 3,
    };
  }
  const w = Array.from({ length: len }, () => rng.pick(SYM)).join('');
  const states = runStates(delta, w);
  const run: Step = {
    k: 'dfa.run',
    p: { states: list(states) },
    tex: states.map((s, i) => (i === 0 ? `q_{${s}}` : `\\xrightarrow{${mtt(w[i - 1])}} q_{${s}}`)).join(' '),
  };
  const q = {
    latex: `${table}\\quad w = ${mtt(w)}`,
    plainText: `DFA ${JSON.stringify(delta)} F=${list(accept)} w=${w}`,
  };
  if (L.kind === 'run') {
    const last = states[states.length - 1];
    return {
      ...base,
      question: { ...q, instructionKey: 'q.dfa.run' },
      data: { kind: 'run', delta, accept, w } satisfies DfaData,
      answer: value(last),
      solutionSteps: [run, { k: 'result', tex: `q_{${last}}` }],
      canonical: `run|${JSON.stringify(delta)}|${w}`,
      handwritingCells: n * 3,
    };
  }
  const pos = states.flatMap((s, i) => (i > 0 && accept.includes(s) ? [i] : []));
  if (pos.length === 0 || pos.length === len) return null;
  return {
    ...base,
    question: { ...q, instructionKey: 'q.dfa.prefixes' },
    data: { kind: 'prefixes', delta, accept, w } satisfies DfaData,
    answer: value(pos.length),
    solutionSteps: [
      run,
      { k: 'dfa.accepted', p: { positions: list(pos) }, tex: `i \\in \\{${pos.join(', ')}\\}` },
      { k: 'result', tex: `${pos.length}` },
    ],
    canonical: `prefixes|${JSON.stringify(delta)}|${list(accept)}|${w}`,
    handwritingCells: n * 3,
  };
}
/** Independent: every string of the length is run separately (no dynamic programming). */
function dfaCheck(d: DfaData, v: number): boolean {
  const accepts = (s: string) => d.accept.includes(runStates(d.delta, s).pop() as number);
  if (d.kind === 'count') {
    const L = d.len ?? 0;
    let c = 0;
    for (let m = 0; m < 2 ** L; m++)
      c += accepts(m.toString(2).padStart(L, '0').replace(/0/g, 'a').replace(/1/g, 'b')) ? 1 : 0;
    return c === v;
  }
  const w = d.w ?? '';
  if (d.kind === 'run') return runStates(d.delta, w).pop() === v;
  let c = 0;
  for (let i = 1; i <= w.length; i++) c += accepts(w.slice(0, i)) ? 1 : 0;
  return c === v;
}
export const dfaEngine: CategoryEngine = {
  id: 'CS08',
  version: '1.0.0',
  subcategories: Object.values(DFA).map((l) => l.sub),
  generate: (rng, opts) => dfaDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as DfaData;
    return runChecks('string-enum@1', [
      ['totalTransitions', () => d.delta.every((r) => r.length === 2 && r.every((t) => t >= 0 && t < d.delta.length))],
      ['allStatesReachable', () => reachable(d.delta)],
      ['recomputedByEnumeration', () => dfaCheck(d, valOf(ex))],
    ]);
  },
};

// ------------------------------------------------------------------ CS09 code tracing
export type Expr = number | string | { op: '+' | '-' | '*' | 'div' | 'mod'; l: Expr; r: Expr };
export interface CondE {
  op: '>' | '<' | '=' | '<>';
  l: Expr;
  r: Expr;
}
export type Stmt =
  | { t: 'set'; v: string; e: Expr }
  | { t: 'for'; v: string; from: Expr; to: Expr; body: Stmt[] }
  | { t: 'while'; c: CondE; body: Stmt[] }
  | { t: 'if'; c: CondE; then: Stmt[]; else?: Stmt[] };
export interface TraceData {
  kind: 'assignments' | 'forLoop' | 'whileLoop' | 'loopWithIf' | 'nestedCount';
  prog: Stmt[];
  out: string;
}
const OP_TEX = { '+': '+', '-': '-', '*': '\\cdot', div: '\\operatorname{div}', mod: '\\bmod' } as const;
const REL_TEX = { '>': '>', '<': '<', '=': '=', '<>': '\\ne' } as const;
const fdiv = (a: number, b: number) => Math.floor(a / b);
export function evalE(e: Expr, env: Record<string, number>): number {
  if (typeof e === 'number') return e;
  if (typeof e === 'string') return env[e];
  const l = evalE(e.l, env);
  const r = evalE(e.r, env);
  return e.op === '+'
    ? l + r
    : e.op === '-'
      ? l - r
      : e.op === '*'
        ? l * r
        : e.op === 'div'
          ? fdiv(l, r)
          : l - r * fdiv(l, r);
}
const evalC = (c: CondE, env: Record<string, number>) => {
  const l = evalE(c.l, env);
  const r = evalE(c.r, env);
  return c.op === '>' ? l > r : c.op === '<' ? l < r : c.op === '=' ? l === r : l !== r;
};
/** TeX of an expression; with env the variables are replaced by values (negative values in parentheses). */
export function texE(e: Expr, env?: Record<string, number>): string {
  if (typeof e === 'number') return e < 0 ? `(${e})` : String(e);
  if (typeof e === 'string') return env ? texE(env[e]) : e;
  const p = (c: Expr) => (typeof c === 'object' ? `(${texE(c, env)})` : texE(c, env));
  return `${p(e.l)} ${OP_TEX[e.op]} ${p(e.r)}`;
}
const texC = (c: CondE) => `${texE(c.l)} ${REL_TEX[c.op]} ${texE(c.r)}`;
const KW = (w: string) => `\\textbf{${w}}`;
export function codeLines(prog: Stmt[], depth = 0): string[] {
  const ind = '\\quad '.repeat(depth);
  return prog.flatMap((s): string[] => {
    if (s.t === 'set') return [`${ind}${s.v} \\leftarrow ${texE(s.e)}`];
    if (s.t === 'for')
      return [
        `${ind}${KW('for')}\\ ${s.v} \\leftarrow ${texE(s.from)}\\ ${KW('to')}\\ ${texE(s.to)}\\ ${KW('do')}`,
        ...codeLines(s.body, depth + 1),
      ];
    if (s.t === 'while') return [`${ind}${KW('while')}\\ ${texC(s.c)}\\ ${KW('do')}`, ...codeLines(s.body, depth + 1)];
    return [
      `${ind}${KW('if')}\\ ${texC(s.c)}\\ ${KW('then')}`,
      ...codeLines(s.then, depth + 1),
      ...(s.else ? [`${ind}${KW('else')}`, ...codeLines(s.else, depth + 1)] : []),
    ];
  });
}
/** Variables assigned in a body, in first-assignment order (inner loop counters excluded). */
export function assigned(body: Stmt[], out: string[] = []): string[] {
  for (const s of body) {
    if (s.t === 'set' && !out.includes(s.v)) out.push(s.v);
    if (s.t === 'for' || s.t === 'while') assigned(s.body, out);
    if (s.t === 'if') {
      assigned(s.then, out);
      assigned(s.else ?? [], out);
    }
  }
  return out;
}
const BUDGET = 5000;
/** Interpreter with an operation budget; returns the trace steps of the top-level statements. */
export function runProgram(prog: Stmt[]): { env: Record<string, number>; steps: Step[] } {
  const env: Record<string, number> = {};
  let ops = 0;
  const tick = () => {
    if (++ops > BUDGET) throw new Error('budget');
  };
  const exec = (body: Stmt[]) => {
    for (const s of body) {
      tick();
      if (s.t === 'set') env[s.v] = evalE(s.e, env);
      else if (s.t === 'for')
        for (env[s.v] = evalE(s.from, env); env[s.v] <= evalE(s.to, env); env[s.v]++) {
          tick();
          exec(s.body);
        }
      else if (s.t === 'while')
        while (evalC(s.c, env)) {
          tick();
          exec(s.body);
        }
      else exec(evalC(s.c, env) ? s.then : (s.else ?? []));
    }
  };
  const steps: Step[] = [];
  const show = (vars: string[]) => vars.map((x) => `${x} = ${texE(env[x])}`).join(',\\ ');
  for (const s of prog) {
    if (s.t === 'set') {
      const val = evalE(s.e, env);
      const tex =
        typeof s.e === 'number' ? `${s.v} = ${texE(val)}` : `${s.v} = ${texE(s.e)} = ${texE(s.e, env)} = ${texE(val)}`;
      env[s.v] = val;
      steps.push({ k: 'trace.set', p: { v: s.v }, tex });
    } else if (s.t === 'for') {
      const vars = assigned(s.body);
      for (env[s.v] = evalE(s.from, env); env[s.v] <= evalE(s.to, env); env[s.v]++) {
        tick();
        exec(s.body);
        steps.push({ k: 'trace.iter', p: { i: env[s.v] }, tex: `${s.v} = ${env[s.v]}:\\ ${show(vars)}` });
      }
    } else if (s.t === 'while') {
      const vars = assigned(s.body);
      let k = 0;
      while (evalC(s.c, env)) {
        tick();
        exec(s.body);
        steps.push({ k: 'trace.pass', p: { n: ++k }, tex: `${k}:\\ ${show(vars)}` });
      }
    } else exec([s]);
  }
  return { env, steps };
}
const V = (x: string): Expr => x;
const bin = (op: '+' | '-' | '*' | 'div' | 'mod', l: Expr, r: Expr): Expr => ({ op, l, r });
const TRACE: Record<Difficulty, TraceData['kind']> = {
  1: 'assignments',
  2: 'forLoop',
  3: 'whileLoop',
  4: 'loopWithIf',
  5: 'nestedCount',
};
function traceProgram(rng: Rng, kind: TraceData['kind']): { prog: Stmt[]; out: string } {
  if (kind === 'assignments') {
    const prog: Stmt[] = [
      { t: 'set', v: 'a', e: rng.int(1, 9) },
      { t: 'set', v: 'b', e: rng.int(1, 9) },
    ];
    const defined = ['a', 'b'];
    for (let i = 0; i < 3; i++) {
      const v = i === 2 ? 'c' : rng.pick(['a', 'b']);
      const l = V(rng.pick(defined));
      const r: Expr = rng.bool(0.5) ? V(rng.pick(defined)) : rng.int(2, 6);
      prog.push({ t: 'set', v, e: bin(rng.pick(['+', '-', '*'] as const), l, r) });
    }
    return { prog, out: 'c' };
  }
  if (kind === 'forLoop') {
    const lo = rng.int(1, 3);
    const body = rng.pick([
      bin('+', 's', 'i'),
      bin('+', 's', bin('*', rng.int(2, 5), 'i')),
      bin('+', 's', bin('*', 'i', 'i')),
      bin('-', bin('*', 's', 2), 'i'),
    ]);
    return {
      prog: [
        { t: 'set', v: 's', e: rng.int(0, 5) },
        { t: 'for', v: 'i', from: lo, to: lo + rng.int(3, 6), body: [{ t: 'set', v: 's', e: body }] },
      ],
      out: 's',
    };
  }
  if (kind === 'whileLoop') {
    const form = rng.int(0, 2);
    if (form === 0)
      return {
        prog: [
          { t: 'set', v: 'x', e: rng.int(20, 999) },
          { t: 'set', v: 'c', e: 0 },
          {
            t: 'while',
            c: { op: '>', l: 'x', r: 1 },
            body: [
              { t: 'set', v: 'x', e: bin('div', 'x', 2) },
              { t: 'set', v: 'c', e: bin('+', 'c', 1) },
            ],
          },
        ],
        out: 'c',
      };
    if (form === 1)
      return {
        prog: [
          { t: 'set', v: 'n', e: rng.int(100, 99999) },
          { t: 'set', v: 's', e: 0 },
          {
            t: 'while',
            c: { op: '>', l: 'n', r: 0 },
            body: [
              { t: 'set', v: 's', e: bin('+', 's', bin('mod', 'n', 10)) },
              { t: 'set', v: 'n', e: bin('div', 'n', 10) },
            ],
          },
        ],
        out: 's',
      };
    const a = rng.int(20, 99);
    const b = rng.int(5, 40);
    return {
      prog: [
        { t: 'set', v: 'a', e: a },
        { t: 'set', v: 'b', e: b },
        {
          t: 'while',
          c: { op: '<>', l: 'a', r: 'b' },
          body: [
            {
              t: 'if',
              c: { op: '>', l: 'a', r: 'b' },
              then: [{ t: 'set', v: 'a', e: bin('-', 'a', 'b') }],
              else: [{ t: 'set', v: 'b', e: bin('-', 'b', 'a') }],
            },
          ],
        },
      ],
      out: 'a',
    };
  }
  if (kind === 'loopWithIf') {
    const m = rng.int(2, 4);
    const k = rng.int(1, 3);
    const then = rng.pick([bin('+', 's', 'i'), bin('+', 's', bin('*', 2, 'i')), bin('+', 's', k + 1)]);
    const other = rng.pick([bin('-', 's', k), bin('+', 's', 1)]);
    return {
      prog: [
        { t: 'set', v: 's', e: rng.int(0, 9) },
        {
          t: 'for',
          v: 'i',
          from: 1,
          to: rng.int(6, 12),
          body: [
            {
              t: 'if',
              c: { op: '=', l: bin('mod', 'i', m), r: 0 },
              then: [{ t: 'set', v: 's', e: then }],
              else: [{ t: 'set', v: 's', e: other }],
            },
          ],
        },
      ],
      out: 's',
    };
  }
  const a = rng.int(1, 3);
  const n = rng.int(a + 4, a + 14);
  const step = rng.int(1, 3);
  const [from, to] = rng.pick([
    [1, 'i'],
    ['i', n],
    [1, n],
    [bin('+', 'i', 1), n],
    [1, bin('*', 2, 'i')],
  ] as [Expr, Expr][]);
  return {
    prog: [
      { t: 'set', v: 'c', e: 0 },
      {
        t: 'for',
        v: 'i',
        from: a,
        to: n,
        body: [{ t: 'for', v: 'j', from, to, body: [{ t: 'set', v: 'c', e: bin('+', 'c', step) }] }],
      },
    ],
    out: 'c',
  };
}
function traceDraft(rng: Rng, opts: GenOptions): Draft | null {
  const kind = TRACE[opts.difficulty];
  const { prog, out } = traceProgram(rng, kind);
  let res;
  try {
    res = runProgram(prog);
  } catch {
    return null;
  }
  const v = res.env[out];
  if (!Number.isSafeInteger(v) || res.steps.length > 16 || Math.abs(v) > 100000) return null;
  const lines = [...codeLines(prog), `${KW('print')}\\ ${out}`];
  return {
    subcategory: kind,
    difficulty: opts.difficulty,
    question: {
      latex: `\\begin{array}{l}${lines.join('\\\\')}\\end{array}`,
      plainText: JSON.stringify(prog),
      instructionKey: 'q.trace.value',
    },
    data: { kind, prog, out } satisfies TraceData,
    answer: { latex: `${out} = ${v}`, plainText: `${out} = ${v}`, value: { value: v } },
    solutionSteps: [...res.steps, { k: 'result', tex: `${out} = ${texE(v)}` }],
    canonical: `${kind}|${JSON.stringify(prog)}`,
    handwritingCells: lines.length,
  };
}
/** Independent results: closed forms for the loop shapes, a separate recursive evaluator otherwise. */
function traceCheck(d: TraceData, v: number): boolean {
  if (d.kind === 'nestedCount') {
    const outer = d.prog[1] as Extract<Stmt, { t: 'for' }>;
    const inner = outer.body[0] as Extract<Stmt, { t: 'for' }>;
    const [a, n] = [outer.from as number, outer.to as number];
    const step = ((inner.body[0] as Extract<Stmt, { t: 'set' }>).e as { r: number }).r;
    const S1 = (n * (n + 1) - (a - 1) * a) / 2; // sum of i for i = a … n
    const cnt = n - a + 1;
    const f = JSON.stringify([inner.from, inner.to]);
    const closed: Record<string, number> = {
      [JSON.stringify([1, 'i'])]: S1,
      [JSON.stringify(['i', n])]: cnt * (n + 1) - S1,
      [JSON.stringify([1, n])]: cnt * n,
      [JSON.stringify([bin('+', 'i', 1), n])]: cnt * n - S1,
      [JSON.stringify([1, bin('*', 2, 'i')])]: 2 * S1,
    };
    return closed[f] * step === v;
  }
  // a second interpreter: statements rewritten as closures before running
  type Env = Map<string, number>;
  const ev = (e: Expr, env: Env): number =>
    typeof e === 'number'
      ? e
      : typeof e === 'string'
        ? (env.get(e) as number)
        : arith(e.op, ev(e.l, env), ev(e.r, env));
  const arith = (op: string, a: number, b: number) =>
    op === '+'
      ? a + b
      : op === '-'
        ? a - b
        : op === '*'
          ? a * b
          : op === 'div'
            ? (a - (((a % b) + b) % b)) / b
            : ((a % b) + b) % b;
  const cond = (c: CondE, env: Env) => {
    const [a, b] = [ev(c.l, env), ev(c.r, env)];
    return { '>': a > b, '<': a < b, '=': a === b, '<>': a !== b }[c.op];
  };
  let fuel = BUDGET * 2;
  const compile = (ss: Stmt[]): ((env: Env) => void) => {
    const fs = ss.map((s): ((env: Env) => void) => {
      if (s.t === 'set') return (env) => void env.set(s.v, ev(s.e, env));
      if (s.t === 'if') {
        const [t, e] = [compile(s.then), compile(s.else ?? [])];
        return (env) => (cond(s.c, env) ? t(env) : e(env));
      }
      const body = compile(s.body);
      if (s.t === 'while')
        return (env) => {
          while (cond(s.c, env)) {
            if (--fuel < 0) throw new Error('fuel');
            body(env);
          }
        };
      return (env) => {
        const hi = ev(s.to, env);
        for (let i = ev(s.from, env); i <= hi; i++) {
          if (--fuel < 0) throw new Error('fuel');
          env.set(s.v, i);
          body(env);
        }
      };
    });
    return (env) => fs.forEach((f) => f(env));
  };
  const env: Env = new Map();
  compile(d.prog)(env);
  return env.get(d.out) === v;
}
export const traceEngine: CategoryEngine = {
  id: 'CS09',
  version: '1.0.0',
  subcategories: Object.values(TRACE),
  generate: (rng, opts) => traceDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as TraceData;
    return runChecks('closure-interpreter@1', [
      ['outputAssigned', () => assigned(d.prog).includes(d.out)],
      ['recomputed', () => traceCheck(d, valOf(ex))],
      ['integerAnswer', () => Number.isSafeInteger(valOf(ex))],
    ]);
  },
};
