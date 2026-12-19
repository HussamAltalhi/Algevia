// Algevia 3.5 Release P (D-78): CS29 software testing — black-box and white-box test design on small, fully stated
// specifications and programs (the pseudo-language of CS27).
// Levels: 1 equivalence partitioning of an integer input (number of partitions; which pairs share a partition),
// 2 two-value boundary value analysis (all boundary values; which candidates are boundary values), 3 statement and
// branch coverage of numbered code (exact percentages; the least number of tests reaching full branch coverage on
// inputs 0–9), 4 decision tables (fill in the actions of every rule; count the rules giving an outcome),
// 5 mutation testing (which tests kill a mutant; the mutation score with equivalent mutants excluded).
// Answer forms: value, num (exact rational percentage), sequence, multi, table.
// verify(): partitions and boundaries are re-derived by scanning every integer of a window around the ranges;
// coverage by compiling the program to jump code and running that (a second machine, its own expression stack),
// with the least test count by layered union search; decision tables and mutants by running the code as shown with
// the CS27 line interpreter (the mutant re-rendered from the stored mutation), over every input of the domain.
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, Step } from '../../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../../math/common.ts';
import { codeTex, sequence, seqOf, tt, valOf, value } from '../common.ts';
import { listTex, multiAnswer, tableAnswer, type ChoiceOption, type TableCell } from '../forms.ts';
import { interpret, lines as progLines, rx, type N } from './fundamentals.ts';

type Kind =
  | 'partitionCount'
  | 'samePartition'
  | 'boundaryValues'
  | 'boundaryPick'
  | 'statementCoverage'
  | 'branchCoverage'
  | 'minBranchTests'
  | 'decisionTable'
  | 'ruleCount'
  | 'killingTests'
  | 'mutationScore';
const LEVEL: Record<Kind, Difficulty> = {
  partitionCount: 1,
  samePartition: 1,
  boundaryValues: 2,
  boundaryPick: 2,
  statementCoverage: 3,
  branchCoverage: 3,
  minBranchTests: 3,
  decisionTable: 4,
  ruleCount: 4,
  killingTests: 5,
  mutationScore: 5,
};
export interface Mutant {
  path: number[];
  to: N;
}
export interface TestData {
  kind: Kind;
  /** levels 1–2: f(v) with valid ranges [lo, hi, output]; everything else is an error */
  fn?: string;
  v?: string;
  ranges?: [number, number, number][];
  /** pairs (samePartition) or candidate values (boundaryPick) */
  pairs?: [number, number][];
  values?: number[];
  /** levels 3 and 5: the function body; level 4: top-level code */
  body?: N[];
  tests?: [number, number][];
  /** level 4 */
  conds?: N[];
  target?: [string, number];
  /** level 5 */
  mutants?: Mutant[];
}
const LETTER = (i: number) => `(${'ABCDEFGH'[i]})`;
const mt = (s: string) => `\\mathtt{${s}}`;
const B = (b: boolean) => (b ? '\\mathrm{T}' : '\\mathrm{F}');

