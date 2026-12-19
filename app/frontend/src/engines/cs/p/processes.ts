// Algevia 3.5 Release P (D-78): CS21 processes and threads.
// Levels: 1 state transitions of the five-state process model (match events to transitions); 2 fork() counting in
// tiny C programs (how many times a line prints, how many processes are created); 3 the outputs two threads and the
// main thread can produce (multiple selection over candidate outputs); 4 a shared counter updated without a lock,
// each update split into load / compute / store (the set of possible final values, or the minimum / maximum);
// 5 a process state table after a sequence of events under a FIFO scheduler on one CPU (table: state, dispatches).
// Answer forms: match, value, multi, table. Verification re-derives every answer by another route: an event-rule
// table (1), a process-by-process simulation of the flattened program (2), the transitive closure of the
// happens-before relation checked against each option (3), a memoised state-space search (4), and a replay that
// picks the ready process with the oldest ready time instead of keeping a queue (5).
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../../math/common.ts';
import { codeTex, tt, valOf, value } from '../common.ts';
import { listTex, matchAnswer, multiAnswer, tableAnswer, type ChoiceOption, type TableCell } from '../forms.ts';

type Simple = { s: 'fork' } | { s: 'and' } | { s: 'or' } | { s: 'print' } | { s: 'loop'; k: number };
type Block = { s: 'child' | 'parent'; body: Simple[]; exit?: true };
export type FStmt = Simple | Block;
const isBlock = (st: FStmt): st is Block => st.s === 'child' || st.s === 'parent';
export type ROp = ['+' | '-' | '*', number];
export type Ev = ['create' | 'timer' | 'io' | 'done' | 'exit', number];
export type ProcData =
  | { kind: 'transitions'; events: string[]; right: number[] }
  | { kind: 'fork'; ask: 'prints' | 'procs'; prog: FStmt[] }
  | { kind: 'interleave'; main: string[]; t1: number; t2: number; options: string[] }
  | { kind: 'race'; ask: 'set' | 'min' | 'max'; x0: number; t1: ROp[]; t2: ROp[]; options?: number[] }
  | { kind: 'stateTable'; n: number; events: Ev[] };

const P = (i: number) => `P_{${i}}`;
const stack = (parts: string[]) => `\\begin{array}{l}${parts.join(' \\\\[6pt] ')}\\end{array}`;
const numbered = (opts: ChoiceOption[]) =>
  `\\begin{array}{l}${opts.map((o, i) => `${i + 1}.\\; ${o.tex}`).join(' \\\\ ')}\\end{array}`;
const grid = (cells: string[], per: number) => {
  const rows: string[] = [];
  for (let i = 0; i < cells.length; i += per) rows.push(cells.slice(i, i + per).join(' & '));
  return `\\begin{array}{${'l'.repeat(per)}}${rows.join(' \\\\ ')}\\end{array}`;
};
const numCell = (n: number): TableCell => ({ a: { t: 'num', d: 1, c: [String(n), '0', '0', '0'] } });
const tokCell = (v: string, alts?: string[]): TableCell => ({ a: alts ? { t: 'tok', v, alts } : { t: 'tok', v } });

// ------------------------------------------------------------------ L1 state transitions
const STATES = ['New', 'Ready', 'Running', 'Blocked', 'Terminated'];
/** the six transitions of the five-state model, then two that do not exist */
const TRANS: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 1],
  [2, 3],
  [3, 1],
  [2, 4],
  [3, 2],
  [1, 3],
];
const transOpt = (t: number): ChoiceOption => ({
  tex: `\\mathrm{${STATES[TRANS[t][0]]}} \\to \\mathrm{${STATES[TRANS[t][1]]}}`,
  text: `${STATES[TRANS[t][0]]} → ${STATES[TRANS[t][1]]}`,
});
/** event, transition index, step kind */
export const EVENTS: [string, number, string][] = [
  ['admit', 0, 'admitted'],
  ['dispatch', 1, 'dispatched'],
  ['timer_interrupt', 2, 'preempted'],
  ['preempt', 2, 'preempted'],
  ['yield()', 2, 'yields'],
  ['read()', 3, 'blocks'],
  ['sleep(5)', 3, 'blocks'],
  ['waitpid(child)', 3, 'blocks'],
  ['recv(socket)', 3, 'blocks'],
  ['io_done', 4, 'wakes'],
  ['sleep_over', 4, 'wakes'],
  ['data_arrived', 4, 'wakes'],
  ['exit(0)', 5, 'exits'],
  ['abort()', 5, 'exits'],
];

