// Algevia 3.0 Release E (D-67): exact models behind the linear-algebra, probability and discrete-mathematics tools.
// Integer and rational results are computed exactly; simulations use the project's seeded generator, so a seed
// always gives the same sample.
import { Rng } from '../core/rng.ts';

// ------------------------------------------------------------------ linear algebra (2×2, 2-vectors)
export type M2 = [number, number, number, number]; // [a, b, c, d] = [[a, b], [c, d]]
export type V2 = [number, number];
export const apply = ([a, b, c, d]: M2, [x, y]: V2): V2 => [a * x + b * y, c * x + d * y];
export const det2 = ([a, b, c, d]: M2) => a * d - b * c;
export const mul2 = ([a, b, c, d]: M2, [e, f, g, h]: M2): M2 => [
  a * e + b * g,
  a * f + b * h,
  c * e + d * g,
  c * f + d * h,
];
export const dot = (u: V2, v: V2) => u[0] * v[0] + u[1] * v[1];
export const cross = (u: V2, v: V2) => u[0] * v[1] - u[1] * v[0]; // z-component of u × v = signed parallelogram area
export const norm = (u: V2) => Math.hypot(u[0], u[1]);
/** Angle between u and v in degrees (null when either is the zero vector). */
export const angleDeg = (u: V2, v: V2) => {
  const n = norm(u) * norm(v);
  return n === 0 ? null : (Math.acos(Math.max(-1, Math.min(1, dot(u, v) / n))) * 180) / Math.PI;
};

export interface Eigen {
  /** discriminant of λ² − tr·λ + det */
  disc: number;
  real: { lambda: number; vector: V2 | null }[];
  /** complex pair re ± im·i when disc < 0 */
  complex: { re: number; im: number } | null;
}
/** Eigenvalues of a 2×2 matrix from λ² − (a + d)λ + (ad − bc) = 0, with a real eigenvector for each real λ. */
export function eigen2(m: M2): Eigen {
  const [a, b, c, d] = m;
  const tr = a + d;
  const disc = tr * tr - 4 * det2(m);
  if (disc < 0) return { disc, real: [], complex: { re: tr / 2, im: Math.sqrt(-disc) / 2 } };
  const s = Math.sqrt(disc);
  const ls = disc === 0 ? [tr / 2] : [(tr + s) / 2, (tr - s) / 2];
  return {
    disc,
    complex: null,
    real: ls.map((lambda) => {
      // (A − λI)v = 0: v = (b, λ − a) or (λ − d, c); for a scalar matrix every vector works (null)
      const v1: V2 = [b, lambda - a];
      const v2: V2 = [lambda - d, c];
      const v = norm(v1) > 1e-12 ? v1 : norm(v2) > 1e-12 ? v2 : null;
      return { lambda, vector: v ? [v[0] / norm(v), v[1] / norm(v)] : null };
    }),
  };
}

// ------------------------------------------------------------------ exact fractions for probability
export const gcd = (a: number, b: number): number => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};
export interface Frac {
  n: number;
  d: number;
}
export const frac = (n: number, d: number): Frac => {
  const g = gcd(n, d) || 1;
  return d < 0 ? { n: -n / g, d: -d / g } : { n: n / g, d: d / g };
};
export const fracTex = (f: Frac) => (f.d === 1 ? String(f.n) : `\\tfrac{${f.n}}{${f.d}}`);

