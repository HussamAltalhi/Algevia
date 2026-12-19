// Algevia 3.5 Release O (D-77): C32 propositional logic — truth values, truth tables, tautologies and logical
// equivalence of compound propositions in p, q, r, s with ¬, ∧, ∨, → and ↔.
// Purpose: read and evaluate compound propositions exactly and decide their logical status by a truth table.
// Prerequisites: the connectives and their truth tables. Levels: 1 the truth value under a given assignment (answer 1
// for true, 0 for false), 2 the number of true rows of a three-variable truth table, 3 tautology / contradiction /
// contingency (answer form "choice"), 4 the number of rows where two propositions differ (0 ⇔ logically equivalent;
// the second proposition is the first rewritten by a law of logic or by a typical slip), 5 the number of satisfying
// assignments of a four-variable proposition. Answer form: "num" (integers) and, at level 3, "choice".
// Formulas are a small AST in `data` (never parsed from text); TeX is rendered from it by a fixed rule: the operand of
// ¬ and of a binary connective is parenthesised exactly when it is itself binary.
// Independent check (TypeScript): truth vectors as bit masks (one bit per row, bitwise connectives) — not the
// recursive row-by-row evaluation the steps show. scripts/verify/m32/c32.py re-derives every step and checks the answer
// with SymPy's propositional logic (truth_table, satisfiable).
import { QN } from '../../../core/qfield.ts';
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../common.ts';
import type { ChoiceOption, Form } from '../../../learning/forms.ts';
import { numForm } from '../algebra.ts';

type BinOp = 'and' | 'or' | 'imp' | 'iff';
export interface PVar {
  v: string;
}
export interface PNot {
  op: 'not';
  a: Prop;
}
export interface PBin {
  op: BinOp;
  a: Prop;
  b: Prop;
}
export type Prop = PVar | PNot | PBin;

export interface PropData {
  kind: 'value' | 'trueRows' | 'classify' | 'equivalence' | 'satCount';
  /** the variables of the truth table, in column order */
  vars: string[];
  f: Prop;
  /** level 4: the second proposition ψ */
  g?: Prop;
  /** level 1: the truth values (1/0) of vars */
  values?: number[];
}

const SUB: Record<Difficulty, PropData['kind']> = {
  1: 'value',
  2: 'trueRows',
  3: 'classify',
  4: 'equivalence',
  5: 'satCount',
};
const OP_TEX: Record<BinOp, string> = { and: '\\land', or: '\\lor', imp: '\\to', iff: '\\leftrightarrow' };
const isVar = (f: Prop): f is PVar => 'v' in f;
const isBin = (f: Prop): f is PBin => !isVar(f) && f.op !== 'not';

export function propTex(f: Prop): string {
  const side = (c: Prop) => (isBin(c) ? `(${propTex(c)})` : propTex(c));
  if (isVar(f)) return f.v;
  if (f.op === 'not') return `\\lnot ${side(f.a)}`;
  return `${side(f.a)} ${OP_TEX[f.op]} ${side(f.b)}`;
}

