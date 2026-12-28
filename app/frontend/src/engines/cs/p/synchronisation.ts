// Algevia 3.5 Release P (D-78): CS22 synchronisation and deadlock.
// Levels: 1 a counting semaphore traced through wait/signal (its final value, or which processes are blocked);
// 2 the critical-section properties of five textbook protocols (multiple selection), and a step-by-step trace of
// Peterson's algorithm or strict alternation under a given schedule (table: next lines and shared variables);
// 3 deadlock in a resource-allocation graph with single-instance resources (which processes are deadlocked, with a
// diagram); 4 the Banker's algorithm: the Need matrix (table) or whether the state is safe (choice); 5 the safe
// sequence found by "the lowest-numbered process that can finish" (order), or the outcome of a request (choice).
// Answer forms: value, multi, table, choice, order. Verification takes another route each time: a semaphore whose
// value may go negative (1), a per-protocol truth table and a second interpreter that also checks mutual exclusion
// (2), cycle analysis of the wait-for graph instead of graph reduction (3), Max = Allocation + Need cell by cell and
// safety by trying every order of the processes (4, 5).
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import type { GraphDiagram } from '../../../core/diagram.ts';
import { runChecks, type CategoryEngine, type Draft } from '../../math/common.ts';
import { choice, choiceOf, codeTex, optionsTex, valOf, value } from '../common.ts';
import { listTex, multiAnswer, orderAnswer, tableAnswer, type ChoiceOption, type TableCell } from '../forms.ts';

export type Protocol = 'alternation' | 'peterson' | 'tas' | 'cas' | 'tasArray';
export type SyncData =
  | { kind: 'semaphore'; ask: 'value' | 'blocked'; s0: number; n: number; ops: [number, 'w' | 's'][] }
  | { kind: 'properties'; protocol: Protocol }
  | { kind: 'trace'; protocol: 'peterson' | 'alternation'; turn0: number; sched: number[] }
  | { kind: 'rag'; n: number; m: number; hold: number[]; req: number[][]; diagram: GraphDiagram }
  | {
      kind: 'banker';
      ask: 'need' | 'safe' | 'sequence' | 'request';
      alloc: number[][];
      max: number[][];
      avail: number[];
      req?: [number, number[]];
    };

const P = (i: number) => `P_{${i}}`;
const R = (i: number) => `R_{${i}}`;
const stack = (parts: string[]) => `\\begin{array}{l}${parts.join(' \\\\[6pt] ')}\\end{array}`;
const grid = (cells: string[], per: number) => {
  const rows: string[] = [];
  for (let i = 0; i < cells.length; i += per) rows.push(cells.slice(i, i + per).join(' & '));
  return `\\begin{array}{${'l'.repeat(per)}}${rows.join(' \\\\ ')}\\end{array}`;
};
const setTex = (xs: string[]) => (xs.length ? `\\{${xs.join(', ')}\\}` : '\\varnothing');
const numCell = (n: number): TableCell => ({ a: { t: 'num', d: 1, c: [String(n), '0', '0', '0'] } });
const tokCell = (v: string, alts?: string[]): TableCell => ({ a: alts ? { t: 'tok', v, alts } : { t: 'tok', v } });

// ------------------------------------------------------------------ L1 semaphore
const queueTex = (q: number[]) => (q.length ? `Q = [${q.map(P).join(', ')}]` : 'Q = [\\,]');
export function semaphoreRun(s0: number, ops: [number, 'w' | 's'][]) {
  let s = s0;
  const q: number[] = [];
  const steps: Step[] = [];
  let blocks = 0;
  let wakes = 0;
  for (const [p, o] of ops) {
    if (q.includes(p)) return null; // a blocked process issues nothing
    if (o === 'w') {
      if (s > 0) {
        steps.push({ k: 'sync.wait', p: { p }, tex: `S = ${s} - 1 = ${s - 1}` });
        s--;
      } else {
        q.push(p);
        blocks++;
        steps.push({ k: 'sync.block', p: { p }, tex: `S = 0,\\; ${queueTex(q)}` });
      }
    } else if (q.length) {
      const w = q.shift()!;
      wakes++;
      steps.push({ k: 'sync.wake', p: { p, q: w }, tex: `S = ${s},\\; ${queueTex(q)}` });
    } else {
      steps.push({ k: 'sync.signal', p: { p }, tex: `S = ${s} + 1 = ${s + 1}` });
      s++;
    }
  }
  return { s, q, steps, blocks, wakes };
}
const opTex = ([p, o]: [number, 'w' | 's']) => `${P(p)}{:}\\ \\mathtt{${o === 'w' ? 'wait' : 'signal'}}(S)`;