function genTransitions(rng: Rng): Draft | null {
  const pick = rng.shuffle([...EVENTS.keys()]).slice(0, 5);
  if (new Set(pick.map((i) => EVENTS[i][1])).size < 4) return null;
  const right = rng.shuffle([...TRANS.keys()]);
  const left = pick.map((i) => ({ tex: tt(EVENTS[i][0]), text: EVENTS[i][0] }));
  const rightOpts = right.map(transOpt);
  const map = pick.map((i) => right.indexOf(EVENTS[i][1]));
  const answer = matchAnswer(left, rightOpts, map);
  const steps: Step[] = pick.map((i) => ({
    k: `proc.${EVENTS[i][2]}`,
    tex: `${tt(EVENTS[i][0])}:\\; ${transOpt(EVENTS[i][1]).tex}`,
  }));
  steps.push({ k: 'result', tex: answer.latex });
  const data: ProcData = { kind: 'transitions', events: pick.map((i) => EVENTS[i][0]), right };
  return {
    subcategory: 'stateTransitions',
    difficulty: 1,
    question: {
      latex: `${numbered(left)} \\qquad ${listTex(rightOpts)}`,
      plainText: `Match the events ${pick.map((i) => EVENTS[i][0]).join(', ')} to process state transitions.`,
      instructionKey: 'q.proc.stateTransitions',
    },
    data,
    answer,
    solutionSteps: steps,
    canonical: `transitions|${[...pick].sort((a, b) => a - b).join(',')}`,
    handwritingCells: 10,
  };
}

/** Verifier rule table, written per event independently of EVENTS: where the event can happen, where it leads. */
const RULE: Record<string, string> = {
  admit: 'New → Ready',
  dispatch: 'Ready → Running',
  timer_interrupt: 'Running → Ready',
  preempt: 'Running → Ready',
  'yield()': 'Running → Ready',
  'read()': 'Running → Blocked',
  'sleep(5)': 'Running → Blocked',
  'waitpid(child)': 'Running → Blocked',
  'recv(socket)': 'Running → Blocked',
  io_done: 'Blocked → Ready',
  sleep_over: 'Blocked → Ready',
  data_arrived: 'Blocked → Ready',
  'exit(0)': 'Running → Terminated',
  'abort()': 'Running → Terminated',
};

// ------------------------------------------------------------------ L2 fork counting
const simpleLine = (st: Simple) =>
  st.s === 'fork'
    ? 'fork();'
    : st.s === 'and'
      ? 'fork() && fork();'
      : st.s === 'or'
        ? 'fork() || fork();'
        : st.s === 'print'
          ? 'printf("hi\\n");'
          : `for (int i = 0; i < ${st.k}; i++) fork();`;
export function forkCode(prog: FStmt[]): string[] {
  const raw: string[] = [];
  for (const st of prog) {
    if (isBlock(st)) {
      raw.push(st.s === 'child' ? 'if (fork() == 0) {' : 'if (fork() > 0) {');
      for (const b of st.body) raw.push(`    ${simpleLine(b)}`);
      if (st.exit) raw.push('    exit(0);');
      raw.push('}');
    } else raw.push(simpleLine(st));
  }
  return raw.map((l, i) => `${String(i + 1).padStart(2, ' ')}  ${l}`);
}

/** Counting by multiplication: how many processes reach each line. */
function forkSolve(prog: FStmt[]) {
  const steps: Step[] = [];
  const prints: number[] = [];
  let c = 1;
  let line = 1;
  const simple = (st: Simple, n: number): number => {
    if (st.s === 'print') {
      prints.push(n);
      steps.push({ k: 'proc.print', p: { line }, tex: `${n}` });
      line++;
      return n;
    }
    const f = st.s === 'fork' ? 2 : st.s === 'loop' ? 2 ** st.k : 3;
    const tex = st.s === 'loop' ? `${n} \\cdot 2^{${st.k}} = ${n * f}` : `${n} \\cdot ${f} = ${n * f}`;
    steps.push({ k: `proc.${st.s}`, p: st.s === 'loop' ? { line, k: st.k } : { line }, tex });
    line++;
    return n * f;
  };
  for (const st of prog) {
    if (isBlock(st)) {
      steps.push({ k: `proc.${st.s}`, p: { line, n: c }, tex: `${c} + ${c} = ${2 * c}` });
      line++;
      let m = c;
      for (const b of st.body) m = simple(b, m);
      if (st.exit) {
        steps.push({ k: 'proc.exit', p: { line }, tex: `${c + m} - ${m} = ${c}` });
        line += 2;
      } else {
        steps.push({ k: 'proc.join', p: { line }, tex: `${c} + ${m} = ${c + m}` });
        line++;
        c += m;
      }
    } else c = simple(st, c);
  }
  return { c, prints, steps };
}

