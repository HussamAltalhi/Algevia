// Algevia 3.5 Release P (D-78): CS18 functional dependencies — beyond CS12's closures, keys and normal forms.
// Relations R(A, …, E) or R(A, …, F) with a listed set F of functional dependencies.
// Levels and answer forms:
//   L1 implication          — which candidate dependencies X → Y does F imply (multiple selection)
//   L2 minimalCover         — which dependencies form the minimal cover of F (multiple selection; only sets F whose
//                             minimal cover is unique are asked)
//   L3 lossless             — is the binary decomposition R₁, R₂ lossless (choice)
//   L4 preserving           — is a decomposition dependency-preserving (choice)
//      lostDependencies     — which dependencies of F does it lose (multiple selection)
//   L5 bcnfDecomposition    — the relations produced by the stated BCNF procedure (multiple selection)
// The generator works on bit masks with the attribute-closure algorithm. verify() re-derives every answer by another
// route on strings: implication by the two-tuple semantics (every subset closed under F is an agreement set of a
// two-row instance), the minimal cover as the set of essential left-reduced dependencies of F⁺ found by brute force over
// every subset, losslessness by the chase on a two-row tableau, preservation from the projections Fᵢ computed over
// every subset of Rᵢ, and the BCNF result by a second implementation checked to be in BCNF and lossless.
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../../math/common.ts';
import { choice, optionsTex, type ChoiceOption } from '../common.ts';
import { listTex, multiAnswer } from '../forms.ts';

export interface FdData {
  kind: 'implication' | 'minimalCover' | 'lossless' | 'preserving' | 'lostDependencies' | 'bcnfDecomposition';
  /** number of attributes (A, B, …) */
  n: number;
  /** F in listed order: [left side, right side], e.g. ["AB", "CD"] */
  fds: [string, string][];
  /** L1 candidate dependencies / L2 shown dependencies, in shown order */
  opts?: [string, string][];
  /** L3/L4 the decomposition R₁, R₂, … */
  parts?: string[];
  /** L5 the shown relation schemas */
  sets?: string[];
}

const SUB: Record<FdData['kind'], string> = {
  implication: 'implication',
  minimalCover: 'minimalCover',
  lossless: 'lossless',
  preserving: 'preserving',
  lostDependencies: 'lostDependencies',
  bcnfDecomposition: 'bcnfDecomposition',
};
const NAMES = 'ABCDEF';
export interface Fd {
  l: number;
  r: number;
}
const namesOf = (m: number) => [...NAMES].filter((_, i) => m & (1 << i)).join('');
const pop = (m: number) => namesOf(m).length;
const bits = (m: number) => [...Array(6).keys()].map((i) => 1 << i).filter((b) => m & b);
export const setTex = (m: number) => `\\{${[...namesOf(m)].join(', ')}\\}`;
const setText = (m: number) => `{${[...namesOf(m)].join(', ')}}`;
const fdTex = (f: Fd) => `${namesOf(f.l)} \\to ${namesOf(f.r)}`;
const fdText = (f: Fd) => `${namesOf(f.l)}→${namesOf(f.r)}`;
const fdOpt = (f: Fd): ChoiceOption => ({ tex: fdTex(f), text: fdText(f) });
const relTex = (n: number) => `R(${[...NAMES.slice(0, n)].join(', ')})`;
const fdsTex = (fds: Fd[]) => `F = \\{${fds.map(fdTex).join(',\\; ')}\\}`;
const partsTex = (parts: number[]) => parts.map((p, i) => `R_{${i + 1}}(${[...namesOf(p)].join(', ')})`).join(',\\; ');

export function closure(x: number, fds: Fd[]): number {
  let c = x;
  for (let grown = true; grown;) {
    grown = false;
    for (const f of fds)
      if ((f.l & c) === f.l && (c | f.r) !== c) {
        c |= f.r;
        grown = true;
      }
  }
  return c;
}

/** A random attribute set of 1–max attributes, avoiding `not`. */
function randSet(rng: Rng, n: number, max: number, not = 0): number {
  const free = [...Array(n).keys()].map((i) => 1 << i).filter((b) => !(b & not));
  if (!free.length) return 0;
  const k = Math.min(free.length, rng.int(1, max));
  return rng
    .shuffle(free)
    .slice(0, k)
    .reduce((m, b) => m | b, 0);
}
/** m dependencies, left sides of 1–lmax attributes (two-attribute sides with probability p2), right sides 1–rmax,
 * disjoint from the left; no two alike; sorted by left side size, left side, right side. */