function genSemaphore(rng: Rng, ask: 'value' | 'blocked'): Draft | null {
  const n = rng.int(3, 4);
  const s0 = rng.int(0, 2);
  const len = rng.int(6, 9);
  const ops: [number, 'w' | 's'][] = [];
  const blocked = new Set<number>();
  let s = s0;
  const q: number[] = [];
  for (let i = 0; i < len; i++) {
    const free = Array.from({ length: n }, (_, k) => k + 1).filter((k) => !blocked.has(k));
    if (!free.length) return null;
    const p = rng.pick(free);
    const o = rng.bool(q.length ? 0.4 : 0.6) ? 'w' : 's';
    ops.push([p, o]);
    if (o === 'w') {
      if (s > 0) s--;
      else {
        blocked.add(p);
        q.push(p);
      }
    } else if (q.length) blocked.delete(q.shift()!);
    else s++;
  }
  const run = semaphoreRun(s0, ops);
  if (!run || !run.blocks || !run.wakes) return null;
  if (ask === 'blocked' && (!run.q.length || run.q.length === n)) return null;
  const head = [
    `S = ${s0}`,
    grid(
      ops.map((op, i) => `${i + 1}.\\; ${opTex(op)}`),
      3,
    ),
  ];
  let answer;
  const steps = [...run.steps];
  if (ask === 'value') {
    answer = value(run.s);
    steps.push({ k: 'result', tex: `S = ${run.s}` });
  } else {
    const opts = Array.from({ length: n }, (_, k) => ({ tex: P(k + 1), text: `P${k + 1}` }));
    answer = multiAnswer(
      opts,
      [...run.q].sort((a, b) => a - b).map((k) => k - 1),
    );
    head.push(listTex(opts));
    steps.push({ k: 'result', tex: answer.latex });
  }
  const sub = ask === 'value' ? 'semaphoreValue' : 'semaphoreBlocked';
  return {
    subcategory: sub,
    difficulty: 1,
    question: {
      latex: stack(head),
      plainText: `S = ${s0}; ${ops.map(([p, o]) => `P${p}: ${o === 'w' ? 'wait' : 'signal'}(S)`).join(', ')}`,
      instructionKey: `q.sync.${sub}`,
    },
    data: { kind: 'semaphore', ask, s0, n, ops } satisfies SyncData,
    answer,
    solutionSteps: steps,
    canonical: `semaphore|${ask}|${s0}|${n}|${ops.map(([p, o]) => `${p}${o}`).join(',')}`,
    handwritingCells: steps.length * 3,
  };
}

// ------------------------------------------------------------------ L2 critical-section protocols
export const PROTOCOL_CODE: Record<Protocol, string[]> = {
  alternation: [
    'while (true) {',
    '    while (turn != i) ;',
    '    /* critical section */',
    '    turn = j;',
    '    /* remainder section */',
    '}',
  ],
  peterson: [
    'while (true) {',
    '    flag[i] = true;',
    '    turn = j;',
    '    while (flag[j] && turn == j) ;',
    '    /* critical section */',
    '    flag[i] = false;',
    '    /* remainder section */',
    '}',
  ],
  tas: [
    'while (true) {',
    '    while (test_and_set(&lock)) ;',
    '    /* critical section */',
    '    lock = false;',
    '    /* remainder section */',
    '}',
  ],
  cas: [
    'while (true) {',
    '    while (compare_and_swap(&lock, 0, 1) != 0) ;',
    '    /* critical section */',
    '    lock = 0;',
    '    /* remainder section */',
    '}',
  ],
  tasArray: [
    'while (true) {',
    '    waiting[i] = true;',
    '    key = true;',
    '    while (waiting[i] && key)',
    '        key = test_and_set(&lock);',
    '    waiting[i] = false;',
    '    /* critical section */',
    '    j = (i + 1) % n;',
    '    while ((j != i) && !waiting[j])',
    '        j = (j + 1) % n;',
    '    if (j == i)',
    '        lock = false;',
    '    else',
    '        waiting[j] = false;',
    '    /* remainder section */',
    '}',
  ],
};
const PROTOCOLS: Protocol[] = ['alternation', 'peterson', 'tas', 'cas', 'tasArray'];
/** [mutual exclusion, progress, bounded waiting] (textbook results) */
const HOLDS: Record<Protocol, [boolean, boolean, boolean]> = {
  alternation: [true, false, true],
  peterson: [true, true, true],
  tas: [true, true, false],
  cas: [true, true, false],
  tasArray: [true, true, true],
};
export const PROPS: ChoiceOption[] = [
  { tex: '\\text{mutual exclusion}', text: 'mutual exclusion' },
  { tex: '\\text{progress}', text: 'progress' },
  { tex: '\\text{bounded waiting}', text: 'bounded waiting' },
];
const PROP_KEY = ['Me', 'Progress', 'Bounded'];

