// Algevia 3.5 Release P (D-78): CS27 programming fundamentals — small programs in a stated pseudo-language (integers,
// arrays as references, var declarations with block scope, functions with value and ref parameters, if/else).
// Levels: 1 expression evaluation (precedence, div/mod; short-circuit and/or with counting calls yes(n)/no(n)),
// 2 scope and shadowing (blocks; functions and static scoping), 3 parameter passing (a table of the globals after a
// call by value and by reference; array aliasing), 4 recursion (number of calls, return value, the order in which
// calls start or return), 5 types and conversions in a fully stated small type system (multiple selection of type
// errors; matching expressions to their types).
// Answer forms: value (num), sequence (printed values), table (by value / by reference), order (calls), multi, match.
// The program is stored as a JSON syntax tree in `data.prog`; the generator runs that tree. verify() re-derives the
// answer from the code as shown: it parses the rendered lines with its own tokenizer and precedence-climbing parser
// and runs them with a second interpreter (frames, its own call log); the by-reference column re-runs the code with
// `ref` written into the signature; types are re-derived bottom-up from an explicit rule table.
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, Step } from '../../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../../math/common.ts';
import { codeTex, mtt, sequence, seqOf, tt, valOf, value } from '../common.ts';
import { listTex, matchAnswer, multiAnswer, orderAnswer, tableAnswer, type ChoiceOption } from '../forms.ts';

/** A syntax-tree node: a number, a name, or [op, ...operands] (expressions and statements alike). */
export type N = number | string | N[];
type Kind =
  | 'precedence'
  | 'shortCircuit'
  | 'blockScope'
  | 'functionScope'
  | 'valueVsReference'
  | 'arrayAliasing'
  | 'callCount'
  | 'returnValue'
  | 'callOrder'
  | 'returnOrder'
  | 'typeErrors'
  | 'expressionTypes';
export interface FunData {
  kind: Kind;
  prog?: N[];
  /** order questions: the calls (in start order) as shown, by index */
  shown?: number[];
  /** types: declarations [type, name, literal] and the expressions */
  decl?: [string, string, string][];
  exprs?: N[];
}
const LEVEL: Record<Kind, Difficulty> = {
  precedence: 1,
  shortCircuit: 1,
  blockScope: 2,
  functionScope: 2,
  valueVsReference: 3,
  arrayAliasing: 3,
  callCount: 4,
  returnValue: 4,
  callOrder: 4,
  returnOrder: 4,
  typeErrors: 5,
  expressionTypes: 5,
};

// ------------------------------------------------------------------ rendering
const PREC: Record<string, number> = {
  or: 1,
  and: 2,
  not: 3,
  '<': 4,
  '<=': 4,
  '>': 4,
  '>=': 4,
  '==': 4,
  '!=': 4,
  '+': 5,
  '-': 5,
  '*': 6,
  '/': 6,
  div: 6,
  mod: 6,
};
const isOp = (e: N): e is N[] => Array.isArray(e);
const prec = (e: N) => (isOp(e) && typeof e[0] === 'string' && e[0] in PREC ? PREC[e[0]] : 9);
/** An expression as code, with the fewest parentheses the precedence rules need (comparisons never chain). */
export function rx(e: N): string {
  if (!isOp(e)) return String(e);
  const [op, ...xs] = e as [string, ...N[]];
  if (op === 'call') return `${xs[0]}(${xs.slice(1).map(rx).join(', ')})`;
  if (op === 'idx') return `${xs[0]}[${rx(xs[1])}]`;
  if (op === 'arr') return `[${xs.join(', ')}]`;
  if (op === 'lit') return String(xs[1]);
  if (op === 'not') return `not ${prec(xs[0]) < 3 ? `(${rx(xs[0])})` : rx(xs[0])}`;
  const p = PREC[op];
  const lp = prec(xs[0]) < p || (p === 4 && prec(xs[0]) === 4);
  const rp = prec(xs[1]) <= p;
  return `${lp ? `(${rx(xs[0])})` : rx(xs[0])} ${op} ${rp ? `(${rx(xs[1])})` : rx(xs[1])}`;
}
const IND = '    ';
export function lines(prog: N[], ind = ''): string[] {
  return prog.flatMap((st): string[] => {
    const s = st as N[];
    switch (s[0]) {
      case 'var':
        return [`${ind}var ${s[1]} = ${rx(s[2])}`];
      case 'set':
        return [`${ind}${s[1]} = ${rx(s[2])}`];
      case 'seti':
        return [`${ind}${s[1]}[${rx(s[2])}] = ${rx(s[3])}`];
      case 'print':
        return [`${ind}print(${rx(s[1])})`];
      case 'ret':
        return [`${ind}return ${rx(s[1])}`];
      case 'do':
        return [`${ind}${rx(['call', ...s.slice(1)])}`];
      case 'block':
        return [`${ind}block:`, ...lines(s[1] as N[], ind + IND)];
      case 'fn':
        return [
          `${ind}function ${s[1]}(${(s[2] as [string, number][]).map(([n, r]) => (r ? `ref ${n}` : n)).join(', ')}):`,
          ...lines(s[3] as N[], ind + IND),
        ];
      case 'if':
        return [
          `${ind}if ${rx(s[1])}:`,
          ...lines(s[2] as N[], ind + IND),
          ...((s[3] as N[]).length ? [`${ind}else:`, ...lines(s[3] as N[], ind + IND)] : []),
        ];
    }
    throw new Error(`statement ${String(s[0])}`);
  });
}
const head = (st: N) => lines([st])[0].trim();

// ------------------------------------------------------------------ the generator's interpreter (syntax tree)
type Arr = { a: number[] };
type Val = number | boolean | Arr;
interface Cell {
  v: Val;
}
interface Scope {
  m: Map<string, Cell>;
  up: Scope | null;
}
interface Sem {
  /** dynamic scoping: a function body's enclosing scope is the caller's */
  dynamic?: boolean;
  /** no shadowing: blocks open no scope and var on a visible name assigns it */
  flat?: boolean;
  /** arrays copied on var, assignment and parameter passing */
  copyArrays?: boolean;
  /** every parameter by value / by reference */
  mode?: 'val' | 'ref';
}
export interface CallRec {
  f: string;
  args: number[];
  kids: number[];
  ret: number;
}
type Ev =
  | { k: 'out'; st: N; v: number }
  | { k: 'shadow'; st: N }
  | { k: 'atom'; e: N; v: boolean; count?: number }
  | { k: 'skip'; e: N }
  | { k: 'op'; op: string; a: number; b: number; r: number }
  | { k: 'ret'; c: number };
class Halt extends Error {}
const isArr = (v: Val): v is Arr => typeof v === 'object';
const CMP = new Set(['<', '<=', '>', '>=', '==', '!=']);

