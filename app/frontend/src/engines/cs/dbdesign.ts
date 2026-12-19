// Algevia 3.1 Release K (D-73): CS12 normalisation and database design — attribute closures, candidate keys,
// prime attributes and the highest normal form (1NF–BCNF) of a relation with functional dependencies.
// Sets are bit masks in the generator; the verifier recomputes on strings by brute force over every subset.
import type { Rng } from '../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../math/common.ts';
import { choice, choiceOf, optionsTex, valOf, value, type ChoiceOption } from './common.ts';

export interface DbData {
  kind: 'closure' | 'keyCount' | 'whichKey' | 'normalForm' | 'primeCount';
  /** number of attributes (A, B, …) */
  n: number;
  /** functional dependencies [left side, right attribute], e.g. ["AB", "C"] */
  fds: [string, string][];
  /** closure: the attribute set asked for */
  x?: string;
}
const SUB: Record<Difficulty, string> = {
  1: 'attributeClosure',
  2: 'candidateKeys',
  3: 'candidateKeys',
  4: 'normalForms',
  5: 'primeAttributes',
};
const NAMES = 'ABCDEF';
type Fd = { l: number; r: number };
const namesOf = (m: number) => [...NAMES].filter((_, i) => m & (1 << i)).join('');
const pop = (m: number) => namesOf(m).length;
export const setTex = (m: number) => `\\{${[...namesOf(m)].join(', ')}\\}`;
const setText = (m: number) => `{${[...namesOf(m)].join(', ')}}`;
const fdTex = (f: Fd) => `${namesOf(f.l)} \\to ${namesOf(f.r)}`;

function closure(x: number, fds: Fd[]): number {
  let c = x;
  for (let grown = true; grown;) {
    grown = false;
    for (const f of fds)
      if ((f.l & c) === f.l && !(c & f.r)) {
        c |= f.r;
        grown = true;
      }
  }
  return c;
}
/** Candidate keys: minimal sets whose closure is every attribute, by size then mask. */
function keysOf(n: number, fds: Fd[]): number[] {
  const all = (1 << n) - 1;
  const keys: number[] = [];
  const subsets = Array.from({ length: all }, (_, i) => i + 1).sort((a, b) => pop(a) - pop(b) || a - b);
  for (const s of subsets) if (!keys.some((k) => (k & s) === k) && closure(s, fds) === all) keys.push(s);
  return keys;
}
export const NF: ChoiceOption[] = [
  { tex: '\\mathrm{1NF}', text: '1NF' },
  { tex: '\\mathrm{2NF}', text: '2NF' },
  { tex: '\\mathrm{3NF}', text: '3NF' },
  { tex: '\\mathrm{BCNF}', text: 'BCNF' },
];
/** Highest normal form (0 = 1NF … 3 = BCNF) and the dependency that blocks the next one. */
function normalForm(n: number, fds: Fd[]): { nf: number; why?: string } {
  const all = (1 << n) - 1;
  const keys = keysOf(n, fds);
  const prime = keys.reduce((m, k) => m | k, 0);
  for (const k of keys)
    for (let s = (k - 1) & k; s > 0; s = (s - 1) & k) {
      const extra = closure(s, fds) & ~s & ~prime & all;
      if (extra) {
        const a = extra & -extra;
        return { nf: 0, why: `${namesOf(s)} \\to ${namesOf(a)}` };
      }
    }
  const not3 = fds.find((f) => closure(f.l, fds) !== all && !(f.r & prime));
  if (not3) return { nf: 1, why: fdTex(not3) };
  const notB = fds.find((f) => closure(f.l, fds) !== all);
  if (notB) return { nf: 2, why: fdTex(notB) };
  return { nf: 3 };
}

function randomFds(rng: Rng, n: number): Fd[] | null {
  const m = rng.int(3, 5);
  const fds: Fd[] = [];
  for (let i = 0; i < m; i++) {
    const a = rng.int(0, n - 1);
    const b = rng.int(0, n - 1);
    const l = (1 << a) | (rng.bool(0.45) ? 1 << b : 0);
    const r = 1 << rng.int(0, n - 1);
    if (l & r) return null;
    if (fds.some((f) => f.l === l && f.r === r)) return null;
    fds.push({ l, r });
  }
  return fds.sort((x, y) => x.l - y.l || x.r - y.r);
}
const relTex = (n: number) => `R(${[...NAMES.slice(0, n)].join(', ')})`;
const fdsTex = (fds: Fd[]) => `F = \\{${fds.map(fdTex).join(',\\; ')}\\}`;
const sortSets = (ms: number[]) => [...ms].sort((a, b) => pop(a) - pop(b) || a - b);

