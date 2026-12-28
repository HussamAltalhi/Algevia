// Algevia 3.0 Release D (D-63, D-66): CS04 sorting and searching, CS05 data structures, CS06 CPU scheduling.
// Each step shows the state after one operation; verifiers replay the operations by a different method.
import type { Rng } from '../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../math/common.ts';
import { list, sameSeq, seqOf, sequence, valOf, value } from './common.ts';

const arr = (a: readonly number[]) => `[${a.join(', ')}]`;
function distinct(rng: Rng, n: number, lo: number, hi: number): number[] {
  const s = new Set<number>();
  while (s.size < n) s.add(rng.int(lo, hi));
  return rng.shuffle([...s]);
}
const isSorted = (a: readonly number[]) => a.every((x, i) => i === 0 || a[i - 1] <= x);

// ------------------------------------------------------------------ CS04 sorting and searching
export interface AlgoData {
  kind: 'binarySearch' | 'bubblePass' | 'selectionPasses' | 'insertionShifts' | 'lomuto';
  a: number[];
  t?: number;
  k?: number;
}
const ALGO: Record<Difficulty, AlgoData['kind']> = {
  1: 'binarySearch',
  2: 'bubblePass',
  3: 'selectionPasses',
  4: 'insertionShifts',
  5: 'lomuto',
};
function algoDraft(rng: Rng, opts: GenOptions): Draft | null {
  const kind = ALGO[opts.difficulty];
  const base = { subcategory: kind, difficulty: opts.difficulty };
  if (kind === 'binarySearch') {
    const a = distinct(rng, rng.int(7, 15), 1, 99).sort((x, y) => x - y);
    let t = rng.bool(0.7) ? rng.pick(a) : rng.int(1, 99);
    if (!a.includes(t) && rng.bool(0.5)) t = rng.pick(a);
    const steps: Step[] = [];
    let [lo, hi] = [0, a.length - 1];
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      const rel = a[mid] === t ? '=' : a[mid] < t ? '<' : '>';
      steps.push({
        k: 'algo.probe',
        p: { lo, hi, mid },
        tex: `lo=${lo},\\ hi=${hi},\\ mid=${mid}:\\ a[${mid}] = ${a[mid]} ${rel} ${t}`,
      });
      if (rel === '=') break;
      if (rel === '<') lo = mid + 1;
      else hi = mid - 1;
    }
    steps.push({ k: 'result', tex: `${steps.length}` });
    return {
      ...base,
      question: {
        latex: `a = ${arr(a)},\\quad t = ${t}`,
        plainText: `a = ${arr(a)}, t = ${t}`,
        instructionKey: 'q.algo.binarySearch',
      },
      data: { kind, a, t } satisfies AlgoData,
      answer: value(steps.length - 1),
      solutionSteps: steps,
      canonical: `${kind}|${list(a)}|${t}`,
    };
  }
  const a = distinct(rng, kind === 'lomuto' ? rng.int(7, 9) : rng.int(6, 8), 1, 50);
  if (isSorted(a)) return null;
  const w = [...a];
  const steps: Step[] = [];
  let k: number | undefined;
  if (kind === 'bubblePass') {
    for (let j = 0; j + 1 < w.length; j++)
      if (w[j] > w[j + 1]) {
        [w[j], w[j + 1]] = [w[j + 1], w[j]];
        steps.push({ k: 'algo.swap', p: { i: j }, tex: arr(w) });
      }
  } else if (kind === 'selectionPasses') {
    k = rng.int(2, 3);
    for (let i = 0; i < k; i++) {
      let m = i;
      for (let j = i + 1; j < w.length; j++) if (w[j] < w[m]) m = j;
      [w[i], w[m]] = [w[m], w[i]];
      steps.push({ k: 'algo.select', p: { pass: i + 1, min: w[i] }, tex: arr(w) });
    }
    if (sameSeq(w, a)) return null;
  } else if (kind === 'insertionShifts') {
    const counts: number[] = [];
    for (let i = 1; i < w.length; i++) {
      const key = w[i];
      let j = i - 1;
      while (j >= 0 && w[j] > key) {
        w[j + 1] = w[j];
        j--;
      }
      w[j + 1] = key;
      counts.push(i - 1 - j);
      steps.push({ k: 'algo.insert', p: { i, shifts: i - 1 - j }, tex: arr(w) });
    }
    const total = counts.reduce((s, c) => s + c, 0);
    steps.push({ k: 'result', tex: `${counts.join(' + ')} = ${total}` });
    return {
      ...base,
      question: { latex: `a = ${arr(a)}`, plainText: `a = ${arr(a)}`, instructionKey: 'q.algo.insertionShifts' },
      data: { kind, a } satisfies AlgoData,
      answer: value(total),
      solutionSteps: steps,
      canonical: `${kind}|${list(a)}`,
    };
  } else {
    const pivot = w[w.length - 1];
    let i = -1;
    for (let j = 0; j < w.length - 1; j++)
      if (w[j] < pivot) {
        i++;
        if (i !== j) {
          [w[i], w[j]] = [w[j], w[i]];
          steps.push({ k: 'algo.partitionSwap', p: { i, j }, tex: arr(w) });
        }
      }
    [w[i + 1], w[w.length - 1]] = [w[w.length - 1], w[i + 1]];
    steps.push({ k: 'algo.pivot', p: { pos: i + 1 }, tex: arr(w) });
  }
  if (steps.length === 0) return null;
  return {
    ...base,
    question: {
      latex: k ? `a = ${arr(a)},\\quad k = ${k}` : `a = ${arr(a)}`,
      plainText: k ? `a = ${arr(a)}, k = ${k}` : `a = ${arr(a)}`,
      instructionKey: `q.algo.${kind}`,
    },
    data: (k ? { kind, a, k } : { kind, a }) satisfies AlgoData,
    answer: sequence(w),
    solutionSteps: steps,
    canonical: `${kind}|${list(a)}|${k ?? ''}`,
  };
}
/** Independent checks: counting inversions, sorted prefixes and partition properties instead of replaying. */
function algoCheck(d: AlgoData, ex: Exercise): boolean {
  const a = d.a;
  if (d.kind === 'binarySearch') {
    // probes of a binary search over n elements: recompute by recursion on index ranges
    const probes = (lo: number, hi: number): number => {
      if (lo > hi) return 0;
      const mid = (lo + hi) >> 1;
      if (a[mid] === d.t) return 1;
      return 1 + (a[mid] < (d.t ?? 0) ? probes(mid + 1, hi) : probes(lo, mid - 1));
    };
    return valOf(ex) === probes(0, a.length - 1);
  }
  if (d.kind === 'insertionShifts') {
    let inv = 0;
    for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if (a[i] > a[j]) inv++;
    return valOf(ex) === inv;
  }
  const out = seqOf(ex);
  const same = [...out].sort((x, y) => x - y).join() === [...a].sort((x, y) => x - y).join();
  if (!same) return false;
  if (d.kind === 'bubblePass') return out[out.length - 1] === Math.max(...a) && bubbleOnce(a).join() === out.join();
  if (d.kind === 'selectionPasses') {
    const sorted = [...a].sort((x, y) => x - y);
    return sameSeq(out.slice(0, d.k), sorted.slice(0, d.k)) && selectionTail(a, d.k ?? 0).join() === out.join();
  }
  const pivot = a[a.length - 1];
  const p = out.indexOf(pivot);
  return (
    out.slice(0, p).every((x) => x < pivot) &&
    out.slice(p + 1).every((x) => x > pivot) &&
    lomutoOrder(a).join() === out.join()
  );
}
/** Bubble pass written as "carry the running maximum to the right". */
function bubbleOnce(a: number[]): number[] {
  const out: number[] = [];
  let carry = a[0];
  for (let i = 1; i < a.length; i++) {
    out.push(Math.min(carry, a[i]));
    carry = Math.max(carry, a[i]);
  }
  return [...out, carry];
}
/** Selection sort as successive swaps of the minimum found with indexOf. */
function selectionTail(a: number[], k: number): number[] {
  const w = [...a];
  for (let i = 0; i < k; i++) {
    const m = w.indexOf(Math.min(...w.slice(i)), i);
    const t = w[i];
    w[i] = w[m];
    w[m] = t;
  }
  return w;
}
/** Lomuto as a stable-looking simulation with explicit boundary pointer kept from the end. */
function lomutoOrder(a: number[]): number[] {
  const w = [...a];
  const pivot = w[w.length - 1];
  let store = 0;
  w.slice(0, -1).forEach((x, j) => {
    if (x < pivot) {
      const t = w[store];
      w[store] = w[j];
      w[j] = t;
      store++;
    }
  });
  const t = w[store];
  w[store] = pivot;
  w[w.length - 1] = t;
  return w;
}
export const algoEngine: CategoryEngine = {
  id: 'CS04',
  version: '1.0.0',
  subcategories: Object.values(ALGO),
  generate: (rng, opts) => algoDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as AlgoData;
    return runChecks('order-invariants@1', [
      ['distinctKeys', () => new Set(d.a).size === d.a.length],
      ['sortedInputForSearch', () => d.kind !== 'binarySearch' || isSorted(d.a)],
      ['recomputed', () => algoCheck(d, ex)],
    ]);
  },
};