// ------------------------------------------------------------------ probability experiments
export type Experiment = { kind: 'dice'; count: number; sides: number } | { kind: 'coins'; count: number };
/** Exact distribution as integer counts over the total number of equally likely outcomes. */
export function distribution(e: Experiment): { values: number[]; counts: number[]; total: number } {
  if (e.kind === 'coins') {
    const counts = [1];
    for (let k = 0; k < e.count; k++) counts.push(0);
    // Pascal's rule: one coin at a time
    for (let k = 0; k < e.count; k++) for (let j = k + 1; j >= 1; j--) counts[j] += counts[j - 1];
    return { values: counts.map((_, i) => i), counts, total: 2 ** e.count };
  }
  // dice: convolution of uniform 1..sides, one die at a time
  let counts = [1]; // sum 0
  for (let k = 0; k < e.count; k++) {
    const next = new Array<number>(counts.length + e.sides).fill(0);
    counts.forEach((c, s) => {
      for (let f = 1; f <= e.sides; f++) next[s + f] += c;
    });
    counts = next;
  }
  const values = counts.map((_, i) => i).filter((s) => s >= e.count);
  return { values, counts: values.map((v) => counts[v]), total: e.sides ** e.count };
}
/** Exact mean and variance as fractions: E[X] = Σ v·c / N, Var = Σ v²·c / N − E[X]². */
export function exactMoments(e: Experiment): { mean: Frac; variance: Frac } {
  const { values, counts, total } = distribution(e);
  const s1 = values.reduce((s, v, i) => s + v * counts[i], 0);
  const s2 = values.reduce((s, v, i) => s + v * v * counts[i], 0);
  return { mean: frac(s1, total), variance: frac(s2 * total - s1 * s1, total * total) };
}
/** Seeded simulation: the total of each trial (and its first die or coin, for conditional events). */
export function simulateTrials(e: Experiment, trials: number, seed: string): { sums: number[]; firsts: number[] } {
  const rng = new Rng(`viz|${seed}`);
  const sums = new Array<number>(trials);
  const firsts = new Array<number>(trials);
  for (let t = 0; t < trials; t++) {
    let s = 0;
    for (let k = 0; k < e.count; k++) {
      const v = e.kind === 'coins' ? (rng.bool() ? 1 : 0) : rng.int(1, e.sides);
      if (k === 0) firsts[t] = v;
      s += v;
    }
    sums[t] = s;
  }
  return { sums, firsts };
}
export const simulate = (e: Experiment, trials: number, seed: string) => simulateTrials(e, trials, seed).sums;
/**
 * Exact P(total ≥ k) and P(total ≥ k | first = d), as fractions: the condition fixes the first die (or coin), so
 * the rest is the distribution of one fewer.
 */
export function exactEvent(e: Experiment, k: number, d: number | null): Frac {
  if (d === null) {
    const { values, counts, total } = distribution(e);
    return frac(
      values.reduce((s, v, i) => s + (v >= k ? counts[i] : 0), 0),
      total,
    );
  }
  if (e.count === 1) return frac(d >= k ? 1 : 0, 1);
  const rest = distribution({ ...e, count: e.count - 1 } as Experiment);
  return frac(
    rest.values.reduce((s, v, i) => s + (d + v >= k ? rest.counts[i] : 0), 0),
    rest.total,
  );
}
export function describe(xs: readonly number[]) {
  const n = xs.length;
  if (!n) return null;
  const sorted = [...xs].sort((a, b) => a - b);
  const mean = xs.reduce((s, v) => s + v, 0) / n;
  const variance = xs.reduce((s, v) => s + (v - mean) ** 2, 0) / n; // population variance of the sample
  const median = n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  const freq = new Map<number, number>();
  for (const v of xs) freq.set(v, (freq.get(v) ?? 0) + 1);
  const top = Math.max(...freq.values());
  const modes = [...freq]
    .filter(([, c]) => c === top)
    .map(([v]) => v)
    .sort((a, b) => a - b);
  return { n, mean, variance, sd: Math.sqrt(variance), median, min: sorted[0], max: sorted[n - 1], modes };
}

// ------------------------------------------------------------------ Boolean expressions and truth tables
export type BExpr =
  | { t: 'var'; v: string }
  | { t: 'const'; v: 0 | 1 }
  | { t: 'not'; a: BExpr }
  | { t: 'and' | 'or' | 'xor'; a: BExpr; b: BExpr };
export class BoolError extends Error {
  readonly pos: number;
  constructor(pos: number) {
    super(`Boolean expression error at ${pos}`);
    this.pos = pos;
  }
}
/**
 * Variables A–D; NOT: ! ¬ ~ not (prefix) or ' (postfix); AND: & ∧ · * and; OR: | ∨ + or; XOR: ^ ⊕ xor; 0 and 1;
 * parentheses. Precedence NOT > AND > XOR > OR. At most 120 characters. `letters` names other variables (capitals).
 */
