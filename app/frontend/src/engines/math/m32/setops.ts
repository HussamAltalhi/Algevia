// Algevia 3.5 Release O (D-77): C34 set operations — union, intersection, difference, symmetric difference and
// complement of explicit finite sets of small positive integers, set-builder sets and three-set expressions.
// Purpose: compute sets exactly, element by element, and read set notation (∪, ∩, ∖, △, X′, {x ∈ U : …}).
// Prerequisites: listing sets, divisibility and prime numbers (level 4). Levels: 1 A ∪ B or A ∩ B, 2 A ∖ B or A △ B,
// 3 complements and De Morgan expressions in a universal set U, 4 set-builder sets {x ∈ U : condition} with two
// conditions joined by ∧ or ∨, 5 expressions in three sets A, B, C (with complements in U). Answer form: "set" — the
// elements in increasing order, never empty, at most 12. Expressions and conditions are structured `data` (never
// parsed from text); TeX is rendered from it, a binary operand in parentheses.
// Independent check (TypeScript): membership of every candidate element decided by the expression as a Boolean
// formula (element-wise), a De Morgan rewrite (complements pushed to the sets) evaluated with set operations, and a
// sieve of Eratosthenes for primes — not the set-by-set route the steps show. scripts/verify/m32/c34.py re-derives
// every step and checks the answer with SymPy's FiniteSet operations and sympy.isprime.
import { QN } from '../../../core/qfield.ts';
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../common.ts';
import type { Form } from '../../../learning/forms.ts';
import { numForm } from '../algebra.ts';

type SetName = 'A' | 'B' | 'C';
type BinOp = 'union' | 'inter' | 'diff' | 'sym';
export interface SLeaf {
  s: SetName;
}
export interface SComp {
  op: 'comp';
  a: SetExpr;
}
export interface SBin {
  op: BinOp;
  a: SetExpr;
  b: SetExpr;
}
export type SetExpr = SLeaf | SComp | SBin;
/** One condition on x: k ∣ x, k ∤ x, x > k, x < k, x prime, x ≡ r (mod k). */
export interface Atom {
  t: 'div' | 'ndiv' | 'gt' | 'lt' | 'prime' | 'mod';
  k?: number;
  r?: number;
}
export interface SetData {
  kind: 'unionIntersection' | 'differenceSymmetric' | 'complement' | 'setBuilder' | 'threeSets';
  /** the universal set U = {1, 2, …, u} (levels 3–5) */
  u?: number;
  A?: number[];
  B?: number[];
  C?: number[];
  expr?: SetExpr;
  /** level 4: two conditions joined by ∧ (and) or ∨ (or) */
  cond?: { op: 'and' | 'or'; a: Atom; b: Atom };
}
const SUB: Record<Difficulty, SetData['kind']> = {
  1: 'unionIntersection',
  2: 'differenceSymmetric',
  3: 'complement',
  4: 'setBuilder',
  5: 'threeSets',
};
const OP_TEX: Record<BinOp, string> = { union: '\\cup', inter: '\\cap', diff: '\\setminus', sym: '\\triangle' };
const isLeaf = (e: SetExpr): e is SLeaf => 's' in e;
const isBin = (e: SetExpr): e is SBin => !isLeaf(e) && e.op !== 'comp';
const side = (e: SetExpr) => (isBin(e) ? `(${exprTex(e)})` : exprTex(e));
export function exprTex(e: SetExpr): string {
  if (isLeaf(e)) return e.s;
  if (e.op === 'comp') return isLeaf(e.a) ? `${e.a.s}'` : `(${exprTex(e.a)})'`;
  return `${side(e.a)} ${OP_TEX[e.op]} ${side(e.b)}`;
}
const setTex = (xs: number[]) => (xs.length ? `\\{${xs.join(', ')}\\}` : '\\varnothing');
const uTex = (u: number) => `U = \\{1, 2, \\dots, ${u}\\}`;
const range = (u: number) => Array.from({ length: u }, (_, i) => i + 1);
const sorted = (xs: Iterable<number>) => [...new Set(xs)].sort((a, b) => a - b);