function randomFds(rng: Rng, n: number, m: number, rmax: number, p2 = 0.4, lmax = 2): Fd[] | null {
  const fds: Fd[] = [];
  for (let i = 0; i < m; i++) {
    const l = randSet(rng, n, rng.bool(p2) ? lmax : 1);
    const r = randSet(rng, n, rmax, l);
    if (!r || fds.some((f) => f.l === l && (f.r & r) !== 0)) return null;
    fds.push({ l, r });
  }
  return fds.sort((x, y) => pop(x.l) - pop(y.l) || x.l - y.l || x.r - y.r);
}
const sortFds = (fs: Fd[]) => [...fs].sort((x, y) => pop(x.l) - pop(y.l) || x.l - y.l || x.r - y.r);
const split = (fds: Fd[]): Fd[] => fds.flatMap((f) => bits(f.r).map((b) => ({ l: f.l, r: b })));

// ---------------------------------------------------------------- algorithms used by the generator
/** Minimal cover by the textbook procedure: split, left-reduce (dependencies in order, attributes alphabetically),
 * drop redundant dependencies (in order). Returns the cover and the steps. */
function minimalCover(fds: Fd[]) {
  const cur = split(fds);
  const steps: Step[] = [{ k: 'fd.split', tex: `F' = \\{${cur.map(fdTex).join(',\\; ')}\\}` }];
  let reduced = 0;
  for (const f of cur)
    for (const b of bits(f.l)) {
      if (pop(f.l) < 2 || !(f.l & b)) continue;
      const c = closure(f.l & ~b, cur);
      if (c & f.r) {
        const before = fdTex(f);
        f.l &= ~b;
        reduced++;
        steps.push({
          k: 'fd.extraneous',
          tex: `${before}:\\; ${setTex(f.l)}^{+} = ${setTex(c)} \\ni ${namesOf(f.r)} \\Rightarrow ${fdTex(f)}`,
          p: { a: namesOf(b) },
        });
      }
    }
  // a reduced dependency may now equal an earlier one: keep the first copy
  const keep = cur.map((f, i) => !cur.some((g, j) => j < i && g.l === f.l && g.r === f.r));
  cur.forEach((f, i) => {
    if (!keep[i]) steps.push({ k: 'fd.duplicate', tex: fdTex(f) });
  });
  let removed = cur.filter((_, i) => !keep[i]).length;
  cur.forEach((f, i) => {
    if (!keep[i]) return;
    const others = cur.filter((_, j) => j !== i && keep[j]);
    const c = closure(f.l, others);
    if (c & f.r) {
      keep[i] = false;
      removed++;
      steps.push({ k: 'fd.redundant', tex: `${fdTex(f)}:\\; ${setTex(f.l)}^{+} = ${setTex(c)} \\ni ${namesOf(f.r)}` });
    }
  });
  return { cover: cur.filter((_, i) => keep[i]), steps, reduced, removed };
}

/** Every relation of the BCNF procedure: the first relation, then the first dependency of F (listed order) with
 * X ⊆ S, X⁺ ∩ S ≠ X and S ⊄ X⁺, splits S into X⁺ ∩ S and X ∪ (S − X⁺), in place. */
function bcnfSplit(n: number, fds: Fd[]) {
  let rels = [(1 << n) - 1];
  const steps: Step[] = [];
  const seen: number[] = [];
  for (let guard = 0; guard < 20; guard++) {
    let done = true;
    for (let i = 0; i < rels.length && done; i++) {
      const s = rels[i];
      for (const f of fds) {
        if ((f.l & s) !== f.l) continue;
        const c = closure(f.l, fds);
        if ((c & s) === f.l || (c & s) === s) continue;
        const s1 = c & s;
        const s2 = f.l | (s & ~c);
        seen.push(s);
        steps.push({
          k: 'fd.decompose',
          tex: `${setTex(s)}:\\; ${fdTex(f)},\\; ${setTex(f.l)}^{+} \\cap S = ${setTex(s1)} \\Rightarrow ${setTex(s1)},\\; ${setTex(s2)}`,
        });
        rels = [...rels.slice(0, i), s1, s2, ...rels.slice(i + 1)];
        done = false;
        break;
      }
    }
    if (done) return { rels, steps, seen };
  }
  return null;
}