export function parseBool(src: string, letters = 'ABCD'): BExpr {
  if (src.length > 120) throw new BoolError(120);
  const toks: { v: string; p: number }[] = [];
  for (let i = 0; i < src.length;) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const w = /^[A-Za-z]+/.exec(src.slice(i));
    if (w) {
      const s = w[0];
      const lw = s.toLowerCase();
      if (['and', 'or', 'xor', 'not'].includes(lw)) toks.push({ v: lw, p: i });
      else if ([...s].every((ch) => letters.includes(ch)))
        for (const [k, ch] of [...s].entries()) toks.push({ v: ch, p: i + k });
      else throw new BoolError(i);
      i += s.length;
      continue;
    }
    const map: Record<string, string> = {
      '!': 'not',
      '¬': 'not',
      '~': 'not',
      "'": 'post',
      '&': 'and',
      '∧': 'and',
      '·': 'and',
      '*': 'and',
      '|': 'or',
      '∨': 'or',
      '+': 'or',
      '^': 'xor',
      '⊕': 'xor',
      '(': '(',
      ')': ')',
      '0': '0',
      '1': '1',
    };
    if (!(c in map)) throw new BoolError(i);
    toks.push({ v: map[c], p: i });
    i++;
  }
  let i = 0;
  let depth = 0;
  const at = () => toks[i]?.v;
  const fail = (): never => {
    throw new BoolError(toks[i]?.p ?? src.length);
  };
  const or = (): BExpr => {
    let a = xor();
    while (at() === 'or') {
      i++;
      a = { t: 'or', a, b: xor() };
    }
    return a;
  };
  const xor = (): BExpr => {
    let a = and();
    while (at() === 'xor') {
      i++;
      a = { t: 'xor', a, b: and() };
    }
    return a;
  };
  const startsAtom = () => /^(not|[(01A-Z])$/.test(at() ?? '');
  const and = (): BExpr => {
    let a = not();
    for (;;) {
      if (at() === 'and') {
        i++;
        a = { t: 'and', a, b: not() };
      } else if (startsAtom())
        a = { t: 'and', a, b: not() }; // AB = A·B
      else return a;
    }
  };
  const not = (): BExpr => {
    if (at() === 'not') {
      i++;
      return { t: 'not', a: not() };
    }
    let a = atom();
    while (at() === 'post') {
      i++;
      a = { t: 'not', a };
    }
    return a;
  };
  const atom = (): BExpr => {
    const v = at();
    if (v === '(') {
      if (++depth > 30) fail();
      i++;
      const a = or();
      if (at() !== ')') fail();
      i++;
      depth--;
      return a;
    }
    if (v === '0' || v === '1') {
      i++;
      return { t: 'const', v: v === '1' ? 1 : 0 };
    }
    if (v && /^[A-Z]$/.test(v)) {
      i++;
      return { t: 'var', v };
    }
    return fail();
  };
  if (!toks.length) throw new BoolError(0);
  const e = or();
  if (i < toks.length) fail();
  return e;
}
export function evalBool(e: BExpr, env: Record<string, number>): number {
  switch (e.t) {
    case 'var':
      return env[e.v] ?? 0;
    case 'const':
      return e.v;
    case 'not':
      return 1 - evalBool(e.a, env);
    case 'and':
      return evalBool(e.a, env) & evalBool(e.b, env);
    case 'or':
      return evalBool(e.a, env) | evalBool(e.b, env);
    case 'xor':
      return evalBool(e.a, env) ^ evalBool(e.b, env);
  }
}
export const boolVars = (e: BExpr, acc = new Set<string>()): string[] => {
  if (e.t === 'var') acc.add(e.v);
  else if (e.t === 'not') boolVars(e.a, acc);
  else if (e.t !== 'const') {
    boolVars(e.a, acc);
    boolVars(e.b, acc);
  }
  return [...acc].sort();
};
/** Rows in binary order (first variable = most significant bit) with F; minterm numbers where F = 1. */
export function truthTable(e: BExpr) {
  const vars = boolVars(e);
  const rows = Array.from({ length: 2 ** vars.length }, (_, r) => {
    const bits = vars.map((_, k) => (r >> (vars.length - 1 - k)) & 1);
    const env = Object.fromEntries(vars.map((v, k) => [v, bits[k]]));
    return { r, bits, f: evalBool(e, env) };
  });
  return { vars, rows, minterms: rows.filter((x) => x.f).map((x) => x.r) };
}