/** Verifier: flatten to instructions and run every process one by one (fork pushes the child's continuation). */
export function forkSimulate(prog: FStmt[]): { procs: number; prints: number } {
  type Ins = { op: 'F' | 'P' | 'X' } | { op: 'FC' | 'FP'; skip: number };
  const flat = (st: Simple): Ins[] =>
    st.s === 'fork'
      ? [{ op: 'F' }]
      : st.s === 'loop'
        ? Array.from({ length: st.k }, () => ({ op: 'F' as const }))
        : st.s === 'and'
          ? [{ op: 'FC', skip: 1 }, { op: 'F' }]
          : st.s === 'or'
            ? [{ op: 'FP', skip: 1 }, { op: 'F' }]
            : [{ op: 'P' }];
  const code: Ins[] = [];
  for (const st of prog) {
    if (isBlock(st)) {
      const body: Ins[] = st.body.flatMap(flat);
      if (st.exit) body.push({ op: 'X' });
      // child block: the parent jumps over the body; parent block: the child does
      code.push({ op: st.s === 'child' ? 'FP' : 'FC', skip: body.length }, ...body);
    } else code.push(...flat(st));
  }
  let procs = 1;
  let prints = 0;
  const todo = [0];
  while (todo.length) {
    let pc = todo.pop()!;
    while (pc < code.length) {
      const ins = code[pc];
      if (ins.op === 'P') {
        prints++;
        pc++;
      } else if (ins.op === 'X') break;
      else {
        procs++;
        const skip = 'skip' in ins ? ins.skip : 0;
        // the child continues at childPc, the parent at parentPc
        const childPc = ins.op === 'FC' ? pc + 1 + skip : pc + 1;
        const parentPc = ins.op === 'FP' ? pc + 1 + skip : pc + 1;
        todo.push(childPc);
        pc = parentPc;
      }
    }
  }
  return { procs, prints };
}

function genFork(rng: Rng, ask: 'prints' | 'procs'): Draft | null {
  const randSimple = (allowPrint: boolean): Simple => {
    const r = rng.int(0, allowPrint ? 8 : 5);
    if (r <= 1) return { s: 'fork' };
    if (r === 2) return { s: 'loop', k: rng.int(2, 3) };
    if (r === 3) return { s: 'and' };
    if (r === 4) return { s: 'or' };
    if (r === 5) return { s: 'fork' };
    return { s: 'print' };
  };
  const prog: FStmt[] = [];
  const nTop = rng.int(2, 4);
  let blocks = 0;
  for (let i = 0; i < nTop; i++) {
    if (!blocks && rng.bool(0.45)) {
      blocks++;
      const body = Array.from({ length: rng.int(1, 2) }, () => randSimple(ask === 'prints'));
      const b: Block = { s: rng.bool(0.6) ? 'child' : 'parent', body };
      if (ask === 'prints' && rng.bool(0.35)) b.exit = true;
      prog.push(b);
    } else prog.push(randSimple(ask === 'prints'));
  }
  const all = prog.flatMap((s) => ('body' in s ? s.body : [s]));
  const nPrint = all.filter((s) => s.s === 'print').length;
  if (ask === 'prints' && (nPrint < 1 || nPrint > 2)) return null;
  if (all.length - nPrint + blocks < 2) return null;
  const code = forkCode(prog);
  if (code.length > 10) return null;
  const { c, prints, steps } = forkSolve(prog);
  const total = prints.reduce((a, b) => a + b, 0);
  const ans = ask === 'prints' ? total : c;
  if (ans < 3 || ans > 48) return null;
  steps.push({
    k: 'result',
    tex: ask === 'prints' && prints.length > 1 ? `${prints.join(' + ')} = ${total}` : `${ans}`,
  });
  const sub = ask === 'prints' ? 'forkPrints' : 'forkProcesses';
  return {
    subcategory: sub,
    difficulty: 2,
    question: {
      latex: codeTex(code),
      plainText: code.map((l) => l.trim()).join(' | '),
      instructionKey: `q.proc.${sub}`,
    },
    data: { kind: 'fork', ask, prog } satisfies ProcData,
    answer: value(ans),
    solutionSteps: steps,
    canonical: `fork|${ask}|${JSON.stringify(prog)}`,
    handwritingCells: steps.length * 4,
  };
}

// ------------------------------------------------------------------ L3 thread interleavings
const LET = 'ABCDEFGH';
/** letters: main's prints first, then T1's, then T2's */
function ilLetters(d: { main: string[]; t1: number; t2: number }) {
  const mp = d.main.filter((o) => o === 'p').length;
  return {
    main: LET.slice(0, mp),
    t1: LET.slice(mp, mp + d.t1),
    t2: LET.slice(mp + d.t1, mp + d.t1 + d.t2),
  };
}
const OPNAME: Record<string, string> = { s1: 'start(T1)', s2: 'start(T2)', j1: 'join(T1)', j2: 'join(T2)' };
export function ilColumns(d: { main: string[]; t1: number; t2: number }): string[][] {
  const L = ilLetters(d);
  let k = 0;
  const main = d.main.map((o) => (o === 'p' ? `print("${L.main[k++]}")` : OPNAME[o]));
  return [main, [...L.t1].map((c) => `print("${c}")`), [...L.t2].map((c) => `print("${c}")`)];
}
export function ilTable(d: { main: string[]; t1: number; t2: number }): string {
  const cols = ilColumns(d);
  const h = Math.max(...cols.map((c) => c.length));
  const rows = [[tt('main'), tt('T1'), tt('T2')].join(' & ')];
  for (let r = 0; r < h; r++) rows.push(cols.map((c) => (r < c.length ? tt(c[r]) : '')).join(' & '));
  return `\\begin{array}{lll}${rows.join(' \\\\ ')}\\end{array}`;
}