function draft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const n = rng.int(5, 6);
  const fds = randomFds(rng, n);
  if (!fds) return null;
  const all = (1 << n) - 1;
  const keys = keysOf(n, fds);
  const prime = keys.reduce((m, k) => m | k, 0);
  const data: DbData = {
    kind: (['closure', 'keyCount', 'whichKey', 'normalForm', 'primeCount'] as const)[L - 1],
    n,
    fds: fds.map((f) => [namesOf(f.l), namesOf(f.r)]),
  };
  const head = [relTex(n), fdsTex(fds)];
  const plainHead = `R(${NAMES.slice(0, n)}); F = ${fds.map((f) => `${namesOf(f.l)}→${namesOf(f.r)}`).join(', ')}`;
  const closureStep = (m: number): Step => ({
    k: 'db.closure',
    tex: `${setTex(m)}^{+} = ${setTex(closure(m, fds))}`,
  });
  let answer;
  let steps: Step[];
  let extra = '';
  let extraPlain = '';
  if (L === 1) {
    const x = rng.bool(0.5) ? 1 << rng.int(0, n - 1) : (1 << rng.int(0, n - 1)) | (1 << rng.int(0, n - 1));
    const c = closure(x, fds);
    if (pop(c) < pop(x) + 2) return null;
    const outside = [...Array(n).keys()].map((i) => 1 << i).filter((b) => !(c & b));
    const inside = [...Array(n).keys()].map((i) => 1 << i).filter((b) => c & b && !(x & b));
    const cand = new Set<number>([x, ...inside.map((b) => c & ~b), ...outside.map((b) => c | b)]);
    const distract = rng.shuffle([...cand].filter((m) => m !== c)).slice(0, 3);
    if (distract.length < 3) return null;
    const shown = sortSets([c, ...distract]);
    const options = shown.map((m) => ({ tex: setTex(m), text: setText(m) }));
    data.x = namesOf(x);
    extra = `${setTex(x)}^{+}`;
    extraPlain = `{${[...namesOf(x)].join(', ')}}+`;
    answer = choice(options, shown.indexOf(c));
    // the closure grows one dependency at a time
    const grow: Step[] = [];
    let cur = x;
    for (let more = true; more;) {
      more = false;
      for (const f of fds)
        if ((f.l & cur) === f.l && !(cur & f.r)) {
          cur |= f.r;
          grow.push({ k: 'db.apply', tex: `${fdTex(f)}:\\; ${setTex(cur)}` });
          more = true;
        }
    }
    steps = [...grow, { k: 'result', tex: `${setTex(x)}^{+} = ${setTex(c)}` }];
    head.push(optionsTex(options));
  } else if (L === 2) {
    if (keys.length === 1 && rng.bool(0.6)) return null;
    answer = value(keys.length);
    steps = [...keys.map(closureStep), { k: 'result', tex: `${keys.length}` }];
  } else if (L === 3) {
    const key = rng.pick(keys);
    const nonKeys = Array.from({ length: all }, (_, i) => i + 1).filter(
      (m) => closure(m, fds) !== all && Math.abs(pop(m) - pop(key)) <= 1,
    );
    const supers = Array.from({ length: all }, (_, i) => i + 1).filter(
      (m) => (m & key) === key && m !== key && pop(m) === pop(key) + 1,
    );
    const pool = rng.shuffle(nonKeys).slice(0, supers.length ? 2 : 3);
    if (supers.length) pool.push(rng.pick(supers));
    if (pool.length < 3) return null;
    const shown = sortSets([key, ...pool]);
    const options = shown.map((m) => ({ tex: setTex(m), text: setText(m) }));
    answer = choice(options, shown.indexOf(key));
    const smaller = [...Array(n).keys()].map((i) => 1 << i).filter((b) => key & b && key !== b);
    steps = [
      closureStep(key),
      ...smaller.map((b) => ({ k: 'db.minimal', tex: `${setTex(key & ~b)}^{+} = ${setTex(closure(key & ~b, fds))}` })),
      { k: 'result', tex: setTex(key) },
    ];
    head.push(optionsTex(options));
  } else if (L === 4) {
    const { nf, why } = normalForm(n, fds);
    if (rng.int(0, 3) !== nf && rng.bool(0.6)) return null;
    answer = choice(NF, nf);
    steps = [
      { k: 'db.keys', tex: keys.map(setTex).join(',\\; ') },
      { k: 'db.prime', tex: setTex(prime) },
      why
        ? { k: `db.violates${['2', '3', 'B'][nf]}`, tex: why }
        : { k: 'db.allSuperkeys', tex: fds.map((f) => `${setTex(f.l)}^{+} = ${setTex(all)}`).join(',\\; ') },
      { k: 'result', tex: NF[nf].tex },
    ];
    head.push(optionsTex(NF));
  } else {
    if (prime === all) return null;
    answer = value(pop(prime));
    steps = [
      { k: 'db.keys', tex: keys.map(setTex).join(',\\; ') },
      { k: 'db.prime', tex: setTex(prime) },
      { k: 'result', tex: `${pop(prime)}` },
    ];
  }
  if (extra) head.splice(2, 0, extra);
  return {
    subcategory: SUB[L],
    difficulty: L,
    question: {
      latex: `\\begin{array}{c}${head.join(' \\\\[4pt] ')}\\end{array}`,
      plainText: `${plainHead}${extraPlain ? `; ${extraPlain}` : ''}`,
      instructionKey: `q.db.${data.kind}`,
    },
    data,
    answer,
    solutionSteps: steps,
    canonical: `${data.kind}|${n}|${data.fds.map((f) => f.join('>')).join(',')}|${data.x ?? ''}|${L === 1 || L === 3 ? JSON.stringify((answer.value as { form: { options: unknown } }).form.options) : ''}`,
    handwritingCells: steps.length * 6,
  };
}