type Sets = Record<SetName, number[]>;
const setsOf = (d: SetData): Sets => ({ A: d.A ?? [], B: d.B ?? [], C: d.C ?? [] });
/** Set-by-set evaluation (the route of the steps). */
export function evalSet(e: SetExpr, S: Sets, u: number): number[] {
  if (isLeaf(e)) return S[e.s];
  if (e.op === 'comp') {
    const x = new Set(evalSet(e.a, S, u));
    return range(u).filter((y) => !x.has(y));
  }
  const a = evalSet(e.a, S, u);
  const b = evalSet(e.b, S, u);
  const inA = new Set(a);
  const inB = new Set(b);
  if (e.op === 'union') return sorted([...a, ...b]);
  if (e.op === 'inter') return a.filter((x) => inB.has(x));
  if (e.op === 'diff') return a.filter((x) => !inB.has(x));
  return sorted([...a.filter((x) => !inB.has(x)), ...b.filter((x) => !inA.has(x))]);
}

const isPrime = (x: number) => {
  if (x < 2) return false;
  for (let d = 2; d * d <= x; d++) if (x % d === 0) return false;
  return true;
};
export function atomTex(a: Atom): string {
  if (a.t === 'div') return `${a.k} \\mid x`;
  if (a.t === 'ndiv') return `${a.k} \\nmid x`;
  if (a.t === 'gt') return `x > ${a.k}`;
  if (a.t === 'lt') return `x < ${a.k}`;
  if (a.t === 'prime') return 'x \\in \\mathbb{P}';
  return `x \\equiv ${a.r} \\pmod{${a.k}}`;
}
function holds(a: Atom, x: number): boolean {
  const k = a.k ?? 1;
  if (a.t === 'div') return x % k === 0;
  if (a.t === 'ndiv') return x % k !== 0;
  if (a.t === 'gt') return x > k;
  if (a.t === 'lt') return x < k;
  if (a.t === 'prime') return isPrime(x);
  return x % k === a.r;
}
const atomSet = (a: Atom, u: number) => range(u).filter((x) => holds(a, x));
const builderTex = (d: SetData) => {
  const c = d.cond!;
  return `\\{x \\in U : ${atomTex(c.a)} ${c.op === 'and' ? '\\land' : '\\lor'} ${atomTex(c.b)}\\}`;
};

export function setQuestion(d: SetData): string {
  if (d.kind === 'setBuilder') return `\\begin{array}{l} ${uTex(d.u!)} \\\\ S = ${builderTex(d)} \\end{array}`;
  const named = (['A', 'B', 'C'] as const).filter((s) => d[s]).map((s) => `${s} = ${setTex(d[s]!)}`);
  const ask = `${exprTex(d.expr!)} = \\;?`;
  if (d.u === undefined) return `${named.join(',\\; ')};\\quad ${ask}`;
  return `\\begin{array}{l} ${uTex(d.u)} \\\\ ${named.join(',\\; ')} \\\\ ${ask} \\end{array}`;
}

