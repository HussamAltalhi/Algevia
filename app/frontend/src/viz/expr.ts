// Algevia 3.0 Release E (D-63, D-67): a safe expression language for the graphing tools.
// Text is tokenised against a whitelist and parsed by recursive descent into a small tree that is evaluated by a
// switch — nothing is ever passed to eval, Function or the DOM. Inputs are bounded (length, nodes, depth), so every
// parse and every evaluation finishes quickly.

export type Fn =
  'sin' | 'cos' | 'tan' | 'asin' | 'acos' | 'atan' | 'sinh' | 'cosh' | 'tanh' | 'exp' | 'ln' | 'log' | 'sqrt' | 'abs';
export type Node =
  | { t: 'num'; v: number }
  | { t: 'var'; n: string }
  | { t: 'neg'; a: Node }
  | { t: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: Node; b: Node }
  | { t: 'fn'; f: Fn; a: Node };

export const FUNCTIONS: readonly Fn[] = [
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'sinh',
  'cosh',
  'tanh',
  'exp',
  'ln',
  'log',
  'sqrt',
  'abs',
];
const CONSTANTS: Record<string, number> = { pi: Math.PI, π: Math.PI, e: Math.E };
export const MAX_LENGTH = 160;
export const MAX_NODES = 200;
export const MAX_DEPTH = 40;

export type ExprErrorCode =
  'empty' | 'tooLong' | 'tooComplex' | 'unexpected' | 'unknownName' | 'missingParen' | 'badNumber';
export class ExprError extends Error {
  readonly code: ExprErrorCode;
  readonly pos: number;
  readonly detail: string;
  constructor(code: ExprErrorCode, pos: number, detail = '') {
    super(`${code} at ${pos}${detail ? `: ${detail}` : ''}`);
    this.code = code;
    this.pos = pos;
    this.detail = detail;
  }
}

type Tok = { k: 'num'; v: number; p: number } | { k: 'id'; v: string; p: number } | { k: 'op'; v: string; p: number };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i));
      if (!m) throw new ExprError('badNumber', i);
      out.push({ k: 'num', v: Number(m[0]), p: i });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-zπ]/.test(c)) {
      const m = /^(π|[A-Za-z]+)/.exec(src.slice(i))!;
      out.push({ k: 'id', v: m[0], p: i });
      i += m[0].length;
      continue;
    }
    const op = c === '×' || c === '·' ? '*' : c === '÷' ? '/' : c === '−' ? '-' : c;
    if ('+-*/^()|,'.includes(op)) {
      out.push({ k: 'op', v: op, p: i });
      i++;
      continue;
    }
    throw new ExprError('unexpected', i, c);
  }
  return out;
}

/**
 * Parse `src` into a tree. `vars` lists the free names allowed (e.g. x and the parameters a, b, c); any other name
 * that is not a whitelisted function or constant is rejected.
 */