function genProperties(rng: Rng): Draft {
  const protocol = rng.pick(PROTOCOLS);
  const h = HOLDS[protocol];
  const ks = [0, 1, 2].filter((i) => h[i]);
  const answer = multiAnswer(PROPS, ks);
  const steps: Step[] = h.map((ok, i) => ({
    k: `sync.${protocol}${PROP_KEY[i]}`,
    tex: `\\mathrm{(${'ABC'[i]})}\\; ${ok ? '\\checkmark' : '\\times'}`,
  }));
  steps.push({ k: 'result', tex: answer.latex });
  return {
    subcategory: 'criticalSection',
    difficulty: 2,
    question: {
      latex: stack([codeTex(PROTOCOL_CODE[protocol]), listTex(PROPS)]),
      plainText: `Which critical-section properties does this protocol satisfy? ${PROTOCOL_CODE[protocol].map((l) => l.trim()).join(' ')}`,
      instructionKey: `q.sync.criticalSection`,
    },
    data: { kind: 'properties', protocol } satisfies SyncData,
    answer,
    solutionSteps: steps,
    canonical: `properties|${protocol}`,
    handwritingCells: 8,
  };
}

/** Peterson: 1 flag[i]=true 2 turn=j 3 while 4 CS 5 flag[i]=false 6 remainder; alternation: 1 while 2 CS 3 turn=j
 * 4 remainder. */
export const TRACE_CODE: Record<'peterson' | 'alternation', string[]> = {
  peterson: [
    'flag[i] = true;',
    'turn = j;',
    'while (flag[j] && turn == j) ;',
    'critical_section();',
    'flag[i] = false;',
    'remainder_section();',
  ],
  alternation: ['while (turn != i) ;', 'critical_section();', 'turn = j;', 'remainder_section();'],
};
const traceCode = (p: 'peterson' | 'alternation') => TRACE_CODE[p].map((l, i) => `${i + 1}  ${l}`);
interface TState {
  line: [number, number];
  turn: number;
  flag: [boolean, boolean];
}
/** Generator: one line per schedule entry. Returns the states and, per entry, the kind of step. */
function traceRun(d: { protocol: 'peterson' | 'alternation'; turn0: number; sched: number[] }) {
  const s: TState = { line: [1, 1], turn: d.turn0, flag: [false, false] };
  const steps: Step[] = [];
  let spins = 0;
  let entries = 0;
  const pet = d.protocol === 'peterson';
  d.sched.forEach((i, idx) => {
    const j = 1 - i;
    const line = s.line[i];
    let k = 'sync.run';
    if (pet) {
      if (line === 1) s.flag[i] = true;
      else if (line === 2) s.turn = j;
      else if (line === 5) s.flag[i] = false;
      if (line === 3) {
        if (s.flag[j] && s.turn === j) {
          k = 'sync.spin';
          spins++;
        } else {
          k = 'sync.pass';
          entries++;
          s.line[i] = 4;
        }
      } else s.line[i] = line === 6 ? 1 : line + 1;
    } else {
      if (line === 3) s.turn = j;
      if (line === 1) {
        if (s.turn !== i) {
          k = 'sync.spin';
          spins++;
        } else {
          k = 'sync.pass';
          entries++;
          s.line[i] = 2;
        }
      } else s.line[i] = line === 4 ? 1 : line + 1;
    }
    const flags = pet ? `,\\ \\mathtt{flag} = (\\mathtt{${s.flag[0]}}, \\mathtt{${s.flag[1]}})` : '';
    steps.push({
      k,
      p: { i: idx + 1, p: i, line },
      tex: `(${s.line[0]}, ${s.line[1]}),\\ \\mathtt{turn} = ${s.turn}${flags}`,
    });
  });
  return { s, steps, spins, entries };
}