// ---------------------------------------------------------------- drafts
function header(n: number, fds: Fd[]) {
  return [relTex(n), fdsTex(fds)];
}
const plainHead = (n: number, fds: Fd[]) => `R(${NAMES.slice(0, n)}); F = ${fds.map(fdText).join(', ')}`;
const sortSets = (ms: number[]) => [...ms].sort((a, b) => pop(a) - pop(b) || a - b);

function draft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const n = rng.int(5, 6);
  const all = (1 << n) - 1;
  let kind: FdData['kind'];
  let fds: Fd[] | null;
  const head: string[] = [];
  let answer;
  let steps: Step[];
  const data: Partial<FdData> = {};
  if (L === 1) {
    kind = 'implication';
    fds = randomFds(rng, n, rng.int(3, 5), 2, 0.35);
    if (!fds) return null;
    const cands: Fd[] = [];
    const want = rng.int(5, 6);
    for (let t = 0; t < 60 && cands.length < want; t++) {
      const l = randSet(rng, n, rng.bool(0.4) ? 2 : 1);
      const r = randSet(rng, n, rng.bool(0.3) ? 2 : 1, l);
      if (!r || cands.some((c) => c.l === l && c.r === r)) continue;
      // nothing read off F directly: the right side is not inside one listed right side with the same left side
      if (fds.some((f) => f.l === l && (f.r & r) === r) && rng.bool(0.7)) continue;
      cands.push({ l, r });
    }
    if (cands.length < want) return null;
    const shown = sortFds(cands);
    const implied = shown.map((c) => (closure(c.l, fds!) & c.r) === c.r);
    const k = implied.filter(Boolean).length;
    if (k < 1 || k === shown.length) return null;
    // at least one implied candidate needs a chain (transitivity)
    if (!shown.some((c, i) => implied[i] && !fds!.some((f) => (f.l & c.l) === f.l && (f.r & c.r) === c.r))) return null;
    const options = shown.map(fdOpt);
    data.opts = shown.map((c) => [namesOf(c.l), namesOf(c.r)]);
    answer = multiAnswer(
      options,
      implied.flatMap((x, i) => (x ? [i] : [])),
    );
    steps = shown.map((c, i) => ({
      k: implied[i] ? 'fd.implied' : 'fd.notImplied',
      tex: `${setTex(c.l)}^{+} = ${setTex(closure(c.l, fds!))} ${implied[i] ? '\\supseteq' : '\\not\\supseteq'} ${setTex(c.r)}`,
    }));
    steps.push({ k: 'result', tex: answer.latex });
    head.push(...header(n, fds), listTex(options));
  } else if (L === 2) {
    kind = 'minimalCover';
    fds = randomFds(rng, n, rng.int(3, 5), 2, 0.5);
    if (!fds) return null;
    const mc = minimalCover(fds);
    if (mc.reduced + mc.removed < 1 || mc.cover.length < 2) return null;
    if (mc.reduced + mc.removed < 2 && rng.bool(0.6)) return null;
    const key = (f: Fd) => `${f.l}>${f.r}`;
    const coverKeys = new Set(mc.cover.map(key));
    if (coverKeys.size !== mc.cover.length) return null;
    // only a unique minimal cover is asked: it must equal the essential dependencies of F⁺
    const ess = essential(n, fds);
    if (ess.length !== coverKeys.size || !ess.every((f) => coverKeys.has(key(f)))) return null;
    if (mc.cover.length > 6) return null;
    // distractors: the split dependencies before reduction or removal, implied left-reduced dependencies outside the
    // cover, and dependencies F does not imply
    const pool = new Map<string, Fd>();
    const add = (f: Fd) => {
      if (!coverKeys.has(key(f)) && f.r && !(f.l & f.r)) pool.set(key(f), f);
    };
    split(fds).forEach(add);
    candidates(n, fds).forEach(add);
    for (let t = 0; t < 6; t++) {
      const l = randSet(rng, n, 1);
      const r = randSet(rng, n, 1, closure(l, fds));
      if (r) add({ l, r });
    }
    const dk = Math.min(8 - mc.cover.length, rng.int(2, 4), pool.size);
    if (dk < 2) return null;
    const shown = sortFds([...mc.cover, ...rng.shuffle([...pool.values()]).slice(0, dk)]);
    const options = shown.map(fdOpt);
    data.opts = shown.map((c) => [namesOf(c.l), namesOf(c.r)]);
    answer = multiAnswer(
      options,
      shown.flatMap((f, i) => (coverKeys.has(key(f)) ? [i] : [])),
    );
    steps = [...mc.steps, { k: 'result', tex: answer.latex }];
    head.push(...header(n, fds), listTex(options));
  } else if (L === 3) {
    kind = 'lossless';
    fds = randomFds(rng, n, rng.int(3, 4), 1, 0.35);
    if (!fds) return null;
    const want = rng.bool(0.5);
    let r1 = 0;
    let r2 = 0;
    if (want && rng.bool(0.7)) {
      // split on a dependency X → Y: X⁺ (or part of it) on one side, X and the rest on the other
      const f = rng.pick(fds);
      const c = closure(f.l, fds);
      r1 = f.l | (c & ~f.l & (rng.bool(0.5) ? c : f.r | randSet(rng, n, 2)));
      r1 &= c;
      r2 = f.l | (all & ~r1) | (rng.bool(0.3) ? randSet(rng, n, 1) : 0);
      if (rng.bool(0.5)) [r1, r2] = [r2, r1];
    } else
      for (const b of bits(all)) {
        const w = rng.int(0, 2);
        if (w !== 1) r1 |= b;
        if (w !== 0) r2 |= b;
      }
    const inter = r1 & r2;
    if (!inter || r1 === all || r2 === all || pop(r1) < 2 || pop(r2) < 2 || pop(inter) > 2) return null;
    if ((r1 | r2) !== all) return null;
    const c = closure(inter, fds);
    const lossless = (c & r1) === r1 || (c & r2) === r2;
    if (lossless !== want || (lossless && rng.bool(0.35))) return null;
    data.parts = [namesOf(r1), namesOf(r2)];
    answer = choice(LOSSLESS, lossless ? 0 : 1);
    steps = [
      { k: 'fd.intersect', tex: `R_{1} \\cap R_{2} = ${setTex(inter)}` },
      { k: 'fd.closure', tex: `${setTex(inter)}^{+} = ${setTex(c)}` },
      lossless
        ? {
            k: 'fd.lossless',
            tex: `${setTex(inter)}^{+} \\supseteq ${(c & r1) === r1 ? 'R_{1}' : 'R_{2}'}`,
          }
        : {
            k: 'fd.lossy',
            tex: `${setTex(inter)}^{+} \\not\\supseteq R_{1},\\; ${setTex(inter)}^{+} \\not\\supseteq R_{2}`,
          },
      { k: 'result', tex: answer.latex },
    ];
    head.push(...header(n, fds), partsTex([r1, r2]), optionsTex(LOSSLESS));
  } else if (L === 4) {
    const lostMode = rng.bool(0.5);
    kind = lostMode ? 'lostDependencies' : 'preserving';
    fds = randomFds(rng, n, rng.int(3, 5), 1, 0.4);
    if (!fds) return null;
    const k = rng.int(2, 3);
    // every attribute goes to one relation, and to a second one with probability 0.4
    const parts: number[] = Array.from({ length: k }, () => 0);
    for (const b of bits(all)) {
      const i = rng.int(0, k - 1);
      parts[i] |= b;
      if (rng.bool(0.4)) parts[(i + rng.int(1, k - 1)) % k] |= b;
    }
    if (parts.some((p) => pop(p) < 2 || pop(p) === n)) return null;
    if (parts.some((p, i) => parts.some((q, j) => i !== j && (p & q) === p))) return null;
    const res = fds.map((f) => preservedZ(f, parts, fds!));
    const lost = res.map((x, i) => (x.ok ? -1 : i)).filter((i) => i >= 0);
    data.parts = parts.map(namesOf);
    if (lostMode) {
      if (lost.length < 1 || lost.length === fds.length) return null;
      answer = multiAnswer(fds.map(fdOpt), lost);
    } else {
      const ok = lost.length === 0;
      if (!ok && rng.bool(0.55)) return null; // about as many preserving as not
      answer = choice(preserveOptions(k), ok ? 0 : 1);
    }
    steps = fds.map((f, i) => ({
      k: res[i].ok ? 'fd.preserved' : 'fd.lost',
      tex: `${fdTex(f)}:\\; Z = ${setTex(res[i].z)} ${res[i].ok ? '\\ni' : '\\not\\ni'} ${namesOf(f.r)}`,
    }));
    steps.push({ k: 'result', tex: answer.latex });
    head.push(...header(n, fds), partsTex(parts), lostMode ? listTex(fds.map(fdOpt)) : optionsTex(preserveOptions(k)));
  } else {
    kind = 'bcnfDecomposition';
    fds = randomFds(rng, n, rng.int(3, 4), 1, 0.35);
    if (!fds) return null;
    const res = bcnfSplit(n, fds);
    if (!res || res.rels.length < 2 || res.rels.length > 5) return null;
    if (res.rels.length < 3 && rng.bool(0.5)) return null;
    // the result must be a genuine BCNF decomposition (the procedure looks at the listed dependencies only), with no
    // relation repeated or contained in another
    if (!res.rels.every((s) => isBcnf(s, fds!))) return null;
    if (res.rels.some((s, i) => res.rels.some((t, j) => i !== j && (s & t) === s))) return null;
    const finals = new Set(res.rels);
    const pool = new Set<number>(res.seen.filter((s) => s !== all && !finals.has(s)));
    for (const f of fds) {
      const s = f.l | f.r;
      if (!finals.has(s)) pool.add(s);
      const c = closure(f.l, fds) & all;
      if (!finals.has(c) && c !== all) pool.add(c);
    }
    const dk = Math.min(8 - finals.size, rng.int(2, 3), pool.size);
    if (dk < 2) return null;
    const shown = sortSets([...finals, ...rng.shuffle([...pool]).slice(0, dk)]);
    const options = shown.map((m) => ({ tex: setTex(m), text: setText(m) }));
    data.sets = shown.map(namesOf);
    answer = multiAnswer(
      options,
      shown.flatMap((m, i) => (finals.has(m) ? [i] : [])),
    );
    steps = [
      ...res.steps,
      { k: 'fd.stop', tex: res.rels.map(setTex).join(',\\; ') },
      { k: 'result', tex: answer.latex },
    ];
    head.push(...header(n, fds), listTex(options));
  }
  const d: FdData = { kind, n, fds: fds.map((f) => [namesOf(f.l), namesOf(f.r)]), ...data };
  return {
    subcategory: SUB[kind],
    difficulty: L as Difficulty,
    question: {
      latex: `\\begin{array}{c}${head.join(' \\\\[4pt] ')}\\end{array}`,
      plainText: plainHead(n, fds) + (d.parts ? `; ${d.parts.map((p, i) => `R${i + 1}(${p})`).join(', ')}` : ''),
      instructionKey: `q.fd.${kind}`,
    },
    data: d,
    answer,
    solutionSteps: steps,
    canonical: `${kind}|${JSON.stringify(d)}`,
    handwritingCells: steps.length * 6,
  };
}