export function parse(src: string, vars: readonly string[] = ['x']): Node {
  if (src.length > MAX_LENGTH) throw new ExprError('tooLong', MAX_LENGTH);
  const toks = tokenize(src);
  if (!toks.length) throw new ExprError('empty', 0);
  let i = 0;
  let nodes = 0;
  const node = <T extends Node>(n: T): T => {
    if (++nodes > MAX_NODES) throw new ExprError('tooComplex', toks[Math.min(i, toks.length - 1)].p);
    return n;
  };
  const peek = () => toks[i];
  const isOp = (v: string) => peek()?.k === 'op' && peek()!.v === v;
  const endPos = () => (toks.length ? toks[toks.length - 1].p + 1 : 0);
  const expect = (v: string) => {
    if (!isOp(v)) throw new ExprError('missingParen', peek()?.p ?? endPos(), v);
    i++;
  };
  const startsPrimary = () => {
    const t = peek();
    return !!t && (t.k === 'num' || t.k === 'id' || (t.k === 'op' && t.v === '('));
  };
  function expr(d: number): Node {
    if (d > MAX_DEPTH) throw new ExprError('tooComplex', peek()?.p ?? endPos());
    let a = term(d + 1);
    while (isOp('+') || isOp('-')) {
      const op = toks[i++].v as '+' | '-';
      a = node({ t: 'bin', op, a, b: term(d + 1) });
    }
    return a;
  }
  function term(d: number): Node {
    let a = unary(d + 1);
    for (;;) {
      if (isOp('*') || isOp('/')) {
        const op = toks[i++].v as '*' | '/';
        a = node({ t: 'bin', op, a, b: unary(d + 1) });
      } else if (startsPrimary()) {
        // implicit product: 2x, 3sin(x), (x+1)(x-1), 2pi
        a = node({ t: 'bin', op: '*', a, b: power(d + 1) });
      } else return a;
    }
  }
  function unary(d: number): Node {
    if (d > MAX_DEPTH) throw new ExprError('tooComplex', peek()?.p ?? endPos());
    if (isOp('-')) {
      i++;
      return node({ t: 'neg', a: unary(d + 1) });
    }
    if (isOp('+')) {
      i++;
      return unary(d + 1);
    }
    return power(d + 1);
  }
  function power(d: number): Node {
    const base = primary(d + 1);
    if (isOp('^')) {
      i++;
      return node({ t: 'bin', op: '^', a: base, b: unary(d + 1) }); // right-associative; -x^2 = -(x^2)
    }
    return base;
  }
  function primary(d: number): Node {
    if (d > MAX_DEPTH) throw new ExprError('tooComplex', peek()?.p ?? endPos());
    const t = peek();
    if (!t) throw new ExprError('unexpected', endPos(), 'end');
    if (t.k === 'num') {
      i++;
      if (!Number.isFinite(t.v)) throw new ExprError('badNumber', t.p);
      return node({ t: 'num', v: t.v });
    }
    if (t.k === 'id') {
      i++;
      const name = t.v;
      if ((FUNCTIONS as readonly string[]).includes(name)) {
        if (!isOp('(')) throw new ExprError('missingParen', peek()?.p ?? endPos(), '(');
        i++;
        const a = expr(d + 1);
        expect(')');
        return node({ t: 'fn', f: name as Fn, a });
      }
      if (vars.includes(name)) return node({ t: 'var', n: name });
      if (name in CONSTANTS && Object.prototype.hasOwnProperty.call(CONSTANTS, name))
        return node({ t: 'num', v: CONSTANTS[name] });
      throw new ExprError('unknownName', t.p, name);
    }
    if (t.v === '(') {
      i++;
      const a = expr(d + 1);
      expect(')');
      return a;
    }
    if (t.v === '|') {
      i++;
      const a = expr(d + 1);
      expect('|');
      return node({ t: 'fn', f: 'abs', a });
    }
    throw new ExprError('unexpected', t.p, t.v);
  }
  const tree = expr(0);
  if (i < toks.length) throw new ExprError('unexpected', toks[i].p, String(toks[i].v));
  return tree;
}

/** Evaluate with plain IEEE arithmetic; a value outside a function's domain gives NaN (never an exception). */
export function evaluate(n: Node, env: Record<string, number>): number {
  switch (n.t) {
    case 'num':
      return n.v;
    case 'var':
      return Object.prototype.hasOwnProperty.call(env, n.n) ? env[n.n] : NaN;
    case 'neg':
      return -evaluate(n.a, env);
    case 'bin': {
      const a = evaluate(n.a, env);
      const b = evaluate(n.b, env);
      switch (n.op) {
        case '+':
          return a + b;
        case '-':
          return a - b;
        case '*':
          return a * b;
        case '/':
          return a / b;
        case '^':
          // a negative base with an odd-denominator rational exponent (x^(1/3)) is real
          if (a < 0 && !Number.isInteger(b)) {
            const q = oddRoot(b);
            return q ? (q.num % 2 === 0 ? 1 : -1) * (-a) ** b : NaN; // (−|a|)^(p/q) = (−1)^p·|a|^(p/q)
          }
          return a ** b;
      }
      return NaN;
    }
    case 'fn': {
      const a = evaluate(n.a, env);
      switch (n.f) {
        case 'sin':
          return Math.sin(a);
        case 'cos':
          return Math.cos(a);
        case 'tan':
          return Math.tan(a);
        case 'asin':
          return Math.asin(a);
        case 'acos':
          return Math.acos(a);
        case 'atan':
          return Math.atan(a);
        case 'sinh':
          return Math.sinh(a);
        case 'cosh':
          return Math.cosh(a);
        case 'tanh':
          return Math.tanh(a);
        case 'exp':
          return Math.exp(a);
        case 'ln':
          return Math.log(a);
        case 'log':
          return Math.log10(a);
        case 'sqrt':
          return Math.sqrt(a);
        case 'abs':
          return Math.abs(a);
      }
    }
  }
}
/** b = num/den with an odd denominator ≤ 99 (so a negative base has a real power), else null. */
function oddRoot(b: number): { num: number; den: number } | null {
  for (let den = 3; den < 100; den += 2) {
    const num = Math.round(b * den);
    if (Math.abs(num / den - b) < 1e-12) return { num, den };
  }
  return null;
}