function genTrace(rng: Rng): Draft | null {
  const protocol = rng.bool(0.6) ? 'peterson' : 'alternation';
  const turn0 = rng.int(0, 1);
  const len = rng.int(8, 12);
  const sched: number[] = [];
  let cur = rng.int(0, 1);
  for (let i = 0; i < len; i++) {
    if (rng.bool(0.45)) cur = 1 - cur;
    sched.push(cur);
  }
  const d = { protocol, turn0, sched } as const;
  const run = traceRun(d);
  if (!run.spins || !run.entries || sched.every((x) => x === sched[0])) return null;
  const rows = ['\\mathrm{line}(P_{0})', '\\mathrm{line}(P_{1})', '\\mathtt{turn}'];
  const cells: TableCell[][] = [[numCell(run.s.line[0])], [numCell(run.s.line[1])], [numCell(run.s.turn)]];
  const text = [String(run.s.line[0]), String(run.s.line[1]), String(run.s.turn)];
  if (protocol === 'peterson')
    for (const k of [0, 1]) {
      rows.push(`\\mathtt{flag[${k}]}`);
      const f = run.s.flag[k];
      cells.push([tokCell(String(f), [f ? '1' : '0'])]);
      text.push(String(f));
    }
  const answer = tableAnswer(['\\mathrm{value}'], rows, cells, text);
  const steps = [...run.steps, { k: 'result', tex: answer.latex }];
  return {
    subcategory: 'protocolTrace',
    difficulty: 2,
    question: {
      latex: stack([
        codeTex(traceCode(protocol)),
        `\\mathtt{turn} = ${turn0};\\quad \\sigma = (${sched.map(P).join(', ')})`,
      ]),
      plainText: `${protocol === 'peterson' ? 'Peterson' : 'Strict alternation'}; turn = ${turn0}; schedule ${sched.map((x) => `P${x}`).join(' ')}`,
      instructionKey: `q.sync.protocolTrace`,
    },
    data: { kind: 'trace', protocol, turn0, sched } satisfies SyncData,
    answer,
    solutionSteps: steps,
    canonical: `trace|${protocol}|${turn0}|${sched.join('')}`,
    handwritingCells: steps.length * 4,
  };
}

/** Verifier's interpreter: each line is a function of the shared state; also checks mutual exclusion throughout. */
export function traceReplay(d: { protocol: 'peterson' | 'alternation'; turn0: number; sched: number[] }) {
  type S = { pc: number[]; turn: number; flag: boolean[] };
  const st: S = { pc: [1, 1], turn: d.turn0, flag: [false, false] };
  const go = (i: number, to: number) => (st.pc[i] = to);
  const pet: Record<number, (i: number) => void> = {
    1: (i) => ((st.flag[i] = true), go(i, 2)),
    2: (i) => ((st.turn = 1 - i), go(i, 3)),
    3: (i) => go(i, st.flag[1 - i] && st.turn === 1 - i ? 3 : 4),
    4: (i) => go(i, 5),
    5: (i) => ((st.flag[i] = false), go(i, 6)),
    6: (i) => go(i, 1),
  };
  const alt: Record<number, (i: number) => void> = {
    1: (i) => go(i, st.turn === i ? 2 : 1),
    2: (i) => go(i, 3),
    3: (i) => ((st.turn = 1 - i), go(i, 4)),
    4: (i) => go(i, 1),
  };
  const table = d.protocol === 'peterson' ? pet : alt;
  const cs = d.protocol === 'peterson' ? 4 : 2;
  let exclusive = true;
  for (const i of d.sched) {
    table[st.pc[i]](i);
    if (st.pc[0] === cs && st.pc[1] === cs) exclusive = false;
  }
  return { ...st, exclusive };
}

// ------------------------------------------------------------------ L3 resource-allocation graph
/** Generator: graph reduction (single instances); the processes left over are deadlocked. */
function reduce(n: number, hold: number[], req: number[][]) {
  const holder = [...hold];
  const done = new Set<number>();
  const steps: Step[] = [];
  for (;;) {
    let p = -1;
    for (let i = 0; i < n && p < 0; i++) if (!done.has(i) && req[i].every((r) => holder[r] < 0)) p = i;
    if (p < 0) break;
    done.add(p);
    holder.forEach((h, r) => h === p && (holder[r] = -1));
    const free = holder.map((h, r) => (h < 0 ? R(r + 1) : '')).filter(Boolean);
    steps.push({ k: 'sync.reduce', p: { p: p + 1 }, tex: `\\mathrm{free} = ${setTex(free)}` });
  }
  const left = Array.from({ length: n }, (_, i) => i).filter((i) => !done.has(i));
  if (left.length) {
    const waits = [...new Set(left.flatMap((i) => req[i].map((r) => `${P(i + 1)} \\to ${P(holder[r] + 1)}`)))];
    steps.push({ k: 'sync.cycle', tex: waits.join(',\\; ') });
  }
  return { left, steps };
}
/** Verifier: wait-for graph; the processes on a cycle, and those that can reach one. */
export function waitFor(n: number, hold: number[], req: number[][]) {
  const adj = Array.from({ length: n }, (_, i) => req[i].map((r) => hold[r]).filter((h) => h >= 0));
  const reach = (from: number) => {
    const seen = new Set<number>();
    const todo = [...adj[from]];
    while (todo.length) {
      const x = todo.pop()!;
      if (!seen.has(x)) {
        seen.add(x);
        todo.push(...adj[x]);
      }
    }
    return seen;
  };
  const reachOf = Array.from({ length: n }, (_, i) => reach(i));
  const onCycle = Array.from({ length: n }, (_, i) => i).filter((i) => reachOf[i].has(i));
  const stuck = Array.from({ length: n }, (_, i) => i).filter((i) => onCycle.some((c) => c === i || reachOf[i].has(c)));
  return { onCycle, stuck };
}