export const LOSSLESS: ChoiceOption[] = [
  { tex: '\\forall r:\\; \\pi_{R_{1}}(r) \\bowtie \\pi_{R_{2}}(r) = r', text: 'for every r: π_R1(r) ⋈ π_R2(r) = r' },
  {
    tex: '\\exists r:\\; \\pi_{R_{1}}(r) \\bowtie \\pi_{R_{2}}(r) \\supsetneq r',
    text: 'for some r: π_R1(r) ⋈ π_R2(r) ⊋ r',
  },
];
export const preserveOptions = (k: number): ChoiceOption[] => {
  const u = Array.from({ length: k }, (_, i) => `F_{${i + 1}}`).join(' \\cup ');
  const t = Array.from({ length: k }, (_, i) => `F${i + 1}`).join(' ∪ ');
  return [
    { tex: `(${u})^{+} = F^{+}`, text: `(${t})+ = F+` },
    { tex: `(${u})^{+} \\neq F^{+}`, text: `(${t})+ ≠ F+` },
  ];
};

/** Z grows from X through the relations: Z ∪= ((Z ∩ Rᵢ)⁺ ∩ Rᵢ) until it stops; X → A is preserved iff A ∈ Z. */
export function preservedZ(f: Fd, parts: number[], fds: Fd[]) {
  let z = f.l;
  for (let grown = true; grown;) {
    grown = false;
    for (const p of parts) {
      const add = closure(z & p, fds) & p;
      if ((z | add) !== z) {
        z |= add;
        grown = true;
      }
    }
  }
  return { z, ok: (z & f.r) === f.r };
}