/** Generator: run the three threads step by step, every choice of the next thread, collecting outputs. */
function ilOutputs(d: { main: string[]; t1: number; t2: number }): string[] {
  const L = ilLetters(d);
  const out = new Set<string>();
  const go = (pm: number, mk: number, p1: number, p2: number, s1: boolean, s2: boolean, s: string) => {
    if (pm === d.main.length && p1 === d.t1 && p2 === d.t2) {
      out.add(s);
      return;
    }
    if (pm < d.main.length) {
      const op = d.main[pm];
      if (op === 'p') go(pm + 1, mk + 1, p1, p2, s1, s2, s + L.main[mk]);
      else if (op === 's1') go(pm + 1, mk, p1, p2, true, s2, s);
      else if (op === 's2') go(pm + 1, mk, p1, p2, s1, true, s);
      else if (op === 'j1' ? p1 === d.t1 : p2 === d.t2) go(pm + 1, mk, p1, p2, s1, s2, s);
    }
    if (s1 && p1 < d.t1) go(pm, mk, p1 + 1, p2, s1, s2, s + L.t1[p1]);
    if (s2 && p2 < d.t2) go(pm, mk, p1, p2 + 1, s1, s2, s + L.t2[p2]);
  };
  go(0, 0, 0, 0, false, false, '');
  return [...out].sort();
}

/** Verifier: happens-before over every operation (program order, start → thread, thread → join), closed
 * transitively; returns the pairs [x, y] of printed letters with x before y in every run. */
export function ilBefore(d: { main: string[]; t1: number; t2: number }): [string, string][] {
  const L = ilLetters(d);
  const nodes: { label: string | null }[] = [];
  const edges: [number, number][] = [];
  let k = 0;
  const mainIds = d.main.map((o) => nodes.push({ label: o === 'p' ? L.main[k++] : null }) - 1);
  const t1Ids = [...L.t1].map((c) => nodes.push({ label: c }) - 1);
  const t2Ids = [...L.t2].map((c) => nodes.push({ label: c }) - 1);
  for (const ids of [mainIds, t1Ids, t2Ids]) for (let i = 1; i < ids.length; i++) edges.push([ids[i - 1], ids[i]]);
  d.main.forEach((o, i) => {
    const t = o === 's1' || o === 'j1' ? t1Ids : o === 's2' || o === 'j2' ? t2Ids : null;
    if (!t || !t.length) return;
    if (o[0] === 's') edges.push([mainIds[i], t[0]]);
    else edges.push([t[t.length - 1], mainIds[i]]);
  });
  const n = nodes.length;
  const R = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  for (const [a, b] of edges) R[a][b] = true;
  for (let m = 0; m < n; m++)
    for (let a = 0; a < n; a++) if (R[a][m]) for (let b = 0; b < n; b++) if (R[m][b]) R[a][b] = true;
  const pairs: [string, string][] = [];
  for (let a = 0; a < n; a++)
    for (let b = 0; b < n; b++)
      if (R[a][b] && nodes[a].label && nodes[b].label) pairs.push([nodes[a].label!, nodes[b].label!]);
  return pairs;
}
/** The covering pairs of a (transitive) order: x before y with nothing in between. */
function cover(pairs: [string, string][]): [string, string][] {
  const has = new Set(pairs.map(([a, b]) => a + b));
  const letters = [...new Set(pairs.flat())];
  return pairs
    .filter(([a, b]) => !letters.some((c) => has.has(a + c) && has.has(c + b)))
    .sort((x, y) => (x[0] + x[1] < y[0] + y[1] ? -1 : 1));
}
const prec = ([a, b]: [string, string]) => `\\mathtt{${a}} \\prec \\mathtt{${b}}`;

function permutations(s: string): string[] {
  if (s.length <= 1) return [s];
  return [...s].flatMap((c, i) => permutations(s.slice(0, i) + s.slice(i + 1)).map((r) => c + r));
}