// ------------------------------------------------------------------ CS05 data structures
export interface DsData {
  kind: 'stack' | 'queue' | 'bstPreorder' | 'bstPostorder' | 'minHeap';
  ops?: (number | null)[]; // a number is push/enqueue, null is pop/dequeue
  keys?: number[];
}
const DS: Record<Difficulty, DsData['kind']> = {
  1: 'stack',
  2: 'queue',
  3: 'bstPreorder',
  4: 'bstPostorder',
  5: 'minHeap',
};
export interface Node {
  v: number;
  l?: Node;
  r?: Node;
}
export function bstInsert(root: Node | undefined, v: number, path: number[]): Node {
  if (!root) return { v };
  path.push(root.v);
  if (v < root.v) root.l = bstInsert(root.l, v, path);
  else root.r = bstInsert(root.r, v, path);
  return root;
}
export const pre = (n?: Node): number[] => (n ? [n.v, ...pre(n.l), ...pre(n.r)] : []);
export const post = (n?: Node): number[] => (n ? [...post(n.l), ...post(n.r), n.v] : []);
const opsTex = (ops: (number | null)[], push: string, pop: string) => {
  const words = ops.map((o) => (o === null ? `\\mathrm{${pop}}` : `\\mathrm{${push}}(${o})`));
  const lines: string[] = [];
  for (let i = 0; i < words.length; i += 5) lines.push(words.slice(i, i + 5).join(',\\ '));
  return `\\begin{array}{l}${lines.join('\\\\')}\\end{array}`;
};
function dsDraft(rng: Rng, opts: GenOptions): Draft | null {
  const kind = DS[opts.difficulty];
  const base = { subcategory: kind, difficulty: opts.difficulty };
  if (kind === 'stack' || kind === 'queue') {
    const ops: (number | null)[] = [];
    const w: number[] = [];
    const steps: Step[] = [];
    const n = rng.int(8, 10);
    for (let i = 0; i < n; i++) {
      if (w.length > 0 && rng.bool(0.4)) {
        ops.push(null);
        if (kind === 'stack') w.pop();
        else w.shift();
        steps.push({ k: kind === 'stack' ? 'ds.pop' : 'ds.dequeue', tex: arr(w) });
      } else {
        const v = rng.int(1, 20);
        ops.push(v);
        w.push(v);
        steps.push({ k: kind === 'stack' ? 'ds.push' : 'ds.enqueue', p: { v }, tex: arr(w) });
      }
    }
    if (w.length === 0 || !ops.includes(null)) return null;
    const words = kind === 'stack' ? ['push', 'pop'] : ['enqueue', 'dequeue'];
    return {
      ...base,
      question: {
        latex: opsTex(ops, words[0], words[1]),
        plainText: ops.map((o) => (o === null ? words[1] : `${words[0]}(${o})`)).join(', '),
        instructionKey: `q.ds.${kind}`,
      },
      data: { kind, ops } satisfies DsData,
      answer: sequence(w),
      solutionSteps: steps,
      canonical: `${kind}|${ops.map((o) => o ?? '-').join(',')}`,
    };
  }
  const keys = distinct(rng, rng.int(7, 9), 1, 60);
  const steps: Step[] = [];
  let out: number[];
  if (kind === 'minHeap') {
    const h: number[] = [];
    for (const v of keys) {
      h.push(v);
      let i = h.length - 1;
      while (i > 0 && h[(i - 1) >> 1] > h[i]) {
        const p = (i - 1) >> 1;
        [h[p], h[i]] = [h[i], h[p]];
        i = p;
      }
      steps.push({ k: 'ds.heapInsert', p: { v }, tex: arr(h) });
    }
    out = h;
  } else {
    let root: Node | undefined;
    for (const v of keys) {
      const path: number[] = [];
      root = bstInsert(root, v, path);
      if (path.length) steps.push({ k: 'ds.bstInsert', p: { v }, tex: [...path, v].join(' \\to ') });
    }
    out = kind === 'bstPreorder' ? pre(root) : post(root);
    steps.push({ k: kind === 'bstPreorder' ? 'ds.preorder' : 'ds.postorder', tex: arr(out) });
  }
  return {
    ...base,
    question: {
      latex: `\\mathrm{insert}:\\ ${keys.join(',\\ ')}`,
      plainText: `insert: ${keys.join(', ')}`,
      instructionKey: `q.ds.${kind}`,
    },
    data: { kind, keys } satisfies DsData,
    answer: sequence(out),
    solutionSteps: steps,
    canonical: `${kind}|${list(keys)}`,
  };
}
/** Independent checks: heap property + multiset, BST order by recursive splitting, stack/queue by counting. */
function dsCheck(d: DsData, out: number[]): boolean {
  if (d.kind === 'stack' || d.kind === 'queue') {
    const pushed = (d.ops ?? []).filter((o): o is number => o !== null);
    const pops = (d.ops ?? []).filter((o) => o === null).length;
    if (d.kind === 'queue') return sameSeq(out, pushed.slice(pops));
    const st: number[] = [];
    for (const o of d.ops ?? []) {
      if (o === null) st.splice(st.length - 1, 1);
      else st.splice(st.length, 0, o);
    }
    return sameSeq(out, st);
  }
  const keys = d.keys ?? [];
  if (d.kind === 'minHeap')
    return (
      [...out].sort((a, b) => a - b).join() === [...keys].sort((a, b) => a - b).join() &&
      out.every((v, i) => i === 0 || out[(i - 1) >> 1] <= v) &&
      heapBySiftCount(keys).join() === out.join()
    );
  // the root is the first key; smaller keys form the left subtree in their insertion order
  const order = (ks: number[]): number[] => {
    if (!ks.length) return [];
    const [r, ...rest] = ks;
    const l = order(rest.filter((x) => x < r));
    const g = order(rest.filter((x) => x > r));
    return d.kind === 'bstPreorder' ? [r, ...l, ...g] : [...l, ...g, r];
  };
  return sameSeq(out, order(keys));
}
function heapBySiftCount(keys: number[]): number[] {
  const h: number[] = [];
  keys.forEach((v) => {
    let i = h.length;
    h[i] = v;
    for (let p = Math.floor((i - 1) / 2); i > 0 && h[p] > v; i = p, p = Math.floor((i - 1) / 2)) {
      h[i] = h[p];
      h[p] = v;
    }
  });
  return h;
}
export const dsEngine: CategoryEngine = {
  id: 'CS05',
  version: '1.0.0',
  subcategories: Object.values(DS),
  generate: (rng, opts) => dsDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as DsData;
    return runChecks('structure-invariants@1', [
      ['nonEmptyResult', () => seqOf(ex).length > 0],
      ['recomputed', () => dsCheck(d, seqOf(ex))],
    ]);
  },
};