/** Left-reduced nontrivial single-attribute dependencies X → A of F⁺ (every subset X). */
function candidates(n: number, fds: Fd[]): Fd[] {
  const out: Fd[] = [];
  for (let x = 1; x < 1 << n; x++) {
    const c = closure(x, fds);
    for (const a of bits(c & ~x))
      if (!bits(x).some((b) => pop(x) > 1 && closure(x & ~b, fds) & a)) out.push({ l: x, r: a });
  }
  return out;
}
/** The candidates no other candidate set can replace: those not implied by all the other candidates. */
function essential(n: number, fds: Fd[]): Fd[] {
  const c = candidates(n, fds);
  return c.filter(
    (f, i) =>
      !(
        closure(
          f.l,
          c.filter((_, j) => j !== i),
        ) & f.r
      ),
  );
}

export function isBcnf(s: number, fds: Fd[]): boolean {
  for (let x = s; x > 0; x = (x - 1) & s) {
    const c = closure(x, fds) & s;
    if (c !== x && c !== s) return false;
  }
  return true;
}

// ---------------------------------------------------------------- verification (strings, brute force)
type SFd = [string, string];
const has = (x: string, y: string) => [...y].every((ch) => x.includes(ch));
const subsetsOf = (s: string) => {
  const out: string[] = [];
  for (let m = 0; m < 1 << s.length; m++) out.push([...s].filter((_, i) => m & (1 << i)).join(''));
  return out;
};
/** Agreement sets of two-row instances satisfying F: the subsets S with L ⊆ S ⇒ R ⊆ S for every L → R. */
const closedSets = (attrs: string, fds: SFd[]) =>
  subsetsOf(attrs).filter((s) => fds.every(([l, r]) => !has(s, l) || has(s, r)));