/** Answer and steps, set by set. */
function setSolve(d: SetData): { v: number[]; steps: Step[] } {
  if (d.kind === 'setBuilder') {
    const c = d.cond!;
    const sa = atomSet(c.a, d.u!);
    const sb = atomSet(c.b, d.u!);
    const inB = new Set(sb);
    const v = c.op === 'and' ? sa.filter((x) => inB.has(x)) : sorted([...sa, ...sb]);
    return {
      v,
      steps: [
        { k: 'setop.condition', tex: `\\{x \\in U : ${atomTex(c.a)}\\} = ${setTex(sa)}` },
        { k: 'setop.condition', tex: `\\{x \\in U : ${atomTex(c.b)}\\} = ${setTex(sb)}` },
        { k: 'result', tex: `S = ${setTex(sa)} ${c.op === 'and' ? '\\cap' : '\\cup'} ${setTex(sb)} = ${setTex(v)}` },
      ],
    };
  }
  const S = setsOf(d);
  const u = d.u ?? 0;
  const e = d.expr!;
  const v = evalSet(e, S, u);
  if (d.kind === 'unionIntersection' || d.kind === 'differenceSymmetric') {
    const A = S.A;
    const B = S.B;
    const inA = new Set(A);
    const inB = new Set(B);
    const membership: Step = {
      k: 'setop.membership',
      tex: A.map((x) => `${x} ${inB.has(x) ? '\\in' : '\\notin'} B`).join(',\\; '),
    };
    const op = (e as SBin).op;
    if (op === 'union') {
      const extra = B.filter((x) => !inA.has(x));
      return {
        v,
        steps: [
          { k: 'setop.notInA', tex: `B \\setminus A = ${setTex(extra)}` },
          { k: 'result', tex: `A \\cup B = A \\cup (B \\setminus A) = ${setTex(v)}` },
        ],
      };
    }
    if (op === 'sym') {
      const ab = A.filter((x) => !inB.has(x));
      const ba = B.filter((x) => !inA.has(x));
      return {
        v,
        steps: [
          { k: 'setop.eval', tex: `A \\setminus B = ${setTex(ab)}` },
          { k: 'setop.eval', tex: `B \\setminus A = ${setTex(ba)}` },
          { k: 'result', tex: `A \\triangle B = (A \\setminus B) \\cup (B \\setminus A) = ${setTex(v)}` },
        ],
      };
    }
    return { v, steps: [membership, { k: 'result', tex: `${exprTex(e)} = ${setTex(v)}` }] };
  }
  // levels 3 and 5: every compound part, operands first, each once
  const steps: Step[] = [];
  const seen = new Set<string>();
  const sub = (c: SetExpr) => (isLeaf(c) ? c.s : setTex(evalSet(c, S, u)));
  const walk = (g: SetExpr, root: boolean) => {
    if (isLeaf(g)) return;
    walk(g.a, false);
    if (isBin(g)) walk(g.b, false);
    const t = exprTex(g);
    if (!root && seen.has(t)) return;
    seen.add(t);
    const val = setTex(evalSet(g, S, u));
    const k = root ? 'result' : g.op === 'comp' ? 'setop.complement' : 'setop.eval';
    if (g.op === 'comp') steps.push({ k, tex: `${t} = U \\setminus ${side(g.a)} = ${val}` });
    else if (isLeaf(g.a) && isLeaf(g.b)) steps.push({ k, tex: `${t} = ${val}` });
    else steps.push({ k, tex: `${t} = ${sub(g.a)} ${OP_TEX[g.op]} ${sub(g.b)} = ${val}` });
  };
  walk(e, true);
  return { v, steps };
}

// ------------------------------------------------------------------ independent routes
/** Membership of one element, the expression read as a Boolean formula. */
export function member(e: SetExpr, x: number, S: Sets): boolean {
  if (isLeaf(e)) return S[e.s].includes(x);
  if (e.op === 'comp') return !member(e.a, x, S);
  const a = member(e.a, x, S);
  const b = member(e.b, x, S);
  return e.op === 'union' ? a || b : e.op === 'inter' ? a && b : e.op === 'diff' ? a && !b : a !== b;
}
/** Complements pushed down to the sets by De Morgan's laws (X ∖ Y = X ∩ Y′, X △ Y = (X ∩ Y′) ∪ (X′ ∩ Y)). */
function deMorgan(e: SetExpr, negate: boolean): SetExpr {
  if (isLeaf(e)) return negate ? { op: 'comp', a: e } : e;
  if (e.op === 'comp') return deMorgan(e.a, !negate);
  const and = (x: SetExpr, y: SetExpr): SetExpr => ({ op: 'inter', a: x, b: y });
  const or = (x: SetExpr, y: SetExpr): SetExpr => ({ op: 'union', a: x, b: y });
  const [a, na, b, nb] = [deMorgan(e.a, false), deMorgan(e.a, true), deMorgan(e.b, false), deMorgan(e.b, true)];
  if (e.op === 'union') return negate ? and(na, nb) : or(a, b);
  if (e.op === 'inter') return negate ? or(na, nb) : and(a, b);
  if (e.op === 'diff') return negate ? or(na, b) : and(a, nb);
  return negate ? or(and(a, b), and(na, nb)) : or(and(a, nb), and(na, b));
}
function sieve(u: number): boolean[] {
  const p = Array.from({ length: u + 1 }, (_, i) => i >= 2);
  for (let i = 2; i * i <= u; i++) if (p[i]) for (let j = i * i; j <= u; j += i) p[j] = false;
  return p;
}
export function setIndependent(d: SetData): number[] {
  if (d.kind === 'setBuilder') {
    const pr = sieve(d.u!);
    const ok = (a: Atom, x: number) => {
      const k = a.k ?? 1;
      const q = Math.floor(x / k);
      if (a.t === 'div') return q * k === x;
      if (a.t === 'ndiv') return q * k !== x;
      if (a.t === 'gt') return x - k > 0;
      if (a.t === 'lt') return k - x > 0;
      if (a.t === 'prime') return pr[x];
      return x - q * k === a.r;
    };
    const c = d.cond!;
    return range(d.u!).filter((x) => (c.op === 'and' ? ok(c.a, x) && ok(c.b, x) : ok(c.a, x) || ok(c.b, x)));
  }
  const S = setsOf(d);
  const cands = d.u !== undefined ? range(d.u) : sorted([...S.A, ...S.B, ...S.C]);
  return cands.filter((x) => member(d.expr!, x, S));
}