/** Verifier: closures on strings, every subset enumerated, the tests applied to all of F+'s single-attribute
 * consequences rather than to F only. */
export function recheck(d: DbData) {
  const attrs = NAMES.slice(0, d.n);
  const clo = (x: string) => {
    let c = new Set(x);
    let changed = true;
    while (changed) {
      changed = false;
      for (const [l, r] of d.fds)
        if ([...l].every((ch) => c.has(ch)) && !c.has(r)) {
          c = new Set([...c, r]);
          changed = true;
        }
    }
    return [...attrs].filter((ch) => c.has(ch)).join('');
  };
  const subsets: string[] = [];
  for (let m = 1; m < 1 << d.n; m++) subsets.push([...attrs].filter((_, i) => m & (1 << i)).join(''));
  const isSuper = (s: string) => clo(s) === attrs;
  const keys = subsets.filter((s) => isSuper(s) && [...s].every((ch) => !isSuper(s.replace(ch, ''))));
  const prime = new Set(keys.join(''));
  // single-attribute consequences X → A of F (A ∉ X), over every X
  const cons = subsets.flatMap((x) => [...clo(x)].filter((a) => !x.includes(a)).map((a) => [x, a] as const));
  const bcnf = cons.every(([x]) => isSuper(x));
  const third = cons.every(([x, a]) => isSuper(x) || prime.has(a));
  const second = cons.every(
    ([x, a]) => prime.has(a) || !keys.some((k) => k !== x && [...x].every((ch) => k.includes(ch))),
  );
  const nf = bcnf ? 3 : third ? 2 : second ? 1 : 0;
  return { clo, keys, prime, nf };
}
export const dbDesignEngine: CategoryEngine = {
  id: 'CS12',
  version: '1.0.0',
  subcategories: [...new Set(Object.values(SUB))],
  generate: draft,
  verify(ex: Exercise) {
    const d = ex.data as DbData;
    const r = recheck(d);
    const opt = () => (ex.answer.value as { form: { options: ChoiceOption[] } }).form.options[choiceOf(ex)].text;
    const asText = (s: string) => `{${[...s].join(', ')}}`;
    const check: Record<DbData['kind'], () => boolean> = {
      closure: () => opt() === asText(r.clo(d.x!)),
      keyCount: () => valOf(ex) === r.keys.length,
      whichKey: () => {
        const opts = (ex.answer.value as { form: { options: ChoiceOption[] } }).form.options;
        const keyTexts = new Set(r.keys.map(asText));
        return opts.filter((o) => keyTexts.has(o.text)).length === 1 && keyTexts.has(opt());
      },
      normalForm: () => opt() === NF[r.nf].text,
      primeCount: () => valOf(ex) === r.prime.size,
    };
    return runChecks('subset-enumeration@1', [['recomputed', check[d.kind]]]);
  },
};
