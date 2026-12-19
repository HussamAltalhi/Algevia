// Algevia 3.5 Release O (D-77): C33 Boolean algebra — canonical forms of Boolean functions given as a sum of products
// (SOP) or a product of sums (POS) in A, B, C, D: minterms, maxterms, counting by inclusion–exclusion and operations on
// functions through their minterm sets.
// Purpose: the algebra behind truth tables — a product term with k of n literals is 1 on exactly 2^(n−k) inputs, a
// sum term is 0 on exactly 2^(n−k) inputs, and F ⊕ G, F·G, F̄·G act on minterm sets as symmetric difference,
// intersection and difference. Prerequisites: the Boolean operations ·, +, complement, ⊕ and binary numerals.
// Levels: 1 minterms of a three-variable SOP, 2 maxterms of a three-variable POS, 3 the number of 1s of a
// four-variable SOP with three terms (inclusion–exclusion), 4 maxterms of a four-variable SOP, 5 minterms of F ⊕ G,
// F·G or F̄·G for two four-variable SOPs. Index convention: the inputs read as a binary number with A the most
// significant bit (ABC = 101 is index 5). Answer form: "set" of indices (increasing, 1–12 items) or, at level 3, "num".
// This is the algebra of canonical forms; CS02 (logic circuits) evaluates gate expressions row by row and is not
// repeated here. Terms are stored as cubes: one entry per variable, 1 the variable, 0 its complement, −1 absent.
// Independent check (TypeScript): truth vectors as bit masks (one bit per index, bitwise AND/OR of literal masks) —
// not the term-by-term expansion and set algebra the steps show. scripts/verify/m32/c33.py re-derives every step and
// checks the answer with SymPy's Boolean functions (truth_table).
import { QN } from '../../../core/qfield.ts';
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../common.ts';
import type { Form } from '../../../learning/forms.ts';
import { numForm } from '../algebra.ts';

export interface BoolData {
  kind: 'sopMinterms' | 'posMaxterms' | 'countOnes' | 'maxterms' | 'combine';
  /** number of variables: A, B, C (3) or A, B, C, D (4) */
  n: number;
  /** F: product terms (SOP) or, for posMaxterms, sum terms (POS); each a cube of n entries in {1, 0, −1} */
  terms: number[][];
  /** level 5: the product terms of G and the operation */
  g?: number[][];
  op?: 'xor' | 'and' | 'andNot';
}
const SUB: Record<Difficulty, BoolData['kind']> = {
  1: 'sopMinterms',
  2: 'posMaxterms',
  3: 'countOnes',
  4: 'maxterms',
  5: 'combine',
};
const VARS = ['A', 'B', 'C', 'D'];
const lit = (j: number, b: number) => (b === 1 ? VARS[j] : `\\overline{${VARS[j]}}`);
const present = (c: number[]) => c.flatMap((b, j) => (b < 0 ? [] : [j]));
export const prodTex = (c: number[]) =>
  present(c)
    .map((j) => lit(j, c[j]))
    .join('\\,');
const sumTermTex = (c: number[]) =>
  present(c)
    .map((j) => lit(j, c[j]))
    .join(' + ');
export const sopTex = (ts: number[][]) => ts.map(prodTex).join(' + ');
const posTex = (ts: number[][]) => ts.map((c) => `(${sumTermTex(c)})`).join('');
const bit = (x: number, j: number, n: number) => (x >> (n - 1 - j)) & 1;
/** Indices where every present entry of the cube equals the input bit (a product term is 1 there). */
const cubeIndices = (c: number[], n: number) =>
  Array.from({ length: 2 ** n }, (_, x) => x).filter((x) => present(c).every((j) => bit(x, j, n) === c[j]));
/** The zeros of a sum term: every literal 0, i.e. each bit is the complement of its entry. */
const sumZeros = (c: number[], n: number) =>
  cubeIndices(
    c.map((b) => (b < 0 ? b : 1 - b)),
    n,
  );
const union = (sets: number[][]) => [...new Set(sets.flat())].sort((a, b) => a - b);
const cond = (c: number[], zero: boolean) =>
  present(c)
    .map((j) => `${VARS[j]} = ${zero ? 1 - c[j] : c[j]}`)
    .join(',\\; ');