type Env = Record<string, number>;
/** Recursive evaluation (the route of the steps): 1 true, 0 false. */
export function propVal(f: Prop, env: Env): number {
  if (isVar(f)) return env[f.v];
  if (f.op === 'not') return 1 - propVal(f.a, env);
  const a = propVal(f.a, env);
  const b = propVal(f.b, env);
  if (f.op === 'and') return a & b;
  if (f.op === 'or') return a | b;
  if (f.op === 'imp') return a === 1 && b === 0 ? 0 : 1;
  return a === b ? 1 : 0;
}
/** One node from its operands' values, e.g. "1 \to 0". */
function nodeValTex(f: PNot | PBin, env: Env): string {
  if (f.op === 'not') return `\\lnot ${propVal(f.a, env)}`;
  return `${propVal(f.a, env)} ${OP_TEX[f.op]} ${propVal(f.b, env)}`;
}
/** Compound subformulas, operands first, each once (by TeX); the root is not included. */
function subformulas(f: Prop, negVars: boolean): (PNot | PBin)[] {
  const out: (PNot | PBin)[] = [];
  const seen = new Set<string>();
  const walk = (g: Prop, root: boolean) => {
    if (isVar(g)) return;
    walk(g.a, false);
    if (isBin(g)) walk(g.b, false);
    const t = propTex(g);
    if (root || seen.has(t) || (!negVars && g.op === 'not' && isVar(g.a))) return;
    seen.add(t);
    out.push(g);
  };
  walk(f, true);
  return out;
}
function varsOf(f: Prop, acc = new Set<string>()): Set<string> {
  if (isVar(f)) acc.add(f.v);
  else {
    varsOf(f.a, acc);
    if (isBin(f)) varsOf(f.b, acc);
  }
  return acc;
}
/** Rows of the truth table, starting with all variables true (the usual order of logic textbooks). */
export function rowsOf(vars: string[]): Env[] {
  const n = vars.length;
  return Array.from({ length: 2 ** n }, (_, i) => {
    const x = 2 ** n - 1 - i;
    return Object.fromEntries(vars.map((v, j) => [v, (x >> (n - 1 - j)) & 1]));
  });
}
/** A truth table: column groups separated by vertical rules. */
function tableTex(vars: string[], groups: { head: string; f: Prop }[][]): string {
  const all = groups.flat();
  const spec = [vars.length, ...groups.map((g) => g.length)].map((k) => 'c'.repeat(k)).join('|');
  const head = [...vars, ...all.map((c) => c.head)].join(' & ');
  const rows = rowsOf(vars).map((env) =>
    [...vars.map((v) => env[v]), ...all.map((c) => propVal(c.f, env))].join(' & '),
  );
  return `\\begin{array}{${spec}} ${head} \\\\ \\hline ${rows.join(' \\\\ ')} \\end{array}`;
}
function fullTable(vars: string[], f: Prop): string {
  const subs = subformulas(f, false).map((g) => ({ head: propTex(g), f: g as Prop }));
  return tableTex(vars, [...(subs.length ? [subs] : []), [{ head: '\\varphi', f }]]);
}
const countTrue = (vars: string[], f: Prop) => rowsOf(vars).filter((env) => propVal(f, env) === 1).length;

export const CLASS_OPTIONS: ChoiceOption[] = [
  { tex: '\\varphi \\equiv \\top', text: 'φ ≡ ⊤' },
  { tex: '\\varphi \\equiv \\bot', text: 'φ ≡ ⊥' },
  { tex: '\\varphi \\not\\equiv \\top,\\; \\varphi \\not\\equiv \\bot', text: 'φ ≢ ⊤, φ ≢ ⊥' },
];
const LETTERS = 'ABC';
const optionLine = (i: number) => `\\mathrm{(${LETTERS[i]})}\\; ${CLASS_OPTIONS[i].tex}`;

export function propQuestion(d: PropData): string {
  const phi = `\\varphi = ${propTex(d.f)}`;
  if (d.kind === 'value') return `${phi};\\quad ${d.vars.map((v, i) => `${v} = ${d.values![i]}`).join(',\\; ')}`;
  if (d.kind === 'classify')
    return `\\begin{array}{l} ${phi} \\\\[6pt] ${[0, 1, 2].map(optionLine).join(' \\\\ ')} \\end{array}`;
  if (d.kind === 'equivalence') return `${phi};\\quad \\psi = ${propTex(d.g!)}`;
  return phi;
}