function genInterleave(rng: Rng): Draft | null {
  const t1 = rng.int(1, 3);
  const t2 = rng.int(1, 3);
  const mp = rng.int(0, 2);
  if (t1 + t2 + mp < 4 || t1 + t2 + mp > 6) return null;
  const main = rng.shuffle(['s1', 's2', 'j1', 'j2', ...Array<string>(mp).fill('p')]);
  for (const t of ['1', '2']) {
    const s = main.indexOf(`s${t}`);
    const j = main.indexOf(`j${t}`);
    if (j < s) [main[s], main[j]] = [main[j], main[s]];
  }
  const d = { main, t1, t2 };
  const ext = ilOutputs(d);
  const rules = cover(ilBefore(d));
  if (ext.length < 2 || !rules.length) return null;
  const extSet = new Set(ext);
  const nc = rng.int(1, Math.min(3, ext.length));
  const correct = rng.shuffle([...ext]).slice(0, nc);
  const near = new Set<string>();
  for (const c of correct)
    for (let i = 0; i + 1 < c.length; i++) {
      const sw = c.slice(0, i) + c[i + 1] + c[i] + c.slice(i + 2);
      if (!extSet.has(sw)) near.add(sw);
    }
  const others = permutations(ext[0]).filter((p) => !extSet.has(p) && !near.has(p));
  const nd = rng.int(2, 4);
  const wrong = [...rng.shuffle([...near].sort()).slice(0, nd - 1), ...rng.shuffle(others).slice(0, 1)];
  if (wrong.length < 2) return null;
  const options = [...correct, ...wrong].sort();
  const opts = options.map((o) => ({ tex: tt(o), text: o }));
  const ks = options.map((o, i) => (extSet.has(o) ? i : -1)).filter((i) => i >= 0);
  const answer = multiAnswer(opts, ks);
  const steps: Step[] = [{ k: 'proc.rules', tex: rules.map(prec).join(',\\; ') }];
  options.forEach((o, i) => {
    if (extSet.has(o)) steps.push({ k: 'proc.possible', p: { o: LET[i] }, tex: tt(o) });
    else {
      const bad = rules.find(([a, b]) => o.indexOf(a) > o.indexOf(b))!;
      steps.push({ k: 'proc.violates', p: { o: LET[i] }, tex: prec(bad) });
    }
  });
  steps.push({ k: 'result', tex: answer.latex });
  const data: ProcData = { kind: 'interleave', main, t1, t2, options };
  return {
    subcategory: 'threadInterleavings',
    difficulty: 3,
    question: {
      latex: stack([ilTable(d), listTex(opts)]),
      plainText: ilColumns(d)
        .map((c, i) => `${['main', 'T1', 'T2'][i]}: ${c.join('; ')}`)
        .join(' | '),
      instructionKey: 'q.proc.threadInterleavings',
    },
    data,
    answer,
    solutionSteps: steps,
    canonical: `interleave|${main.join(',')}|${t1}|${t2}|${options.join(',')}`,
    handwritingCells: steps.length * 4,
  };
}

// ------------------------------------------------------------------ L4 race conditions
const OPS: Record<string, (a: number, b: number) => number> = {
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
  '*': (a, b) => a * b,
};
export const raceLines = (t: number, ops: ROp[]) =>
  ops.flatMap(([o, a]) => [`r${t} = x`, `r${t} = r${t} ${o} ${a}`, `x = r${t}`]);
export function raceTable(x0: number, t1: ROp[], t2: ROp[]): string {
  const a = raceLines(1, t1);
  const b = raceLines(2, t2);
  const rows = [[tt('T1'), tt('T2')].join(' & ')];
  for (let r = 0; r < Math.max(a.length, b.length); r++)
    rows.push([a[r] === undefined ? '' : tt(a[r]), b[r] === undefined ? '' : tt(b[r])].join(' & '));
  return `\\mathtt{x} = ${x0} \\qquad \\begin{array}{ll}${rows.join(' \\\\ ')}\\end{array}`;
}
/** Run one schedule ("1" / "2" per atomic line). */
function runSchedule(x0: number, t1: ROp[], t2: ROp[], sched: string): number {
  let x = x0;
  const r = [0, 0];
  const pc = [0, 0];
  const ops = [t1, t2];
  for (const ch of sched) {
    const t = Number(ch) - 1;
    const [o, a] = ops[t][Math.floor(pc[t] / 3)];
    const ph = pc[t] % 3;
    if (ph === 0) r[t] = x;
    else if (ph === 1) r[t] = OPS[o](r[t], a);
    else x = r[t];
    pc[t]++;
  }
  return x;
}
/** Generator: every schedule in lexicographic order; the first schedule reaching each value is its witness. */
function raceAll(x0: number, t1: ROp[], t2: ROp[]) {
  const n1 = t1.length * 3;
  const n2 = t2.length * 3;
  const witness = new Map<number, string>();
  let count = 0;
  const go = (s: string, a: number, b: number) => {
    if (a === n1 && b === n2) {
      count++;
      const v = runSchedule(x0, t1, t2, s);
      if (!witness.has(v)) witness.set(v, s);
      return;
    }
    if (a < n1) go(s + '1', a + 1, b);
    if (b < n2) go(s + '2', a, b + 1);
  };
  go('', 0, 0);
  return { witness, count, values: [...witness.keys()].sort((a, b) => a - b) };
}
/** Verifier: memoised search over (line of T1, line of T2, x, r1, r2). */
export function raceFinals(x0: number, t1: ROp[], t2: ROp[]): Set<number> {
  const memo = new Map<string, Set<number>>();
  const step = (ops: ROp[], pc: number, x: number, r: number): [number, number] => {
    const [o, a] = ops[Math.floor(pc / 3)];
    return pc % 3 === 0 ? [x, x] : pc % 3 === 1 ? [x, OPS[o](r, a)] : [r, r];
  };
  const go = (i: number, j: number, x: number, r1: number, r2: number): Set<number> => {
    const key = `${i},${j},${x},${r1},${r2}`;
    const hit = memo.get(key);
    if (hit) return hit;
    const out = new Set<number>();
    if (i === t1.length * 3 && j === t2.length * 3) out.add(x);
    if (i < t1.length * 3) {
      const [nx, nr] = step(t1, i, x, r1);
      for (const v of go(i + 1, j, nx, nr, r2)) out.add(v);
    }
    if (j < t2.length * 3) {
      const [nx, nr] = step(t2, j, x, r2);
      for (const v of go(i, j + 1, nx, r1, nr)) out.add(v);
    }
    memo.set(key, out);
    return out;
  };
  return go(0, 0, x0, 0, 0);
}
const schedTex = (s: string) => [...s].join('\\,');
const binom = (a: number, b: number) => {
  let r = 1;
  for (let i = 1; i <= b; i++) r = (r * (a - b + i)) / i;
  return r;
};