// ------------------------------------------------------------------ CS06 CPU scheduling
export interface Proc {
  a: number; // arrival
  b: number; // burst
}
export interface SchedData {
  kind: 'fcfs' | 'sjf' | 'srtf' | 'rr';
  procs: Proc[];
  q?: number;
}
export interface Seg {
  p: number; // 1-based process number
  s: number;
  e: number;
}
const SCHED: Record<Difficulty, { sub: string; kind: SchedData['kind']; n: [number, number]; zero: boolean }> = {
  1: { sub: 'fcfsSimultaneous', kind: 'fcfs', n: [3, 4], zero: true },
  2: { sub: 'fcfsArrivals', kind: 'fcfs', n: [4, 4], zero: false },
  3: { sub: 'sjfNonPreemptive', kind: 'sjf', n: [4, 4], zero: false },
  4: { sub: 'srtfPreemptive', kind: 'srtf', n: [4, 4], zero: false },
  5: { sub: 'roundRobin', kind: 'rr', n: [4, 5], zero: false },
};
/** Event-driven schedule (generator). */
export function schedule(d: SchedData): Seg[] {
  const rem = d.procs.map((p) => p.b);
  const segs: Seg[] = [];
  const push = (p: number, s: number, e: number) => {
    const last = segs[segs.length - 1];
    if (last && last.p === p + 1 && last.e === s) last.e = e;
    else segs.push({ p: p + 1, s, e });
  };
  const ready = (t: number) => d.procs.map((_, i) => i).filter((i) => d.procs[i].a <= t && rem[i] > 0);
  const nextArrival = (t: number) => Math.min(...d.procs.filter((p, i) => rem[i] > 0 && p.a > t).map((p) => p.a));
  let t = 0;
  if (d.kind === 'rr') {
    const q = d.q ?? 2;
    const queue: number[] = [];
    const arrived = new Set<number>();
    const admit = (upTo: number) => {
      d.procs
        .map((_, i) => i)
        .filter((i) => !arrived.has(i) && d.procs[i].a <= upTo)
        .sort((x, y) => d.procs[x].a - d.procs[y].a || x - y)
        .forEach((i) => {
          arrived.add(i);
          queue.push(i);
        });
    };
    admit(0);
    while (rem.some((r) => r > 0)) {
      if (!queue.length) {
        t = nextArrival(t);
        admit(t);
        continue;
      }
      const i = queue.shift() as number;
      const run = Math.min(q, rem[i]);
      push(i, t, t + run);
      t += run;
      rem[i] -= run;
      admit(t);
      if (rem[i] > 0) queue.push(i);
    }
    return segs;
  }
  let running = -1;
  while (rem.some((r) => r > 0)) {
    const r = ready(t);
    if (!r.length) {
      t = nextArrival(t);
      continue;
    }
    const key = (i: number) =>
      d.kind === 'fcfs'
        ? [d.procs[i].a, i]
        : d.kind === 'sjf'
          ? [d.procs[i].b, d.procs[i].a, i]
          : [rem[i], d.procs[i].a, i];
    const best = [...r].sort((x, y) => {
      const kx = key(x);
      const ky = key(y);
      for (let j = 0; j < kx.length; j++) if (kx[j] !== ky[j]) return kx[j] - ky[j];
      return 0;
    })[0];
    const i = d.kind === 'srtf' || running < 0 || rem[running] === 0 ? best : running;
    if (d.kind === 'srtf') {
      const arrivals = d.procs.filter((p, j) => rem[j] > 0 && p.a > t).map((p) => p.a);
      const until = Math.min(t + rem[i], ...arrivals);
      push(i, t, until);
      rem[i] -= until - t;
      t = until;
    } else {
      push(i, t, t + rem[i]);
      t += rem[i];
      rem[i] = 0;
    }
    running = rem[i] > 0 ? i : -1;
  }
  return segs;
}
const segTex = (segs: Seg[]) => segs.map((s) => `P_{${s.p}}\\,[${s.s}, ${s.e}]`).join('\\;\\ ');
function schedDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = SCHED[opts.difficulty];
  const n = rng.int(L.n[0], L.n[1]);
  const procs: Proc[] = Array.from({ length: n }, (_, i) => ({
    a: L.zero || i === 0 ? 0 : rng.int(0, 8),
    b: rng.int(1, 8),
  }));
  const d: SchedData = L.kind === 'rr' ? { kind: L.kind, procs, q: rng.int(2, 3) } : { kind: L.kind, procs };
  const segs = schedule(d);
  const done = procs.map((_, i) => Math.max(...segs.filter((s) => s.p === i + 1).map((s) => s.e)));
  const waits = procs.map((p, i) => done[i] - p.a - p.b);
  const total = waits.reduce((s, w) => s + w, 0);
  if (total === 0) return null;
  const table = `\\begin{array}{c|c|c}P & a & b\\\\\\hline ${procs.map((p, i) => `P_{${i + 1}} & ${p.a} & ${p.b}`).join('\\\\')}\\end{array}`;
  return {
    subcategory: L.sub,
    difficulty: opts.difficulty,
    question: {
      latex: d.q ? `${table}\\quad q = ${d.q}` : table,
      plainText: `${procs.map((p, i) => `P${i + 1}(a=${p.a}, b=${p.b})`).join(', ')}${d.q ? `, q=${d.q}` : ''}`,
      instructionKey: `q.sched.${L.kind}`,
    },
    data: d,
    answer: value(total),
    solutionSteps: [
      { k: 'sched.gantt', p: { gantt: segs.map((s) => `${s.p}:${s.s}-${s.e}`).join(',') }, tex: segTex(segs) },
      ...procs.map((p, i) => ({
        k: 'sched.wait',
        p: { p: i + 1 },
        tex: `W_{${i + 1}} = ${done[i]} - ${p.a} - ${p.b} = ${waits[i]}`,
      })),
      { k: 'result', tex: `${waits.join(' + ')} = ${total}` },
    ],
    canonical: `${L.kind}|${d.q ?? ''}|${procs.map((p) => `${p.a}/${p.b}`).join(',')}`,
    handwritingCells: n * 3,
  };
}
/** Independent unit-time simulation: one time unit at a time, the policy re-chosen at every tick. */
export function tickSchedule(d: SchedData): number[] {
  const n = d.procs.length;
  const rem = d.procs.map((p) => p.b);
  const done = new Array<number>(n).fill(0);
  const queue: number[] = [];
  let cur = -1;
  let used = 0;
  for (let t = 0; rem.some((r) => r > 0); t++) {
    for (let i = 0; i < n; i++) if (d.procs[i].a === t) queue.push(i);
    if (cur >= 0 && rem[cur] === 0) cur = -1;
    if (d.kind === 'rr') {
      if (cur >= 0 && used === (d.q ?? 2)) {
        queue.push(cur);
        cur = -1;
      }
      if (cur < 0 && queue.length) {
        cur = queue.shift() as number;
        used = 0;
      }
    } else {
      const avail = queue.filter((i) => rem[i] > 0);
      const pick = (f: (i: number) => number) =>
        avail.reduce(
          (b, i) =>
            f(i) < f(b) || (f(i) === f(b) && (d.procs[i].a < d.procs[b].a || (d.procs[i].a === d.procs[b].a && i < b)))
              ? i
              : b,
          avail[0],
        );
      if (d.kind === 'srtf' && avail.length) cur = pick((i) => rem[i]);
      else if (cur < 0 && avail.length) cur = pick((i) => (d.kind === 'sjf' ? d.procs[i].b : d.procs[i].a));
    }
    if (cur < 0) continue;
    rem[cur]--;
    used++;
    if (rem[cur] === 0) {
      done[cur] = t + 1;
      if (d.kind !== 'rr') queue.splice(queue.indexOf(cur), 1);
    }
  }
  return done.map((c, i) => c - d.procs[i].a - d.procs[i].b);
}
export const schedEngine: CategoryEngine = {
  id: 'CS06',
  version: '1.0.0',
  subcategories: Object.values(SCHED).map((s) => s.sub),
  generate: (rng, opts) => schedDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as SchedData;
    const w = tickSchedule(d);
    return runChecks('tick-simulation@1', [
      ['positiveBursts', () => d.procs.every((p) => p.b >= 1 && p.a >= 0)],
      ['nonNegativeWaits', () => w.every((x) => x >= 0)],
      ['recomputedByTicks', () => w.reduce((s, x) => s + x, 0) === valOf(ex)],
    ]);
  },
};