// ------------------------------------------------------------------ graphs
export interface Graph {
  nodes: string[];
  edges: { u: string; v: string; w: number }[];
  directed: boolean;
}
export class GraphError extends Error {
  readonly line: number;
  constructor(line: number) {
    super(`graph error on item ${line}`);
    this.line = line;
  }
}
/** "A-B 4, B-C 2" (undirected) or "A>B 4" (directed), weights positive integers ≤ 999, at most 12 nodes, 40 edges. */
export function parseGraph(src: string): Graph {
  const items = src
    .split(/[,;\n،]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!items.length || items.length > 40) throw new GraphError(0);
  const edges: Graph['edges'] = [];
  let directed: boolean | null = null;
  const nodes = new Set<string>();
  items.forEach((it, k) => {
    const m = /^([A-Z])\s*([->])\s*([A-Z])(?:\s+(\d{1,3}))?$/.exec(it);
    if (!m || m[1] === m[3]) throw new GraphError(k + 1);
    const d = m[2] === '>';
    if (directed !== null && d !== directed) throw new GraphError(k + 1);
    directed = d;
    const w = m[4] ? Number(m[4]) : 1;
    if (w < 1) throw new GraphError(k + 1);
    nodes.add(m[1]);
    nodes.add(m[3]);
    edges.push({ u: m[1], v: m[3], w });
  });
  if (nodes.size > 12) throw new GraphError(0);
  return { nodes: [...nodes].sort(), edges, directed: !!directed };
}
export const adjacency = (g: Graph) => {
  const adj = new Map<string, { to: string; w: number }[]>(g.nodes.map((n) => [n, []]));
  for (const e of g.edges) {
    adj.get(e.u)!.push({ to: e.v, w: e.w });
    if (!g.directed) adj.get(e.v)!.push({ to: e.u, w: e.w });
  }
  for (const l of adj.values()) l.sort((a, b) => (a.to < b.to ? -1 : a.to > b.to ? 1 : a.w - b.w));
  return adj;
};
/** Visit order of breadth-first search (neighbours in alphabetical order). */
export function bfs(g: Graph, start: string): string[] {
  const adj = adjacency(g);
  const seen = new Set([start]);
  const q = [start];
  const order: string[] = [];
  while (q.length) {
    const u = q.shift()!;
    order.push(u);
    for (const { to } of adj.get(u) ?? [])
      if (!seen.has(to)) {
        seen.add(to);
        q.push(to);
      }
  }
  return order;
}
/** Visit order of depth-first search (recursive order, neighbours alphabetical). */
export function dfs(g: Graph, start: string): string[] {
  const adj = adjacency(g);
  const seen = new Set<string>();
  const order: string[] = [];
  const visit = (u: string) => {
    seen.add(u);
    order.push(u);
    for (const { to } of adj.get(u) ?? []) if (!seen.has(to)) visit(to);
  };
  visit(start);
  return order;
}
/** Dijkstra from `start`: final distances, predecessors, and the order nodes were settled (ties alphabetical). */
export function dijkstra(g: Graph, start: string) {
  const adj = adjacency(g);
  const dist = new Map(g.nodes.map((n) => [n, Infinity]));
  const prev = new Map<string, string | null>(g.nodes.map((n) => [n, null]));
  dist.set(start, 0);
  const done = new Set<string>();
  const settled: { node: string; dist: number }[] = [];
  for (;;) {
    let u: string | null = null;
    for (const n of g.nodes)
      if (!done.has(n) && dist.get(n)! < Infinity && (u === null || dist.get(n)! < dist.get(u)!)) u = n;
    if (u === null) break;
    done.add(u);
    settled.push({ node: u, dist: dist.get(u)! });
    for (const { to, w } of adj.get(u)!) {
      const nd = dist.get(u)! + w;
      if (nd < dist.get(to)!) {
        dist.set(to, nd);
        prev.set(to, u);
      }
    }
  }
  const path = (target: string): string[] | null => {
    if (dist.get(target) === Infinity) return null;
    const p: string[] = [];
    for (let c: string | null = target; c; c = prev.get(c) ?? null) p.unshift(c);
    return p;
  };
  return { dist, prev, settled, path };
}

// ------------------------------------------------------------------ deterministic finite automata over {a, b}
export interface Dfa {
  id: string;
  states: number;
  /** delta[q] = [next on a, next on b] */
  delta: [number, number][];
  accept: number[];
  /** an independent description of the language, used by the tests (never by the interface) */
  test: (w: string) => boolean;
}
export const DFAS: Dfa[] = [
  {
    id: 'endsAb',
    states: 3,
    delta: [
      [1, 0],
      [1, 2],
      [1, 0],
    ],
    accept: [2],
    test: (w) => w.endsWith('ab'),
  },
  {
    id: 'evenA',
    states: 2,
    delta: [
      [1, 0],
      [0, 1],
    ],
    accept: [0],
    test: (w) => [...w].filter((c) => c === 'a').length % 2 === 0,
  },
  {
    id: 'containsAa',
    states: 3,
    delta: [
      [1, 0],
      [2, 0],
      [2, 2],
    ],
    accept: [2],
    test: (w) => w.includes('aa'),
  },
  {
    id: 'lengthMod3',
    states: 3,
    delta: [
      [1, 1],
      [2, 2],
      [0, 0],
    ],
    accept: [0],
    test: (w) => w.length % 3 === 0,
  },
];
/** States visited while reading w (length |w| + 1); null if w has a letter other than a or b. */
export function runDfa(d: Dfa, w: string): number[] | null {
  if (!/^[ab]*$/.test(w)) return null;
  const out = [0];
  for (const c of w) out.push(d.delta[out[out.length - 1]][c === 'a' ? 0 : 1]);
  return out;
}