export function run(prog: N[], sem: Sem = {}) {
  const out: number[] = [];
  const calls: CallRec[] = [];
  const evs: Ev[] = [];
  const fns = new Map<string, N[]>();
  const G: Scope = { m: new Map(), up: null };
  let budget = 20000;
  let depth = 0;
  let cur = -1;
  const look = (s: Scope | null, n: string): Cell | undefined => {
    for (let t = s; t; t = t.up) {
      const c = t.m.get(n);
      if (c) return c;
    }
    return undefined;
  };
  const cell = (s: Scope, n: string) => {
    const c = look(s, n);
    if (!c) throw new Halt(`undefined ${n}`);
    return c;
  };
  const num = (v: Val): number => {
    if (typeof v !== 'number') throw new Halt('not a number');
    return v;
  };
  const bool = (v: Val): boolean => {
    if (typeof v !== 'boolean') throw new Halt('not a boolean');
    return v;
  };
  const copy = (v: Val): Val => (sem.copyArrays && isArr(v) ? { a: [...v.a] } : v);
  const fit = (x: number) => {
    if (!Number.isSafeInteger(x) || Math.abs(x) > 100000) throw new Halt('range');
    return x;
  };
  const scopeIn = (s: Scope): Scope => (sem.flat ? s : { m: new Map(), up: s });

  function ev(e: N, s: Scope): Val {
    if (typeof e === 'number') return e;
    if (typeof e === 'string') return cell(s, e).v;
    if (--budget < 0) throw new Halt('budget');
    const [op, ...xs] = e as [string, ...N[]];
    if (op === 'and' || op === 'or') {
      const a = bool(ev(xs[0], s));
      if ((op === 'and') !== a) {
        evs.push({ k: 'skip', e: xs[1] });
        return a;
      }
      return bool(ev(xs[1], s));
    }
    if (op === 'not') return !bool(ev(xs[0], s));
    if (op === 'call') return call(xs[0] as string, xs.slice(1), s);
    if (op === 'arr') return { a: xs.map((x) => num(x as number)) };
    if (op === 'idx') {
      const c = cell(s, xs[0] as string);
      const i = num(ev(xs[1], s));
      if (!isArr(c.v) || i < 0 || i >= c.v.a.length) throw new Halt('index');
      return c.v.a[i];
    }
    const x = num(ev(xs[0], s));
    const y = num(ev(xs[1], s));
    if (CMP.has(op)) {
      const r =
        op === '<'
          ? x < y
          : op === '<='
            ? x <= y
            : op === '>'
              ? x > y
              : op === '>='
                ? x >= y
                : op === '=='
                  ? x === y
                  : x !== y;
      evs.push({ k: 'atom', e, v: r });
      return r;
    }
    let r: number;
    if (op === '+') r = x + y;
    else if (op === '-') r = x - y;
    else if (op === '*') r = x * y;
    else if (op === 'div' || op === 'mod') {
      if (y <= 0 || x < 0) throw new Halt('div/mod of a negative number');
      r = op === 'div' ? Math.floor(x / y) : x % y;
    } else throw new Halt(`operator ${op}`);
    evs.push({ k: 'op', op, a: x, b: y, r });
    return fit(r);
  }

  function call(name: string, args: N[], s: Scope): Val {
    if (name === 'yes' || name === 'no') {
      const n = num(ev(args[0], s));
      const c = cell(G, 'count');
      c.v = num(c.v) + n;
      evs.push({ k: 'atom', e: ['call', name, ...args], v: name === 'yes', count: c.v });
      return name === 'yes';
    }
    const def = fns.get(name);
    if (!def) throw new Halt(`no function ${name}`);
    const params = def[2] as [string, number][];
    if (params.length !== args.length) throw new Halt('arity');
    if (++depth > 40 || calls.length >= 400) throw new Halt('too deep');
    const fs: Scope = { m: new Map(), up: sem.dynamic ? s : G };
    const argv: number[] = [];
    params.forEach(([pn, isRef], i) => {
      const ref = sem.mode ? sem.mode === 'ref' : isRef === 1;
      let c: Cell;
      if (ref) {
        if (typeof args[i] !== 'string') throw new Halt('ref argument must be a variable');
        c = cell(s, args[i] as string);
      } else c = { v: copy(ev(args[i], s)) };
      fs.m.set(pn, c);
      argv.push(typeof c.v === 'number' ? c.v : -1);
    });
    const idx = calls.push({ f: name, args: argv, kids: [], ret: 0 }) - 1;
    if (cur >= 0) calls[cur].kids.push(idx);
    const saved = cur;
    cur = idx;
    const r = exec(def[3] as N[], fs);
    cur = saved;
    depth--;
    const rv = r ? r.r : 0;
    calls[idx].ret = typeof rv === 'number' ? rv : -1;
    evs.push({ k: 'ret', c: idx });
    return rv;
  }

  function exec(body: N[], s: Scope): { r: Val } | null {
    for (const st of body) {
      if (--budget < 0) throw new Halt('budget');
      const t = st as N[];
      const name = t[1] as string;
      switch (t[0]) {
        case 'var': {
          const v = copy(ev(t[2], s));
          const vis = look(s, name);
          if (sem.flat && vis) vis.v = v;
          else {
            if (s.m.has(name)) throw new Halt('declared twice');
            if (vis) evs.push({ k: 'shadow', st });
            s.m.set(name, { v });
          }
          break;
        }
        case 'set':
          cell(s, name).v = copy(ev(t[2], s));
          break;
        case 'seti': {
          const c = cell(s, name);
          const i = num(ev(t[2], s));
          const v = fit(num(ev(t[3], s)));
          if (!isArr(c.v) || i < 0 || i >= c.v.a.length) throw new Halt('index');
          c.v.a[i] = v;
          break;
        }
        case 'print': {
          const v = num(ev(t[1], s));
          out.push(v);
          evs.push({ k: 'out', st, v });
          break;
        }
        case 'block': {
          const r = exec(t[1] as N[], scopeIn(s));
          if (r) return r;
          break;
        }
        case 'fn':
          fns.set(name, t);
          break;
        case 'ret':
          return { r: ev(t[1], s) };
        case 'if': {
          const r = exec((bool(ev(t[1], s)) ? t[2] : t[3]) as N[], scopeIn(s));
          if (r) return r;
          break;
        }
        case 'do':
          call(name, t.slice(2), s);
          break;
        default:
          throw new Halt('statement');
      }
    }
    return null;
  }
  exec(prog, G);
  return { out, calls, evs, G };
}
const tryRun = (prog: N[], sem: Sem = {}) => {
  try {
    return run(prog, sem);
  } catch (e) {
    if (e instanceof Halt) return null;
    throw e;
  }
};

// ------------------------------------------------------------------ helpers for steps
const BOOL = (b: boolean) => (b ? '\\mathrm{true}' : '\\mathrm{false}');
const OPT: Record<string, string> = {
  '+': '+',
  '-': '-',
  '*': '\\times',
  '/': '/',
  div: '\\mathbin{\\mathtt{div}}',
  mod: '\\mathbin{\\mathtt{mod}}',
  '<': '<',
  '>': '>',
  and: '\\mathbin{\\mathtt{and}}',
  or: '\\mathbin{\\mathtt{or}}',
};
const par = (x: number) => (x < 0 ? `(${x})` : `${x}`);
const seqTex = (xs: number[]) => xs.join(',\\; ');
/** fully parenthesised expression; vals substitutes variables */
function full(e: N, vals?: Map<string, number>): string {
  if (typeof e === 'number') return String(e);
  if (typeof e === 'string') return vals ? String(vals.get(e)) : e;
  return `(${full(e[1], vals)} ${e[0]} ${full(e[2], vals)})`;
}
const label = (c: CallRec) => `${c.f}(${c.args.join(', ')})`;
const arrTex = (a: number[]) => `[${a.join(', ')}]`;
/** numbered left items of a matching question */
const numbered = (opts: ChoiceOption[]) =>
  `\\begin{array}{l}${opts.map((o, i) => `${i + 1}.\\; ${o.tex}`).join(' \\\\ ')}\\end{array}`;