/** F ⊨ X → Y iff every two-row instance satisfying F agreeing on X agrees on Y. */
const impliesSem = (attrs: string, fds: SFd[], x: string, y: string) =>
  closedSets(attrs, fds).every((s) => !has(s, x) || has(s, y));

function chaseLossless(attrs: string, fds: SFd[], r1: string, r2: string): boolean {
  // two rows; a cell is 'a' (distinguished) or the row's own symbol; equate along FDs until stable
  const rows = [r1, r2].map((ri, k) => [...attrs].map((ch) => (ri.includes(ch) ? 'a' : `b${k}`)));
  for (let changed = true; changed;) {
    changed = false;
    for (const [l, r] of fds) {
      const li = [...l].map((ch) => attrs.indexOf(ch));
      if (!li.every((i) => rows[0][i] === rows[1][i])) continue;
      for (const ch of r) {
        const i = attrs.indexOf(ch);
        if (rows[0][i] !== rows[1][i]) {
          const v = rows[0][i] === 'a' || rows[1][i] === 'a' ? 'a' : rows[0][i];
          rows[0][i] = rows[1][i] = v;
          changed = true;
        }
      }
    }
  }
  return rows.some((row) => row.every((v) => v === 'a'));
}

function projectionCover(attrs: string, fds: SFd[], parts: string[]): SFd[] {
  const out: SFd[] = [];
  for (const p of parts)
    for (const x of subsetsOf(p))
      for (const a of p) if (!x.includes(a) && impliesSem(attrs, fds, x, a)) out.push([x, a]);
  return out;
}

function bcnfAgain(attrs: string, fds: SFd[]): string[] {
  const clo = (x: string) => [...attrs].filter((ch) => impliesSem(attrs, fds, x, ch)).join('');
  const rels = [attrs];
  for (let guard = 0; guard < 20; guard++) {
    const i = rels.findIndex((s) => fds.some(([l]) => violates(s, l)));
    if (i < 0) return rels;
    const s = rels[i];
    const [l] = fds.find(([x]) => violates(s, x))!;
    const c = clo(l);
    const s1 = [...s].filter((ch) => c.includes(ch)).join('');
    const s2 = [...s].filter((ch) => l.includes(ch) || !c.includes(ch)).join('');
    rels.splice(i, 1, s1, s2);
  }
  return rels;
  function violates(s: string, l: string) {
    if (!has(s, l)) return false;
    const c = [...s].filter((ch) => impliesSem(attrs, fds, l, ch)).join('');
    return c !== l && c !== s;
  }
}