export const compile = (n: Node) => {
  const own = { x: 0 }; // reused, because drawings and integrals evaluate thousands of times
  return (x: number, params?: Record<string, number>) => {
    if (params) return evaluate(n, { ...params, x });
    own.x = x;
    return evaluate(n, own);
  };
};

// ------------------------------------------------------------------ exact symbolic derivative
const num = (v: number): Node => ({ t: 'num', v });
const isNum = (n: Node, v?: number) => n.t === 'num' && (v === undefined || n.v === v);
function add(a: Node, b: Node): Node {
  if (isNum(a, 0)) return b;
  if (isNum(b, 0)) return a;
  if (a.t === 'num' && b.t === 'num') return num(a.v + b.v);
  return { t: 'bin', op: '+', a, b };
}
function sub(a: Node, b: Node): Node {
  if (isNum(b, 0)) return a;
  if (isNum(a, 0)) return neg(b);
  if (a.t === 'num' && b.t === 'num') return num(a.v - b.v);
  return { t: 'bin', op: '-', a, b };
}
function mul(a: Node, b: Node): Node {
  if (isNum(a, 0) || isNum(b, 0)) return num(0);
  if (isNum(a, 1)) return b;
  if (isNum(b, 1)) return a;
  if (a.t === 'num' && b.t === 'num') return num(a.v * b.v);
  return { t: 'bin', op: '*', a, b };
}
function div(a: Node, b: Node): Node {
  if (isNum(a, 0)) return num(0);
  if (isNum(b, 1)) return a;
  return { t: 'bin', op: '/', a, b };
}
function pow(a: Node, b: Node): Node {
  if (isNum(b, 0)) return num(1);
  if (isNum(b, 1)) return a;
  return { t: 'bin', op: '^', a, b };
}
function neg(a: Node): Node {
  if (a.t === 'num') return num(-a.v);
  if (a.t === 'neg') return a.a;
  return { t: 'neg', a };
}
const fn = (f: Fn, a: Node): Node => ({ t: 'fn', f, a });
const dependsOn = (n: Node, v: string): boolean =>
  n.t === 'var'
    ? n.n === v
    : n.t === 'neg' || n.t === 'fn'
      ? dependsOn(n.a, v)
      : n.t === 'bin'
        ? dependsOn(n.a, v) || dependsOn(n.b, v)
        : false;