// ------------------------------------------------------------------ level 1
const NAMES = ['a', 'b', 'c', 'd', 'k', 'm', 'n', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z'];
const pickNames = (rng: Rng, k: number) => rng.shuffle([...NAMES]).slice(0, k);

/** a sum of terms; a term is a leaf or a chain of *, div, mod over leaves and (rarely) a parenthesised sum */
function arith(rng: Rng, vars: string[]): N {
  const leaf = (): N => (rng.bool(0.6) ? rng.pick(vars) : rng.int(1, 9));
  const factor = (): N => (rng.bool(0.15) ? [rng.pick(['+', '-']), leaf(), leaf()] : leaf());
  const term = (): N => {
    if (rng.bool(0.3)) return leaf();
    let t: N = factor();
    for (let k = rng.int(1, 2); k > 0; k--) {
      const op = rng.pick(['*', 'div', 'mod', 'div', 'mod']);
      t = [op, t, op === '*' ? (rng.bool(0.5) ? rng.int(2, 5) : factor()) : rng.bool(0.6) ? rng.int(2, 7) : factor()];
    }
    return t;
  };
  let e: N = term();
  for (let k = rng.int(1, 2); k > 0; k--) e = [rng.pick(['+', '-']), e, term()];
  return e;
}
/** the code evaluated strictly left to right (parentheses still respected): the usual mistake */
function leftToRight(text: string, vals: Map<string, number>): number | null {
  const toks = text.match(/\d+|[a-z]+|[-+*()]/g) ?? [];
  let i = 0;
  const atom = (): number | null => {
    const t = toks[i++];
    if (t === '(') {
      const v = seq();
      i++;
      return v;
    }
    return /^\d+$/.test(t) ? Number(t) : (vals.get(t) ?? null);
  };
  const seq = (): number | null => {
    let v = atom();
    while (i < toks.length && toks[i] !== ')') {
      const op = toks[i++];
      const w = atom();
      if (v === null || w === null) return null;
      if ((op === 'div' || op === 'mod') && (w <= 0 || v < 0)) return null;
      v = op === '+' ? v + w : op === '-' ? v - w : op === '*' ? v * w : op === 'div' ? Math.floor(v / w) : v % w;
    }
    return v;
  };
  return seq();
}

function genPrecedence(rng: Rng): Draft | null {
  const names = pickNames(rng, rng.int(2, 3));
  const vals = new Map(names.map((n) => [n, rng.int(2, 16)]));
  const shapeOk = (t: string) => {
    const ops: string[] = t.match(/[-+*]|div|mod/g) ?? [];
    return (
      ops.length >= 3 &&
      ops.length <= 6 &&
      ops.some((o) => o === '+' || o === '-') &&
      (ops.includes('div') || ops.includes('mod')) &&
      // no x div x, no division by 1
      !/\b(\w+) (?:div|mod) \1\b|(?:div|mod) 1\b/.test(t)
    );
  };
  let e = arith(rng, names);
  for (let k = 0; k < 8 && !shapeOk(rx(e)); k++) e = arith(rng, names);
  const text = rx(e);
  if (!shapeOk(text)) return null;
  const used = names.filter((n) => new RegExp(`\\b${n}\\b`).test(text));
  if (!used.length) return null;
  const prog: N[] = [...used.map((n) => ['var', n, vals.get(n)!]), ['print', e]];
  const r = tryRun(prog);
  if (!r) return null;
  const v = r.out[0];
  if (Math.abs(v) > 500) return null;
  const naive = leftToRight(text, vals);
  if (naive === v) return null;
  const opsEv = r.evs.filter((x) => x.k === 'op') as Extract<Ev, { k: 'op' }>[];
  if (opsEv.some((o) => Math.abs(o.r) > 2000)) return null;
  const strip = (s: string) => (isOp(e) ? s.slice(1, -1) : s);
  return {
    subcategory: 'precedence',
    difficulty: 1,
    question: { latex: codeTex(lines(prog)), plainText: lines(prog).join(' | '), instructionKey: 'q.prog.precedence' },
    data: { kind: 'precedence', prog } satisfies FunData,
    answer: value(v),
    solutionSteps: [
      { k: 'prog.parenthesize', tex: tt(strip(full(e))) },
      { k: 'prog.substitute', tex: tt(strip(full(e, vals))) },
      ...opsEv.map((o) => ({ k: 'prog.apply', tex: `${par(o.a)} ${OPT[o.op]} ${par(o.b)} = ${o.r}` })),
      { k: 'result', tex: String(v) },
    ],
    canonical: `precedence|${JSON.stringify(prog)}`,
  };
}

function genShortCircuit(rng: Rng): Draft | null {
  const [x, y] = pickNames(rng, 2).filter((n) => n !== 'count');
  const vx = rng.int(0, 9);
  const vy = rng.int(0, 9);
  const powers = [1, 2, 4, 8, 16];
  let nextPow = 0;
  const atom = (): N => {
    if (rng.bool(0.62) && nextPow < 5) {
      const p = powers[nextPow++];
      return ['call', rng.bool(0.55) ? 'yes' : 'no', p];
    }
    return [rng.pick(['<', '>', '==', '!=', '<=', '>=']), rng.pick([x, y]), rng.int(0, 9)];
  };
  const tree = (n: number): N => {
    if (n === 1) return rng.bool(0.15) ? ['not', atom()] : atom();
    const l = rng.int(1, n - 1);
    const node: N = [rng.pick(['and', 'or']), tree(l), tree(n - l)];
    return rng.bool(0.12) ? ['not', node] : node;
  };
  const cond = tree(rng.int(4, 5));
  const text = rx(cond);
  if ((text.match(/\b(?:yes|no)\(/g) ?? []).length < 2) return null;
  if (!text.includes(' and ') || !text.includes(' or ')) return null;
  const decl: N[] = [
    ['var', x, vx],
    ['var', y, vy],
  ].filter((s) => new RegExp(`\\b${s[1]}\\b`).test(text));
  const prog: N[] = [
    ['var', 'count', 0],
    ...decl,
    ['if', cond, [['set', 'count', ['+', 'count', 100]]], []],
    ['print', 'count'],
  ];
  const r = tryRun(prog);
  if (!r) return null;
  // every call made (no short-circuit): the count would differ
  const all = (text.match(/(?:yes|no)\((\d+)\)/g) ?? []).reduce((s, m) => s + Number(m.replace(/\D/g, '')), 0);
  const v = r.out[0];
  const before = v >= 100 ? v - 100 : v;
  if (before === all) return null;
  const steps: Step[] = [];
  for (const e of r.evs) {
    if (e.k === 'atom')
      steps.push(
        e.count === undefined
          ? { k: 'prog.atom', tex: `${tt(rx(e.e))} \\Rightarrow ${BOOL(e.v)}` }
          : { k: 'prog.callAtom', tex: `${tt(rx(e.e))}:\\ \\mathtt{count} = ${e.count} \\Rightarrow ${BOOL(e.v)}` },
      );
    else if (e.k === 'skip') steps.push({ k: 'prog.skip', tex: tt(rx(e.e)) });
  }
  steps.push({
    k: 'prog.condition',
    tex: v >= 100 ? `\\mathrm{true}:\\ \\mathtt{count} = ${before} + 100 = ${v}` : '\\mathrm{false}',
  });
  steps.push({ k: 'result', tex: String(v) });
  return {
    subcategory: 'shortCircuit',
    difficulty: 1,
    question: {
      latex: codeTex(lines(prog)),
      plainText: lines(prog)
        .map((l) => l.trim())
        .join(' | '),
      instructionKey: 'q.prog.shortCircuit',
    },
    data: { kind: 'shortCircuit', prog } satisfies FunData,
    answer: value(v),
    solutionSteps: steps,
    canonical: `shortCircuit|${JSON.stringify(prog)}`,
  };
}

// ------------------------------------------------------------------ level 2
function small(rng: Rng, vis: string[], not?: string): N {
  const pool = vis.filter((n) => n !== not);
  const r = rng.next();
  if (!pool.length || r < 0.15) return rng.int(1, 9);
  const a = rng.pick(pool);
  if (r < 0.45) return ['+', a, rng.int(1, 9)];
  if (r < 0.6) return ['*', a, rng.int(2, 3)];
  if (r < 0.75) return ['-', a, rng.int(1, 5)];
  return ['+', a, rng.pick(pool)];
}
function scopeBody(rng: Rng, depth: number, outer: string[], fresh: string): N[] {
  const st: N[] = [];
  const local: string[] = [];
  const vis = () => [...new Set([...outer, ...local])];
  let blockUsed = depth >= 2;
  const n = rng.int(3, 4);
  for (let i = 0; i < n; i++) {
    const r = rng.next();
    if (r < 0.38) {
      const cand = outer.filter((x) => !local.includes(x));
      const name = cand.length && rng.bool(0.85) ? rng.pick(cand) : local.includes(fresh) ? null : fresh;
      if (!name) continue;
      st.push(['var', name, small(rng, vis(), name)]);
      local.push(name);
    } else if (r < 0.66) st.push(['set', rng.pick(vis()), small(rng, vis())]);
    else if (r < 0.84 || blockUsed) st.push(['print', rng.pick(vis())]);
    else {
      blockUsed = true;
      st.push(['block', scopeBody(rng, depth + 1, vis(), fresh)]);
    }
  }
  return st;
}
function scopeDraft(kind: 'blockScope' | 'functionScope', prog: N[]): Draft | null {
  const r = tryRun(prog);
  if (!r || r.out.length < 2 || r.out.length > 5 || r.out.some((v) => Math.abs(v) > 200)) return null;
  const alt = [tryRun(prog, { flat: true }), ...(kind === 'functionScope' ? [tryRun(prog, { dynamic: true })] : [])];
  if (!alt.some((a) => a && a.out.join() !== r.out.join())) return null;
  if (kind === 'blockScope' && !r.evs.some((e) => e.k === 'shadow')) return null;
  const steps: Step[] = [];
  for (const e of r.evs) {
    if (e.k === 'shadow') steps.push({ k: 'prog.shadow', tex: tt(head(e.st)) });
    else if (e.k === 'out') steps.push({ k: 'prog.output', tex: `${tt(head(e.st))} \\to ${e.v}` });
    else if (e.k === 'ret') steps.push({ k: 'prog.return', tex: `${tt(label(r.calls[e.c]))} = ${r.calls[e.c].ret}` });
  }
  if (steps.length > 12) return null;
  steps.push({ k: 'result', tex: seqTex(r.out) });
  const ls = lines(prog);
  return {
    subcategory: kind,
    difficulty: 2,
    question: {
      latex: codeTex(ls),
      plainText: ls.map((l) => l.trim()).join(' | '),
      instructionKey: `q.prog.${kind}`,
    },
    data: { kind, prog } satisfies FunData,
    answer: sequence(r.out),
    solutionSteps: steps,
    canonical: `${kind}|${JSON.stringify(prog)}`,
  };
}
function genBlockScope(rng: Rng): Draft | null {
  const [g1, g2, g3] = pickNames(rng, 3);
  const prog: N[] = [
    ['var', g1, rng.int(1, 9)],
    ['var', g2, rng.int(1, 9)],
    ['block', scopeBody(rng, 1, [g1, g2], g3)],
    ...rng.shuffle([g1, g2]).map((g): N => ['print', g]),
  ];
  const lastBlock = prog[2] as N[];
  if (!(lastBlock[1] as N[]).some((s) => (s as N[])[0] === 'var')) return null;
  return scopeDraft('blockScope', prog);
}
function genFunctionScope(rng: Rng): Draft | null {
  const [g1, g2, loc] = pickNames(rng, 3);
  const f = rng.pick(['f', 'g', 'h', 'calc', 'step']);
  const prog: N[] = [
    ['var', g1, rng.int(1, 9)],
    ['var', g2, rng.int(1, 9)],
  ];
  if (rng.bool(0.6)) {
    // a parameter and locals that may hide globals; the function may change a global it does not hide
    const p = rng.bool(0.5) ? g1 : rng.pick(['p', 'v', 'w', 'q'].filter((x) => x !== g1 && x !== g2 && x !== loc));
    const body: N[] = [];
    const known = [p, g1, g2];
    for (let i = rng.int(2, 3); i > 0; i--) {
      const r = rng.next();
      if (r < 0.3) body.push(['set', p, small(rng, [p])]);
      else if (r < 0.55) body.push(['var', g2, small(rng, known, g2)]);
      else if (r < 0.8) body.push(['set', rng.pick([g1, g2]), small(rng, known)]);
      else body.push(['var', loc, small(rng, known, loc)]);
    }
    const names = new Set<string>();
    const fresh: N[] = [];
    for (const s of body) {
      const t = s as N[];
      if (t[0] === 'var') {
        if (names.has(t[1] as string)) continue;
        names.add(t[1] as string);
      }
      fresh.push(s);
    }
    const retVars = [p, g2, ...(names.has(loc) ? [loc] : [])];
    fresh.push(['ret', ['+', rng.pick(retVars), rng.pick(retVars.filter((x) => x !== g1 || p === g1))]]);
    prog.push(['fn', f, [[p, 0]], fresh]);
    prog.push(['print', ['call', f, rng.pick([g1, g2, rng.int(1, 9)])]]);
    prog.push(...rng.shuffle([g1, g2]).map((g): N => ['print', g]));
  } else {
    // static scoping: f reads the global g1; h hides g1 and calls f
    const h = f === 'h' ? 'outer' : 'h';
    prog.push(['fn', f, [], [['ret', rng.bool(0.5) ? ['+', g1, rng.int(1, 9)] : ['*', g1, rng.int(2, 3)]]]]);
    const hb: N[] = [rng.bool(0.85) ? ['var', g1, rng.int(10, 30)] : ['set', g1, rng.int(10, 30)]];
    if (rng.bool(0.4)) hb.push(['set', g2, ['+', g2, g1]]);
    hb.push(['ret', rng.bool(0.5) ? ['+', ['call', f], g1] : ['call', f]]);
    prog.push(['fn', h, [], hb]);
    prog.push(['print', ['call', h]]);
    prog.push(...rng.shuffle([g1, g2]).map((g): N => ['print', g]));
  }
  return scopeDraft('functionScope', prog);
}

// ------------------------------------------------------------------ level 3
const VVR_NAMES = [
  ['x', 'y', 'z'],
  ['a', 'b', 'c'],
  ['m', 'n', 'k'],
  ['u', 'v', 'w'],
];
const VVR_PARAMS = [
  ['p', 'q'],
  ['s', 't'],
  ['i', 'j'],
];
function genValueVsReference(rng: Rng): Draft | null {
  const [x, y, z] = rng.pick(VVR_NAMES);
  const [p, q] = rng.pick(VVR_PARAMS);
  const f = rng.pick(['f', 'g', 'update', 'change']);
  const tmpl: N[] = [
    ['set', p, ['+', p, q]],
    ['set', p, ['*', p, 2]],
    ['set', q, ['+', q, p]],
    ['set', q, ['-', p, q]],
    ['set', p, ['+', q, 1]],
    ['set', q, ['*', q, 3]],
    ['set', z, ['+', p, q]],
    ['set', z, ['+', z, p]],
    ['set', p, ['+', p, z]],
  ];
  const body = rng.shuffle([...tmpl]).slice(0, rng.int(2, 3));
  if (!body.some((s) => (s as N[])[1] === p || (s as N[])[1] === q)) return null;
  const r0 = rng.next();
  const args = r0 < 0.72 ? [x, y] : r0 < 0.86 ? [x, x] : [y, x];
  const prog: N[] = [
    ['var', x, rng.int(1, 9)],
    ['var', y, rng.int(1, 9)],
    ['var', z, rng.int(0, 9)],
    [
      'fn',
      f,
      [
        [p, 0],
        [q, 0],
      ],
      body,
    ],
    ['do', f, ...args],
  ];
  const byVal = tryRun(prog, { mode: 'val' });
  const byRef = tryRun(prog, { mode: 'ref' });
  if (!byVal || !byRef) return null;
  const g = [x, y, z];
  const vv = g.map((n) => byVal.G.m.get(n)!.v as number);
  const rv = g.map((n) => byRef.G.m.get(n)!.v as number);
  if (vv.slice(0, 2).join() === rv.slice(0, 2).join()) return null;
  if ([...vv, ...rv].some((v) => Math.abs(v) > 300)) return null;
  const init = g.map((n) => (prog.find((s) => (s as N[])[1] === n) as N[])[2] as number);
  const argVal = args.map((a) => init[g.indexOf(a as string)]);
  const cols = [tt(`${f}(${p}, ${q})`), tt(`${f}(ref ${p}, ref ${q})`)];
  const cells = g.map((_, i) =>
    [vv[i], rv[i]].map((n) => ({
      a: { t: 'num' as const, d: 1, c: [String(n), '0', '0', '0'] as [string, string, string, string] },
    })),
  );
  const ans = tableAnswer(
    cols,
    g.map((n) => mtt(n)),
    cells,
    g.flatMap((_, i) => [String(vv[i]), String(rv[i])]),
  );
  const ls = lines(prog);
  const st = (vals: number[]) => g.map((n, i) => `${mtt(n)} = ${vals[i]}`).join(',\\; ');
  return {
    subcategory: 'valueVsReference',
    difficulty: 3,
    question: {
      latex: codeTex(ls),
      plainText: ls.map((l) => l.trim()).join(' | '),
      instructionKey: 'q.prog.valueVsReference',
    },
    data: { kind: 'valueVsReference', prog } satisfies FunData,
    answer: ans,
    solutionSteps: [
      { k: 'prog.copies', tex: [p, q].map((n, i) => `${mtt(n)} = ${argVal[i]}`).join(',\\; ') },
      { k: 'prog.valueAfter', tex: st(vv) },
      { k: 'prog.aliases', tex: [p, q].map((n, i) => `${mtt(n)} \\equiv ${mtt(args[i])}`).join(',\\; ') },
      { k: 'prog.refAfter', tex: st(rv) },
      { k: 'result', tex: ans.latex },
    ],
    canonical: `valueVsReference|${JSON.stringify(prog)}`,
  };
}

const ALIAS_NAMES = [
  ['a', 'b', 'n'],
  ['xs', 'ys', 'k'],
  ['p', 'q', 'm'],
  ['u', 'v', 't'],
];
function genArrayAliasing(rng: Rng): Draft | null {
  const [a, b, n] = rng.pick(ALIAS_NAMES);
  const [arr, k] = rng.pick([
    ['arr', 'd'],
    ['list', 'c'],
    ['data', 'e'],
  ]);
  const g = rng.pick(['g', 'change', 'modify', 'touch']);
  const lit = () => ['arr', rng.int(1, 9), rng.int(1, 9), rng.int(1, 9)] as N;
  const share = rng.bool(0.6);
  const body: N[] = [['seti', arr, rng.int(0, 2), ['+', ['idx', arr, rng.int(0, 2)], k]]];
  if (rng.bool(0.45)) {
    body.push(['set', arr, lit()]);
    if (rng.bool(0.7)) body.push(['seti', arr, rng.int(0, 2), rng.int(0, 9)]);
  }
  if (rng.bool(0.6)) body.push(['set', k, ['+', k, rng.int(1, 3)]]);
  const prog: N[] = [
    ['var', a, lit()],
    ['var', b, share ? a : lit()],
    ['var', n, rng.int(1, 5)],
    [
      'fn',
      g,
      [
        [arr, 0],
        [k, rng.bool(0.5) ? 1 : 0],
      ],
      rng.bool(0.3) ? [body[0], ...rng.shuffle(body.slice(1))] : body,
    ],
    ['do', g, rng.pick([a, b]), n],
  ];
  if (rng.bool(0.4)) prog.push(['seti', rng.pick([a, b]), rng.int(0, 2), rng.int(0, 9)]);
  const i = rng.int(0, 2);
  let j = rng.int(0, 2);
  if (j === i && rng.bool(0.7)) j = (j + 1) % 3;
  prog.push(['print', ['idx', a, i]], ['print', ['idx', b, j]], ['print', n]);
  const r = tryRun(prog);
  const alt = tryRun(prog, { copyArrays: true });
  if (!r || !alt || alt.out.join() === r.out.join()) return null;
  const vN = r.G.m.get(n)!.v as number;
  const vA = r.G.m.get(a)!.v as Arr;
  const vB = r.G.m.get(b)!.v as Arr;
  const steps: Step[] = [
    share
      ? { k: 'prog.alias', tex: `${mtt(a)} \\equiv ${mtt(b)}` }
      : { k: 'prog.copy', tex: `${mtt(a)} \\not\\equiv ${mtt(b)}` },
    {
      k: 'prog.state',
      tex: `${mtt(a)} = ${arrTex(vA.a)},\\; ${mtt(b)} = ${arrTex(vB.a)},\\; ${mtt(n)} = ${vN}`,
    },
    ...(r.evs.filter((e) => e.k === 'out') as Extract<Ev, { k: 'out' }>[]).map((e) => ({
      k: 'prog.output',
      tex: `${tt(head(e.st))} \\to ${e.v}`,
    })),
    { k: 'result', tex: seqTex(r.out) },
  ];
  const ls = lines(prog);
  return {
    subcategory: 'arrayAliasing',
    difficulty: 3,
    question: {
      latex: codeTex(ls),
      plainText: ls.map((l) => l.trim()).join(' | '),
      instructionKey: 'q.prog.arrayAliasing',
    },
    data: { kind: 'arrayAliasing', prog } satisfies FunData,
    answer: sequence(r.out),
    solutionSteps: steps,
    canonical: `arrayAliasing|${JSON.stringify(prog)}`,
  };
}

// ------------------------------------------------------------------ level 4
type Family =
  | 'lin1'
  | 'lin2'
  | 'lin3'
  | 'lin4'
  | 'bin1'
  | 'bin2'
  | 'bin3'
  | 'bin4'
  | 'bin5'
  | 'gcd'
  | 'digits'
  | 'bits'
  | 'pow'
  | 'binom';
const COUNT_FAMILIES: Family[] = ['bin1', 'bin2', 'bin3', 'bin4', 'bin5', 'gcd', 'digits', 'bits', 'binom'];
const VALUE_FAMILIES: Family[] = ['lin1', 'lin2', 'lin3', 'lin4', 'bin1', 'bin2', 'bin4', 'digits', 'pow', 'binom'];
function recursive(rng: Rng, fam: Family): { fn: N; call: N } {
  const f = rng.pick(['f', 'g', 'h', 'r', 't', 'calc', 'walk', 'solve']);
  const n = rng.pick(['n', 'm', 'k']);
  const one = (base: N, cond: N, rec: N, arg: number): { fn: N; call: N } => ({
    fn: [
      'fn',
      f,
      [[n, 0]],
      [
        ['if', cond, [['ret', base]], []],
        ['ret', rec],
      ],
    ],
    call: ['call', f, arg],
  });
  const F = (e: N): N => ['call', f, e];
  const B = rng.int(0, 1);
  const C = rng.bool(0.5) ? n : rng.int(1, 3);
  switch (fam) {
    case 'lin1':
      return one(C, ['<=', n, B], ['+', F(['-', n, rng.int(1, 2)]), n], rng.int(4, 9));
    case 'lin2':
      return one(rng.int(0, 2), ['<=', n, B], ['+', ['*', 2, F(['-', n, 1])], rng.int(1, 3)], rng.int(3, 6));
    case 'lin3':
      return one(1, ['<=', n, 1], ['*', n, F(['-', n, 1])], rng.int(3, 6));
    case 'lin4': {
      const s = rng.int(2, 3);
      return one(C, ['<=', n, B], ['+', F(['-', n, s]), rng.int(2, 5)], rng.int(6, 14));
    }
    case 'bin1':
      return one(C, ['<=', n, 1], ['+', F(['-', n, 1]), F(['-', n, 2])], rng.int(4, 7));
    case 'bin2':
      return one(C, ['<=', n, 2], ['+', F(['-', n, 1]), F(['-', n, 3])], rng.int(5, 8));
    case 'bin3':
      return one(C, ['<=', n, 1], ['+', F(['div', n, 2]), F(['-', n, 1])], rng.int(4, 7));
    case 'bin4':
      return one(C, ['<=', n, 1], ['+', F(['-', n, 1]), ['*', 2, F(['-', n, 2])]], rng.int(4, 6));
    case 'bin5':
      return one(C, ['<=', n, 1], ['+', ['+', F(['div', n, 2]), F(['div', n, 3])], 1], rng.int(6, 20));
    case 'digits': {
      const arg = rng.int(100, 99999);
      return one(n, ['<', n, 10], ['+', ['mod', n, 10], F(['div', n, 10])], arg);
    }
    case 'bits':
      return one(0, ['==', n, 0], ['+', 1, F(['div', n, 2])], rng.int(5, 200));
  }
  const [a, b] = rng.pick([
    ['a', 'b'],
    ['x', 'y'],
    ['p', 'q'],
  ]);
  const two = (cond: N, base: N, rec: N, args: number[]): { fn: N; call: N } => ({
    fn: [
      'fn',
      f,
      [
        [a, 0],
        [b, 0],
      ],
      [
        ['if', cond, [['ret', base]], []],
        ['ret', rec],
      ],
    ],
    call: ['call', f, ...args],
  });
  if (fam === 'gcd') {
    const g = rng.int(1, 9);
    return two(['==', b, 0], a, ['call', f, b, ['mod', a, b]], [g * rng.int(2, 15), g * rng.int(2, 15)]);
  }
  if (fam === 'pow') return two(['==', b, 0], 1, ['*', a, ['call', f, a, ['-', b, 1]]], [rng.int(2, 5), rng.int(2, 5)]);
  const nn = rng.int(3, 6);
  return two(
    ['or', ['==', b, 0], ['==', b, a]],
    1,
    ['+', ['call', f, ['-', a, 1], ['-', b, 1]], ['call', f, ['-', a, 1], b]],
    [nn, rng.int(1, nn - 1)],
  );
}
/** distinct calls in the order they first return */
function firstReturns(r: ReturnType<typeof run>) {
  const seen = new Set<string>();
  const out: number[] = [];
  for (const e of r.evs)
    if (e.k === 'ret' && !seen.has(label(r.calls[e.c]))) {
      seen.add(label(r.calls[e.c]));
      out.push(e.c);
    }
  return out;
}
function genRecursion(rng: Rng, kind: 'callCount' | 'returnValue'): Draft | null {
  const fam = rng.pick(kind === 'callCount' ? COUNT_FAMILIES : VALUE_FAMILIES);
  const { fn, call } = recursive(rng, fam);
  const prog: N[] = [fn, ['print', call]];
  const r = tryRun(prog);
  if (!r || r.calls.length > (kind === 'callCount' ? 60 : 40) || r.calls.length < 3) return null;
  const v = kind === 'callCount' ? r.calls.length : r.out[0];
  if (Math.abs(r.out[0]) > 5000) return null;
  const size = (c: number): number => 1 + r.calls[c].kids.reduce((s, k) => s + size(k), 0);
  const order = firstReturns(r);
  if (order.length > 12) return null;
  const steps: Step[] = order.map((c) => {
    const rec = r.calls[c];
    const L = tt(label(rec));
    if (kind === 'callCount')
      return {
        k: 'prog.count',
        tex: rec.kids.length
          ? `N(${L}) = 1 + ${rec.kids.map((k) => `N(${tt(label(r.calls[k]))})`).join(' + ')} = 1 + ${rec.kids.map(size).join(' + ')} = ${size(c)}`
          : `N(${L}) = 1`,
      };
    return {
      k: 'prog.value',
      tex: rec.kids.length
        ? `${L}:\\ ${rec.kids.map((k) => `${tt(label(r.calls[k]))} = ${r.calls[k].ret}`).join(',\\; ')} \\Rightarrow ${rec.ret}`
        : `${L} = ${rec.ret}`,
    };
  });
  steps.push({ k: 'result', tex: String(v) });
  const ls = lines(prog);
  return {
    subcategory: kind,
    difficulty: 4,
    question: { latex: codeTex(ls), plainText: ls.map((l) => l.trim()).join(' | '), instructionKey: `q.prog.${kind}` },
    data: { kind, prog } satisfies FunData,
    answer: value(v),
    solutionSteps: steps,
    canonical: `${kind}|${JSON.stringify(prog)}`,
  };
}
function genOrder(rng: Rng, kind: 'callOrder' | 'returnOrder'): Draft | null {
  const h = rng.pick(['h', 'split', 'part', 'walk']);
  const [lo, hi] = rng.pick([
    ['lo', 'hi'],
    ['a', 'b'],
    ['i', 'j'],
  ]);
  const B = rng.int(1, 2);
  const mid = rng.pick([
    ['div', ['+', lo, hi], 2],
    ['+', lo, 1],
    ['-', hi, 1],
    ['div', ['+', ['+', lo, hi], 1], 2],
  ] as N[]);
  const L = rng.int(0, 12);
  const S = rng.int(3, 8);
  const fn: N = [
    'fn',
    h,
    [
      [lo, 0],
      [hi, 0],
    ],
    [
      ['if', ['<=', ['-', hi, lo], B], [['ret', rng.bool(0.5) ? lo : ['-', hi, lo]]], []],
      ['var', 'm', mid],
      ['ret', ['+', ['call', h, lo, 'm'], ['call', h, 'm', hi]]],
    ],
  ];
  const prog: N[] = [fn, ['print', ['call', h, L, L + S]]];
  const r = tryRun(prog);
  if (!r || r.calls.length < 4 || r.calls.length > 8) return null;
  const labels = r.calls.map(label);
  if (new Set(labels).size !== labels.length) return null;
  const want =
    kind === 'callOrder'
      ? r.calls.map((_, i) => i)
      : (r.evs.filter((e) => e.k === 'ret') as Extract<Ev, { k: 'ret' }>[]).map((e) => e.c);
  const shown = rng.shuffle(r.calls.map((_, i) => i));
  const order = want.map((c) => shown.indexOf(c));
  if (order.every((k, i) => k === i)) return null;
  const items = shown.map((c) => ({ tex: tt(labels[c]), text: labels[c] }));
  const ans = orderAnswer(items, order);
  const ls = lines(prog);
  return {
    subcategory: kind,
    difficulty: 4,
    question: {
      latex: `\\begin{array}{c}${codeTex(ls)}\\\\[6pt]${listTex(items)}\\end{array}`,
      plainText: `${ls.map((l) => l.trim()).join(' | ')} — ${labels.join(' / ')}`,
      instructionKey: `q.prog.${kind}`,
    },
    data: { kind, prog, shown } satisfies FunData,
    answer: ans,
    solutionSteps: [
      ...r.calls
        .filter((c) => c.kids.length)
        .map((c) => ({
          k: 'prog.split',
          tex: `${tt(label(c))} \\to ${c.kids.map((k) => tt(labels[k])).join(',\\; ')}`,
        })),
      { k: 'result', tex: ans.latex },
    ],
    canonical: `${kind}|${JSON.stringify(prog)}`,
  };
}

// ------------------------------------------------------------------ level 5: types
type T = 'int' | 'real' | 'bool' | 'string' | 'error';
const NUMT = (t: T) => t === 'int' || t === 'real';
/** the stated rules, written as a function (the generator's route) */
function typeOf(e: N, env: Map<string, T>): T {
  if (typeof e === 'number') return 'int';
  if (typeof e === 'string') return env.get(e) ?? 'error';
  const [op, ...xs] = e as [string, ...N[]];
  if (op === 'lit') return xs[0] as T;
  const ts = (op === 'call' ? xs.slice(1) : xs).map((x) => typeOf(x, env));
  if (ts.includes('error')) return 'error';
  const [a, b] = ts;
  if (op === 'call') return NUMT(a) ? (xs[0] === 'int' ? 'int' : 'string') : 'error';
  if (op === 'not') return a === 'bool' ? 'bool' : 'error';
  if (op === 'and' || op === 'or') return a === 'bool' && b === 'bool' ? 'bool' : 'error';
  if (op === '<' || op === '>') return (NUMT(a) && NUMT(b)) || (a === 'string' && b === 'string') ? 'bool' : 'error';
  if (op === 'mod') return a === 'int' && b === 'int' ? 'int' : 'error';
  if (op === '/') return NUMT(a) && NUMT(b) ? 'real' : 'error';
  if (op === '+' && a === 'string' && b === 'string') return 'string';
  if (NUMT(a) && NUMT(b)) return a === 'int' && b === 'int' ? 'int' : 'real';
  return 'error';
}
/** the derivation: every operation applied, innermost first, up to the first error */
function derivation(e: N, env: Map<string, T>): string[] {
  const out: string[] = [];
  const T_ = (t: T) => `\\mathtt{${t}}`;
  const walk = (x: N): T => {
    if (!isOp(x) || x[0] === 'lit') return typeOf(x, env);
    const [op, ...xs] = x as [string, ...N[]];
    const args = op === 'call' ? xs.slice(1) : xs;
    const ts: T[] = [];
    for (const a of args) {
      const t = walk(a);
      if (t === 'error') return 'error';
      ts.push(t);
    }
    const r = typeOf(x, env);
    if (op === 'call') out.push(`\\mathtt{${xs[0]}}(${T_(ts[0])}) \\to ${T_(r)}`);
    else if (op === 'not') out.push(`\\mathtt{not}\\ ${T_(ts[0])} \\to ${T_(r)}`);
    else out.push(`${T_(ts[0])} ${OPT[op]} ${T_(ts[1])} \\to ${T_(r)}`);
    return r;
  };
  walk(e);
  return out;
}
const TYPE_NAMES: Record<Exclude<T, 'error'>, string[]> = {
  int: ['a', 'b', 'i', 'n', 'k'],
  real: ['r', 'x', 'y', 'w'],
  string: ['s', 't', 'name', 'word'],
  bool: ['ok', 'done', 'flag', 'p'],
};
const LITS: Record<Exclude<T, 'error'>, string[]> = {
  int: ['1', '2', '3', '5', '7', '10'],
  real: ['0.5', '1.5', '2.5', '3.0'],
  string: ['"a"', '"ab"', '"x"', '"7"'],
  bool: ['true', 'false'],
};
function typeLeaf(rng: Rng, want: T | null, decl: [string, string, string][]): N {
  const t: Exclude<T, 'error'> =
    want && want !== 'error' ? want : rng.pick(['int', 'int', 'real', 'string', 'bool'] as const);
  const vars = decl.filter((d) => d[0] === t);
  if (vars.length && rng.bool(0.7)) return rng.pick(vars)[1];
  const lit = rng.pick(LITS[t]);
  return t === 'int' ? Number(lit) : ['lit', t, lit];
}
const T_OPS = ['+', '+', '-', '*', '/', 'mod', '<', '>', 'and', 'or', 'not', 'int', 'str'];
function typeExpr(rng: Rng, decl: [string, string, string][], depth: number): N {
  const op = rng.pick(T_OPS);
  const ok = rng.bool(0.65);
  const pickT = (): T => {
    if (!ok) return rng.pick(['int', 'real', 'string', 'bool'] as const);
    if (op === 'and' || op === 'or' || op === 'not') return 'bool';
    if (op === 'mod') return 'int';
    if (op === '+' && rng.bool(0.3)) return 'string';
    return rng.pick(['int', 'real'] as const);
  };
  const sub = (t: T): N => {
    if (depth > 1 && rng.bool(0.35)) {
      const inner = typeExpr(rng, decl, depth - 1);
      return inner;
    }
    return typeLeaf(rng, t, decl);
  };
  if (op === 'not') return ['not', sub(pickT())];
  if (op === 'int' || op === 'str') return ['call', op, sub(ok ? rng.pick(['int', 'real'] as const) : pickT())];
  const t1 = pickT();
  const t2 = ok && op === '+' && t1 === 'string' ? 'string' : pickT();
  return [op, sub(t1), sub(t2)];
}
function genTypes(rng: Rng, kind: 'typeErrors' | 'expressionTypes'): Draft | null {
  const decl: [string, string, string][] = (['int', 'real', 'string', 'bool'] as const).map((t) => {
    const lit = rng.pick(LITS[t]);
    return [t, rng.pick(TYPE_NAMES[t]), lit];
  });
  if (rng.bool(0.5)) {
    const extra = rng.pick(TYPE_NAMES.int.filter((n) => n !== decl[0][1]));
    decl.splice(1, 0, ['int', extra, rng.pick(LITS.int)]);
  }
  const env = new Map(decl.map(([t, n]) => [n, t as T]));
  const count = kind === 'typeErrors' ? rng.int(5, 6) : rng.int(4, 5);
  const exprs: N[] = [];
  const texts = new Set<string>();
  for (let tries = 0; exprs.length < count && tries < 40; tries++) {
    const e = typeExpr(rng, decl, 2);
    const t = rx(e);
    if (texts.has(t) || !isOp(e) || e[0] === 'lit' || t.length > 40) continue;
    // at least one variable; no operator applied to two equal operands; no conversion of an int literal
    const leaves: N[] = [];
    let silly = false;
    const scan = (x: N) => {
      if (!isOp(x) || x[0] === 'lit') return void leaves.push(x);
      if (x[0] === 'call' && typeof x[2] === 'number') silly = true;
      if (x.length === 3 && x[0] !== 'call' && JSON.stringify(x[1]) === JSON.stringify(x[2])) silly = true;
      (x[0] === 'call' ? x.slice(2) : x.slice(1)).forEach(scan);
    };
    scan(e);
    if (silly || !leaves.some((x) => typeof x === 'string')) continue;
    texts.add(t);
    exprs.push(e);
  }
  if (exprs.length < count) return null;
  const types = exprs.map((e) => typeOf(e, env));
  const options: ChoiceOption[] = exprs.map((e) => ({ tex: tt(rx(e)), text: rx(e) }));
  const declLines = decl.map(([t, n, l]) => `${t} ${n} = ${l}`);
  const steps: Step[] = exprs.map((e, i) => ({
    k: 'prog.type',
    p: { e: kind === 'typeErrors' ? `(${'ABCDEFGH'[i]})` : `${i + 1}.` },
    tex: derivation(e, env).join(',\\; '),
  }));
  if (kind === 'typeErrors') {
    const ks = types.flatMap((t, i) => (t === 'error' ? [i] : []));
    if (ks.length < 1 || ks.length > count - 2) return null;
    const ans = multiAnswer(options, ks);
    return {
      subcategory: kind,
      difficulty: 5,
      question: {
        latex: `\\begin{array}{c}${codeTex(declLines)}\\\\[6pt]${listTex(options)}\\end{array}`,
        plainText: `${declLines.join(' | ')} — ${options.map((o) => o.text).join(' / ')}`,
        instructionKey: 'q.prog.typeErrors',
      },
      data: { kind, decl, exprs } satisfies FunData,
      answer: ans,
      solutionSteps: [...steps, { k: 'result', tex: ans.latex }],
      canonical: `${kind}|${JSON.stringify(decl)}|${[...texts].sort().join(';')}`,
    };
  }
  if (new Set(types).size < 3) return null;
  const right = TYPES_RIGHT;
  const map = types.map((t) => RIGHT_ORDER.indexOf(t));
  const ans = matchAnswer(options, right, map);
  return {
    subcategory: kind,
    difficulty: 5,
    question: {
      latex: `\\begin{array}{c}${codeTex(declLines)}\\\\[6pt]${numbered(options)}\\qquad ${listTex(right)}\\end{array}`,
      plainText: `${declLines.join(' | ')} — ${options.map((o) => o.text).join(' / ')}`,
      instructionKey: 'q.prog.expressionTypes',
    },
    data: { kind, decl, exprs } satisfies FunData,
    answer: ans,
    solutionSteps: [...steps, { k: 'result', tex: ans.latex }],
    canonical: `${kind}|${JSON.stringify(decl)}|${[...texts].sort().join(';')}`,
  };
}
const RIGHT_ORDER: T[] = ['int', 'real', 'bool', 'string', 'error'];
const TYPES_RIGHT: ChoiceOption[] = RIGHT_ORDER.map((t) => ({ tex: `\\mathtt{${t}}`, text: t }));

// ------------------------------------------------------------------ generate
function draft(rng: Rng, L: Difficulty): Draft | null {
  const r = rng.next();
  switch (L) {
    case 1:
      return r < 0.5 ? genPrecedence(rng) : genShortCircuit(rng);
    case 2:
      return r < 0.5 ? genBlockScope(rng) : genFunctionScope(rng);
    case 3:
      return r < 0.5 ? genValueVsReference(rng) : genArrayAliasing(rng);
    case 4:
      return r < 0.3
        ? genRecursion(rng, 'callCount')
        : r < 0.6
          ? genRecursion(rng, 'returnValue')
          : genOrder(rng, r < 0.8 ? 'callOrder' : 'returnOrder');
    case 5:
      return genTypes(rng, r < 0.5 ? 'typeErrors' : 'expressionTypes');
  }
}

// ================================================================== verify: a second interpreter over the shown code
type VE =
  | { t: 'n'; v: number }
  | { t: 'v'; n: string }
  | { t: 'b'; op: string; l: VE; r: VE }
  | { t: 'not'; x: VE }
  | { t: 'c'; f: string; a: VE[] }
  | { t: 'i'; n: string; x: VE }
  | { t: 'a'; xs: number[] };
type VS =
  | { t: 'var' | 'set'; n: string; e: VE }
  | { t: 'seti'; n: string; i: VE; e: VE }
  | { t: 'print' | 'ret'; e: VE }
  | { t: 'block'; body: VS[] }
  | { t: 'fn'; n: string; ps: { n: string; ref: boolean }[]; body: VS[] }
  | { t: 'if'; c: VE; a: VS[]; b: VS[] }
  | { t: 'do'; call: VE };
const BIN: Record<string, number> = {
  or: 1,
  and: 2,
  '==': 4,
  '!=': 4,
  '<': 4,
  '<=': 4,
  '>': 4,
  '>=': 4,
  '+': 5,
  '-': 5,
  '*': 6,
  div: 6,
  mod: 6,
};
function parseExpr(src: string): VE {
  const toks = src.match(/\d+|[A-Za-z_]\w*|<=|>=|==|!=|[-+*<>()[\],]/g) ?? [];
  if (toks.join('') !== src.replace(/\s+/g, '')) throw new Error(`cannot read ${src}`);
  let i = 0;
  const peek = () => toks[i];
  const eat = (t?: string) => {
    const x = toks[i++];
    if (t !== undefined && x !== t) throw new Error(`expected ${t} in ${src}`);
    return x;
  };
  const primary = (): VE => {
    const t = eat();
    if (t === '(') {
      const e = climb(1);
      eat(')');
      return e;
    }
    if (t === '[') {
      const xs: number[] = [];
      while (peek() !== ']') {
        xs.push(Number(eat()));
        if (peek() === ',') eat();
      }
      eat(']');
      return { t: 'a', xs };
    }
    if (/^\d+$/.test(t)) return { t: 'n', v: Number(t) };
    if (!/^[A-Za-z_]\w*$/.test(t) || t in BIN || t === 'not') throw new Error(`unexpected ${t}`);
    if (peek() === '(') {
      eat('(');
      const a: VE[] = [];
      while (peek() !== ')') {
        a.push(climb(1));
        if (peek() === ',') eat();
      }
      eat(')');
      return { t: 'c', f: t, a };
    }
    if (peek() === '[') {
      eat('[');
      const x = climb(1);
      eat(']');
      return { t: 'i', n: t, x };
    }
    return { t: 'v', n: t };
  };
  const climb = (min: number): VE => {
    let lhs: VE;
    if (peek() === 'not') {
      if (min > 3) throw new Error('not inside an operand');
      eat();
      lhs = { t: 'not', x: climb(3) };
    } else lhs = primary();
    for (;;) {
      const op = peek();
      if (op === undefined || !(op in BIN) || BIN[op] < min) return lhs;
      eat();
      const p = BIN[op];
      const rhs = climb(p + 1);
      if (p === 4 && peek() !== undefined && BIN[peek()] === 4) throw new Error('chained comparison');
      lhs = { t: 'b', op, l: lhs, r: rhs };
    }
  };
  const e = climb(1);
  if (i !== toks.length) throw new Error(`trailing tokens in ${src}`);
  return e;
}
function parseLines(src: string[]): VS[] {
  let i = 0;
  const indent = (l: string) => l.length - l.trimStart().length;
  const block = (ind: number): VS[] => {
    const out: VS[] = [];
    while (i < src.length && indent(src[i]) === ind) {
      const l = src[i++].trim();
      let m: RegExpMatchArray | null;
      if ((m = l.match(/^function (\w+)\((.*)\):$/)))
        out.push({
          t: 'fn',
          n: m[1],
          ps: m[2]
            ? m[2].split(',').map((p) => {
                const w = p.trim().split(/\s+/);
                return { n: w[w.length - 1], ref: w[0] === 'ref' && w.length === 2 };
              })
            : [],
          body: block(ind + 4),
        });
      else if (l === 'block:') out.push({ t: 'block', body: block(ind + 4) });
      else if ((m = l.match(/^if (.+):$/))) {
        const c = parseExpr(m[1]);
        const a = block(ind + 4);
        let b: VS[] = [];
        if (i < src.length && indent(src[i]) === ind && src[i].trim() === 'else:') {
          i++;
          b = block(ind + 4);
        }
        out.push({ t: 'if', c, a, b });
      } else if ((m = l.match(/^var (\w+) = (.+)$/))) out.push({ t: 'var', n: m[1], e: parseExpr(m[2]) });
      else if ((m = l.match(/^return (.+)$/))) out.push({ t: 'ret', e: parseExpr(m[1]) });
      else if ((m = l.match(/^print\((.+)\)$/))) out.push({ t: 'print', e: parseExpr(m[1]) });
      else if ((m = l.match(/^(\w+)\[([^\]]+)\] = (.+)$/)))
        out.push({ t: 'seti', n: m[1], i: parseExpr(m[2]), e: parseExpr(m[3]) });
      else if ((m = l.match(/^(\w+) = (.+)$/))) out.push({ t: 'set', n: m[1], e: parseExpr(m[2]) });
      else if (/^\w+\(.*\)$/.test(l)) out.push({ t: 'do', call: parseExpr(l) });
      else throw new Error(`cannot read line ${l}`);
    }
    return out;
  };
  const prog = block(0);
  if (i !== src.length) throw new Error('bad indentation');
  return prog;
}
interface Box {
  v: number | boolean | number[];
}
interface Frame {
  vars: Record<string, Box>;
  up: Frame | null;
}
/** Runs the shown code: output, every call (in start order, with its arguments and parent) and the returns. */
export function interpret(src: string[]) {
  const prog = parseLines(src);
  const funcs: Record<string, Extract<VS, { t: 'fn' }>> = {};
  const glob: Frame = { vars: {}, up: null };
  const printed: number[] = [];
  const started: { label: string; parent: number }[] = [];
  const returned: number[] = [];
  let steps = 0;
  let current = -1;
  const find = (f: Frame, n: string): Box => {
    for (let x: Frame | null = f; x; x = x.up) if (Object.hasOwn(x.vars, n)) return x.vars[n];
    throw new Error(`unknown ${n}`);
  };
  const int = (v: Box['v']) => {
    if (typeof v !== 'number') throw new Error('number expected');
    return v;
  };
  const truth = (v: Box['v']) => {
    if (typeof v !== 'boolean') throw new Error('boolean expected');
    return v;
  };
  const value = (e: VE, f: Frame): Box['v'] => {
    if (++steps > 50000) throw new Error('runs too long');
    switch (e.t) {
      case 'n':
        return e.v;
      case 'v':
        return find(f, e.n).v;
      case 'a':
        return [...e.xs];
      case 'i': {
        const a = find(f, e.n).v;
        const k = int(value(e.x, f));
        if (!Array.isArray(a) || !(k in a)) throw new Error('index');
        return a[k];
      }
      case 'not':
        return !truth(value(e.x, f));
      case 'c':
        return invoke(e, f);
      case 'b': {
        if (e.op === 'and') return truth(value(e.l, f)) ? truth(value(e.r, f)) : false;
        if (e.op === 'or') return truth(value(e.l, f)) ? true : truth(value(e.r, f));
        const a = int(value(e.l, f));
        const b = int(value(e.r, f));
        const table: Record<string, () => number | boolean> = {
          '+': () => a + b,
          '-': () => a - b,
          '*': () => a * b,
          div: () => Math.trunc(a / b),
          mod: () => a - b * Math.trunc(a / b),
          '<': () => a < b,
          '<=': () => a <= b,
          '>': () => a > b,
          '>=': () => a >= b,
          '==': () => a === b,
          '!=': () => a !== b,
        };
        if ((e.op === 'div' || e.op === 'mod') && (b <= 0 || a < 0)) throw new Error('div/mod');
        return table[e.op]();
      }
    }
  };
  const invoke = (e: Extract<VE, { t: 'c' }>, f: Frame): Box['v'] => {
    if (e.f === 'yes' || e.f === 'no') {
      const box = find(glob, 'count');
      box.v = int(box.v) + int(value(e.a[0], f));
      return e.f === 'yes';
    }
    const fn = funcs[e.f];
    if (!fn || fn.ps.length !== e.a.length) throw new Error(`call ${e.f}`);
    const frame: Frame = { vars: {}, up: glob };
    const shown: string[] = [];
    fn.ps.forEach((p, k) => {
      const arg = e.a[k];
      if (p.ref) {
        if (arg.t !== 'v') throw new Error('ref needs a variable');
        frame.vars[p.n] = find(f, arg.n);
      } else frame.vars[p.n] = { v: value(arg, f) };
      const v = frame.vars[p.n].v;
      shown.push(typeof v === 'number' ? String(v) : '-1');
    });
    const me = started.push({ label: `${e.f}(${shown.join(', ')})`, parent: current }) - 1;
    if (started.length > 400) throw new Error('too many calls');
    const before = current;
    current = me;
    const r = block(fn.body, frame);
    current = before;
    returned.push(me);
    return r === undefined ? 0 : r;
  };
  const block = (body: VS[], f: Frame): Box['v'] | undefined => {
    for (const s of body) {
      switch (s.t) {
        case 'fn':
          funcs[s.n] = s;
          break;
        case 'var':
          if (Object.hasOwn(f.vars, s.n)) throw new Error('redeclared');
          f.vars[s.n] = { v: value(s.e, f) };
          break;
        case 'set':
          find(f, s.n).v = value(s.e, f);
          break;
        case 'seti': {
          const a = find(f, s.n).v;
          const k = int(value(s.i, f));
          const v = int(value(s.e, f));
          if (!Array.isArray(a) || !(k in a)) throw new Error('index');
          a[k] = v;
          break;
        }
        case 'print':
          printed.push(int(value(s.e, f)));
          break;
        case 'ret':
          return value(s.e, f);
        case 'do':
          value(s.call, f);
          break;
        case 'block': {
          const r = block(s.body, { vars: {}, up: f });
          if (r !== undefined) return r;
          break;
        }
        case 'if': {
          const r = block(truth(value(s.c, f)) ? s.a : s.b, { vars: {}, up: f });
          if (r !== undefined) return r;
          break;
        }
      }
    }
    return undefined;
  };
  block(prog, glob);
  return { printed, started, returned, glob: glob.vars };
}

// the type rules as a lookup table (the verifier's route)
const RULES: [string, string, string, T][] = [];
for (const a of ['int', 'real'])
  for (const b of ['int', 'real']) {
    const r: T = a === 'real' || b === 'real' ? 'real' : 'int';
    for (const op of ['+', '-', '*']) RULES.push([op, a, b, r]);
    RULES.push(['/', a, b, 'real'], ['<', a, b, 'bool'], ['>', a, b, 'bool']);
  }
RULES.push(
  ['+', 'string', 'string', 'string'],
  ['<', 'string', 'string', 'bool'],
  ['>', 'string', 'string', 'bool'],
  ['mod', 'int', 'int', 'int'],
  ['and', 'bool', 'bool', 'bool'],
  ['or', 'bool', 'bool', 'bool'],
  ['not', 'bool', '', 'bool'],
  ['int()', 'int', '', 'int'],
  ['int()', 'real', '', 'int'],
  ['str()', 'int', '', 'string'],
  ['str()', 'real', '', 'string'],
);
const RULE = new Map(RULES.map(([op, a, b, r]) => [`${op}|${a}|${b}`, r]));
function tableType(e: N, decl: [string, string, string][]): T {
  // post-order with an explicit stack
  const stack: T[] = [];
  const todo: [N, boolean][] = [[e, false]];
  while (todo.length) {
    const [x, done] = todo.pop()!;
    if (typeof x === 'number') stack.push('int');
    else if (typeof x === 'string') stack.push((decl.find((d) => d[1] === x)?.[0] as T) ?? 'error');
    else if (x[0] === 'lit') {
      const lit = x[2] as string;
      stack.push(
        /^"/.test(lit) ? 'string' : lit === 'true' || lit === 'false' ? 'bool' : /\./.test(lit) ? 'real' : 'error',
      );
    } else if (!done) {
      todo.push([x, true]);
      const kids = x[0] === 'call' ? x.slice(2) : x.slice(1);
      for (let k = kids.length - 1; k >= 0; k--) todo.push([kids[k], false]);
    } else {
      const unary = x[0] === 'not' || x[0] === 'call';
      const b = unary ? '' : stack.pop()!;
      const a = stack.pop()!;
      const key = `${x[0] === 'call' ? `${x[1]}()` : x[0]}|${a}|${b}`;
      stack.push(a === 'error' || b === 'error' ? 'error' : (RULE.get(key) ?? 'error'));
    }
  }
  return stack[0];
}

const form = (ex: Exercise) => (ex.answer.value as { form: Record<string, unknown> }).form;
const cellsOf = (ex: Exercise) =>
  (form(ex).cells as { a?: { c: string[] } }[][]).map((row) => row.map((c) => Number(c.a!.c[0])));

export const fundamentalsEngine: CategoryEngine = {
  id: 'CS27',
  version: '1.0.0',
  subcategories: Object.keys(LEVEL),
  generate: (rng, opts) => draft(rng, opts.difficulty),
  verify(ex: Exercise) {
    const d = ex.data as FunData;
    const checks: [string, () => boolean][] = [['levelMatchesKind', () => LEVEL[d.kind] === ex.difficulty]];
    if (d.prog) {
      const src = lines(d.prog);
      checks.push(['codeShown', () => ex.question.latex.includes(codeTex(src))]);
      const run2 = () => interpret(src);
      switch (d.kind) {
        case 'precedence':
        case 'shortCircuit':
        case 'callCount':
        case 'returnValue':
          checks.push([
            'reRun',
            () => {
              const r = run2();
              return (d.kind === 'callCount' ? r.started.length : r.printed[0]) === valOf(ex);
            },
          ]);
          break;
        case 'blockScope':
        case 'functionScope':
        case 'arrayAliasing':
          checks.push([
            'reRun',
            () => {
              const p = run2().printed;
              const s = seqOf(ex);
              return p.length === s.length && p.every((v, i) => v === s[i]);
            },
          ]);
          break;
        case 'valueVsReference':
          checks.push([
            'reRunBothModes',
            () => {
              const byVal = run2();
              const refSrc = src.map((l) =>
                l.startsWith('function ')
                  ? l.replace(
                      /\((.*)\)/,
                      (_, ps: string) =>
                        `(${ps
                          .split(', ')
                          .map((p) => `ref ${p}`)
                          .join(', ')})`,
                    )
                  : l,
              );
              const byRef = interpret(refSrc);
              const names = src.filter((l) => l.startsWith('var ')).map((l) => l.split(' ')[1]);
              const cells = cellsOf(ex);
              return (
                cells.length === names.length &&
                names.every((n, i) => cells[i][0] === byVal.glob[n].v && cells[i][1] === byRef.glob[n].v)
              );
            },
          ]);
          break;
        case 'callOrder':
        case 'returnOrder':
          checks.push([
            'reRunOrder',
            () => {
              const r = run2();
              const f = form(ex) as { items: ChoiceOption[]; order: number[] };
              const want = d.kind === 'callOrder' ? r.started.map((_, i) => i) : r.returned;
              const got = f.order.map((k) => f.items[k].text);
              return (
                new Set(r.started.map((s) => s.label)).size === r.started.length &&
                f.items.length === r.started.length &&
                got.every((t, i) => t === r.started[want[i]].label)
              );
            },
          ]);
          break;
      }
    } else {
      const decl = d.decl!;
      const exprs = d.exprs!;
      checks.push([
        'optionsShown',
        () => {
          const f = form(ex) as { options?: ChoiceOption[]; left?: ChoiceOption[] };
          const opts = f.options ?? f.left!;
          return (
            opts.length === exprs.length &&
            opts.every((o, i) => o.text === rx(exprs[i]) && ex.question.latex.includes(o.tex)) &&
            new Set(opts.map((o) => o.text)).size === opts.length
          );
        },
      ]);
      if (d.kind === 'typeErrors')
        checks.push([
          'typeTable',
          () => {
            const ks = form(ex).ks as number[];
            const errs = exprs.flatMap((e, i) => (tableType(e, decl) === 'error' ? [i] : []));
            return errs.length > 0 && errs.length < exprs.length && errs.join() === ks.join();
          },
        ]);
      else
        checks.push([
          'typeTable',
          () => {
            const f = form(ex) as { right: ChoiceOption[]; map: number[] };
            return exprs.every((e, i) => f.right[f.map[i]].text === tableType(e, decl));
          },
        ]);
    }
    return runChecks('fundamentals-independent@1', checks);
  },
};