/** Answer and steps by the recursive evaluation. */
function propSolve(d: PropData): { v: number; steps: Step[] } {
  const n = d.vars.length;
  if (d.kind === 'value') {
    const env = Object.fromEntries(d.vars.map((x, i) => [x, d.values![i]]));
    const steps: Step[] = subformulas(d.f, true).map((g) => ({
      k: 'prop.eval',
      tex: `${propTex(g)} = ${nodeValTex(g, env)} = ${propVal(g, env)}`,
    }));
    const v = propVal(d.f, env);
    steps.push({ k: 'result', tex: `\\varphi = ${nodeValTex(d.f as PNot | PBin, env)} = ${v}` });
    return { v, steps };
  }
  if (d.kind === 'equivalence') {
    const g = d.g!;
    const table = tableTex(d.vars, [
      [
        { head: '\\varphi', f: d.f },
        { head: '\\psi', f: g },
      ],
    ]);
    const diff = rowsOf(d.vars).filter((env) => propVal(d.f, env) !== propVal(g, env));
    const second: Step = diff.length
      ? {
          k: 'prop.differRows',
          p: { n: diff.length },
          tex: `(${d.vars.join(', ')}) \\in \\{${diff.map((env) => `(${d.vars.map((x) => env[x]).join(', ')})`).join(', ')}\\}`,
        }
      : { k: 'prop.equivalent', tex: '\\varphi \\equiv \\psi' };
    return {
      v: diff.length,
      steps: [
        { k: 'prop.table', tex: table },
        second,
        { k: 'result', tex: `\\#\\{\\varphi \\neq \\psi\\} = ${diff.length}` },
      ],
    };
  }
  const t = countTrue(d.vars, d.f);
  const table: Step = { k: 'prop.table', tex: fullTable(d.vars, d.f) };
  if (d.kind === 'classify') {
    const k = t === 2 ** n ? 0 : t === 0 ? 1 : 2;
    const cls: Step =
      k === 0
        ? { k: 'prop.tautology', tex: `\\#\\{\\varphi = 1\\} = ${t} = 2^{${n}}` }
        : k === 1
          ? { k: 'prop.contradiction', tex: `\\#\\{\\varphi = 1\\} = 0` }
          : { k: 'prop.contingency', p: { t, n: 2 ** n }, tex: `0 < \\#\\{\\varphi = 1\\} = ${t} < 2^{${n}}` };
    return { v: k, steps: [table, cls, { k: 'result', tex: optionLine(k) }] };
  }
  return { v: t, steps: [table, { k: 'result', tex: `\\#\\{\\varphi = 1\\} = ${t}` }] };
}

/** The same answer by truth vectors: bit i of a mask is the value in row i (row 0: all variables true). */
export function propIndependent(d: PropData): number {
  const n = d.vars.length;
  const rows = 2 ** n;
  const full = 2 ** rows - 1; // at most 16 rows: plain numbers are exact
  const varMask = (j: number) => {
    let m = 0;
    for (let i = 0; i < rows; i++) if (((rows - 1 - i) >> (n - 1 - j)) & 1) m |= 1 << i;
    return m;
  };
  const masks = Object.fromEntries(d.vars.map((x, j) => [x, varMask(j)]));
  const vec = (f: Prop): number => {
    if (isVar(f)) return masks[f.v];
    if (f.op === 'not') return full & ~vec(f.a);
    const a = vec(f.a);
    const b = vec(f.b);
    if (f.op === 'and') return a & b;
    if (f.op === 'or') return a | b;
    if (f.op === 'imp') return full & (~a | b);
    return full & ~(a ^ b);
  };
  const pop = (m: number) => {
    let c = 0;
    for (let i = 0; i < rows; i++) c += (m >> i) & 1;
    return c;
  };
  const F = vec(d.f);
  if (d.kind === 'value') {
    const x = d.values!.reduce((acc, b) => acc * 2 + b, 0);
    return (F >> (rows - 1 - x)) & 1;
  }
  if (d.kind === 'equivalence') return pop(F ^ vec(d.g!));
  if (d.kind === 'classify') return F === full ? 0 : F === 0 ? 1 : 2;
  return pop(F);
}

// ------------------------------------------------------------------ generation
function randProp(rng: Rng, vars: string[], nBin: number, ops: readonly BinOp[], pNot: number): Prop {
  if (nBin === 0) {
    const x: Prop = { v: rng.pick(vars) };
    return rng.bool(pNot) ? { op: 'not', a: x } : x;
  }
  const k = rng.int(0, nBin - 1);
  const f: Prop = {
    op: rng.pick(ops),
    a: randProp(rng, vars, k, ops, pNot),
    b: randProp(rng, vars, nBin - 1 - k, ops, pNot),
  };
  return rng.bool(pNot / 2) ? { op: 'not', a: f } : f;
}
/** No connective with two identical operands (p ∧ p teaches nothing). */
function tidy(f: Prop): boolean {
  if (isVar(f)) return true;
  if (f.op === 'not') return tidy(f.a);
  return propTex(f.a) !== propTex(f.b) && tidy(f.a) && tidy(f.b);
}
const neg = (x: Prop): Prop => (!isVar(x) && x.op === 'not' ? x.a : { op: 'not', a: x });
const bin = (op: BinOp, a: Prop, b: Prop): Prop => ({ op, a, b });