/** a rational percentage k/n · 100 as an exact num form */
function percent(k: number, n: number) {
  const g = gcd(100 * k, n);
  const p = (100 * k) / g;
  const q = n / g;
  const s = q === 1 ? String(p) : `${p}/${q}`;
  return {
    latex: q === 1 ? String(p) : `\\frac{${p}}{${q}}`,
    plainText: s,
    value: { form: { t: 'num' as const, d: 1, c: [s, '0', '0', '0'] } },
  };
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

// ------------------------------------------------------------------ levels 1–2: partitions and boundaries
const SPEC_NAMES: [string, string][] = [
  ['fee', 'age'],
  ['grade', 'score'],
  ['shipping', 'weight'],
  ['discount', 'qty'],
  ['bonus', 'years'],
  ['tariff', 'kwh'],
  ['level', 'temp'],
  ['rate', 'speed'],
];
type Part = { lo: number | null; hi: number | null; valid: boolean; out?: number };
/** every partition, left to right: valid ranges and the maximal invalid intervals (unbounded at the ends) */
export function partitions(ranges: [number, number, number][]): Part[] {
  const out: Part[] = [{ lo: null, hi: ranges[0][0] - 1, valid: false }];
  ranges.forEach(([lo, hi, o], i) => {
    out.push({ lo, hi, valid: true, out: o });
    if (i + 1 < ranges.length && ranges[i + 1][0] > hi + 1)
      out.push({ lo: hi + 1, hi: ranges[i + 1][0] - 1, valid: false });
  });
  out.push({ lo: ranges.at(-1)![1] + 1, hi: null, valid: false });
  return out;
}
const partTex = (p: Part) =>
  p.lo === null ? `(-\\infty, ${p.hi}]` : p.hi === null ? `[${p.lo}, \\infty)` : `[${p.lo}, ${p.hi}]`;
const partsTex = (ps: Part[]) => ps.map((p, i) => `P_{${i + 1}} = ${partTex(p)}`).join(',\\; ');
const partOf = (ps: Part[], x: number) =>
  ps.findIndex((p) => (p.lo === null || p.lo <= x) && (p.hi === null || x <= p.hi));
function specTex(fn: string, v: string, ranges: [number, number, number][]) {
  const V = mt(v);
  const bad = partitions(ranges)
    .filter((p) => !p.valid)
    .map((p) =>
      p.lo === null
        ? `${V} < ${p.hi! + 1}`
        : p.hi === null
          ? `${V} > ${p.lo - 1}`
          : p.lo === p.hi
            ? `${V} = ${p.lo}`
            : `${p.lo} \\le ${V} \\le ${p.hi}`,
    );
  const rows = ranges.map(([lo, hi, o]) => `${o}, & ${lo} \\le ${V} \\le ${hi}`);
  return `${mt(fn)}(${V}) = \\begin{cases} ${rows.join(' \\\\ ')} \\\\ \\mathtt{error}, & ${bad.join(' \\;\\lor\\; ')} \\end{cases}`;
}
function genRanges(rng: Rng): [number, number, number][] {
  const k = rng.int(2, 4);
  let lo = rng.pick([0, 0, 1, 10, -10, 18, 5]);
  const outs = rng.shuffle([0, 5, 10, 15, 20, 25, 30, 40, 50]);
  const ranges: [number, number, number][] = [];
  for (let i = 0; i < k; i++) {
    const hi = lo + rng.int(2, 15);
    ranges.push([lo, hi, outs[i]]);
    lo = hi + 1 + (rng.bool(0.25) ? rng.int(1, 4) : 0);
  }
  return ranges;
}
/** two-value boundary values: last of each partition and first of the next */
const boundaries = (ps: Part[]) => ps.slice(0, -1).map((p, i) => [p.hi!, ps[i + 1].lo!] as [number, number]);

function genPartition(rng: Rng, kind: 'partitionCount' | 'samePartition'): Draft | null {
  const [fn, v] = rng.pick(SPEC_NAMES);
  const ranges = genRanges(rng);
  const ps = partitions(ranges);
  const spec = specTex(fn, v, ranges);
  const base = { subcategory: kind, difficulty: 1 as Difficulty };
  if (kind === 'partitionCount') {
    const n = ps.length;
    return {
      ...base,
      question: {
        latex: spec,
        plainText: `${fn}(${v}): ${ranges.map((r) => `${r[0]}..${r[1]}`).join(', ')}`,
        instructionKey: 'q.test.partitionCount',
      },
      data: { kind, fn, v, ranges } satisfies TestData,
      answer: value(n),
      solutionSteps: [
        {
          k: 'test.validParts',
          p: { n: ranges.length },
          tex: ps
            .filter((p) => p.valid)
            .map(partTex)
            .join(',\\; '),
        },
        {
          k: 'test.invalidParts',
          p: { n: n - ranges.length },
          tex: ps
            .filter((p) => !p.valid)
            .map(partTex)
            .join(',\\; '),
        },
        { k: 'result', tex: `${ranges.length} + ${n - ranges.length} = ${n}` },
      ],
      canonical: `${kind}|${fn}|${JSON.stringify(ranges.map((r) => [r[0], r[1]]))}`,
    };
  }
  // pairs: same valid range, across a boundary, both far below, below vs above, inside a gap
  const cands: [number, number][] = [];
  const first = ranges[0][0];
  const last = ranges.at(-1)![1];
  for (const [lo, hi] of ranges) {
    const a = rng.int(lo, hi);
    let b = rng.int(lo, hi);
    if (a === b) b = a === hi ? lo : hi;
    cands.push([a, b], [hi, hi + 1], [lo - 1, lo]);
  }
  cands.push([first - 1, first - rng.int(3, 20)], [first - 1, last + 1], [last + 1, last + rng.int(3, 30)]);
  for (const p of ps) if (!p.valid && p.lo !== null && p.hi !== null) cands.push([p.lo, p.hi], [p.lo - 1, p.lo]);
  const seen = new Set<string>();
  const want = rng.int(5, 6);
  const pairs: [number, number][] = [];
  for (const [a, b] of rng.shuffle(cands)) {
    const pr: [number, number] = a < b ? [a, b] : [b, a];
    const key = pr.join(',');
    if (pr[0] === pr[1] || seen.has(key)) continue;
    seen.add(key);
    pairs.push(pr);
    if (pairs.length === want) break;
  }
  if (pairs.length < 5) return null;
  const same = pairs.map(([a, b]) => partOf(ps, a) === partOf(ps, b));
  const ks = same.flatMap((s, i) => (s ? [i] : []));
  if (!ks.length || ks.length === pairs.length) return null;
  const options = pairs.map(([a, b]) => ({ tex: `(${a}, ${b})`, text: `(${a}, ${b})` }));
  const ans = multiAnswer(options, ks);
  return {
    ...base,
    question: {
      latex: `\\begin{array}{c}${spec}\\\\[8pt]${listTex(options)}\\end{array}`,
      plainText: `${fn}(${v}): ${ranges.map((r) => `${r[0]}..${r[1]}`).join(', ')} — ${options.map((o) => o.text).join(' / ')}`,
      instructionKey: 'q.test.samePartition',
    },
    data: { kind, fn, v, ranges, pairs } satisfies TestData,
    answer: ans,
    solutionSteps: [
      { k: 'test.partitions', tex: partsTex(ps) },
      ...pairs.map(([a, b], i) => ({
        k: same[i] ? 'test.same' : 'test.different',
        p: { s: LETTER(i) },
        tex: `${a} \\in P_{${partOf(ps, a) + 1}},\\; ${b} \\in P_{${partOf(ps, b) + 1}}`,
      })),
      { k: 'result', tex: ans.latex },
    ],
    canonical: `${kind}|${fn}|${JSON.stringify(ranges.map((r) => [r[0], r[1]]))}|${pairs
      .map((p) => p.join(','))
      .sort()
      .join(';')}`,
  };
}
function genBoundary(rng: Rng, kind: 'boundaryValues' | 'boundaryPick'): Draft | null {
  const [fn, v] = rng.pick(SPEC_NAMES);
  const ranges = genRanges(rng);
  const ps = partitions(ranges);
  const bs = boundaries(ps);
  const all = [...new Set(bs.flat())].sort((a, b) => a - b);
  const spec = specTex(fn, v, ranges);
  const steps: Step[] = [
    { k: 'test.partitions', tex: partsTex(ps) },
    ...bs.map(([a, b], i) => ({ k: 'test.boundary', p: { i: i + 1, j: i + 2 }, tex: `${a} \\mid ${b}` })),
  ];
  if (kind === 'boundaryValues') {
    if (all.length > 12) return null;
    return {
      subcategory: kind,
      difficulty: 2,
      question: {
        latex: spec,
        plainText: `${fn}(${v}): ${ranges.map((r) => `${r[0]}..${r[1]}`).join(', ')}`,
        instructionKey: 'q.test.boundaryValues',
      },
      data: { kind, fn, v, ranges } satisfies TestData,
      answer: sequence(all),
      solutionSteps: [...steps, { k: 'result', tex: all.join(',\\; ') }],
      canonical: `${kind}|${JSON.stringify(ranges.map((r) => [r[0], r[1]]))}`,
    };
  }
  const isB = new Set(all);
  const inner = ranges
    .flatMap(([lo, hi]) => (hi - lo >= 3 ? [rng.int(lo + 1, hi - 1)] : []))
    .filter((x) => !isB.has(x));
  const extra = [ranges[0][0] - rng.int(2, 9), ranges.at(-1)![1] + rng.int(2, 9)].filter((x) => !isB.has(x));
  const pickB = rng.shuffle([...all]).slice(0, rng.int(2, 4));
  const pickN = rng.shuffle([...new Set([...inner, ...extra])]).slice(0, rng.int(2, 4));
  const values = rng.shuffle([...pickB, ...pickN]);
  if (values.length < 5 || values.length > 8 || pickN.length < 1) return null;
  const options = values.map((x) => ({ tex: String(x), text: String(x) }));
  const ks = values.flatMap((x, i) => (isB.has(x) ? [i] : []));
  const ans = multiAnswer(options, ks);
  return {
    subcategory: kind,
    difficulty: 2,
    question: {
      latex: `\\begin{array}{c}${spec}\\\\[8pt]${listTex(options)}\\end{array}`,
      plainText: `${fn}(${v}): ${ranges.map((r) => `${r[0]}..${r[1]}`).join(', ')} — ${values.join(' / ')}`,
      instructionKey: 'q.test.boundaryPick',
    },
    data: { kind, fn, v, ranges, values } satisfies TestData,
    answer: ans,
    solutionSteps: [...steps, { k: 'result', tex: ans.latex }],
    canonical: `${kind}|${JSON.stringify(ranges.map((r) => [r[0], r[1]]))}|${[...values].sort((a, b) => a - b).join(',')}`,
  };
}

// ------------------------------------------------------------------ level 3: coverage
/** numbered code: the header and else: lines carry no number */
export function covLines(body: N[]): { text: string[]; nums: number[] } {
  const text: string[] = ['    function f(x, y):'];
  const nums: number[] = [];
  let n = 0;
  const walk = (sts: N[], ind: string) => {
    for (const st of sts) {
      const s = st as N[];
      const num = ++n;
      nums.push(num);
      const pre = `${String(num).padStart(2)}  ${ind}`;
      if (s[0] === 'var') text.push(`${pre}var ${s[1]} = ${rx(s[2])}`);
      else if (s[0] === 'set') text.push(`${pre}${s[1]} = ${rx(s[2])}`);
      else if (s[0] === 'ret') text.push(`${pre}return ${rx(s[1])}`);
      else if (s[0] === 'while') {
        text.push(`${pre}while ${rx(s[1])}:`);
        walk(s[2] as N[], ind + '    ');
      } else {
        text.push(`${pre}if ${rx(s[1])}:`);
        walk(s[2] as N[], ind + '    ');
        if ((s[3] as N[]).length) {
          text.push(`    ${ind}else:`);
          walk(s[3] as N[], ind + '    ');
        }
      }
    }
  };
  walk(body, '    ');
  return { text, nums };
}
function evalE(e: N, env: Map<string, number | boolean>): number | boolean {
  if (typeof e === 'number') return e;
  if (typeof e === 'string') {
    const v = env.get(e);
    if (v === undefined) throw new Error(`undefined ${e}`);
    return v;
  }
  const [op, a, b] = e as [string, N, N];
  if (op === 'not') return !evalE(a, env);
  if (op === 'and') return (evalE(a, env) as boolean) && (evalE(b, env) as boolean);
  if (op === 'or') return (evalE(a, env) as boolean) || (evalE(b, env) as boolean);
  const x = evalE(a, env) as number;
  const y = evalE(b, env) as number;
  switch (op) {
    case '+':
      return x + y;
    case '-':
      return x - y;
    case '*':
      return x * y;
    case 'mod':
      if (x < 0 || y <= 0) throw new Error('mod');
      return x % y;
    case '<':
      return x < y;
    case '<=':
      return x <= y;
    case '>':
      return x > y;
    case '>=':
      return x >= y;
    case '==':
      return x === y;
    case '!=':
      return x !== y;
  }
  throw new Error(`op ${op}`);
}
/** executes the body on (x, y): statement numbers executed, decision outcomes 'nT' / 'nF', the result */
export function cover(body: N[], x: number, y: number) {
  const lines = new Set<number>();
  const outs = new Set<string>();
  const env = new Map<string, number | boolean>([
    ['x', x],
    ['y', y],
  ]);
  let n = 0;
  const num = new Map<N, number>();
  const number = (sts: N[]) =>
    sts.forEach((st) => {
      const s = st as N[];
      num.set(st, ++n);
      if (s[0] === 'if') {
        number(s[2] as N[]);
        number(s[3] as N[]);
      } else if (s[0] === 'while') number(s[2] as N[]);
    });
  number(body);
  let budget = 1000;
  let ret = null as number | null;
  const exec = (sts: N[]): boolean => {
    for (const st of sts) {
      const s = st as N[];
      const k = num.get(st)!;
      lines.add(k);
      if (--budget < 0) throw new Error('loop');
      if (s[0] === 'var' || s[0] === 'set') env.set(s[1] as string, evalE(s[2], env));
      else if (s[0] === 'ret') {
        ret = evalE(s[1], env) as number;
        return true;
      } else if (s[0] === 'if') {
        const c = evalE(s[1], env) as boolean;
        outs.add(`${k}${c ? 'T' : 'F'}`);
        if (exec((c ? s[2] : s[3]) as N[])) return true;
      } else {
        for (;;) {
          const c = evalE(s[1], env) as boolean;
          outs.add(`${k}${c ? 'T' : 'F'}`);
          if (!c) break;
          lines.add(k);
          if (exec(s[2] as N[])) return true;
          if (--budget < 0) throw new Error('loop');
        }
      }
    }
    return false;
  };
  exec(body);
  return { lines, outs, ret, total: n };
}
const decisions = (body: N[]): number[] => {
  const out: number[] = [];
  let n = 0;
  const walk = (sts: N[]) =>
    sts.forEach((st) => {
      const s = st as N[];
      n++;
      if (s[0] === 'if' || s[0] === 'while') out.push(n);
      if (s[0] === 'if') {
        walk(s[2] as N[]);
        walk(s[3] as N[]);
      } else if (s[0] === 'while') walk(s[2] as N[]);
    });
  walk(body);
  return out;
};
const DOMAIN: [number, number][] = [];
for (let x = 0; x <= 9; x++) for (let y = 0; y <= 9; y++) DOMAIN.push([x, y]);

function cond(rng: Rng): N {
  const r = rng.next();
  if (r < 0.35) return [rng.pick(['>', '<', '>=', '<=']), rng.pick(['x', 'y']), rng.int(2, 7)];
  if (r < 0.55) return [rng.pick(['>', '<', '==', '!=']), 'x', 'y'];
  if (r < 0.75) return [rng.pick(['>', '<=']), ['+', 'x', 'y'], rng.int(5, 12)];
  return ['==', ['mod', rng.pick(['x', 'y']), rng.int(2, 3)], 0];
}
function covBody(rng: Rng): N[] {
  const body: N[] = [['var', 'r', 0]];
  const blocks = rng.int(2, 3);
  for (let i = 0; i < blocks; i++) {
    const t = rng.next();
    const inc = (): N => ['set', 'r', [rng.pick(['+', '-']), 'r', rng.int(1, 5)]];
    if (t < 0.35) body.push(['if', cond(rng), [inc()], []]);
    else if (t < 0.65) body.push(['if', cond(rng), [inc()], [['set', 'r', ['*', 'r', 2]]]]);
    else if (t < 0.85)
      body.push(['if', cond(rng), [inc(), ['if', cond(rng), [inc()], []]], rng.bool(0.5) ? [inc()] : []]);
    else if (i === blocks - 1)
      body.push([
        'while',
        ['>', 'x', rng.int(2, 6)],
        [
          ['set', 'x', ['-', 'x', rng.int(1, 3)]],
          ['set', 'r', ['+', 'r', 1]],
        ],
      ]);
    else body.push(['if', cond(rng), [['ret', 'r']], []]);
  }
  body.push(['ret', 'r']);
  return body;
}
function genCoverage(rng: Rng, kind: 'statementCoverage' | 'branchCoverage' | 'minBranchTests'): Draft | null {
  const body = covBody(rng);
  const dec = decisions(body);
  if (!dec.length) return null;
  let runs: ReturnType<typeof cover>[];
  try {
    runs = DOMAIN.map(([x, y]) => cover(body, x, y));
  } catch {
    return null;
  }
  const allOuts = new Set(runs.flatMap((r) => [...r.outs]));
  if (allOuts.size !== 2 * dec.length) return null; // every outcome reachable
  const allLines = new Set(runs.flatMap((r) => [...r.lines]));
  const total = runs[0].total;
  if (allLines.size !== total) return null; // no dead code
  const { text } = covLines(body);
  const code = codeTex(text);
  const plain = text.map((l) => l.trim()).join(' | ');
  const outsTex = (s: Set<string>) =>
    [...s]
      .sort((a, b) => parseInt(a) - parseInt(b) || a.localeCompare(b))
      .map((o) => `${parseInt(o)}\\!:${B(o.endsWith('T'))}`)
      .join(',\\; ');
  if (kind === 'minBranchTests') {
    // distinct outcome sets, each with its first input; the first smallest combination covering everything
    const reps: { o: Set<string>; xy: [number, number] }[] = [];
    runs.forEach((r, i) => {
      const key = [...r.outs].sort().join();
      if (!reps.some((p) => [...p.o].sort().join() === key)) reps.push({ o: r.outs, xy: DOMAIN[i] });
    });
    let best: number[] | null = null;
    const combo = (start: number, left: number, acc: number[]): boolean => {
      if (left === 0) {
        const u = new Set(acc.flatMap((i) => [...reps[i].o]));
        if (u.size === allOuts.size) {
          best = [...acc];
          return true;
        }
        return false;
      }
      for (let i = start; i < reps.length; i++) if (combo(i + 1, left - 1, [...acc, i])) return true;
      return false;
    };
    for (let k = 1; k <= 4 && !best; k++) combo(0, k, []);
    if (!best) return null;
    const w: number[] = best;
    const k = w.length;
    if (k < 2) return null;
    return {
      subcategory: kind,
      difficulty: 3,
      question: { latex: code, plainText: plain, instructionKey: 'q.test.minBranchTests' },
      data: { kind, body } satisfies TestData,
      answer: value(k),
      solutionSteps: [
        { k: 'test.allOutcomes', p: { n: allOuts.size }, tex: outsTex(allOuts) },
        ...w.map((i) => ({
          k: 'test.witness',
          tex: `\\mathtt{f}(${reps[i].xy.join(', ')}):\\; ${outsTex(reps[i].o)}`,
        })),
        { k: 'test.noFewer', p: { m: k - 1 }, tex: `${k - 1}` },
        { k: 'result', tex: String(k) },
      ],
      canonical: `${kind}|${JSON.stringify(body)}`,
    };
  }
  const tests: [number, number][] = [];
  for (let t = rng.int(1, 2); t > 0; t--) tests.push(rng.pick(DOMAIN));
  if (tests.length === 2 && tests[0].join() === tests[1].join()) return null;
  const rs = tests.map(([x, y]) => cover(body, x, y));
  const stmt = kind === 'statementCoverage';
  const got = new Set(rs.flatMap((r) => [...(stmt ? r.lines : r.outs)].map(String)));
  const n = stmt ? total : 2 * dec.length;
  if (got.size >= n) return null;
  const ans = percent(got.size, n);
  const set = (s: Set<string>) =>
    stmt
      ? [...s]
          .map(Number)
          .sort((a, b) => a - b)
          .join(', ')
      : outsTex(s);
  const testsTex = tests.map(([x, y]) => `\\mathtt{f}(${x}, ${y})`).join(',\\; ');
  return {
    subcategory: kind,
    difficulty: 3,
    question: {
      latex: `\\begin{array}{c}${code}\\\\[6pt]${testsTex}\\end{array}`,
      plainText: `${plain} — ${tests.map((t) => `f(${t.join(', ')})`).join(', ')}`,
      instructionKey: `q.test.${kind}`,
    },
    data: { kind, body, tests } satisfies TestData,
    answer: ans,
    solutionSteps: [
      ...rs.map((r, i) => ({
        k: stmt ? 'test.lines' : 'test.outcomes',
        p: { t: i + 1 },
        tex: `\\mathtt{f}(${tests[i].join(', ')}):\\; ${set(new Set([...(stmt ? r.lines : r.outs)].map(String)))}`,
      })),
      {
        k: stmt ? 'test.coveredLines' : 'test.coveredOutcomes',
        p: { k: got.size, n },
        tex: stmt ? `\\{${set(got)}\\}` : set(got),
      },
      { k: 'result', tex: `\\frac{${got.size}}{${n}} \\cdot 100 = ${ans.latex}` },
    ],
    canonical: `${kind}|${JSON.stringify(body)}|${tests
      .map((t) => t.join(','))
      .sort()
      .join(';')}`,
  };
}

// ------------------------------------------------------------------ level 4: decision tables
const CONDS: N[] = [
  'member',
  'coupon',
  'express',
  'weekend',
  ['>', 'total', 100],
  ['>=', 'age', 65],
  ['>', 'items', 5],
  ['<', 'days', 3],
];
const condVar = (c: N) => (typeof c === 'string' ? c : ((c as N[])[1] as string));
const condTex = (c: N) =>
  typeof c === 'string'
    ? mt(c)
    : `${mt((c as N[])[1] as string)} ${({ '>': '>', '>=': '\\ge', '<': '<' } as Record<string, string>)[(c as N[])[0] as string]} ${(c as N[])[2]}`;
function dTree(rng: Rng, conds: N[], depth: number): N[] {
  if (!conds.length || depth > 2 || (depth > 0 && rng.bool(0.3))) return [];
  const [c, ...rest] = conds;
  const then: N[] = [
    ['set', 'd', rng.bool(0.4) && depth > 0 ? ['+', 'd', rng.pick([5, 10])] : rng.pick([5, 10, 15, 20])],
  ];
  then.push(...dTree(rng, rest, depth + 1));
  const els = rng.bool(0.6) ? dTree(rng, rng.shuffle([...rest]), depth + 1) : [];
  return [['if', c, then, els]];
}
const ruleCols = (n: number) =>
  Array.from({ length: 2 ** n }, (_, j) => Array.from({ length: n }, (_, i) => ((j >> (n - 1 - i)) & 1) === 0));
/** an input value making each condition true / false */
const witness = (c: N, t: boolean): N =>
  typeof c === 'string'
    ? ['==', 1, t ? 1 : 0]
    : (c as N[])[0] === '<'
      ? t
        ? ((c as N[])[2] as number) - 1
        : (c as N[])[2]
      : (c as N[])[0] === '>'
        ? t
          ? ((c as N[])[2] as number) + 1
          : (c as N[])[2]
        : t
          ? (c as N[])[2]
          : ((c as N[])[2] as number) - 1;
function runDecision(code: N[], conds: N[], col: boolean[]) {
  const env = new Map<string, number | boolean>();
  conds.forEach((c, i) =>
    env.set(condVar(c), typeof c === 'string' ? col[i] : (evalE(witness(c, col[i]), new Map()) as number)),
  );
  const exec = (sts: N[]) => {
    for (const st of sts) {
      const s = st as N[];
      if (s[0] === 'var' || s[0] === 'set') env.set(s[1] as string, evalE(s[2], env));
      else exec((evalE(s[1], env) ? s[2] : s[3]) as N[]);
    }
  };
  exec(code);
  return { d: env.get('d') as number, free: env.get('free') as boolean };
}
function genDecision(rng: Rng, kind: 'decisionTable' | 'ruleCount'): Draft | null {
  const n = rng.int(2, 3);
  const conds = rng.shuffle([...CONDS]).slice(0, n);
  const tree = dTree(rng, rng.shuffle([...conds]), 0);
  // not is applied only to a yes/no condition (never to a comparison)
  const [a, b] = rng.shuffle([...conds]).sort((p, q) => Number(typeof q === 'string') - Number(typeof p === 'string'));
  const flags: N[] = [
    ['or', a, b],
    ['and', a, b],
  ];
  if (typeof b === 'string') flags.push(['and', a, ['not', b]]);
  if (typeof a === 'string') flags.push(['or', ['not', a], b]);
  const flag = rng.pick(flags);
  const code: N[] = [['var', 'd', 0], ...tree, ['var', 'free', flag]];
  const used = progLines(code).join('\n');
  if (!conds.every((c) => new RegExp(`\\b${condVar(c)}\\b`).test(used))) return null;
  const cols = ruleCols(n);
  const res = cols.map((col) => runDecision(code, conds, col));
  if (new Set(res.map((r) => r.d)).size < 2 || new Set(res.map((r) => r.free)).size < 2) return null;
  const ls = progLines(code);
  const head = cols.map((_, j) => `R_{${j + 1}}`);
  const steps: Step[] = cols.map((col, j) => ({
    k: 'test.rule',
    p: { r: j + 1 },
    tex: `${col.map(B).join(',\\, ')} \\Rightarrow ${mt('d')} = ${res[j].d},\\; ${mt('free')} = ${res[j].free ? '\\mathrm{true}' : '\\mathrm{false}'}`,
  }));
  const base = { subcategory: kind, difficulty: 4 as Difficulty };
  if (kind === 'decisionTable') {
    const cells: TableCell[][] = [
      ...conds.map((_, i) => cols.map((col) => ({ g: B(col[i]) }))),
      res.map((r) => ({
        a: { t: 'num' as const, d: 1, c: [String(r.d), '0', '0', '0'] as [string, string, string, string] },
      })),
      res.map((r) => ({ a: { t: 'tok' as const, v: r.free ? 'X' : '-' } })),
    ];
    const ans = tableAnswer(head, [...conds.map(condTex), mt('d'), mt('free')], cells, [
      ...res.map((r) => String(r.d)),
      ...res.map((r) => (r.free ? 'X' : '-')),
    ]);
    return {
      ...base,
      question: {
        latex: codeTex(ls),
        plainText: ls.map((l) => l.trim()).join(' | '),
        instructionKey: 'q.test.decisionTable',
      },
      data: { kind, body: code, conds } satisfies TestData,
      answer: ans,
      solutionSteps: [...steps, { k: 'result', tex: ans.latex }],
      canonical: `${kind}|${JSON.stringify(code)}|${JSON.stringify(conds)}`,
    };
  }
  const byD = rng.bool(0.6);
  const target: [string, number] = byD ? ['d', rng.pick(res).d] : ['free', 1];
  const hits = res.flatMap((r, j) => ((byD ? r.d === target[1] : r.free) ? [j] : []));
  if (hits.length === cols.length) return null;
  const tTex = byD ? `${mt('d')} = ${target[1]}` : `${mt('free')} = \\mathrm{true}`;
  return {
    ...base,
    question: {
      latex: `\\begin{array}{c}${codeTex(ls)}\\\\[6pt]${tTex}\\end{array}`,
      plainText: `${ls.map((l) => l.trim()).join(' | ')} — ${byD ? `d = ${target[1]}` : 'free = true'}`,
      instructionKey: 'q.test.ruleCount',
    },
    data: { kind, body: code, conds, target } satisfies TestData,
    answer: value(hits.length),
    solutionSteps: [
      ...steps,
      { k: 'test.matching', tex: hits.map((j) => `R_{${j + 1}}`).join(',\\; ') },
      { k: 'result', tex: String(hits.length) },
    ],
    canonical: `${kind}|${JSON.stringify(code)}|${JSON.stringify(conds)}|${target.join('=')}`,
  };
}

// ------------------------------------------------------------------ level 5: mutation testing
const fnOf = (body: N[]): N => [
  'fn',
  'f',
  [
    ['x', 0],
    ['y', 0],
  ],
  body,
];
function mutBody(rng: Rng): N[] {
  const E = (): N =>
    rng.pick<N>([
      ['-', 'x', 'y'],
      ['+', 'y', ['*', 2, 'x']],
      ['*', 'x', 'y'],
      ['+', 'x', rng.int(1, 5)],
      ['-', 'y', rng.int(1, 3)],
      ['+', 'x', 'y'],
      ['*', 2, 'y'],
    ]);
  const C = (): N =>
    rng.pick<N>([
      ['>', 'x', 'y'],
      ['>=', 'x', rng.int(2, 6)],
      ['<', 'y', rng.int(2, 6)],
      ['==', 'x', 'y'],
      ['>', ['+', 'x', 'y'], rng.int(6, 11)],
    ]);
  const t = rng.int(0, 2);
  if (t === 0)
    return [
      ['if', C(), [['ret', E()]], []],
      ['ret', E()],
    ];
  if (t === 1)
    return [
      ['var', 'r', E()],
      ['if', C(), [['set', 'r', ['+', 'r', E()]]], []],
      ['ret', 'r'],
    ];
  return [
    ['if', [rng.pick(['and', 'or']), C(), C()], [['ret', E()]], []],
    ['if', C(), [['ret', E()]], []],
    ['ret', E()],
  ];
}
/** every (path, replacement) the mutation operators allow: relational, arithmetic, logical, constant ±1 */
function mutationsOf(body: N[]): Mutant[] {
  const out: Mutant[] = [];
  const ROR = ['<', '<=', '>', '>=', '==', '!='];
  const AOR: Record<string, string[]> = { '+': ['-'], '-': ['+'], '*': ['+'] };
  const walk = (node: N, path: number[], inExpr: boolean) => {
    if (typeof node === 'number' && inExpr) {
      out.push({ path, to: node + 1 });
      if (node > 0) out.push({ path, to: node - 1 });
      return;
    }
    if (!Array.isArray(node)) return;
    const op = node[0];
    if (typeof op === 'string') {
      if (ROR.includes(op)) for (const r of ROR) if (r !== op) out.push({ path, to: [r, ...node.slice(1)] });
      if (op in AOR) for (const r of AOR[op]) out.push({ path, to: [r, ...node.slice(1)] });
      if (op === 'and' || op === 'or') out.push({ path, to: [op === 'and' ? 'or' : 'and', ...node.slice(1)] });
    }
    const st = typeof op === 'string' && ['var', 'set', 'ret', 'if'].includes(op) && !inExpr;
    node.forEach((child, i) => {
      if (i === 0 && typeof child === 'string') return;
      if (st && op === 'if' && (i === 2 || i === 3)) return walk(child, [...path, i], false);
      if (st && (op === 'var' || op === 'set') && i === 1) return;
      walk(child, [...path, i], st ? true : inExpr);
    });
  };
  body.forEach((s, i) => walk(s, [i], false));
  return out;
}
export function applyMut(body: N[], m: Mutant): N[] {
  const copy = JSON.parse(JSON.stringify(body)) as N[];
  let node: N[] = copy;
  for (const i of m.path.slice(0, -1)) node = node[i] as N[];
  node[m.path.at(-1)!] = m.to;
  return copy;
}
const evalFn = (body: N[], x: number, y: number) => cover(body, x, y).ret as number;
/** a sensible program: every decision goes both ways on 0–9, and neither part of an and/or makes the other redundant */
function sensible(body: N[]): boolean {
  const ifs = body.filter((s) => (s as N[])[0] === 'if').length;
  if (new Set(DOMAIN.flatMap(([x, y]) => [...cover(body, x, y).outs])).size !== 2 * ifs) return false;
  return body.every((s) => {
    const c = (s as N[])[0] === 'if' ? ((s as N[])[1] as N[]) : null;
    if (!c || (c[0] !== 'and' && c[0] !== 'or')) return true;
    const t = (e: N) =>
      DOMAIN.map(
        ([x, y]) =>
          evalE(
            e,
            new Map([
              ['x', x],
              ['y', y],
            ]),
          ) as boolean,
      );
    const a = t(c[1]);
    const b = t(c[2]);
    const aInB = a.every((v, i) => !v || b[i]);
    const bInA = b.every((v, i) => !v || a[i]);
    return !aInB && !bInA && a.some((v, i) => (c[0] === 'and' ? v && b[i] : !v && !b[i]));
  });
}
function genMutation(rng: Rng, kind: 'killingTests' | 'mutationScore'): Draft | null {
  const body = mutBody(rng);
  if (!sensible(body)) return null;
  const ms = rng.shuffle(mutationsOf(body));
  const orig = DOMAIN.map(([x, y]) => evalFn(body, x, y));
  const killers = (m: Mutant) => {
    const mb = applyMut(body, m);
    return DOMAIN.map(([x, y], i) => evalFn(mb, x, y) !== orig[i]);
  };
  const src = progLines([fnOf(body)]);
  const mutLine = (m: Mutant) => {
    const ml = progLines([fnOf(applyMut(body, m))]);
    const k = ml.findIndex((l, i) => l !== src[i]);
    return { from: src[k].trim(), to: ml[k].trim() };
  };
  const mTex = (m: Mutant, i: number) => {
    const { from, to } = mutLine(m);
    return `M_{${i + 1}}:\\; ${tt(from)} \\;\\to\\; ${tt(to)}`;
  };
  const call = ([x, y]: [number, number]) => `f(${x}, ${y})`;
  if (kind === 'killingTests') {
    const m = ms.find((q) => {
      const k = killers(q);
      return k.some(Boolean);
    });
    if (!m) return null;
    const kill = killers(m);
    const killIdx = DOMAIN.flatMap((_, i) => (kill[i] ? [i] : []));
    const surv = DOMAIN.flatMap((_, i) => (kill[i] ? [] : [i]));
    const nk = rng.int(1, Math.min(3, killIdx.length));
    const ns = rng.int(2, 4);
    if (surv.length < ns) return null;
    const pick = rng.shuffle([...rng.shuffle(killIdx).slice(0, nk), ...rng.shuffle(surv).slice(0, ns)]);
    const tests = pick.map((i) => DOMAIN[i]);
    const options: ChoiceOption[] = tests.map((t) => ({ tex: tt(call(t)), text: call(t) }));
    const ks = pick.flatMap((i, j) => (kill[i] ? [j] : []));
    const ans = multiAnswer(options, ks);
    const mb = applyMut(body, m);
    return {
      subcategory: kind,
      difficulty: 5,
      question: {
        latex: `\\begin{array}{c}${codeTex(src)}\\\\[6pt]${mTex(m, 0)}\\\\[6pt]${listTex(options)}\\end{array}`,
        plainText: `${src.map((l) => l.trim()).join(' | ')} — ${mutLine(m).from} → ${mutLine(m).to} — ${options.map((o) => o.text).join(' / ')}`,
        instructionKey: 'q.test.killingTests',
      },
      data: { kind, body, mutants: [m], tests } satisfies TestData,
      answer: ans,
      solutionSteps: [
        ...tests.map((t, j) => {
          const a = evalFn(body, ...t);
          const b = evalFn(mb, ...t);
          return {
            k: a !== b ? 'test.kills' : 'test.survives',
            p: { s: LETTER(j) },
            tex: `${mt('f')} = ${a},\\; M_{1} = ${b}`,
          };
        }),
        { k: 'result', tex: ans.latex },
      ],
      canonical: `${kind}|${JSON.stringify(body)}|${JSON.stringify(m)}|${tests
        .map((t) => t.join(','))
        .sort()
        .join(';')}`,
    };
  }
  const count = rng.int(3, 5);
  const chosen: Mutant[] = [];
  const lineSeen = new Set<string>();
  for (const m of ms) {
    const key = mutLine(m).to;
    if (lineSeen.has(key)) continue;
    lineSeen.add(key);
    chosen.push(m);
    if (chosen.length === count) break;
  }
  if (chosen.length < count) return null;
  const tests: [number, number][] = [];
  for (let t = rng.int(2, 3); t > 0; t--) tests.push(rng.pick(DOMAIN));
  if (new Set(tests.map((t) => t.join())).size !== tests.length) return null;
  const status = chosen.map((m) => {
    const kill = killers(m);
    if (!kill.some(Boolean)) return { s: 'equivalent' as const };
    const mb = applyMut(body, m);
    const t = tests.find((q) => evalFn(mb, ...q) !== evalFn(body, ...q));
    return t ? { s: 'killed' as const, t } : { s: 'survived' as const };
  });
  const killed = status.filter((s) => s.s === 'killed').length;
  const eq = status.filter((s) => s.s === 'equivalent').length;
  const denom = count - eq;
  if (denom < 2 || killed === denom || killed === 0) return null;
  const ans = percent(killed, denom);
  const steps: Step[] = chosen.map((m, i) => {
    const st = status[i];
    const mb = applyMut(body, m);
    if (st.s === 'equivalent')
      return { k: 'test.equivalent', p: { m: i + 1 }, tex: `${mt('f')}(x, y) = M_{${i + 1}}(x, y)` };
    if (st.s === 'killed')
      return {
        k: 'test.killed',
        p: { m: i + 1 },
        tex: `${tt(call(st.t))}:\\; ${evalFn(body, ...st.t)} \\ne ${evalFn(mb, ...st.t)}`,
      };
    return {
      k: 'test.survived',
      p: { m: i + 1 },
      tex: tests.map((t) => `${tt(call(t))}:\\; ${evalFn(body, ...t)} = ${evalFn(mb, ...t)}`).join(',\\; '),
    };
  });
  return {
    subcategory: kind,
    difficulty: 5,
    question: {
      latex: `\\begin{array}{c}${codeTex(src)}\\\\[6pt]\\begin{array}{l}${chosen.map(mTex).join(' \\\\ ')}\\end{array}\\\\[6pt]${tests.map((t) => tt(call(t))).join(',\\; ')}\\end{array}`,
      plainText: `${src.map((l) => l.trim()).join(' | ')} — ${chosen.map((m) => `${mutLine(m).from} → ${mutLine(m).to}`).join('; ')} — ${tests.map(call).join(', ')}`,
      instructionKey: 'q.test.mutationScore',
    },
    data: { kind, body, mutants: chosen, tests } satisfies TestData,
    answer: ans,
    solutionSteps: [...steps, { k: 'result', tex: `\\frac{${killed}}{${count} - ${eq}} \\cdot 100 = ${ans.latex}` }],
    canonical: `${kind}|${JSON.stringify(body)}|${chosen
      .map((m) => JSON.stringify(m))
      .sort()
      .join(';')}|${tests
      .map((t) => t.join(','))
      .sort()
      .join(';')}`,
  };
}

function draft(rng: Rng, L: Difficulty): Draft | null {
  const r = rng.next();
  switch (L) {
    case 1:
      return genPartition(rng, r < 0.45 ? 'partitionCount' : 'samePartition');
    case 2:
      return genBoundary(rng, r < 0.5 ? 'boundaryValues' : 'boundaryPick');
    case 3:
      return genCoverage(rng, r < 0.35 ? 'statementCoverage' : r < 0.7 ? 'branchCoverage' : 'minBranchTests');
    case 4:
      return genDecision(rng, r < 0.6 ? 'decisionTable' : 'ruleCount');
    case 5:
      return genMutation(rng, r < 0.5 ? 'killingTests' : 'mutationScore');
  }
}

// ================================================================== verify
/** partitions by scanning every integer of a window: a new partition starts where the output changes */
function scanParts(ranges: [number, number, number][]) {
  const lo = ranges[0][0] - 50;
  const hi = ranges.at(-1)![1] + 50;
  const outAt = (x: number) => {
    const r = ranges.find(([a, b]) => a <= x && x <= b);
    return r ? `v${r[2]}` : 'error';
  };
  const label = new Map<number, number>();
  let part = 0;
  for (let x = lo; x <= hi; x++) {
    if (x > lo && outAt(x) !== outAt(x - 1)) part++;
    label.set(x, part);
  }
  const bvals: number[] = [];
  for (let x = lo + 1; x <= hi; x++) if (label.get(x) !== label.get(x - 1)) bvals.push(x - 1, x);
  return { count: part + 1, label: (x: number) => label.get(x)!, bvals: [...new Set(bvals)].sort((a, b) => a - b) };
}
type Ins =
  | { op: 'set'; line: number; n: string; e: string[] }
  | { op: 'jf'; line: number; e: string[]; to: number }
  | { op: 'jmp'; to: number }
  | { op: 'ret'; line: number; e: string[] };
/** expression → postfix tokens */
function postfix(e: N): string[] {
  if (typeof e === 'number') return [`#${e}`];
  if (typeof e === 'string') return [`$${e}`];
  const [op, ...xs] = e as [string, ...N[]];
  return [...xs.flatMap(postfix), op];
}
function stackEval(code: string[], env: Record<string, number | boolean>): number | boolean {
  const st: (number | boolean)[] = [];
  for (const t of code) {
    if (t[0] === '#') st.push(Number(t.slice(1)));
    else if (t[0] === '$') st.push(env[t.slice(1)]);
    else if (t === 'not') st.push(!st.pop());
    else {
      const b = st.pop() as number;
      const a = st.pop() as number;
      const f: Record<string, () => number | boolean> = {
        '+': () => a + b,
        '-': () => a - b,
        '*': () => a * b,
        mod: () => a - b * Math.floor(a / b),
        '<': () => a < b,
        '<=': () => a <= b,
        '>': () => a > b,
        '>=': () => a >= b,
        '==': () => a === b,
        '!=': () => a !== b,
        and: () => Boolean(a) && Boolean(b),
        or: () => Boolean(a) || Boolean(b),
      };
      st.push(f[t]());
    }
  }
  return st[0];
}
function compile(body: N[]): { code: Ins[]; lines: number; decisions: number[] } {
  const code: Ins[] = [];
  let line = 0;
  const decs: number[] = [];
  const emit = (sts: N[]) => {
    for (const st of sts) {
      const s = st as N[];
      const ln = ++line;
      if (s[0] === 'var' || s[0] === 'set') code.push({ op: 'set', line: ln, n: s[1] as string, e: postfix(s[2]) });
      else if (s[0] === 'ret') code.push({ op: 'ret', line: ln, e: postfix(s[1]) });
      else if (s[0] === 'if') {
        decs.push(ln);
        const jf = { op: 'jf' as const, line: ln, e: postfix(s[1]), to: -1 };
        code.push(jf);
        emit(s[2] as N[]);
        const jmp = { op: 'jmp' as const, to: -1 };
        code.push(jmp);
        jf.to = code.length;
        emit(s[3] as N[]);
        jmp.to = code.length;
      } else {
        decs.push(ln);
        const top = code.length;
        const jf = { op: 'jf' as const, line: ln, e: postfix(s[1]), to: -1 };
        code.push(jf);
        emit(s[2] as N[]);
        code.push({ op: 'jmp', to: top });
        jf.to = code.length;
      }
    }
  };
  emit(body);
  return { code, lines: line, decisions: decs };
}
function vm(prog: Ins[], x: number, y: number) {
  const env: Record<string, number | boolean> = { x, y };
  const hit = new Set<number>();
  const outs = new Set<string>();
  let pc = 0;
  for (let steps = 0; pc < prog.length && steps < 5000; steps++) {
    const i = prog[pc];
    if (i.op === 'jmp') {
      pc = i.to;
      continue;
    }
    hit.add(i.line);
    if (i.op === 'set') {
      env[i.n] = stackEval(i.e, env);
      pc++;
    } else if (i.op === 'ret') return { hit, outs, ret: stackEval(i.e, env) };
    else {
      const c = Boolean(stackEval(i.e, env));
      outs.add(`${i.line}${c ? 'T' : 'F'}`);
      pc = c ? pc + 1 : i.to;
    }
  }
  throw new Error('no return');
}
const form = (ex: Exercise) => (ex.answer.value as { form?: Record<string, unknown> }).form ?? {};
const numForm = (ex: Exercise) => (form(ex).c as string[])[0];
const fracStr = (k: number, n: number) => {
  const g = gcd(100 * k, n);
  return n / g === 1 ? String((100 * k) / g) : `${(100 * k) / g}/${n / g}`;
};
/** run the code as shown (CS27 line interpreter) for each input; returns printed values */
function runShown(body: N[], inputs: [number, number][], mutant?: Mutant): number[] {
  const src = progLines([fnOf(mutant ? applyMut(body, mutant) : body)]);
  return interpret([...src, ...inputs.map(([x, y]) => `print(f(${x}, ${y}))`)]).printed;
}

export const testingEngine: CategoryEngine = {
  id: 'CS29',
  version: '1.0.0',
  subcategories: Object.keys(LEVEL),
  generate: (rng, opts) => draft(rng, opts.difficulty),
  verify(ex: Exercise) {
    const d = ex.data as TestData;
    const checks: [string, () => boolean][] = [['levelMatchesKind', () => LEVEL[d.kind] === ex.difficulty]];
    const opts = form(ex).options as ChoiceOption[] | undefined;
    if (opts)
      checks.push([
        'optionsDistinct',
        () => opts.length >= 2 && opts.length <= 8 && new Set(opts.map((o) => o.text)).size === opts.length,
      ]);
    if (d.ranges) {
      const sc = scanParts(d.ranges);
      checks.push(['specShown', () => ex.question.latex.includes(specTex(d.fn!, d.v!, d.ranges!))]);
      if (d.kind === 'partitionCount') checks.push(['scanCount', () => sc.count === valOf(ex)]);
      else if (d.kind === 'boundaryValues') checks.push(['scanBoundaries', () => sc.bvals.join() === seqOf(ex).join()]);
      else if (d.kind === 'samePartition')
        checks.push([
          'scanPairs',
          () => {
            const ks = d.pairs!.flatMap(([a, b], i) => (sc.label(a) === sc.label(b) ? [i] : []));
            return ks.length > 0 && ks.length < d.pairs!.length && ks.join() === (form(ex).ks as number[]).join();
          },
        ]);
      else
        checks.push([
          'scanPick',
          () => {
            const ks = d.values!.flatMap((x, i) => (sc.bvals.includes(x) ? [i] : []));
            return ks.length > 0 && ks.length < d.values!.length && ks.join() === (form(ex).ks as number[]).join();
          },
        ]);
    } else if (d.kind === 'statementCoverage' || d.kind === 'branchCoverage' || d.kind === 'minBranchTests') {
      const c = compile(d.body!);
      checks.push(['codeShown', () => ex.question.latex.includes(codeTex(covLines(d.body!).text))]);
      if (d.kind === 'minBranchTests')
        checks.push([
          'layeredUnions',
          () => {
            const sets = DOMAIN.map(([x, y]) => [...vm(c.code, x, y).outs].sort().join());
            const all = new Set(sets.flatMap((s) => s.split(',')));
            if (all.size !== 2 * c.decisions.length) return false;
            let layer = new Set(['']);
            for (let k = 1; k <= 5; k++) {
              const next = new Set<string>();
              for (const u of layer)
                for (const s of new Set(sets))
                  next.add([...new Set([...u.split(','), ...s.split(',')].filter(Boolean))].sort().join());
              if ([...next].some((u) => u.split(',').length === all.size)) return k === valOf(ex);
              layer = next;
            }
            return false;
          },
        ]);
      else
        checks.push([
          'jumpCode',
          () => {
            const runs = d.tests!.map(([x, y]) => vm(c.code, x, y));
            const stmt = d.kind === 'statementCoverage';
            const got = new Set(runs.flatMap((r) => [...(stmt ? r.hit : r.outs)].map(String)));
            const n = stmt ? c.lines : 2 * c.decisions.length;
            return got.size < n && numForm(ex) === fracStr(got.size, n);
          },
        ]);
    } else if (d.kind === 'decisionTable' || d.kind === 'ruleCount') {
      checks.push([
        'interpretShown',
        () => {
          const conds = d.conds!;
          const n = conds.length;
          const src = progLines(d.body!);
          const res = ruleCols(n).map((col) => {
            const decl = conds.map((c, i) =>
              typeof c === 'string'
                ? `var ${c} = ${col[i] ? '1 == 1' : '1 == 0'}`
                : `var ${condVar(c)} = ${rx(witness(c, col[i]))}`,
            );
            const out = interpret([
              ...decl,
              ...src,
              'print(d)',
              'if free:',
              '    print(1)',
              'else:',
              '    print(0)',
            ]).printed;
            return { d: out[0], free: out[1] === 1 };
          });
          if (d.kind === 'ruleCount') {
            const [what, v] = d.target!;
            return (
              valOf(ex) === res.filter((r) => (what === 'd' ? r.d === v : r.free)).length && valOf(ex) < res.length
            );
          }
          const cells = (form(ex).cells as { a?: { t: string; c?: string[]; v?: string } }[][]).slice(n);
          return (
            cells.length === 2 &&
            res.every((r, j) => cells[0][j].a!.c![0] === String(r.d) && cells[1][j].a!.v === (r.free ? 'X' : '-'))
          );
        },
      ]);
    } else {
      checks.push([
        'interpretMutants',
        () => {
          const body = d.body!;
          const orig = runShown(body, DOMAIN);
          if (d.kind === 'killingTests') {
            const m = d.mutants![0];
            const got = runShown(body, d.tests!, m);
            const want = runShown(body, d.tests!);
            const ks = got.flatMap((g, i) => (g !== want[i] ? [i] : []));
            return ks.length > 0 && ks.length < got.length && ks.join() === (form(ex).ks as number[]).join();
          }
          let killed = 0;
          let eq = 0;
          for (const m of d.mutants!) {
            const all = runShown(body, DOMAIN, m);
            if (all.every((v, i) => v === orig[i])) eq++;
            else {
              const t = runShown(body, d.tests!, m);
              const w = runShown(body, d.tests!);
              if (t.some((v, i) => v !== w[i])) killed++;
            }
          }
          return numForm(ex) === fracStr(killed, d.mutants!.length - eq);
        },
      ]);
    }
    return runChecks('testing-independent@1', checks);
  },
};