/** d/dv of the tree, by the usual rules (sum, product, quotient, power, chain); the result is again a tree. */
export function derivative(n: Node, v = 'x'): Node {
  if (!dependsOn(n, v)) return num(0);
  switch (n.t) {
    case 'num':
      return num(0);
    case 'var':
      return num(n.n === v ? 1 : 0);
    case 'neg':
      return neg(derivative(n.a, v));
    case 'bin': {
      const { a, b } = n;
      const da = derivative(a, v);
      const db = derivative(b, v);
      switch (n.op) {
        case '+':
          return add(da, db);
        case '-':
          return sub(da, db);
        case '*':
          return add(mul(da, b), mul(a, db));
        case '/':
          if (!dependsOn(b, v)) return div(da, b); // (f/c)' = f'/c
          return div(sub(mul(da, b), mul(a, db)), pow(b, num(2)));
        case '^':
          if (!dependsOn(b, v)) return mul(mul(b, pow(a, sub(b, num(1)))), da); // power rule
          if (!dependsOn(a, v)) return mul(mul(n, fn('ln', a)), db); // a^g(x)
          return mul(n, add(mul(db, fn('ln', a)), div(mul(b, da), a))); // f^g = e^{g ln f}
      }
      return num(0);
    }
    case 'fn': {
      const a = n.a;
      const da = derivative(a, v);
      const outer: Node = (() => {
        switch (n.f) {
          case 'sin':
            return fn('cos', a);
          case 'cos':
            return neg(fn('sin', a));
          case 'tan':
            return div(num(1), pow(fn('cos', a), num(2)));
          case 'asin':
            return div(num(1), fn('sqrt', sub(num(1), pow(a, num(2)))));
          case 'acos':
            return neg(div(num(1), fn('sqrt', sub(num(1), pow(a, num(2))))));
          case 'atan':
            return div(num(1), add(num(1), pow(a, num(2))));
          case 'sinh':
            return fn('cosh', a);
          case 'cosh':
            return fn('sinh', a);
          case 'tanh':
            return div(num(1), pow(fn('cosh', a), num(2)));
          case 'exp':
            return fn('exp', a);
          case 'ln':
            return div(num(1), a);
          case 'log':
            return div(num(1), mul(a, num(Math.LN10)));
          case 'sqrt':
            return div(num(1), mul(num(2), fn('sqrt', a)));
          case 'abs':
            return div(a, fn('abs', a)); // sign(a); undefined at 0
        }
      })();
      return mul(outer, da);
    }
  }
}

// ------------------------------------------------------------------ display
const PREC = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 } as const;
const fmtNum = (v: number) =>
  v === Math.PI ? '\\pi' : v === Math.E ? 'e' : Number.isInteger(v) ? String(v) : String(+v.toPrecision(10));
const FN_TEX: Record<Fn, string> = {
  sin: '\\sin',
  cos: '\\cos',
  tan: '\\tan',
  asin: '\\arcsin',
  acos: '\\arccos',
  atan: '\\arctan',
  sinh: '\\sinh',
  cosh: '\\cosh',
  tanh: '\\tanh',
  exp: '\\exp',
  ln: '\\ln',
  log: '\\log_{10}',
  sqrt: '',
  abs: '',
};
const prec = (n: Node) => (n.t === 'bin' ? PREC[n.op] : n.t === 'neg' ? 3 : 5);
/** TeX of the tree (for showing what was understood, and the derivative). */
export function toTex(n: Node): string {
  switch (n.t) {
    case 'num':
      return n.v < 0 ? `(${fmtNum(n.v)})` : fmtNum(n.v);
    case 'var':
      return n.n;
    case 'neg':
      return `-${prec(n.a) < 3 ? `\\left(${toTex(n.a)}\\right)` : toTex(n.a)}`;
    case 'fn':
      if (n.f === 'sqrt') return `\\sqrt{${toTex(n.a)}}`;
      if (n.f === 'abs') return `\\left|${toTex(n.a)}\\right|`;
      return `${FN_TEX[n.f]}\\left(${toTex(n.a)}\\right)`;
    case 'bin': {
      const p = PREC[n.op];
      const wrap = (c: Node, right: boolean) => {
        const q = prec(c);
        const need =
          q < p || (right && q === p && (n.op === '-' || n.op === '/')) || (n.op === '^' && !right && q <= p);
        return need ? `\\left(${toTex(c)}\\right)` : toTex(c);
      };
      if (n.op === '/') return `\\frac{${toTex(n.a)}}{${toTex(n.b)}}`;
      if (n.op === '^') return `{${wrap(n.a, false)}}^{${toTex(n.b)}}`;
      if (n.op === '*') return `${wrap(n.a, false)} \\cdot ${wrap(n.b, true)}`;
      return `${toTex(n.a)} ${n.op} ${wrap(n.b, true)}`;
    }
  }
}
