// Algevia 3.1 Release K (D-73): CS16 software engineering and debugging — cyclomatic complexity (decisions and
// compound conditions), the number of control-flow paths, the output of a function with a seeded bug, and the
// test input that exposes the bug (multiple choice). The verifier recomputes from the structure by another route:
// complexity from the control-flow graph (E − N + 2), outputs from the specification and an independent replay.
import type { Rng } from '../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../math/common.ts';
import { choice, choiceOf, codeTex, mtt, optionsTex, valOf, value } from './common.ts';

export type Block =
  | { b: 'if'; c: number; k: number; and?: 'and' | 'or' }
  | { b: 'ifElse'; c: number; and?: 'and' | 'or' }
  | { b: 'ifElif'; c: number; c2: number }
  | { b: 'for'; c: number }
  | { b: 'while'; c: number; k: number }
  | { b: 'forIf'; c: number; k: number };
export type Task = 'sum' | 'max' | 'countPositive';
export type Bug = 'skipFirst' | 'skipLast' | 'initFirst' | 'initZero' | 'flipped' | 'geZero' | 'gtOne';
export interface SeData {
  kind: 'cyclomatic' | 'conditions' | 'paths' | 'buggyOutput' | 'failingTest';
  blocks?: Block[];
  task?: Task;
  bug?: Bug;
  input?: number[];
  inputs?: number[][];
  code: string[];
}
const SUB: Record<Difficulty, string> = {
  1: 'cyclomaticComplexity',
  2: 'cyclomaticComplexity',
  3: 'controlFlowPaths',
  4: 'debuggingOutput',
  5: 'debuggingTests',
};
const BUGS: Record<Task, Bug[]> = {
  sum: ['skipFirst', 'skipLast', 'initFirst'],
  max: ['initZero', 'flipped', 'skipLast'],
  countPositive: ['geZero', 'gtOne'],
};

const cond = (base: string, b: { and?: 'and' | 'or' }) => (b.and ? `${base} ${b.and} y < 10` : base);
function blockLines(b: Block): string[] {
  switch (b.b) {
    case 'if':
      return [`if ${cond(`x > ${b.c}`, b)}:`, `    y = y + ${b.k}`];
    case 'ifElse':
      return [`if ${cond(`x < ${b.c}`, b)}:`, '    y = y - 1', 'else:', '    y = y + 1'];
    case 'ifElif':
      return [`if x == ${b.c}:`, '    y = 0', `elif x > ${b.c2}:`, '    y = 1', 'else:', '    y = 2'];
    case 'for':
      return [`for i in range(${b.c}):`, '    y = y + i'];
    case 'while':
      return [`while x > ${b.c}:`, `    x = x - ${b.k}`];
    case 'forIf':
      return [`for i in range(${b.c}):`, `    if i % ${b.k} == 0:`, '        y = y + i'];
  }
}
export const programOf = (blocks: Block[]) => [
  'def f(x):',
  '    y = 0',
  ...blocks.flatMap(blockLines).map((l) => `    ${l}`),
  '    return y',
];
const decisions = (b: Block) => (b.b === 'ifElif' || b.b === 'forIf' ? 2 : 1);
const operators = (b: Block) => ('and' in b && b.and ? 1 : 0);
const branches = (b: Block) => (b.b === 'ifElif' ? 3 : 2);

export function taskLines(task: Task, bug: Bug | null): string[] {
  const is = (x: Bug) => bug === x;
  if (task === 'sum')
    return [
      'def f(a):',
      is('initFirst') ? '    total = a[0]' : '    total = 0',
      is('skipFirst')
        ? '    for i in range(1, len(a)):'
        : is('skipLast')
          ? '    for i in range(len(a) - 1):'
          : '    for i in range(len(a)):',
      '        total = total + a[i]',
      '    return total',
    ];
  if (task === 'max')
    return [
      'def f(a):',
      is('initZero') ? '    m = 0' : '    m = a[0]',
      is('skipLast') ? '    for x in a[:-1]:' : '    for x in a:',
      is('flipped') ? '        if x < m:' : '        if x > m:',
      '            m = x',
      '    return m',
    ];
  return [
    'def f(a):',
    '    c = 0',
    '    for x in a:',
    is('geZero') ? '        if x >= 0:' : is('gtOne') ? '        if x > 1:' : '        if x > 0:',
    '            c = c + 1',
    '    return c',
  ];
}
/** Runs the (possibly buggy) function: the accumulator after its initialisation and after each iteration. */
export function trace(task: Task, bug: Bug | null, a: number[]): number[] {
  const out: number[] = [];
  if (task === 'sum') {
    let total = bug === 'initFirst' ? a[0] : 0;
    out.push(total);
    const lo = bug === 'skipFirst' ? 1 : 0;
    const hi = bug === 'skipLast' ? a.length - 1 : a.length;
    for (let i = lo; i < hi; i++) out.push((total += a[i]));
  } else if (task === 'max') {
    let m = bug === 'initZero' ? 0 : a[0];
    out.push(m);
    for (const x of bug === 'skipLast' ? a.slice(0, -1) : a) {
      if (bug === 'flipped' ? x < m : x > m) m = x;
      out.push(m);
    }
  } else {
    let c = 0;
    out.push(c);
    for (const x of a) {
      if (bug === 'geZero' ? x >= 0 : bug === 'gtOne' ? x > 1 : x > 0) c++;
      out.push(c);
    }
  }
  return out;
}
const result = (task: Task, bug: Bug | null, a: number[]) => trace(task, bug, a).at(-1)!;
/** The specification, written directly (the verifier's route). */
export const spec = (task: Task, a: number[]) =>
  task === 'sum' ? a.reduce((s, v) => s + v, 0) : task === 'max' ? Math.max(...a) : a.filter((v) => v > 0).length;