const idx = (letter: string, xs: number[]) => xs.map((x) => `${letter}_{${x}}`).join(', ');
const setTex = (xs: number[]) => (xs.length ? `\\{${xs.join(', ')}\\}` : '\\varnothing');
const sopMinterms = (ts: number[][], n: number) => union(ts.map((c) => cubeIndices(c, n)));
/** The product of two product terms: null when one has a variable and the other its complement (the product is 0). */
function meet(a: number[], b: number[]): number[] | null {
  const out: number[] = [];
  for (let j = 0; j < a.length; j++) {
    if (a[j] >= 0 && b[j] >= 0 && a[j] !== b[j]) return null;
    out.push(a[j] >= 0 ? a[j] : b[j]);
  }
  return out;
}
const OP_TEX: Record<NonNullable<BoolData['op']>, string> = {
  xor: 'F \\oplus G',
  and: 'F \\cdot G',
  andNot: '\\overline{F} \\cdot G',
};

export function boolQuestion(d: BoolData): string {
  if (d.kind === 'posMaxterms') return `F = ${posTex(d.terms)}`;
  if (d.kind === 'combine') return `F = ${sopTex(d.terms)};\\quad G = ${sopTex(d.g!)};\\quad H = ${OP_TEX[d.op!]}`;
  return `F = ${sopTex(d.terms)}`;
}

/** The answer (indices or a count) and the steps: term-by-term expansion and set algebra. */
function boolSolve(d: BoolData): { v: number[]; count?: number; steps: Step[] } {
  const n = d.n;
  const termSteps = (ts: number[][]): Step[] =>
    ts.map((c, i) => ({
      k: 'bool.term',
      p: { i: i + 1 },
      // a one-literal term needs no condition: "C = 1 ⇒ m₁, m₃, …"
      tex: `${prodTex(c)} = 1 ${present(c).length > 1 ? `\\iff ${cond(c, false)} ` : ''}\\;\\Rightarrow\\; ${idx('m', cubeIndices(c, n))}`,
    }));
  if (d.kind === 'posMaxterms') {
    const steps: Step[] = d.terms.map((c, i) => ({
      k: 'bool.sumTerm',
      p: { i: i + 1 },
      tex: `${sumTermTex(c)} = 0 \\iff ${cond(c, true)} \\;\\Rightarrow\\; ${idx('M', sumZeros(c, n))}`,
    }));
    const zs = union(d.terms.map((c) => sumZeros(c, n)));
    steps.push({ k: 'bool.maxterms', tex: `F = \\prod M(${zs.join(', ')})` });
    steps.push({ k: 'result', tex: setTex(zs) });
    return { v: zs, steps };
  }
  if (d.kind === 'countOnes') {
    const size = (c: number[]) => present(c).length;
    const pow = (c: number[]) => `2^{${n}-${size(c)}} = ${2 ** (n - size(c))}`;
    const steps: Step[] = [
      {
        k: 'bool.termSize',
        tex: d.terms.map((c, i) => `|T_{${i + 1}}| = ${pow(c)}`).join(',\\; '),
      },
    ];
    const singles = d.terms.map((c) => 2 ** (n - size(c)));
    const pairs: number[] = [];
    for (const [i, j] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ]) {
      const m = meet(d.terms[i], d.terms[j]);
      const name = `T_{${i + 1}}T_{${j + 1}}`;
      pairs.push(m ? 2 ** (n - size(m)) : 0);
      steps.push(
        m
          ? { k: 'bool.pair', p: { i: i + 1, j: j + 1 }, tex: `${name} = ${prodTex(m)},\\; |${name}| = ${pow(m)}` }
          : { k: 'bool.pairZero', p: { i: i + 1, j: j + 1 }, tex: `${name} = 0` },
      );
    }
    const m12 = meet(d.terms[0], d.terms[1]);
    const m123 = m12 && meet(m12, d.terms[2]);
    const triple = m123 ? 2 ** (n - size(m123)) : 0;
    const name = 'T_{1}T_{2}T_{3}';
    steps.push(
      m123
        ? { k: 'bool.triple', tex: `${name} = ${prodTex(m123)},\\; |${name}| = ${pow(m123)}` }
        : { k: 'bool.tripleZero', tex: `${name} = 0` },
    );
    const total = singles.reduce((a, b) => a + b, 0) - pairs.reduce((a, b) => a + b, 0) + triple;
    steps.push({
      k: 'bool.inclusionExclusion',
      tex: `${singles.join(' + ')} - ${pairs.join(' - ')} + ${triple} = ${total}`,
    });
    steps.push({ k: 'result', tex: `\\#\\{F = 1\\} = ${total}` });
    return { v: [], count: total, steps };
  }
  if (d.kind === 'combine') {
    const f = sopMinterms(d.terms, n);
    const g = sopMinterms(d.g!, n);
    const inF = new Set(f);
    const inG = new Set(g);
    const all = Array.from({ length: 2 ** n }, (_, x) => x);
    const h =
      d.op === 'xor'
        ? all.filter((x) => inF.has(x) !== inG.has(x))
        : d.op === 'and'
          ? f.filter((x) => inG.has(x))
          : g.filter((x) => !inF.has(x));
    return {
      v: h,
      steps: [
        { k: 'bool.mintermsF', tex: `F = ${sopTex(d.terms)} = \\sum m(${f.join(', ')})` },
        { k: 'bool.mintermsG', tex: `G = ${sopTex(d.g!)} = \\sum m(${g.join(', ')})` },
        { k: `bool.${d.op!}`, tex: `H = ${OP_TEX[d.op!]} = \\sum m(${h.join(', ')})` },
        { k: 'result', tex: setTex(h) },
      ],
    };
  }
  const ms = sopMinterms(d.terms, n);
  const steps = [...termSteps(d.terms), { k: 'bool.minterms', tex: `F = \\sum m(${ms.join(', ')})` }];
  if (d.kind === 'sopMinterms') return { v: ms, steps: [...steps, { k: 'result', tex: setTex(ms) }] };
  const zs = Array.from({ length: 2 ** n }, (_, x) => x).filter((x) => !ms.includes(x));
  steps.push({ k: 'bool.complement', tex: `F = \\prod M(${zs.join(', ')})` });
  steps.push({ k: 'result', tex: setTex(zs) });
  return { v: zs, steps };
}

