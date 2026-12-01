// C04 first-degree equations, C05 linear equations with fractions, C06 nested-parentheses equations.
// AST is compatible with the legacy (V04–V07) exercise format so legacy records can be imported:
//   term  {t:'term', c:'<rational>', x:boolean}
//   group {t:'group', k:'<rational>', in:Sum}          k·( … )
//   frac  {t:'frac',  k:'<rational>', den:int, in:Sum} k·( … )/den
//   sum   {t:'sum', items:Node[]}
//   eq    {t:'eq', L:Sum, R:Sum}
import { Rat, lcmBig } from '../../core/rational.ts';
import type { Rng } from '../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from './common.ts';

export type Term = { t: 'term'; c: string; x: boolean };
export type Group = { t: 'group'; k: string; in: Sum };
export type Frac = { t: 'frac'; k: string; den: number; in: Sum };
export type Node = Term | Group | Frac;
export type Sum = { t: 'sum'; items: Node[] };
export type Eq = { t: 'eq'; L: Sum; R: Sum };

const R = (s: string | number) => (typeof s === 'number' ? Rat.of(s) : Rat.parse(s));
const term = (c: number | Rat, x: boolean): Term => ({
  t: 'term',
  c: (typeof c === 'number' ? Rat.of(c) : c).toString(),
  x,
});
const sum = (...items: Node[]): Sum => ({ t: 'sum', items });

// ---------------------------------------------------------------- evaluation
/** Linear form [a, b] meaning a·x + b. */
export function linForm(n: Node | Sum): [Rat, Rat] {
  switch (n.t) {
    case 'term':
      return n.x ? [R(n.c), Rat.ZERO] : [Rat.ZERO, R(n.c)];
    case 'sum':
      return n.items.reduce<[Rat, Rat]>(
        (acc, it) => {
          const [a, b] = linForm(it);
          return [acc[0].add(a), acc[1].add(b)];
        },
        [Rat.ZERO, Rat.ZERO],
      );
    case 'group': {
      const [a, b] = linForm(n.in);
      return [a.mul(R(n.k)), b.mul(R(n.k))];
    }
    case 'frac': {
      const [a, b] = linForm(n.in);
      const f = R(n.k).div(n.den);
      return [a.mul(f), b.mul(f)];
    }
  }
}
/** Direct evaluation at a point (independent code path from linForm). */
export function evalAt(n: Node | Sum, x: Rat): Rat {
  switch (n.t) {
    case 'term':
      return n.x ? R(n.c).mul(x) : R(n.c);
    case 'sum': {
      let s = Rat.ZERO;
      for (const it of n.items) s = s.add(evalAt(it, x));
      return s;
    }
    case 'group':
      return R(n.k).mul(evalAt(n.in, x));
    case 'frac':
      return R(n.k).mul(evalAt(n.in, x)).div(n.den);
  }
}

export function depth(n: Node | Sum): number {
  switch (n.t) {
    case 'term':
      return 0;
    case 'sum':
      return Math.max(0, ...n.items.map(depth));
    case 'group':
      return 1 + depth(n.in);
    case 'frac':
      return depth(n.in) + (n.in.items.length > 1 ? 0 : 0);
  }
}
const hasFrac = (n: Node | Sum): boolean =>
  n.t === 'frac' ? true : n.t === 'sum' ? n.items.some(hasFrac) : n.t === 'group' ? hasFrac(n.in) : false;
const hasGroup = (n: Node | Sum): boolean =>
  n.t === 'group' ? true : n.t === 'sum' ? n.items.some(hasGroup) : n.t === 'frac' ? hasGroup(n.in) : false;

// ---------------------------------------------------------------- rendering
const BR: [string, string][] = [
  ['\\left(', '\\right)'],
  ['\\left[', '\\right]'],
  ['\\left\\{', '\\right\\}'],
];
const PBR: [string, string][] = [
  ['(', ')'],
  ['[', ']'],
  ['{', '}'],
];

function coefStr(c: Rat, x: boolean, tex: boolean, first: boolean): string {
  const a = first ? c : c.abs();
  if (x) {
    if (a.eq(1)) return 'x';
    if (a.eq(-1)) return '-x';
    return (tex ? a.tex() : a.toString()) + 'x';
  }
  return tex ? a.tex() : a.toString();
}