/** Rewrites of one node: laws of logic (equivalent) and typical slips (usually not equivalent). */
function rewritesAt(f: Prop, sound: boolean): Prop[] {
  if (isVar(f)) return [];
  if (f.op === 'not') {
    const x = f.a;
    if (isVar(x) || x.op === 'not') return [];
    const { a, b } = x;
    if (x.op === 'and') return sound ? [bin('or', neg(a), neg(b))] : [bin('and', neg(a), neg(b))];
    if (x.op === 'or') return sound ? [bin('and', neg(a), neg(b))] : [bin('or', neg(a), neg(b))];
    if (x.op === 'imp') return sound ? [bin('and', a, neg(b))] : [bin('imp', neg(a), neg(b)), bin('and', neg(a), b)];
    return sound
      ? [bin('iff', a, neg(b)), bin('or', bin('and', a, neg(b)), bin('and', neg(a), b))]
      : [bin('iff', neg(a), neg(b))];
  }
  const { a, b } = f;
  if (f.op === 'imp')
    return sound
      ? [bin('or', neg(a), b), bin('imp', neg(b), neg(a))]
      : [bin('imp', b, a), bin('imp', neg(a), neg(b)), bin('or', a, neg(b))];
  if (f.op === 'iff')
    return sound
      ? [bin('and', bin('imp', a, b), bin('imp', b, a)), bin('iff', neg(a), neg(b))]
      : [bin('imp', a, b), bin('iff', a, neg(b))];
  const out: Prop[] = [];
  const other: BinOp = f.op === 'and' ? 'or' : 'and';
  if (isBin(b) && b.op === other)
    out.push(...(sound ? [bin(other, bin(f.op, a, b.a), bin(f.op, a, b.b))] : [bin(other, bin(f.op, a, b.a), b.b)]));
  if (f.op === 'or') out.push(...(sound ? [bin('imp', neg(a), b)] : [bin('imp', a, b)]));
  else out.push(...(sound ? [neg(bin('imp', a, neg(b)))] : [neg(bin('and', neg(a), neg(b)))]));
  return out;
}
/** Every node path with its rewrites; replace one node. */
function rewrite(rng: Rng, f: Prop, sound: boolean): Prop | null {
  const spots: { path: ('a' | 'b')[]; alts: Prop[] }[] = [];
  const walk = (g: Prop, path: ('a' | 'b')[]) => {
    const alts = rewritesAt(g, sound);
    if (alts.length) spots.push({ path, alts });
    if (isVar(g)) return;
    walk(g.a, [...path, 'a']);
    if (isBin(g)) walk(g.b, [...path, 'b']);
  };
  walk(f, []);
  if (!spots.length) return null;
  const { path, alts } = rng.pick(spots);
  const repl = rng.pick(alts);
  const put = (g: Prop, i: number): Prop => {
    if (i === path.length) return repl;
    const key = path[i];
    if (isVar(g)) return g;
    if (g.op === 'not') return neg(put(g.a, i + 1)); // ¬¬x is written x
    return key === 'a' ? { op: g.op, a: put(g.a, i + 1), b: g.b } : { op: g.op, a: g.a, b: put(g.b, i + 1) };
  };
  return put(f, 0);
}
const size = (f: Prop): number => (isVar(f) ? 0 : 1 + size(f.a) + (isBin(f) ? size(f.b) : 0));

const ALL_OPS: readonly BinOp[] = ['and', 'or', 'imp', 'iff'];
const V3 = ['p', 'q', 'r'];
const V4 = ['p', 'q', 'r', 's'];