/** Truth vectors: bit x of a mask is the function's value at index x. */
export function boolIndependent(d: BoolData): { ones: number[]; zeros: number[] } {
  const n = d.n;
  const N = 2 ** n;
  const full = 2 ** N - 1; // at most 16 bits
  const varMask = (j: number) => {
    let m = 0;
    for (let x = 0; x < N; x++) if ((x >> (n - 1 - j)) & 1) m |= 1 << x;
    return m;
  };
  const litMask = (j: number, b: number) => (b === 1 ? varMask(j) : full & ~varMask(j));
  const prod = (c: number[]) => c.reduce((m, b, j) => (b < 0 ? m : m & litMask(j, b)), full);
  const sum = (c: number[]) => c.reduce((m, b, j) => (b < 0 ? m : m | litMask(j, b)), 0);
  const sop = (ts: number[][]) => ts.reduce((m, c) => m | prod(c), 0);
  let F: number;
  if (d.kind === 'posMaxterms') F = d.terms.reduce((m, c) => m & sum(c), full);
  else if (d.kind === 'combine') {
    const f = sop(d.terms);
    const g = sop(d.g!);
    F = d.op === 'xor' ? f ^ g : d.op === 'and' ? f & g : full & ~f & g;
  } else F = sop(d.terms);
  const at = (want: number) => Array.from({ length: N }, (_, x) => x).filter((x) => ((F >> x) & 1) === want);
  return { ones: at(1), zeros: at(0) };
}

// ------------------------------------------------------------------ generation
function randCube(rng: Rng, n: number, kLo: number, kHi: number): number[] {
  const k = rng.int(kLo, kHi);
  const pos = rng.shuffle(Array.from({ length: n }, (_, j) => j)).slice(0, k);
  return Array.from({ length: n }, (_, j) => (pos.includes(j) ? rng.int(0, 1) : -1));
}
function randTerms(rng: Rng, n: number, count: number, kLo: number, kHi: number): number[][] | null {
  const ts = Array.from({ length: count }, () => randCube(rng, n, kLo, kHi));
  return new Set(ts.map((c) => c.join())).size === count ? ts : null;
}