function genRag(rng: Rng, deadlock: boolean): Draft | null {
  const n = rng.int(3, 5);
  const m = rng.int(3, 5);
  if (n + m > 9) return null;
  const hold = Array.from({ length: m }, () => (rng.bool(0.85) ? rng.int(0, n - 1) : -1));
  const req = Array.from({ length: n }, (_, p) => {
    const cand = rng.shuffle(Array.from({ length: m }, (_, r) => r).filter((r) => hold[r] >= 0 && hold[r] !== p));
    return cand.slice(0, rng.int(0, Math.min(2, cand.length))).sort((a, b) => a - b);
  });
  const nEdges = hold.filter((h) => h >= 0).length + req.flat().length;
  if (nEdges < n + 1) return null;
  const { left, steps } = reduce(n, hold, req);
  const wf = waitFor(n, hold, req);
  if (wf.onCycle.length !== wf.stuck.length) return null; // only processes on a cycle wait forever
  if (left.length > 0 !== deadlock) return null;
  if (left.length === n && rng.bool(0.5)) return null;
  const opts = [
    ...Array.from({ length: n }, (_, i) => ({ tex: P(i + 1), text: `P${i + 1}` })),
    { tex: '\\varnothing', text: 'none' },
  ];
  const answer = multiAnswer(opts, left.length ? left : [n]);
  steps.push({ k: 'result', tex: answer.latex });
  const reqE = req.flatMap((rs, p) => rs.map((r) => `${P(p + 1)} \\to ${R(r + 1)}`));
  const asgE = hold.flatMap((h, r) => (h >= 0 ? [`${R(r + 1)} \\to ${P(h + 1)}`] : []));
  const diagram: GraphDiagram = {
    kind: 'graph',
    directed: true,
    nodes: [...Array.from({ length: n }, (_, i) => `P${i + 1}`), ...Array.from({ length: m }, (_, r) => `R${r + 1}`)],
    edges: [
      ...req.flatMap((rs, p) => rs.map((r): [number, number] => [p, n + r])),
      ...hold.flatMap((h, r): [number, number][] => (h >= 0 ? [[n + r, h]] : [])),
    ],
  };
  const V = [...Array.from({ length: n }, (_, i) => P(i + 1)), ...Array.from({ length: m }, (_, r) => R(r + 1))];
  return {
    subcategory: 'deadlockDetection',
    difficulty: 3,
    question: {
      latex: stack([
        `V = ${setTex(V)}`,
        `E_{\\mathrm{request}} = ${setTex(reqE)}`,
        `E_{\\mathrm{assign}} = ${setTex(asgE)}`,
        listTex(opts),
      ]),
      plainText: `Requests: ${req.flatMap((rs, p) => rs.map((r) => `P${p + 1}→R${r + 1}`)).join(', ') || 'none'}; held: ${hold.flatMap((h, r) => (h >= 0 ? [`R${r + 1}→P${h + 1}`] : [])).join(', ')}`,
      instructionKey: 'q.sync.deadlockDetection',
    },
    data: { kind: 'rag', n, m, hold, req, diagram } satisfies SyncData,
    answer,
    solutionSteps: steps,
    canonical: `rag|${n}|${m}|${hold.join(',')}|${req.map((r) => r.join('.')).join(',')}`,
    handwritingCells: steps.length * 4,
  };
}

// ------------------------------------------------------------------ L4/L5 Banker's algorithm
const vec = (v: number[]) => `(${v.join(', ')})`;
const le = (a: number[], b: number[]) => a.every((x, k) => x <= b[k]);
const add = (a: number[], b: number[]) => a.map((x, k) => x + b[k]);
const sub = (a: number[], b: number[]) => a.map((x, k) => x - b[k]);
const RES = ['A', 'B', 'C'];