function propData(rng: Rng, L: Difficulty): PropData | null {
  const kind = SUB[L];
  // a bounded search for a tidy formula that uses every variable
  const draw = (vars: string[], nBin: number, pNot: number): Prop | null => {
    for (let i = 0; i < 40; i++) {
      const f = randProp(rng, vars, nBin, ALL_OPS, pNot);
      if (tidy(f) && varsOf(f).size === vars.length) return f;
    }
    return null;
  };
  if (L === 1) {
    const vars = rng.bool(0.3) ? V3.slice(0, 2) : V3;
    const f = draw(vars, rng.int(2, 3), 0.3);
    return f && { kind, vars, f, values: vars.map(() => rng.int(0, 1)) };
  }
  if (L === 2) {
    const f = draw(V3, rng.int(2, 3), 0.3);
    if (!f) return null;
    const t = countTrue(V3, f);
    return t === 0 || t === 8 ? null : { kind, vars: V3, f };
  }
  if (L === 3) {
    // the class first (each about a third of the items), then a bounded search for a formula of that class
    const target = rng.int(0, 2);
    for (let i = 0; i < 400; i++) {
      const vars = rng.bool(0.25) ? V3.slice(0, 2) : V3;
      const f = draw(vars, rng.int(2, 4), 0.35);
      if (!f) continue;
      const t = countTrue(vars, f);
      const k = t === 2 ** vars.length ? 0 : t === 0 ? 1 : 2;
      if (k === target) return { kind, vars, f };
    }
    return null;
  }
  if (L === 4) {
    for (let i = 0; i < 20; i++) {
      const f = draw(V3, rng.int(2, 3), 0.3);
      if (!f) continue;
      let g = rewrite(rng, f, rng.bool(0.5));
      if (g && rng.bool(0.4)) g = rewrite(rng, g, true);
      if (!g || propTex(g) === propTex(f) || size(g) > 7) continue;
      return { kind, vars: V3, f, g };
    }
    return null;
  }
  const f = draw(V4, rng.int(4, 5), 0.3);
  if (!f) return null;
  const t = countTrue(V4, f);
  return t === 0 || t === 16 ? null : { kind, vars: V4, f };
}

const INSTRUCTION: Record<PropData['kind'], string> = {
  value: 'q.prop.value',
  trueRows: 'q.prop.trueRows',
  classify: 'q.prop.classify',
  equivalence: 'q.prop.equivalence',
  satCount: 'q.prop.satCount',
};

function propDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const d = propData(rng, L);
  if (!d) return null;
  const { v, steps } = propSolve(d);
  const latex = propQuestion(d);
  const answer: Draft['answer'] =
    d.kind === 'classify'
      ? {
          latex: optionLine(v),
          plainText: `(${LETTERS[v]}) ${CLASS_OPTIONS[v].text}`,
          value: { form: { t: 'choice', options: CLASS_OPTIONS, k: v } satisfies Form },
        }
      : { latex: `${v}`, plainText: `${v}`, value: { form: numForm(QN.rat(v)) } };
  return {
    subcategory: d.kind,
    difficulty: L,
    question: { latex, plainText: latex, instructionKey: INSTRUCTION[d.kind] },
    data: d,
    answer,
    solutionSteps: steps,
    canonical: JSON.stringify(d),
  };
}

export const propEngine: CategoryEngine = {
  id: 'C32',
  version: '1.0.0',
  subcategories: Object.values(SUB),
  generate: (rng, opts) => propDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as PropData;
    const form = (ex.answer.value as { form: Form }).form;
    const n = d.vars.length;
    const got = (): number => {
      if (form.t === 'choice') return form.k;
      if (form.t !== 'num') return NaN;
      const q = QN.fromJSON(form);
      return q.isRational() && q.a.isInt() ? Number(q.a.toInt()) : NaN;
    };
    return runChecks('truth-vector-bitmask@1', [
      [
        'answerForm',
        () => (d.kind === 'classify' ? form.t === 'choice' && form.options.length === 3 : form.t === 'num'),
      ],
      ['bitVectorValue', () => propIndependent(d) === got()],
      [
        'range',
        () => {
          const v = got();
          if (d.kind === 'value') return v === 0 || v === 1;
          if (d.kind === 'trueRows' || d.kind === 'satCount') return v > 0 && v < 2 ** n;
          return v >= 0 && v <= 2 ** n;
        },
      ],
      ['allVariablesUsed', () => varsOf(d.f).size === n],
    ]);
  },
};