function nodeSign(n: Node): number {
  return n.t === 'term' ? R(n.c).sign() : R(n.k).sign();
}

function renderNode(n: Node, tex: boolean, first: boolean): string {
  if (n.t === 'term') return coefStr(R(n.c), n.x, tex, first);
  const k = first ? R(n.k) : R(n.k).abs();
  const kStr = k.eq(1) ? '' : k.eq(-1) ? '-' : tex ? k.tex() : k.toString();
  if (n.t === 'group') {
    const d = Math.min(depth(n) - 1, 2);
    const [o, c] = (tex ? BR : PBR)[d];
    return `${kStr}${o} ${renderSum(n.in, tex)} ${c}`;
  }
  // fraction
  if (tex) return `${kStr}\\dfrac{${renderSum(n.in, true)}}{${n.den}}`;
  return `${kStr}(${renderSum(n.in, false)})/${n.den}`;
}

export function renderSum(s: Sum, tex: boolean): string {
  if (s.items.length === 0) return '0';
  return s.items
    .map((it, i) => {
      const body = renderNode(it, tex, i === 0);
      if (i === 0) return body;
      return `${nodeSign(it) < 0 ? '-' : '+'} ${body}`;
    })
    .join(' ');
}
export const renderEq = (e: Eq, tex: boolean) => `${renderSum(e.L, tex)} = ${renderSum(e.R, tex)}`;

// ---------------------------------------------------------------- transformations (each returns an equivalent sum)
/** Multiply every top-level item by integer M (used for LCM elimination of fractions). */
function multiplyBy(s: Sum, M: Rat): Sum {
  return sum(
    ...s.items.map((it): Node => {
      if (it.t === 'term') return term(R(it.c).mul(M), it.x);
      if (it.t === 'group') return { t: 'group', k: R(it.k).mul(M).toString(), in: it.in };
      const f = R(it.k).mul(M).div(it.den);
      return f.isInt()
        ? f.eq(1)
          ? ({ t: 'group', k: '1', in: it.in } as Group)
          : { t: 'group', k: f.toString(), in: it.in }
        : { ...it, k: R(it.k).mul(M).toString() };
    }),
  );
}
/** Distribute innermost groups (groups whose content has no groups) into terms. */
function expandInnermost(s: Sum): Sum {
  const out: Node[] = [];
  for (const it of s.items) {
    if (it.t === 'group') {
      if (!hasGroup(it.in)) {
        const k = R(it.k);
        for (const inner of it.in.items) {
          if (inner.t !== 'term') throw new Error('expandInnermost: unexpected node');
          out.push(term(R(inner.c).mul(k), inner.x));
        }
      } else out.push({ t: 'group', k: it.k, in: expandInnermost(it.in) });
    } else if (it.t === 'frac') {
      out.push({ ...it, in: expandInnermost(it.in) });
    } else out.push(it);
  }
  return sum(...out.filter((n) => !(n.t === 'term' && R(n.c).isZero())));
}
function collect(s: Sum): Sum {
  const [a, b] = linForm(s);
  const items: Node[] = [];
  if (!a.isZero()) items.push(term(a, true));
  if (!b.isZero() || items.length === 0) items.push(term(b, false));
  return sum(...items);
}
function denominators(s: Sum): bigint[] {
  const out: bigint[] = [];
  for (const it of s.items) {
    if (it.t === 'frac') out.push(BigInt(it.den) * R(it.k).d);
    else if (it.t === 'term') out.push(R(it.c).d);
    else out.push(R(it.k).d, ...denominators(it.in));
  }
  return out;
}

/** Equivalence of two linear equations L1=R1 and L2=R2: (a1,b1) ∝ (a2,b2) with nonzero factor. */
function equivalent(e1: Eq, e2: Eq): boolean {
  const [a1, b1] = diff(e1);
  const [a2, b2] = diff(e2);
  if (a1.isZero() || a2.isZero()) return false;
  return a1.mul(b2).eq(a2.mul(b1));
}
function diff(e: Eq): [Rat, Rat] {
  const [la, lb] = linForm(e.L);
  const [ra, rb] = linForm(e.R);
  return [la.sub(ra), lb.sub(rb)];
}