function bankerTable(alloc: number[][], max: number[][], avail: number[]) {
  const row = (v: number[]) => v.join('\\;');
  const rows = alloc.map((a, i) => `${P(i)} & ${row(a)} & ${row(max[i])}`);
  return `\\begin{array}{c|c|c} & \\mathrm{Allocation} & \\mathrm{Max} \\\\ & ${RES.join('\\;')} & ${RES.join('\\;')} \\\\ \\hline ${rows.join(' \\\\ ')}\\end{array} \\qquad \\mathrm{Available} = ${vec(avail)}`;
}
/** Generator: the safety algorithm, always taking the lowest-numbered process that can finish. */
export function safety(alloc: number[][], need: number[][], avail: number[]) {
  let work = [...avail];
  const done: number[] = [];
  const steps: Step[] = [{ k: 'sync.work', tex: `\\mathrm{Work} = ${vec(work)}` }];
  for (;;) {
    const i = need.findIndex((nd, k) => !done.includes(k) && le(nd, work));
    if (i < 0) break;
    const next = add(work, alloc[i]);
    steps.push({
      k: 'sync.finish',
      p: { p: i },
      tex: `${vec(need[i])} \\le ${vec(work)} \\Rightarrow \\mathrm{Work} = ${vec(work)} + ${vec(alloc[i])} = ${vec(next)}`,
    });
    work = next;
    done.push(i);
  }
  const left = need.map((_, k) => k).filter((k) => !done.includes(k));
  if (left.length)
    steps.push({
      k: 'sync.stuck',
      tex: left.map((k) => `${P(k)}{:}\\ ${vec(need[k])} \\not\\le ${vec(work)}`).join(',\\; '),
    });
  return { seq: done, safe: !left.length, steps };
}
/** Verifier: every order of the processes; the safe ones (each process can finish in turn). */
export function safeOrders(alloc: number[][], need: number[][], avail: number[]): number[][] {
  const n = alloc.length;
  const out: number[][] = [];
  const go = (order: number[], work: number[]) => {
    if (order.length === n) {
      out.push([...order]);
      return;
    }
    for (let i = 0; i < n; i++)
      if (!order.includes(i) && need[i].every((x, k) => x <= work[k]))
        go(
          [...order, i],
          work.map((w, k) => w + alloc[i][k]),
        );
  };
  go([], avail);
  return out;
}
export const SAFE: ChoiceOption[] = [
  { tex: '\\text{safe}', text: 'safe' },
  { tex: '\\text{unsafe}', text: 'unsafe' },
];
export const OUTCOME: ChoiceOption[] = [
  { tex: '\\text{grant it now}', text: 'grant it now' },
  { tex: '\\text{error: it exceeds its Need}', text: 'error: it exceeds its Need' },
  { tex: '\\text{wait: it exceeds Available}', text: 'wait: it exceeds Available' },
  { tex: '\\text{wait: the new state would be unsafe}', text: 'wait: the new state would be unsafe' },
];
const needAllTex = (need: number[][]) => need.map((v, i) => `${P(i)}{:}\\ ${vec(v)}`).join(',\\; ');