function genRace(rng: Rng): Draft | null {
  const randOp = (): ROp => {
    const r = rng.int(0, 5);
    return r <= 2 ? ['+', rng.int(1, 5)] : r === 3 ? ['-', rng.int(1, 4)] : ['*', rng.int(2, 3)];
  };
  const len1 = rng.int(1, 2);
  const len2 = len1 === 2 ? 1 : rng.int(1, 2);
  const t1 = Array.from({ length: len1 }, randOp);
  const t2 = Array.from({ length: len2 }, randOp);
  const x0 = rng.int(0, 5);
  const { witness, count, values } = raceAll(x0, t1, t2);
  if (values.length < 2 || values.some((v) => Math.abs(v) > 99)) return null;
  const s12 = runSchedule(x0, t1, t2, '1'.repeat(len1 * 3) + '2'.repeat(len2 * 3));
  const s21 = runSchedule(x0, t1, t2, '2'.repeat(len2 * 3) + '1'.repeat(len1 * 3));
  const r = rng.next();
  const ask: 'set' | 'min' | 'max' = values.length <= 6 && r < 0.45 ? 'set' : r < 0.8 ? 'min' : 'max';
  const lo = values[0];
  const hi = values[values.length - 1];
  if (ask === 'min' && lo === Math.min(s12, s21) && rng.bool(0.7)) return null;
  if (ask === 'max' && hi === Math.max(s12, s21) && rng.bool(0.7)) return null;
  const steps: Step[] = [
    {
      k: 'proc.serial',
      tex: `T_{1} \\to T_{2}\\colon\\ x = ${s12},\\quad T_{2} \\to T_{1}\\colon\\ x = ${s21}`,
    },
  ];
  const nAll = binom(3 * (len1 + len2), 3 * len1);
  if (nAll !== count) return null;
  const allStep: Step = {
    k: 'proc.all',
    p: { n: count },
    tex: `\\binom{${3 * (len1 + len2)}}{${3 * len1}} = ${count}:\\; x \\in \\{${values.join(', ')}\\}`,
  };
  let answer;
  let options: number[] | undefined;
  if (ask === 'set') {
    const pool: number[] = [];
    for (let v = lo - 3; v <= hi + 3; v++) if (!witness.has(v)) pool.push(v);
    const nd = Math.min(rng.int(1, 3), 8 - values.length);
    const wrong = rng.shuffle(pool).slice(0, nd);
    options = [...values, ...wrong].sort((a, b) => a - b);
    const opts = options.map((v) => ({ tex: String(v), text: String(v) }));
    answer = multiAnswer(
      opts,
      options.map((v, i) => (witness.has(v) ? i : -1)).filter((i) => i >= 0),
    );
    for (const v of values) steps.push({ k: 'proc.reach', p: { v }, tex: schedTex(witness.get(v)!) });
    steps.push(allStep);
  } else {
    const v = ask === 'min' ? lo : hi;
    answer = value(v);
    steps.push({ k: 'proc.reach', p: { v }, tex: schedTex(witness.get(v)!) });
    steps.push(allStep);
  }
  steps.push({ k: 'result', tex: ask === 'set' ? answer.latex : `\\${ask} = ${answer.latex}` });
  const sub = ask === 'set' ? 'raceValues' : ask === 'min' ? 'raceMinimum' : 'raceMaximum';
  const data: ProcData = { kind: 'race', ask, x0, t1, t2, ...(options ? { options } : {}) };
  const latex = raceTable(x0, t1, t2);
  return {
    subcategory: sub,
    difficulty: 4,
    question: {
      latex: options ? stack([latex, listTex(options.map((v) => ({ tex: String(v), text: String(v) })))]) : latex,
      plainText: `x = ${x0}; T1: ${raceLines(1, t1).join('; ')} | T2: ${raceLines(2, t2).join('; ')}`,
      instructionKey: `q.proc.${sub}`,
    },
    data,
    answer,
    solutionSteps: steps,
    canonical: `race|${ask}|${x0}|${JSON.stringify([t1, t2])}|${options?.join(',') ?? ''}`,
    handwritingCells: steps.length * 5,
  };
}

// ------------------------------------------------------------------ L5 process state table
const SNAME = ['-', 'Ready', 'Running', 'Blocked', 'Terminated'];
export const evText = ([e, k]: Ev) =>
  e === 'create'
    ? `create(P${k})`
    : e === 'timer'
      ? 'timer'
      : e === 'io'
        ? `io_request(P${k})`
        : e === 'done'
          ? `io_done(P${k})`
          : `exit(P${k})`;