const listTex = (a: number[]) => `[${a.join(', ')}]`;
const VAR: Record<Task, string> = { sum: 'total', max: 'm', countPositive: 'c' };

function randomList(rng: Rng, task: Task): number[] {
  const n = rng.int(4, 6);
  return Array.from({ length: n }, () =>
    task === 'countPositive' ? rng.int(-3, 4) : task === 'max' && rng.bool(0.3) ? rng.int(-9, -1) : rng.int(-9, 9),
  );
}

function draft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const base = { subcategory: SUB[L], difficulty: L };
  if (L <= 3) {
    const kinds: Block['b'][] =
      L === 3 ? ['if', 'ifElse', 'ifElif'] : ['if', 'ifElse', 'ifElif', 'for', 'while', 'forIf'];
    const count = rng.int(2, 4);
    const blocks: Block[] = Array.from({ length: count }, (): Block => {
      const b = rng.pick(kinds);
      const c = rng.int(1, 9);
      const and = L === 2 && rng.bool(0.6) ? rng.pick(['and', 'or'] as const) : undefined;
      if (b === 'if') return { b, c, k: rng.int(1, 5), ...(and ? { and } : {}) };
      if (b === 'ifElse') return { b, c, ...(and ? { and } : {}) };
      if (b === 'ifElif') return { b, c, c2: c + rng.int(1, 5) };
      if (b === 'for') return { b, c: rng.int(2, 9) };
      if (b === 'while') return { b, c, k: rng.int(1, 3) };
      return { b, c: rng.int(3, 9), k: rng.int(2, 3) };
    });
    if (L === 2 && !blocks.some((b) => operators(b) > 0)) return null;
    const code = programOf(blocks);
    const d = blocks.reduce((s, b) => s + decisions(b), 0);
    const o = blocks.reduce((s, b) => s + operators(b), 0);
    const kind = L === 1 ? 'cyclomatic' : L === 2 ? 'conditions' : 'paths';
    const key = (s: string) => s.trim().split(/[\s(:]/)[0];
    const decisionWords = code.filter((l) => /^\s*(if|elif|for|while)\b/.test(l)).map(key);
    let steps: Step[];
    let answer: number;
    if (L === 3) {
      const factors = blocks.map(branches);
      answer = factors.reduce((p, f) => p * f, 1);
      steps = [
        { k: 'se.branches', tex: factors.join(' \\cdot ') },
        { k: 'result', tex: `${answer}` },
      ];
    } else {
      answer = d + o + 1;
      steps = [
        { k: 'se.decisions', p: { d }, tex: decisionWords.map(mtt).join(',\\; ') },
        ...(L === 2
          ? [
              {
                k: 'se.operators',
                p: { o },
                tex: blocks
                  .filter((b) => operators(b))
                  .map((b) => mtt((b as { and: string }).and))
                  .join(',\\; '),
              },
            ]
          : []),
        { k: 'result', tex: L === 2 ? `M = ${d} + ${o} + 1 = ${answer}` : `M = ${d} + 1 = ${answer}` },
      ];
    }
    return {
      ...base,
      question: {
        latex: codeTex(code),
        plainText: code.map((l) => l.trim()).join(' | '),
        instructionKey: `q.se.${kind}`,
      },
      data: { kind, blocks, code } satisfies SeData,
      answer: value(answer),
      solutionSteps: steps,
      canonical: `${kind}|${JSON.stringify(blocks)}`,
    };
  }
  const task = rng.pick(['sum', 'max', 'countPositive'] as const);
  const bug = rng.pick(BUGS[task]);
  const code = taskLines(task, bug);
  if (L === 4) {
    const a = randomList(rng, task);
    const got = result(task, bug, a);
    const want = spec(task, a);
    if (got === want) return null;
    return {
      ...base,
      question: {
        latex: `\\begin{array}{c}${codeTex(code)}\\\\[6pt] a = ${listTex(a)}\\end{array}`,
        plainText: `${code.map((l) => l.trim()).join(' | ')} — a = ${listTex(a)}`,
        instructionKey: `q.dbg.output.${task}`,
      },
      data: { kind: 'buggyOutput', task, bug, input: a, code } satisfies SeData,
      answer: value(got),
      solutionSteps: [
        { k: 'dbg.trace', p: { v: VAR[task] }, tex: `${mtt(VAR[task])}: ${trace(task, bug, a).join(' \\to ')}` },
        { k: 'dbg.expected', tex: `${got} \\neq ${want}` },
        { k: 'result', tex: `${got}` },
      ],
      canonical: `out|${task}|${bug}|${a.join(',')}`,
    };
  }
  const failing: number[][] = [];
  const passing: number[][] = [];
  for (let t = 0; t < 40 && (failing.length < 1 || passing.length < 3); t++) {
    const a = randomList(rng, task);
    (result(task, bug, a) === spec(task, a) ? passing : failing).push(a);
  }
  if (failing.length < 1 || passing.length < 3) return null;
  const inputs = rng.shuffle([failing[0], ...passing.slice(0, 3)]);
  const k = inputs.indexOf(failing[0]);
  const options = inputs.map((a) => ({ tex: listTex(a), text: listTex(a) }));
  if (new Set(options.map((o) => o.text)).size < 4) return null;
  return {
    ...base,
    question: {
      latex: `\\begin{array}{c}${codeTex(code)}\\\\[6pt]${optionsTex(options)}\\end{array}`,
      plainText: `${code.map((l) => l.trim()).join(' | ')} — ${options.map((o) => o.text).join(' / ')}`,
      instructionKey: `q.dbg.test.${task}`,
    },
    data: { kind: 'failingTest', task, bug, inputs, code } satisfies SeData,
    answer: choice(options, k),
    solutionSteps: [
      ...inputs.map((a, i) => {
        const got = result(task, bug, a);
        const want = spec(task, a);
        return {
          k: 'dbg.test',
          p: { i: i + 1 },
          tex: `f(${listTex(a)}) = ${got} ${got === want ? '=' : '\\neq'} ${want}`,
        };
      }),
      { k: 'result', tex: options[k].tex },
    ],
    canonical: `test|${task}|${bug}|${inputs.map((a) => a.join(',')).join(';')}`,
  };
}