// ------------------------------------------------------------------ generation
const randSet = (rng: Rng, lo: number, hi: number, kLo: number, kHi: number) =>
  sorted(rng.shuffle(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)).slice(0, rng.int(kLo, kHi)));
const leaf = (s: SetName): SetExpr => ({ s });
const comp = (a: SetExpr): SetExpr => ({ op: 'comp', a });
const bin = (op: BinOp, a: SetExpr, b: SetExpr): SetExpr => ({ op, a, b });
const same = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => x === b[i]);

function randAtom(rng: Rng, u: number): Atom {
  const t = rng.pick(['div', 'ndiv', 'gt', 'lt', 'prime', 'mod'] as const);
  if (t === 'div') return { t, k: rng.int(2, 6) };
  if (t === 'ndiv') return { t, k: rng.int(2, 5) };
  if (t === 'gt') return { t, k: rng.int(2, u - 3) };
  if (t === 'lt') return { t, k: rng.int(4, u - 1) };
  if (t === 'prime') return { t };
  const k = rng.int(3, 6);
  return { t, k, r: rng.int(1, k - 1) };
}

function setData(rng: Rng, L: Difficulty): SetData | null {
  const kind = SUB[L];
  if (L === 1 || L === 2) {
    const hi = rng.int(12, 20);
    const A = randSet(rng, 1, hi, 4, 7);
    const B = randSet(rng, 1, hi, 4, 7);
    if (same(A, B)) return null;
    const op: BinOp = L === 1 ? rng.pick(['union', 'inter'] as const) : rng.pick(['diff', 'sym'] as const);
    return { kind, A, B, expr: bin(op, leaf('A'), leaf('B')) };
  }
  if (L === 3) {
    const u = rng.int(8, 12);
    const A = randSet(rng, 1, u, 3, 7);
    const B = randSet(rng, 1, u, 3, 7);
    if (same(A, B)) return null;
    const [x, y] = rng.bool() ? [leaf('A'), leaf('B')] : [leaf('B'), leaf('A')];
    const shape = rng.int(0, 3);
    const expr =
      shape === 0
        ? comp(bin(rng.pick(['union', 'inter', 'diff', 'sym'] as const), x, y))
        : shape === 1
          ? bin(rng.pick(['union', 'inter'] as const), comp(x), comp(y))
          : shape === 2
            ? bin(rng.pick(['union', 'inter', 'diff'] as const), comp(x), y)
            : bin(rng.pick(['union', 'inter', 'diff'] as const), x, comp(y));
    return { kind, u, A, B, expr };
  }
  if (L === 4) {
    const u = rng.int(12, 24);
    const a = randAtom(rng, u);
    const b = randAtom(rng, u);
    if (atomTex(a) === atomTex(b) || (a.t === 'prime' && b.t === 'prime')) return null;
    const op = rng.pick(['and', 'or'] as const);
    const sa = atomSet(a, u);
    const sb = atomSet(b, u);
    if (!sa.length || !sb.length || sa.length === u || sb.length === u) return null;
    const d: SetData = { kind, u, cond: { op, a, b } };
    const v = setSolve(d).v;
    // both conditions must matter: the set is neither condition's set alone
    return same(v, sa) || same(v, sb) ? null : d;
  }
  const u = rng.int(10, 15);
  const A = randSet(rng, 1, u, 4, 8);
  const B = randSet(rng, 1, u, 4, 8);
  const C = randSet(rng, 1, u, 4, 8);
  if (same(A, B) || same(A, C) || same(B, C)) return null;
  const names = rng.shuffle(['A', 'B', 'C'] as SetName[]);
  const maybeComp = (e: SetExpr) => (rng.bool(0.25) ? comp(e) : e);
  const ops = ['union', 'inter', 'diff', 'sym'] as const;
  const left = bin(rng.pick(ops), maybeComp(leaf(names[0])), maybeComp(leaf(names[1])));
  const right = rng.bool(0.6)
    ? maybeComp(leaf(names[2]))
    : bin(rng.pick(ops), leaf(names[2]), leaf(rng.pick(names.slice(0, 2))));
  const expr = rng.bool() ? bin(rng.pick(ops), left, right) : bin(rng.pick(ops), right, left);
  return { kind, u, A, B, C, expr };
}