function genBanker(rng: Rng, L: 4 | 5, ask: 'need' | 'safe' | 'sequence' | 'request', variant: number): Draft | null {
  const n = 5;
  const alloc = Array.from({ length: n }, () => Array.from({ length: 3 }, () => rng.int(0, 3)));
  const need = Array.from({ length: n }, () => Array.from({ length: 3 }, () => rng.int(0, 5)));
  const avail = Array.from({ length: 3 }, () => rng.int(0, 4));
  if (alloc.some((a) => !a.some((x) => x)) || need.some((a) => !a.some((x) => x))) return null;
  const max = alloc.map((a, i) => add(a, need[i]));
  if (max.flat().some((x) => x > 9)) return null;
  const head = [bankerTable(alloc, max, avail)];
  const base = safety(alloc, need, avail);
  let answer;
  let steps: Step[];
  let req: [number, number[]] | undefined;
  if (ask === 'need') {
    const cells = need.map((r) => r.map(numCell));
    answer = tableAnswer(
      RES,
      need.map((_, i) => P(i)),
      cells,
      need.flat().map(String),
    );
    steps = need.map((v, i) => ({ k: 'sync.need', p: { p: i }, tex: `${vec(max[i])} - ${vec(alloc[i])} = ${vec(v)}` }));
    steps.push({ k: 'result', tex: answer.latex });
  } else if (ask === 'safe') {
    if (base.safe !== (variant === 0)) return null;
    if (base.seq.length < 2 && rng.bool(0.7)) return null;
    answer = choice(SAFE, base.safe ? 0 : 1);
    head.push(optionsTex(SAFE));
    steps = [{ k: 'sync.needAll', tex: needAllTex(need) }, ...base.steps, { k: 'result', tex: answer.latex }];
  } else if (ask === 'sequence') {
    if (!base.safe || base.seq.every((x, i) => x === i)) return null;
    const items = Array.from({ length: n }, (_, i) => ({ tex: P(i), text: `P${i}` }));
    answer = orderAnswer(items, base.seq);
    head.push(listTex(items));
    steps = [{ k: 'sync.needAll', tex: needAllTex(need) }, ...base.steps, { k: 'result', tex: answer.latex }];
  } else {
    if (!base.safe) return null;
    const p = rng.int(0, n - 1);
    const target = variant;
    const v = need[p].map((x) => rng.int(0, x));
    if (target === 1) {
      const k = rng.int(0, 2);
      v[k] = need[p][k] + rng.int(1, 2);
    }
    if (!v.some((x) => x)) return null;
    const outcome = !le(v, need[p])
      ? 1
      : !le(v, avail)
        ? 2
        : safety(
              alloc.map((a, i) => (i === p ? add(a, v) : a)),
              need.map((a, i) => (i === p ? sub(a, v) : a)),
              sub(avail, v),
            ).safe
          ? 0
          : 3;
    if (outcome !== target) return null;
    req = [p, v];
    answer = choice(OUTCOME, outcome);
    head.push(`\\mathrm{Request}_{${p}} = ${vec(v)}`, optionsTex(OUTCOME));
    steps = [{ k: 'sync.needAll', tex: needAllTex(need) }];
    steps.push({
      k: 'sync.reqNeed',
      p: { p },
      tex: `${vec(v)} ${outcome === 1 ? '\\not\\le' : '\\le'} ${vec(need[p])}`,
    });
    if (outcome !== 1)
      steps.push({ k: 'sync.reqAvail', tex: `${vec(v)} ${outcome === 2 ? '\\not\\le' : '\\le'} ${vec(avail)}` });
    if (outcome === 0 || outcome === 3) {
      const a2 = alloc.map((a, i) => (i === p ? add(a, v) : a));
      const n2 = need.map((a, i) => (i === p ? sub(a, v) : a));
      const av2 = sub(avail, v);
      steps.push({
        k: 'sync.pretend',
        p: { p },
        tex: `\\mathrm{Available} = ${vec(av2)},\\ \\mathrm{Allocation}_{${p}} = ${vec(a2[p])},\\ \\mathrm{Need}_{${p}} = ${vec(n2[p])}`,
      });
      steps.push(...safety(a2, n2, av2).steps);
    }
    steps.push({ k: 'result', tex: answer.latex });
  }
  const subName = {
    need: 'bankersNeed',
    safe: 'bankersSafety',
    sequence: 'bankersSequence',
    request: 'bankersRequest',
  }[ask];
  return {
    subcategory: subName,
    difficulty: L,
    question: {
      latex: stack(head),
      plainText: `Allocation ${alloc.map((a) => a.join('')).join(' ')}; Max ${max.map((a) => a.join('')).join(' ')}; Available ${avail.join(' ')}${req ? `; Request P${req[0]} = (${req[1].join(', ')})` : ''}`,
      instructionKey: `q.sync.${subName}`,
    },
    data: { kind: 'banker', ask, alloc, max, avail, ...(req ? { req } : {}) } satisfies SyncData,
    answer,
    solutionSteps: steps,
    canonical: `banker|${ask}|${alloc.flat().join('')}|${max.flat().join('')}|${avail.join('')}|${req ? `${req[0]}:${req[1].join('')}` : ''}`,
    handwritingCells: steps.length * 5,
  };
}

// ------------------------------------------------------------------ engine
/** The variant is drawn first, then a few attempts at a fitting instance (so the variants stay balanced). */
function retry(make: () => Draft | null, tries: number): Draft | null {
  for (let t = 0; t < tries; t++) {
    const d = make();
    if (d) return d;
  }
  return null;
}
const GEN: Record<Difficulty, (rng: Rng) => Draft | null> = {
  1: (rng) => {
    const ask = rng.bool(0.5) ? 'value' : 'blocked';
    return retry(() => genSemaphore(rng, ask), 10);
  },
  2: (rng) => (rng.bool(0.08) ? genProperties(rng) : genTrace(rng)),
  3: (rng) => {
    const deadlock = rng.bool(0.75);
    return retry(() => genRag(rng, deadlock), 20);
  },
  4: (rng) => {
    const ask = rng.bool(0.5) ? 'need' : 'safe';
    const variant = rng.int(0, 1);
    return retry(() => genBanker(rng, 4, ask, variant), 20);
  },
  5: (rng) => {
    const ask = rng.bool(0.5) ? 'sequence' : 'request';
    const t = rng.next();
    // request outcomes: grant 36 %, unsafe 36 %, exceeds Available 14 %, exceeds Need 14 %
    const target = t < 0.36 ? 0 : t < 0.72 ? 3 : t < 0.86 ? 2 : 1;
    return retry(() => genBanker(rng, 5, ask, target), 40);
  },
};

type AnyForm = Record<string, unknown>;
const formOf = (ex: Exercise) => (ex.answer.value as { form: AnyForm }).form;
const ksOf = (ex: Exercise) => formOf(ex).ks as number[];
const sameList = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => x === b[i]);
type Cell = { a?: { t: string; v?: string; c?: string[] }; g?: string };
const cellVal = (c: Cell) => (c.a?.t === 'num' ? Number(c.a.c![0]) : c.a?.v);