/** Worked solution with per-step equivalence assertion. Returns steps and the solution. */
export function solveSteps(e0: Eq): { steps: Step[]; x: Rat; equivalenceChecked: number } {
  const steps: Step[] = [];
  let e = e0;
  let checked = 0;
  const push = (k: string, next: Eq) => {
    if (!equivalent(e, next)) throw new Error(`step ${k} not equivalent`);
    checked++;
    e = next;
    steps.push({ k, tex: renderEq(e, true) });
  };
  if (
    hasFrac(e.L) ||
    hasFrac(e.R) ||
    denominators(e.L)
      .concat(denominators(e.R))
      .some((d) => d !== 1n)
  ) {
    const M = [...denominators(e.L), ...denominators(e.R)].reduce((a, b) => lcmBig(a, b), 1n);
    if (M !== 1n) {
      steps.push({ k: 'lin.lcm', p: { m: M.toString() } });
      push('lin.multiplyLcm', { t: 'eq', L: multiplyBy(e.L, Rat.of(M)), R: multiplyBy(e.R, Rat.of(M)) });
    }
  }
  let guard = 0;
  while ((hasGroup(e.L) || hasGroup(e.R)) && guard++ < 10) {
    push(hasGroup(expandInnermost(e.L)) || hasGroup(expandInnermost(e.R)) ? 'lin.expandInner' : 'lin.expand', {
      t: 'eq',
      L: expandInnermost(e.L),
      R: expandInnermost(e.R),
    });
  }
  const cl: Eq = { t: 'eq', L: collect(e.L), R: collect(e.R) };
  if (renderEq(cl, true) !== renderEq(e, true)) push('lin.collect', cl);
  const [a, b] = diff(e);
  if (a.isZero()) throw new Error('not uniquely solvable');
  const [la] = linForm(e.L);
  const [, rb] = linForm(e.R);
  const [ra] = linForm(e.R);
  const [, lb] = linForm(e.L);
  if (!(ra.isZero() && lb.isZero()))
    push('lin.moveTerms', { t: 'eq', L: sum(term(la.sub(ra), true)), R: sum(term(rb.sub(lb), false)) });
  const x = b.neg().div(a);
  if (!a.eq(1)) push('lin.divide', { t: 'eq', L: sum(term(1, true)), R: sum(term(x, false)) });
  steps.push({ k: 'result', tex: `x = ${x.tex()}` });
  const lv = evalAt(e0.L, x);
  const rv = evalAt(e0.R, x);
  steps.push({
    k: 'verify.substitute',
    tex: `\\text{LHS} = ${lv.tex()},\\quad \\text{RHS} = ${rv.tex()}\\ \\checkmark`,
  });
  return { steps, x, equivalenceChecked: checked };
}

// ---------------------------------------------------------------- generation
function inner(rng: Rng, d: number, coef: number, konst: number): Sum {
  const items: Node[] = [term(rng.nonzero(-coef, coef), true), term(rng.nonzero(-konst, konst), false)];
  if (d > 0) {
    const g: Group = { t: 'group', k: String(rng.nonzero(-4, 4)), in: inner(rng, d - 1, coef, konst) };
    items.splice(rng.int(0, 1), 1, g); // replace the x-term or the constant with a nested group
    if (rng.bool(0.4)) items.push(term(rng.nonzero(-konst, konst), rng.bool()));
  }
  return sum(...items);
}
const grp = (rng: Rng, d: number, coef: number, konst: number, kmax = 5): Group => ({
  t: 'group',
  k: String(rng.nonzero(-kmax, kmax)),
  in: inner(rng, d - 1, coef, konst),
});
const frac = (rng: Rng, den: number, coef: number, konst: number, withGroup = false): Frac => ({
  t: 'frac',
  k: String(rng.pick([1, 1, 1, -1, 2])),
  den,
  in: withGroup
    ? sum(grp(rng, 1, coef, konst, 3), term(rng.nonzero(-konst, konst), false))
    : inner(rng, 0, coef, konst),
});

type Kind = 'C04' | 'C05' | 'C06';