const INSTRUCTION: Record<SetData['kind'], string> = {
  unionIntersection: 'q.setop.unionIntersection',
  differenceSymmetric: 'q.setop.differenceSymmetric',
  complement: 'q.setop.complement',
  setBuilder: 'q.setop.setBuilder',
  threeSets: 'q.setop.threeSets',
};

function setDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  // a bounded search for a draw whose answer is a non-empty set of at most 12 elements (and not all of U)
  for (let attempt = 0; attempt < 30; attempt++) {
    const d = setData(rng, L);
    if (!d) continue;
    const { v, steps } = setSolve(d);
    if (v.length < 1 || v.length > 12 || (d.u !== undefined && v.length === d.u)) continue;
    const latex = setQuestion(d);
    return {
      subcategory: d.kind,
      difficulty: L,
      question: { latex, plainText: latex, instructionKey: INSTRUCTION[d.kind] },
      data: d,
      answer: {
        latex: setTex(v),
        plainText: `{${v.join(', ')}}`,
        value: { form: { t: 'set', items: v.map((x) => numForm(QN.rat(x))) } satisfies Form },
      },
      solutionSteps: steps,
      canonical: JSON.stringify(d),
    };
  }
  return null;
}

const intOf = (f: Form): number => {
  if (f.t !== 'num') return NaN;
  const q = QN.fromJSON(f);
  return q.isRational() && q.a.isInt() ? q.a.toInt() : NaN;
};

export const setEngine: CategoryEngine = {
  id: 'C34',
  version: '1.0.0',
  subcategories: Object.values(SUB),
  generate: (rng, opts) => setDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as SetData;
    const form = (ex.answer.value as { form: Form }).form;
    const items = form.t === 'set' ? form.items.map(intOf) : [];
    return runChecks('membership-and-de-morgan@1', [
      ['setForm', () => form.t === 'set'],
      [
        'increasingDistinct',
        () =>
          items.length >= 1 &&
          items.length <= 12 &&
          items.every((x, i) => Number.isInteger(x) && (i === 0 || x > items[i - 1])),
      ],
      ['elementwiseMembership', () => same(items, setIndependent(d))],
      [
        'deMorganRewrite',
        () => {
          if (d.kind === 'setBuilder') return true;
          const S = setsOf(d);
          // without a given U, any superset of A ∪ B serves as the universe of the rewrite
          return same(items, evalSet(deMorgan(d.expr!, false), S, d.u ?? Math.max(...S.A, ...S.B, ...S.C)));
        },
      ],
    ]);
  },
};