function boolData(rng: Rng, L: Difficulty): BoolData | null {
  const kind = SUB[L];
  for (let attempt = 0; attempt < 30; attempt++) {
    if (L === 1) {
      const terms = randTerms(rng, 3, rng.int(2, 3), 1, 3);
      if (terms && sopMinterms(terms, 3).length < 8) return { kind, n: 3, terms };
    } else if (L === 2) {
      const terms = randTerms(rng, 3, rng.int(2, 3), 2, 3);
      if (terms) return { kind, n: 3, terms };
    } else if (L === 3) {
      const terms = randTerms(rng, 4, 3, 1, 3);
      // inclusion–exclusion should have something to subtract: at least one pair of terms overlaps
      const overlap =
        terms && [meet(terms[0], terms[1]), meet(terms[0], terms[2]), meet(terms[1], terms[2])].some(Boolean);
      if (terms && overlap && sopMinterms(terms, 4).length < 16) return { kind, n: 4, terms };
    } else if (L === 4) {
      const terms = randTerms(rng, 4, rng.int(2, 3), 1, 3);
      const ones = terms ? sopMinterms(terms, 4).length : 16;
      if (terms && ones >= 4 && ones < 16) return { kind, n: 4, terms };
    } else {
      const terms = randTerms(rng, 4, 2, 2, 3);
      const g = randTerms(rng, 4, 2, 2, 3);
      if (!terms || !g || sopTex(terms) === sopTex(g)) continue;
      const d: BoolData = { kind, n: 4, terms, g, op: rng.pick(['xor', 'and', 'andNot'] as const) };
      const h = boolSolve(d).v.length;
      if (h >= 1 && h <= 12) return d;
    }
  }
  return null;
}

const INSTRUCTION: Record<BoolData['kind'], string> = {
  sopMinterms: 'q.bool.sopMinterms',
  posMaxterms: 'q.bool.posMaxterms',
  countOnes: 'q.bool.countOnes',
  maxterms: 'q.bool.maxterms',
  combine: 'q.bool.combine',
};

function boolDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const d = boolData(rng, L);
  if (!d) return null;
  const { v, count, steps } = boolSolve(d);
  if (count === undefined && (v.length < 1 || v.length > 12)) return null;
  const latex = boolQuestion(d);
  const answer: Draft['answer'] =
    count !== undefined
      ? { latex: `${count}`, plainText: `${count}`, value: { form: numForm(QN.rat(count)) } }
      : {
          latex: setTex(v),
          plainText: `{${v.join(', ')}}`,
          value: { form: { t: 'set', items: v.map((x) => numForm(QN.rat(x))) } satisfies Form },
        };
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

const intOf = (f: Form): number => {
  if (f.t !== 'num') return NaN;
  const q = QN.fromJSON(f);
  return q.isRational() && q.a.isInt() ? q.a.toInt() : NaN;
};
const same = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => x === b[i]);

export const boolEngine: CategoryEngine = {
  id: 'C33',
  version: '1.0.0',
  subcategories: Object.values(SUB),
  generate: (rng, opts) => boolDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as BoolData;
    const form = (ex.answer.value as { form: Form }).form;
    const { ones, zeros } = boolIndependent(d);
    const items = form.t === 'set' ? form.items.map(intOf) : [];
    return runChecks('truth-vector-bitmask@1', [
      ['answerForm', () => (d.kind === 'countOnes' ? form.t === 'num' : form.t === 'set')],
      [
        'increasingDistinctIndices',
        () =>
          d.kind === 'countOnes' ||
          (items.length >= 1 &&
            items.length <= 12 &&
            items.every((x, i) => Number.isInteger(x) && x >= 0 && x < 2 ** d.n && (i === 0 || x > items[i - 1]))),
      ],
      [
        'bitVectorValue',
        () =>
          d.kind === 'countOnes'
            ? intOf(form) === ones.length
            : same(items, d.kind === 'posMaxterms' || d.kind === 'maxterms' ? zeros : ones),
      ],
      ['nonConstant', () => ones.length > 0 && zeros.length > 0],
    ]);
  },
};