function template(kind: Kind, L: Difficulty, rng: Rng): { L: Sum; R: Sum; sub: string } {
  const c = (m: number) => rng.nonzero(-m, m);
  if (kind === 'C04') {
    switch (L) {
      case 1:
        return rng.bool()
          ? { L: sum(term(1, true), term(c(20), false)), R: sum(term(0, false)), sub: 'one_step_add' }
          : { L: sum(term(c(9), true)), R: sum(term(0, false)), sub: 'one_step_multiply' };
      case 2:
        return {
          L: sum(term(rng.int(2, 9) * rng.pick([1, -1]), true), term(c(20), false)),
          R: sum(term(0, false)),
          sub: 'two_step',
        };
      case 3:
        return {
          L: sum(term(c(9), true), term(c(20), false)),
          R: sum(term(c(9), true), term(0, false)),
          sub: 'variables_both_sides',
        };
      case 4:
        return {
          L: sum(grp(rng, 1, 6, 9), term(c(12), false)),
          R: sum(term(c(9), true), term(0, false)),
          sub: 'parentheses_one_level',
        };
      default:
        return {
          L: sum(grp(rng, 1, 6, 9), term(c(9), true), term(c(15), false), grp(rng, 1, 5, 9)),
          R: sum(term(c(9), true), grp(rng, 1, 5, 9), term(0, false)),
          sub: 'multi_step_long',
        };
    }
  }
  if (kind === 'C05') {
    const dens = [2, 3, 4, 5, 6, 8, 9, 10, 12];
    switch (L) {
      case 1:
        return { L: sum(frac(rng, rng.pick(dens), 9, 12)), R: sum(term(0, false)), sub: 'one_fraction' };
      case 2:
        return {
          L: sum(frac(rng, rng.pick(dens), 9, 12)),
          R: sum(frac(rng, rng.pick(dens), 9, 12), term(0, false)),
          sub: 'fraction_each_side',
        };
      case 3:
        return {
          L: sum(frac(rng, rng.pick([2, 3, 4]), 7, 9), frac(rng, rng.pick([5, 6, 8]), 7, 9)),
          R: sum(term(0, false)),
          sub: 'different_denominators',
        };
      case 4:
        return {
          L: sum(frac(rng, rng.pick(dens), 7, 9), term(c(6), true), frac(rng, rng.pick(dens), 7, 9)),
          R: sum(frac(rng, rng.pick(dens), 7, 9), term(0, false)),
          sub: 'three_fractions_and_terms',
        };
      default:
        return {
          L: sum(frac(rng, rng.pick(dens), 5, 7, true), term(c(5), true)),
          R: sum(frac(rng, rng.pick(dens), 5, 7, true), term(0, false)),
          sub: 'fractions_with_parentheses',
        };
    }
  }
  switch (L) {
    case 1:
      return { L: sum(grp(rng, 2, 4, 6, 4)), R: sum(term(0, false)), sub: 'two_levels_one_side' };
    case 2:
      return {
        L: sum(grp(rng, 2, 5, 8, 4), term(c(9), false)),
        R: sum(term(c(6), true), term(0, false)),
        sub: 'two_levels_signed',
      };
    case 3:
      return {
        L: sum(grp(rng, 2, 5, 8, 4), term(c(9), true)),
        R: sum(grp(rng, 2, 5, 8, 4), term(0, false)),
        sub: 'two_levels_both_sides',
      };
    case 4:
      return {
        L: sum(grp(rng, 3, 4, 6, 3), term(c(9), false)),
        R: sum(term(c(9), true), term(0, false)),
        sub: 'three_levels',
      };
    default:
      return {
        L: sum(grp(rng, 3, 4, 6, 3), term(c(6), true), grp(rng, 2, 4, 6, 3)),
        R: sum(grp(rng, 2, 4, 6, 3), term(c(9), false), term(0, false)),
        sub: 'three_levels_both_sides_long',
      };
  }
}

/** Fix the right-hand constant so that x* is the solution; returns null if impossible (non-integer constant). */
function anchor(Lh: Sum, Rh: Sum, xs: number): Eq | null {
  const x = Rat.of(xs);
  const lv = evalAt(Lh, x);
  const rItems = Rh.items.filter((n) => !(n.t === 'term' && !n.x && R(n.c).isZero()));
  const rv = evalAt(sum(...rItems), x);
  const delta = lv.sub(rv);
  if (!delta.isInt()) return null;
  const last = rItems[rItems.length - 1];
  let items: Node[];
  if (last && last.t === 'term' && !last.x) {
    const merged = R(last.c).add(delta);
    items = [...rItems.slice(0, -1), ...(merged.isZero() && rItems.length > 1 ? [] : [term(merged, false)])];
  } else items = [...rItems, ...(delta.isZero() && rItems.length ? [] : [term(delta, false)])];
  const R2 = sum(...items);
  return { t: 'eq', L: Lh, R: R2 };
}