/** Cyclomatic complexity from the control-flow graph: E − N + 2 (one connected component). A compound condition
 * becomes one decision node per operand (short-circuit evaluation); straight-line statements add a node and an
 * edge each and are left out. `open` counts the edges waiting for the next node. */
export function cfgComplexity(blocks: Block[]): number {
  let nodes = 1; // entry
  let edges = 0;
  let open = 1;
  const enter = () => {
    nodes++;
    edges += open;
    open = 0;
  };
  for (const b of blocks) {
    if (b.b === 'if' || b.b === 'ifElse') {
      const ops = b.and ? 2 : 1;
      enter();
      for (let i = 1; i < ops; i++) {
        nodes++;
        edges++;
      }
      // ops decision nodes have 2·ops exits; ops − 1 of them lead to the next operand
      const intoBody = b.and === 'or' ? ops : 1;
      const falses = ops + 1 - intoBody;
      nodes++;
      edges += intoBody;
      if (b.b === 'ifElse') {
        nodes++;
        edges += falses;
        open = 2;
      } else open = 1 + falses;
    } else if (b.b === 'ifElif') {
      enter();
      nodes += 4; // first body, second test, second body, else body
      edges += 4;
      open = 3;
    } else if (b.b === 'for' || b.b === 'while') {
      enter();
      nodes++; // body
      edges += 2; // into the body and back to the header
      open = 1;
    } else {
      enter(); // loop header
      nodes += 2; // the if and its body
      edges += 4; // header → if, if → body, if false → header, body → header
      open = 1;
    }
  }
  enter(); // exit
  return edges - nodes + 2;
}
export const softwareEngineeringEngine: CategoryEngine = {
  id: 'CS16',
  version: '1.0.0',
  subcategories: [...new Set(Object.values(SUB))],
  generate: draft,
  verify(ex: Exercise) {
    const d = ex.data as SeData;
    const checks: [string, () => boolean][] = [];
    if (d.blocks) {
      checks.push(['codeMatchesData', () => programOf(d.blocks!).join('\n') === d.code.join('\n')]);
      if (d.kind === 'paths') {
        // every branch combination, enumerated
        const counts = d.blocks.map(branches);
        let paths = 0;
        const walk = (i: number) =>
          i === counts.length ? paths++ : [...Array(counts[i]).keys()].forEach(() => walk(i + 1));
        walk(0);
        checks.push(['pathsEnumerated', () => paths === valOf(ex)]);
      } else checks.push(['controlFlowGraph', () => cfgComplexity(d.blocks!) === valOf(ex)]);
    } else {
      checks.push(['codeMatchesData', () => taskLines(d.task!, d.bug!).join('\n') === d.code.join('\n')]);
      if (d.kind === 'buggyOutput')
        checks.push(
          ['replayed', () => result(d.task!, d.bug!, d.input!) === valOf(ex)],
          ['bugVisible', () => spec(d.task!, d.input!) !== valOf(ex)],
        );
      else
        checks.push([
          'onlyOneFails',
          () => {
            const fails = d.inputs!.map((a) => result(d.task!, d.bug!, a) !== spec(d.task!, a));
            return fails.filter(Boolean).length === 1 && fails[choiceOf(ex)];
          },
        ]);
    }
    return runChecks('cfg-spec-replay@1', checks);
  },
};