/** Generator's scheduler: an explicit FIFO ready queue. Returns null when an event cannot happen. */
function schedule(n: number, events: Ev[]) {
  const st = new Array<number>(n + 1).fill(0);
  const disp = new Array<number>(n + 1).fill(0);
  const rq: number[] = [];
  let run = 0;
  const trace: string[] = [];
  const dispatch = () => {
    if (!run && rq.length) {
      run = rq.shift()!;
      st[run] = 2;
      disp[run]++;
    }
  };
  for (const [e, k] of events) {
    if (e === 'create') {
      if (st[k] !== 0) return null;
      st[k] = 1;
      rq.push(k);
    } else if (e === 'timer') {
      if (!run || !rq.length) return null;
      st[run] = 1;
      rq.push(run);
      run = 0;
    } else if (e === 'io' || e === 'exit') {
      if (run !== k) return null;
      st[k] = e === 'io' ? 3 : 4;
      run = 0;
    } else {
      if (st[k] !== 3) return null;
      st[k] = 1;
      rq.push(k);
    }
    dispatch();
    const blocked = st.map((s, i) => (s === 3 ? i : 0)).filter((i) => i);
    const list = (xs: number[]) => (xs.length ? xs.map(P).join(', ') : '\\varnothing');
    trace.push(
      `\\mathrm{Running}{:}\\ ${run ? P(run) : '\\varnothing'};\\ \\mathrm{Ready}{:}\\ ${list(rq)};\\ \\mathrm{Blocked}{:}\\ ${list(blocked)}`,
    );
  }
  return { st, disp, trace };
}
/** Verifier's scheduler: no queue; each ready process remembers when it became ready, the oldest is dispatched. */
export function replay(n: number, events: Ev[]) {
  const st = new Array<string>(n + 1).fill('-');
  const since = new Array<number>(n + 1).fill(0);
  const disp = new Array<number>(n + 1).fill(0);
  let clock = 0;
  const ready = (k: number) => {
    st[k] = 'Ready';
    since[k] = clock++;
  };
  for (const [e, k] of events) {
    const running = st.indexOf('Running');
    if (e === 'create') {
      if (st[k] !== '-') return null;
      ready(k);
    } else if (e === 'timer') {
      if (running < 0 || !st.includes('Ready')) return null;
      ready(running);
    } else if (e === 'io' || e === 'exit') {
      if (running !== k) return null;
      st[k] = e === 'io' ? 'Blocked' : 'Terminated';
    } else {
      if (st[k] !== 'Blocked') return null;
      ready(k);
    }
    if (!st.includes('Running')) {
      let best = -1;
      for (let i = 1; i <= n; i++) if (st[i] === 'Ready' && (best < 0 || since[i] < since[best])) best = i;
      if (best > 0) {
        st[best] = 'Running';
        disp[best]++;
      }
    }
  }
  return { st, disp };
}

function genStateTable(rng: Rng): Draft | null {
  const n = rng.int(3, 4);
  const target = rng.int(8, 11);
  const events: Ev[] = [];
  let created = 0;
  for (let guard = 0; events.length < target && guard < 50; guard++) {
    const sim = schedule(n, events)!;
    const run = sim.st.indexOf(2);
    const ready = sim.st.filter((s) => s === 1).length;
    const cand: [Ev, number][] = [];
    if (created < n) cand.push([['create', created + 1], created === 0 ? 100 : 3]);
    if (run > 0 && ready) cand.push([['timer', 0], 3]);
    if (run > 0) cand.push([['io', run], 3]);
    if (run > 0 && events.length >= 3) cand.push([['exit', run], 1]);
    sim.st.forEach((s, i) => s === 3 && cand.push([['done', i], 2]));
    if (!cand.length) return null;
    let w = rng.int(
      1,
      cand.reduce((a, c) => a + c[1], 0),
    );
    let ev = cand[0][0];
    for (const [e, cw] of cand) {
      w -= cw;
      if (w <= 0) {
        ev = e;
        break;
      }
    }
    if (ev[0] === 'create') created++;
    events.push(ev);
  }
  if (created < n || events.length < target) return null;
  if (!events.some((e) => e[0] === 'timer') || !events.some((e) => e[0] === 'io')) return null;
  const sim = schedule(n, events);
  if (!sim) return null;
  const finals = sim.st.slice(1);
  if (new Set(finals).size < 2 || sim.disp.reduce((a, b) => a + b, 0) < n + 2) return null;
  const rows = Array.from({ length: n }, (_, i) => P(i + 1));
  const cells: TableCell[][] = [];
  const text: string[] = [];
  for (let k = 1; k <= n; k++) {
    const s = SNAME[sim.st[k]];
    cells.push([tokCell(s, s === 'Blocked' ? ['Waiting'] : undefined), numCell(sim.disp[k])]);
    text.push(s, String(sim.disp[k]));
  }
  const answer = tableAnswer(['\\mathrm{state}', '\\mathrm{dispatches}'], rows, cells, text);
  const steps: Step[] = events.map((e, i) => ({
    k: 'proc.event',
    p: { i: i + 1 },
    tex: `${tt(evText(e))} \\Rightarrow ${sim.trace[i]}`,
  }));
  steps.push({ k: 'result', tex: answer.latex });
  return {
    subcategory: 'processStateTable',
    difficulty: 5,
    question: {
      latex: grid(
        events.map((e, i) => `${i + 1}.\\; ${tt(evText(e))}`),
        3,
      ),
      plainText: events.map(evText).join(', '),
      instructionKey: 'q.proc.processStateTable',
    },
    data: { kind: 'stateTable', n, events } satisfies ProcData,
    answer,
    solutionSteps: steps,
    canonical: `stateTable|${n}|${events.map(evText).join(',')}`,
    handwritingCells: steps.length * 5,
  };
}