function canonicalEq(e: Eq): string {
  const a = renderSum(e.L, false);
  const b = renderSum(e.R, false);
  return a < b ? `${a}=${b}` : `${b}=${a}`;
}

export function eqDraft(_kind: Kind, e: Eq, L: Difficulty, sub: string): Draft | null {
  const [a] = diff(e);
  if (a.isZero()) return null;
  let sol;
  try {
    sol = solveSteps(e);
  } catch {
    return null;
  }
  if (!sol.x.isInt()) return null;
  const x = sol.x.toInt();
  return {
    subcategory: sub,
    difficulty: L,
    question: { latex: renderEq(e, true), plainText: renderEq(e, false), instructionKey: 'q.lin.solve' },
    data: { eq: e },
    answer: { latex: `x = ${x}`, plainText: `x = ${x}`, value: { x } },
    solutionSteps: sol.steps,
    canonical: canonicalEq(e),
    handwritingCells: Math.round(renderEq(e, false).length / 6),
  };
}

function genLinear(kind: Kind, rng: Rng, o: GenOptions): Draft | null {
  const L = o.difficulty;
  const range = o.answerRange ?? (L <= 2 ? 10 : 15);
  const t = template(kind, L, rng);
  const xs = o.allowZero === false ? rng.nonzero(-range, range) : rng.int(-range, range);
  if (o.allowNegative === false && xs < 0) return null;
  const e = anchor(t.L, t.R, xs);
  if (!e) return null;
  if (renderSum(e.L, false).length > 140 || renderSum(e.R, false).length > 140) return null;
  return eqDraft(kind, e, L, t.sub);
}

function verifyLinear(ex: Exercise) {
  const e = (ex.data as { eq: Eq }).eq;
  const v = (ex.answer.value as { x: number }).x;
  return runChecks('lineq-eval@1', [
    ['integer_answer', () => Number.isSafeInteger(v)],
    ['substitution_direct_evaluation', () => evalAt(e.L, Rat.of(v)).eq(evalAt(e.R, Rat.of(v)))],
    [
      'unique_solution_nonzero_slope',
      () => {
        const d0 = evalAt(e.L, Rat.ZERO).sub(evalAt(e.R, Rat.ZERO));
        const d1 = evalAt(e.L, Rat.ONE).sub(evalAt(e.R, Rat.ONE));
        return !d1.sub(d0).isZero();
      },
    ],
    [
      'steps_rederived_and_equivalent',
      () => {
        const s = solveSteps(e);
        return (
          s.x.eq(v) &&
          s.steps.length === ex.solutionSteps.length &&
          s.steps.every((st, i) => st.tex === ex.solutionSteps[i].tex)
        );
      },
    ],
    [
      'category_structure',
      () =>
        ex.category === 'C05'
          ? hasFrac(e.L) || hasFrac(e.R)
          : ex.category === 'C06'
            ? Math.max(depth(e.L), depth(e.R)) >= 2
            : true,
    ],
  ]);
}

const mk = (id: Kind, subs: string[]): CategoryEngine => ({
  id,
  version: '2.0.0',
  subcategories: subs,
  generate: (rng, o) => genLinear(id, rng, o),
  verify: verifyLinear,
});

export const firstDegreeEngine = mk('C04', [
  'one_step_add',
  'one_step_multiply',
  'two_step',
  'variables_both_sides',
  'parentheses_one_level',
  'multi_step_long',
]);
export const fractionsEngine = mk('C05', [
  'one_fraction',
  'fraction_each_side',
  'different_denominators',
  'three_fractions_and_terms',
  'fractions_with_parentheses',
]);
export const nestedEngine = mk('C06', [
  'two_levels_one_side',
  'two_levels_signed',
  'two_levels_both_sides',
  'three_levels',
  'three_levels_both_sides_long',
]);

/** Classify a legacy equation into V2 categories by structure. */
export function classifyLegacy(e: Eq): Kind {
  if (hasFrac(e.L) || hasFrac(e.R)) return 'C05';
  if (Math.max(depth(e.L), depth(e.R)) >= 2) return 'C06';
  return 'C04';
}