/** Mutual exclusion, progress and bounded waiting as the verifier states them (textbook, by protocol family). */
function textbook(p: Protocol): number[] {
  const out: number[] = [];
  const lockBased = p === 'tas' || p === 'cas';
  out.push(0); // every listed protocol keeps two processes out of the critical section together
  if (p !== 'alternation') out.push(1); // strict alternation can lock out a process while the other is outside
  if (!lockBased) out.push(2); // a plain spinlock lets one process win the lock again and again
  return out;
}

function verifySync(ex: Exercise): [string, () => boolean][] {
  const d = ex.data as SyncData;
  if (d.kind === 'semaphore') {
    // a semaphore whose value counts waiting processes negatively
    let v = d.s0;
    const q: number[] = [];
    let valid = true;
    for (const [p, o] of d.ops) {
      if (q.includes(p)) valid = false;
      if (o === 'w') {
        v--;
        if (v < 0) q.push(p);
      } else {
        v++;
        if (v <= 0) q.shift();
      }
    }
    return [
      ['no operation by a blocked process', () => valid],
      [
        'negative-count semaphore',
        () =>
          d.ask === 'value'
            ? valOf(ex) === Math.max(v, 0)
            : sameList(
                ksOf(ex),
                [...q].sort((a, b) => a - b).map((k) => k - 1),
              ),
      ],
    ];
  }
  if (d.kind === 'properties') return [['textbook properties', () => sameList(ksOf(ex), textbook(d.protocol))]];
  if (d.kind === 'trace') {
    const r = traceReplay(d);
    const f = formOf(ex) as { cells: Cell[][] };
    const want: (number | string)[] = [r.pc[0], r.pc[1], r.turn];
    if (d.protocol === 'peterson') want.push(String(r.flag[0]), String(r.flag[1]));
    return [
      ['mutual exclusion never broken', () => r.exclusive],
      [
        'second interpreter',
        () => f.cells.length === want.length && f.cells.every((row, i) => cellVal(row[0]) === want[i]),
      ],
    ];
  }
  if (d.kind === 'rag') {
    const wf = waitFor(d.n, d.hold, d.req);
    return [
      [
        'requests only for resources held by another process',
        () => d.req.every((rs, p) => rs.every((r) => d.hold[r] >= 0 && d.hold[r] !== p)),
      ],
      ['only processes on a cycle wait forever', () => sameList(wf.onCycle, wf.stuck)],
      ['cycles of the wait-for graph', () => sameList(ksOf(ex), wf.onCycle.length ? wf.onCycle : [d.n])],
    ];
  }
  const need = d.max.map((m, i) => sub(m, d.alloc[i]));
  const orders = safeOrders(d.alloc, need, d.avail);
  if (d.ask === 'need') {
    const f = formOf(ex) as { cells: Cell[][] };
    return [
      [
        'Allocation + Need = Max',
        () => f.cells.every((row, i) => row.every((c, k) => d.alloc[i][k] + Number(cellVal(c)) === d.max[i][k])),
      ],
      ['Need ≥ 0', () => f.cells.flat().every((c) => Number(cellVal(c)) >= 0)],
    ];
  }
  if (d.ask === 'safe') return [['every order tried', () => choiceOf(ex) === (orders.length ? 0 : 1)]];
  if (d.ask === 'sequence') {
    const order = formOf(ex).order as number[];
    const lexMin = orders.map((o) => o.join(',')).sort()[0];
    return [['smallest safe order', () => lexMin !== undefined && order.join(',') === lexMin]];
  }
  const [p, v] = d.req!;
  const exceedsNeed = v.some((x, k) => x > need[p][k]);
  const exceedsAvail = v.some((x, k) => x > d.avail[k]);
  const after = () =>
    safeOrders(
      d.alloc.map((a, i) => (i === p ? add(a, v) : a)),
      need.map((a, i) => (i === p ? sub(a, v) : a)),
      sub(d.avail, v),
    ).length > 0;
  const want = exceedsNeed ? 1 : exceedsAvail ? 2 : after() ? 0 : 3;
  return [
    ['state safe before the request', () => orders.length > 0],
    ['request outcome', () => choiceOf(ex) === want],
  ];
}

export const syncEngine: CategoryEngine = {
  id: 'CS22',
  version: '1.0.0',
  subcategories: [
    'semaphoreValue',
    'semaphoreBlocked',
    'criticalSection',
    'protocolTrace',
    'deadlockDetection',
    'bankersNeed',
    'bankersSafety',
    'bankersSequence',
    'bankersRequest',
  ],
  generate: (rng: Rng, opts: GenOptions) => GEN[opts.difficulty](rng),
  verify: (ex: Exercise) => runChecks('sync-independent@1', verifySync(ex)),
};