// ------------------------------------------------------------------ engine
/** A few attempts at a fitting instance (the variant, when there is one, is drawn first). */
function retry(make: () => Draft | null, tries: number): Draft | null {
  for (let t = 0; t < tries; t++) {
    const d = make();
    if (d) return d;
  }
  return null;
}
const GEN: Record<Difficulty, (rng: Rng) => Draft | null> = {
  1: (rng) => retry(() => genTransitions(rng), 5),
  2: (rng) => {
    const ask = rng.bool(0.55) ? 'prints' : 'procs';
    return retry(() => genFork(rng, ask), 10);
  },
  3: (rng) => retry(() => genInterleave(rng), 5),
  4: genRace,
  5: (rng) => retry(() => genStateTable(rng), 10),
};

type Form = Record<string, unknown> & { t: string };
const formOf = (ex: Exercise) => (ex.answer.value as { form: Form }).form;
const sameSet = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x));

function verifyProc(ex: Exercise): [string, () => boolean][] {
  const d = ex.data as ProcData;
  if (d.kind === 'transitions') {
    const f = formOf(ex) as unknown as { left: ChoiceOption[]; right: ChoiceOption[]; map: number[] };
    return [
      ['five distinct events', () => d.events.length === 5 && new Set(d.events).size === 5],
      [
        'eight distinct transitions shown',
        () => f.right.length === 8 && new Set(f.right.map((o) => o.text)).size === 8,
      ],
      ['left items are the events', () => f.left.every((o, i) => o.text === d.events[i])],
      ['each event to its transition', () => d.events.every((e, i) => f.right[f.map[i]].text === RULE[e])],
    ];
  }
  if (d.kind === 'fork') {
    const sim = forkSimulate(d.prog);
    return [
      ['no exit when counting processes', () => d.ask === 'prints' || !JSON.stringify(d.prog).includes('exit')],
      ['simulated process by process', () => valOf(ex) === (d.ask === 'prints' ? sim.prints : sim.procs)],
    ];
  }
  if (d.kind === 'interleave') {
    const f = formOf(ex) as unknown as { options: ChoiceOption[]; ks: number[] };
    const L = ilLetters(d);
    const letters = [...(L.main + L.t1 + L.t2)].sort().join('');
    const before = ilBefore(d);
    const possible = (o: string) =>
      [...o].sort().join('') === letters && before.every(([a, b]) => o.indexOf(a) < o.indexOf(b));
    return [
      ['options shown are the data', () => f.options.every((o, i) => o.text === d.options[i])],
      ['some option impossible', () => f.ks.length < d.options.length],
      [
        'possible exactly when happens-before holds',
        () =>
          sameSet(
            f.ks,
            d.options.map((o, i) => (possible(o) ? i : -1)).filter((i) => i >= 0),
          ),
      ],
    ];
  }
  if (d.kind === 'race') {
    const fin = [...raceFinals(d.x0, d.t1, d.t2)];
    if (d.ask === 'set') {
      const f = formOf(ex) as unknown as { options: ChoiceOption[]; ks: number[] };
      return [
        ['options are the data', () => f.options.every((o, i) => o.text === String(d.options![i]))],
        [
          'state-space search',
          () =>
            sameSet(
              f.ks,
              d.options!.map((v, i) => (fin.includes(v) ? i : -1)).filter((i) => i >= 0),
            ) && f.ks.length < d.options!.length,
        ],
      ];
    }
    return [['state-space search', () => valOf(ex) === (d.ask === 'min' ? Math.min(...fin) : Math.max(...fin))]];
  }
  const r = replay(d.n, d.events);
  const f = formOf(ex) as unknown as { cells: TableCell[][] };
  return [
    ['events valid', () => r !== null && d.events.filter((e) => e[0] === 'create').length === d.n],
    [
      'replay by ready time',
      () =>
        f.cells.length === d.n &&
        f.cells.every((row, i) => {
          const [s, c] = row.map((x) => ('a' in x ? x.a : null));
          return s?.t === 'tok' && s.v === r!.st[i + 1] && c?.t === 'num' && c.c[0] === String(r!.disp[i + 1]);
        }),
    ],
  ];
}

export const processesEngine: CategoryEngine = {
  id: 'CS21',
  version: '1.0.0',
  subcategories: [
    'stateTransitions',
    'forkPrints',
    'forkProcesses',
    'threadInterleavings',
    'raceValues',
    'raceMinimum',
    'raceMaximum',
    'processStateTable',
  ],
  generate: (rng: Rng, opts: GenOptions) => GEN[opts.difficulty](rng),
  verify: (ex: Exercise) => runChecks('processes-independent@1', verifyProc(ex)),
};