export function recheck(d: FdData) {
  const attrs = NAMES.slice(0, d.n);
  const fds = d.fds;
  const single: SFd[] = fds.flatMap(([l, r]) => [...r].map((a) => [l, a] as SFd));
  return {
    implied: (x: string, y: string) => impliesSem(attrs, fds, x, y),
    /** the unique minimal cover: every left-reduced X → A of F⁺ not implied by the other ones */
    cover: () => {
      const cand: SFd[] = [];
      for (const x of subsetsOf(attrs))
        for (const a of attrs)
          if (
            !x.includes(a) &&
            impliesSem(attrs, single, x, a) &&
            ![...x].some((ch) => x.length > 1 && impliesSem(attrs, single, x.replace(ch, ''), a))
          )
            cand.push([x, a]);
      const ess = cand.filter(
        (f, i) =>
          !impliesSem(
            attrs,
            cand.filter((_, j) => j !== i),
            f[0],
            f[1],
          ),
      );
      const equivalent = single.every(([l, a]) => impliesSem(attrs, ess, l, a));
      return equivalent ? ess.map(([l, a]) => `${l}→${a}`) : null;
    },
    lossless: () => chaseLossless(attrs, fds, d.parts![0], d.parts![1]),
    lost: () => {
      const g = projectionCover(attrs, fds, d.parts!);
      return fds.map(([l, r]) => !impliesSem(attrs, g, l, r));
    },
    bcnf: () => bcnfAgain(attrs, fds),
    isBcnf: (s: string) =>
      subsetsOf(s).every((x) => {
        const c = [...s].filter((ch) => impliesSem(attrs, fds, x, ch)).join('');
        return c === x || c === s;
      }),
  };
}

type Ans = { form: { t: string; options: ChoiceOption[]; ks?: number[]; k?: number } };
export const fdEngine: CategoryEngine = {
  id: 'CS18',
  version: '1.0.0',
  subcategories: Object.values(SUB),
  generate: draft,
  verify(ex: Exercise) {
    const d = ex.data as FdData;
    const f = (ex.answer.value as Ans).form;
    const r = recheck(d);
    const ks = (want: boolean[]) => f.t === 'multi' && JSON.stringify(f.ks) === JSON.stringify(idx(want));
    const idx = (want: boolean[]) => want.flatMap((x, i) => (x ? [i] : []));
    const optTexts = () => f.options.map((o) => o.text);
    const check: Record<FdData['kind'], () => boolean> = {
      implication: () =>
        JSON.stringify(optTexts()) === JSON.stringify(d.opts!.map(([l, y]) => `${l}→${y}`)) &&
        ks(d.opts!.map(([x, y]) => r.implied(x, y))),
      minimalCover: () => {
        const cover = r.cover();
        if (!cover) return false;
        const shown = d.opts!.map(([l, y]) => `${l}→${y}`);
        return (
          JSON.stringify(optTexts()) === JSON.stringify(shown) &&
          cover.every((c) => shown.includes(c)) &&
          ks(shown.map((s) => cover.includes(s)))
        );
      },
      lossless: () => f.t === 'choice' && f.k === (r.lossless() ? 0 : 1),
      preserving: () => f.t === 'choice' && f.k === (r.lost().some(Boolean) ? 1 : 0),
      lostDependencies: () => ks(r.lost()),
      bcnfDecomposition: () => {
        const finals = r.bcnf();
        const shown = d.sets!;
        return (
          finals.every((s) => r.isBcnf(s) && shown.includes(s)) &&
          JSON.stringify(optTexts()) === JSON.stringify(shown.map((s) => `{${[...s].join(', ')}}`)) &&
          ks(shown.map((s) => finals.includes(s)))
        );
      },
    };
    return runChecks('fd-semantics@1', [
      ['level', () => ex.difficulty === LEVEL[d.kind]],
      ['recomputed', check[d.kind]],
    ]);
  },
};
const LEVEL: Record<FdData['kind'], number> = {
  implication: 1,
  minimalCover: 2,
  lossless: 3,
  preserving: 4,
  lostDependencies: 4,
  bcnfDecomposition: 5,
};
