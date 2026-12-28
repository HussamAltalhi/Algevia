// The laboratories on algorithms, data structures, complexity, database design and SQL (B05–B08, E12): compared with
// the engines of the exercises, with plain models, brute force and measured counts.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import initSqlJs from 'sql.js';
import { describe, expect, it, vi } from 'vitest';
import { Rat } from '../../src/core/rational.ts';
import { Rng } from '../../src/core/rng.ts';
import type { Difficulty } from '../../src/core/types.ts';
import { algoEngine, dsEngine, post, type AlgoData, type DsData } from '../../src/engines/cs/algorithms.ts';
import { measuredClass, run as runLoops, type LoopKind as EngineLoop } from '../../src/engines/cs/complexity.ts';
import { recheck as recheckDb } from '../../src/engines/cs/dbdesign.ts';
import { remap } from '../../src/engines/cs/p/er.ts';
import { recheck as recheckFd } from '../../src/engines/cs/p/fd.ts';
import { graphAlgEngine, type GalgData } from '../../src/engines/cs/p/graphalg.ts';
import {
  DEPENDENT,
  growthAt,
  KNOWN,
  loopCount,
  loopPolynomial,
  loopRules,
  loopTable,
  master,
  recursionTree,
  type Level,
  type LoopKind,
} from '../../src/labs/complexity.ts';
import {
  attrsReader,
  bcnf,
  candidateKeys,
  chase,
  closure,
  closureSteps,
  fdsReader,
  fdText,
  isBcnf,
  maskOf,
  minimalCover,
  names,
  normalForm,
  partsReader,
  preservation,
  synthesis,
  type Fd,
} from '../../src/labs/dependencies.ts';
import { MM, readEr, type ErText } from '../../src/labs/er.ts';
import { graphTrace, GRAPH_PSEUDO, type GraphAlgo, type GraphStep } from '../../src/labs/graphs.ts';
import { PSEUDO, SEARCH_PSEUDO, searchTrace, sortTrace, type SortId } from '../../src/labs/sorting.ts';
import { DATABASES, databaseOf, EXAMPLES, planMeaning, planRows, TASKS } from '../../src/labs/sql-practice.ts';
import {
  hashKeys,
  hashRun,
  heapRun,
  height,
  inorder,
  listOrder,
  listRun,
  opsReader,
  OPS,
  preorder,
  queueList,
  queueRun,
  stackRun,
  treeRun,
  type Op,
  type StructId,
} from '../../src/labs/structures.ts';
import { compareRows } from '../../src/sandbox/compare.ts';
import { runQuery } from '../../src/sandbox/run.ts';
import { planSql, precheck, type SqlValue } from '../../src/sandbox/sql.ts';
import type { Panel } from '../../src/ui/labs/kit.tsx';
import algorithms from '../../src/ui/labs/items/algorithms.tsx';
import complexityAnalyzer from '../../src/ui/labs/items/complexity-analyzer.tsx';
import dataStructures from '../../src/ui/labs/items/data-structures.tsx';
import databaseDesign from '../../src/ui/labs/items/database-design.tsx';
import sqlLab from '../../src/ui/labs/items/sql.tsx';
import { dijkstra, parseGraph, type Graph } from '../../src/viz/models.ts';

// the settings store has no state for rendering without a browser
vi.mock('../../src/settings/store.ts', async (original) => {
  const store = await original<typeof import('../../src/settings/store.ts')>();
  return { ...store, useSettings: () => store.getSettings() };
});

const SORTS: SortId[] = ['bubble', 'insertion', 'selection', 'merge', 'quick', 'heap'];
const asc = (a: readonly number[]) => [...a].sort((x, y) => x - y);
const arr = (a: readonly number[]) => `[${a.join(', ')}]`;
type Drafter = { generate: (rng: Rng, o: { difficulty: Difficulty }) => unknown };
interface DraftLike<D> {
  data: D;
  solutionSteps: { k: string; p?: Record<string, string | number>; tex?: string }[];
}
/** Exercises of an engine at one level. */
function drafts<D>(engine: unknown, seed: string, difficulty: Difficulty, count: number): DraftLike<D>[] {
  const rng = new Rng(seed);
  const out: DraftLike<D>[] = [];
  for (let i = 0; out.length < count && i < count * 60; i++) {
    const d = (engine as Drafter).generate(rng, { difficulty });
    if (d) out.push(d as DraftLike<D>);
  }
  expect(out.length).toBe(count);
  return out;
}
function permutations(n: number): number[][] {
  if (n === 0) return [[]];
  return permutations(n - 1).flatMap((p) => Array.from({ length: n }, (_, i) => [...p.slice(0, i), n, ...p.slice(i)]));
}
const last = <T>(a: readonly T[]) => a[a.length - 1];

// ---------------------------------------------------------------- B05 sorting and searching
describe('sorting', () => {
  it('sorts, keeps the numbers and points at real lines and cells at every step', () => {
    const rng = new Rng('cs1-sort');
    for (const id of SORTS)
      for (let r = 0; r < 60; r++) {
        const a = Array.from({ length: rng.int(2, 12) }, () => rng.int(-20, 20));
        const steps = sortTrace(id, a);
        expect(last(steps).a).toEqual(asc(a));
        expect(last(steps).k).toBe('done');
        steps.forEach((s, i) => {
          expect(PSEUDO[id][s.line]).toBeDefined();
          expect(s.at.every((x) => x >= 0 && x < a.length)).toBe(true);
          // each step counts at most one comparison
          const before = steps[i - 1] ?? { comparisons: 0, swaps: 0 };
          expect(s.comparisons - before.comparisons).toBeLessThanOrEqual(1);
          expect(s.swaps - before.swaps).toBeLessThanOrEqual(1);
          // while whole numbers move by swaps nothing gets lost
          if (['bubble', 'selection', 'quick', 'heap'].includes(id)) expect(asc(s.a)).toEqual(asc(a));
          // a cell called finished already holds its final number
          if (id !== 'insertion' && id !== 'merge') for (const d of s.done) expect(s.a[d]).toBe(asc(a)[d]);
        });
      }
  });
  it('counts what the formulas say, for every order of up to 6 numbers', () => {
    for (let n = 2; n <= 6; n++)
      for (const a of permutations(n)) {
        let inversions = 0;
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (a[i] > a[j]) inversions++;
        const all = (n * (n - 1)) / 2;
        expect(last(sortTrace('bubble', a)).swaps).toBe(inversions);
        const sel = last(sortTrace('selection', a));
        expect(sel.comparisons).toBe(all);
        expect(sel.swaps).toBeLessThan(n);
        const ins = sortTrace('insertion', a);
        expect(ins.filter((s) => s.k === 'shift').length).toBe(inversions);
        expect(last(ins).comparisons).toBeGreaterThanOrEqual(n - 1);
        expect(last(ins).comparisons).toBeLessThanOrEqual(inversions + n - 1);
        expect(last(sortTrace('merge', a)).comparisons).toBeLessThanOrEqual(n * Math.ceil(Math.log2(n)));
        expect(last(sortTrace('quick', a)).comparisons).toBeLessThanOrEqual(all);
      }
    const sorted = [1, 2, 3, 4, 5, 6, 7, 8];
    expect(last(sortTrace('bubble', sorted)).comparisons).toBe(7);
    expect(last(sortTrace('insertion', sorted)).comparisons).toBe(7);
    expect(last(sortTrace('quick', sorted)).comparisons).toBe(28);
    expect(last(sortTrace('merge', sorted)).writes).toBe(24);
  });
  it('shows the same states as the exercises CS04', () => {
    for (const d of drafts<AlgoData>(algoEngine, 'cs1-bubble', 2, 60)) {
      const swaps = sortTrace('bubble', d.data.a).filter((s) => s.k === 'swap');
      expect(swaps.slice(0, d.solutionSteps.length).map((s) => arr(s.a))).toEqual(d.solutionSteps.map((s) => s.tex));
    }
    for (const d of drafts<AlgoData>(algoEngine, 'cs1-selection', 3, 60)) {
      const passes = sortTrace('selection', d.data.a).filter((s) => s.k === 'swap' || s.k === 'inPlace');
      expect(passes.slice(0, d.data.k).map((s) => arr(s.a))).toEqual(d.solutionSteps.map((s) => s.tex));
    }
    for (const d of drafts<AlgoData>(algoEngine, 'cs1-insertion', 4, 60)) {
      const placed = sortTrace('insertion', d.data.a).filter((s) => s.k === 'place');
      const want = d.solutionSteps.filter((s) => s.k === 'algo.insert');
      expect(placed.map((s) => [s.p.s, arr(s.a)])).toEqual(want.map((s) => [s.p!.shifts, s.tex]));
    }
    for (const d of drafts<AlgoData>(algoEngine, 'cs1-lomuto', 5, 60)) {
      const steps = sortTrace('quick', d.data.a);
      const first = steps.slice(0, steps.findIndex((s) => s.k === 'pivotPlaced') + 1);
      const swaps = first.filter((s) => s.k === 'swap').map((s) => arr(s.a));
      const want = d.solutionSteps.filter((s) => s.k === 'algo.partitionSwap').map((s) => s.tex);
      expect(swaps.slice(0, want.length)).toEqual(want);
      expect(arr(last(first).a)).toBe(last(d.solutionSteps).tex);
      expect(last(first).p.i).toBe(last(d.solutionSteps).p!.pos);
    }
  });
});

describe('searching', () => {
  it('probes the same positions as the exercises CS04', () => {
    for (const d of drafts<AlgoData>(algoEngine, 'cs1-binary', 1, 80)) {
      const steps = searchTrace('binary', d.data.a, d.data.t!);
      const probes = steps.filter((s) => s.mid !== null).map((s) => ({ lo: s.lo, hi: s.hi, mid: s.mid }));
      expect(probes).toEqual(d.solutionSteps.filter((s) => s.k === 'algo.probe').map((s) => s.p));
    }
  });
  it('finds what is there when the numbers are sorted, in at most ⌊log₂ n⌋ + 1 looks', () => {
    const rng = new Rng('cs1-search');
    for (let r = 0; r < 300; r++) {
      const a = asc(Array.from({ length: rng.int(1, 20) }, () => rng.int(-30, 30)));
      const t = rng.int(-32, 32);
      for (const id of ['linear', 'binary'] as const) {
        const end = last(searchTrace(id, a, t));
        expect(end.k).toBe(a.includes(t) ? 'found' : 'missing');
        if (end.k === 'found') expect(a[end.mid!]).toBe(t);
        expect(end.looks).toBeLessThanOrEqual(id === 'linear' ? a.length : Math.floor(Math.log2(a.length)) + 1);
        for (const s of searchTrace(id, a, t)) expect(SEARCH_PSEUDO[id][s.line]).toBeDefined();
      }
    }
  });
  it('misses the number in the example with unsorted input', () => {
    expect(last(searchTrace('binary', [7, 3, 12, 5, 9, 1, 8], 9)).k).toBe('missing');
  });
});

// ---------------------------------------------------------------- B05 graphs
const LET = 'ABCDEFGHIJ';
const stepsOf = (g: Graph, algo: GraphAlgo, s = g.nodes[0]): GraphStep[] => {
  const t = graphTrace(g, algo, s);
  if (!t.ok) throw new Error(t.need);
  return t.steps;
};
/** The graph of an exercise as typed text; null when a vertex has no edge, which cannot be typed. */
function typed(d: GalgData): Graph | null {
  if (d.kind === 'bellmanFord') return null; // negative weights, which cannot be typed either
  const g = parseGraph(
    d.edges.map(([u, v, w]) => `${LET[u]}${d.directed ? '>' : '-'}${LET[v]}${w ? ` ${w}` : ''}`).join(', '),
  );
  return g.nodes.length === d.n ? g : null;
}
function randomGraph(rng: Rng, directed: boolean, distinct = false): Graph {
  const n = rng.int(3, 7);
  const pairs: string[] = [];
  const w = rng.shuffle(Array.from({ length: 60 }, (_, i) => i + 1));
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      if ((directed ? i !== j : i < j) && rng.bool(directed ? 0.25 : 0.5))
        pairs.push(`${LET[i]}${directed ? '>' : '-'}${LET[j]} ${distinct ? w.pop() : rng.int(1, 9)}`);
  return parseGraph(pairs.length ? rng.shuffle(pairs).join(', ') : directed ? 'A>B' : 'A-B');
}
/** The weight of a minimum spanning tree by trying every set of n − 1 edges. */
function lightest(g: Graph): number | null {
  let best: number | null = null;
  for (let m = 0; m < 1 << g.edges.length; m++) {
    const es = g.edges.filter((_, i) => m & (1 << i));
    if (es.length !== g.nodes.length - 1) continue;
    const reach = new Set([g.nodes[0]]);
    for (let r = 0; r < g.nodes.length; r++)
      for (const e of es) if (reach.has(e.u) || reach.has(e.v)) reach.add(e.u).add(e.v);
    if (reach.size < g.nodes.length) continue;
    const w = es.reduce((s, e) => s + e.w, 0);
    if (best === null || w < best) best = w;
  }
  return best;
}
const mr = (v: string) => `\\mathrm{${v}}`;

describe('graph algorithms', () => {
  it('works through the exercises CS20 in the same steps', () => {
    const seen = new Set<string>();
    for (const level of [1, 2, 3, 4, 5] as Difficulty[])
      for (const d of drafts<GalgData>(graphAlgEngine, `cs1-graph-${level}`, level, 90)) {
        const g = typed(d.data);
        if (!g) continue;
        const { kind } = d.data;
        const s = LET[d.data.s ?? 0];
        const p = d.solutionSteps.filter((x) => x.k.startsWith('galg.'));
        if (kind === 'bfsOrder' || kind === 'bfsTree') {
          const mine = stepsOf(g, 'bfs', s).filter((x) => x.k === 'dequeue');
          expect(
            mine.map((x) => {
              const vs = x.p.vs === '–' ? '\\varnothing' : String(x.p.vs).split(', ').map(mr).join(',\\ ');
              return `${mr(String(x.p.u))}:\\ ${vs}`;
            }),
          ).toEqual(p.map((x) => x.tex));
        } else if (kind === 'dfsOrder') {
          const mine = stepsOf(g, 'dfs', s).filter((x) => x.k === 'visit' && x.p.from !== '–');
          expect(mine.map((x) => [x.p.from, x.p.u])).toEqual(p.map((x) => [x.p!.u, x.p!.v]));
        } else if (kind === 'dfsTimes') {
          // the exercise goes on with the vertices that A does not reach
          const mine = stepsOf(g, 'dfs', 'A').filter((x) => x.k === 'visit' || x.k === 'back');
          expect(mine.map((x) => [x.k === 'visit' ? 'galg.discover' : 'galg.finish', x.p.u, x.p.t])).toEqual(
            p.slice(0, mine.length).map((x) => [x.k, x.p!.v, x.p!.t]),
          );
        } else if (kind === 'topoOrder') {
          const mine = stepsOf(g, 'topo').filter((x) => x.k === 'take');
          expect(
            mine.map((x) => `\\{${String(x.p.vs).split(', ').map(mr).join(',')}\\} \\Rightarrow ${mr(String(x.p.v))}`),
          ).toEqual(p.filter((x) => x.k === 'galg.take').map((x) => x.tex));
        } else if (kind === 'cycleVertices') {
          expect(last(stepsOf(g, 'topo')).k).toBe('cycle');
        } else if (kind === 'dijkstraTable' || kind === 'dijkstraOrder') {
          const all = stepsOf(g, 'dijkstra', s);
          const at = all.flatMap((x, i) => (x.k === 'settle' ? [i] : []));
          expect(at.map((i) => [all[i].p.u, all[i].p.d])).toEqual(p.map((x) => [x.p!.v, x.p!.d]));
          at.forEach((_, k) => {
            const row = all[(at[k + 1] ?? all.length) - 1].value;
            const tex = g.nodes.map((v) => `${mr(v)}{:}\\,${row[v] === Infinity ? '\\infty' : row[v]}`);
            expect(tex.join(',\\ ')).toBe(p[k].tex);
          });
        } else if (kind === 'mstEdges') {
          const mine = stepsOf(g, 'kruskal').filter((x) => x.k === 'accept' || x.k === 'reject');
          expect(mine.map((x) => [`galg.${x.k}`, `${x.p.u}–${x.p.v}`, x.p.w])).toEqual(
            p.map((x) => [x.k, x.p!.e, x.p!.w]),
          );
        } else continue;
        seen.add(kind);
      }
    expect(seen.size).toBe(9);
  });
  it('gives shortest distances and minimum spanning trees', () => {
    const rng = new Rng('cs1-mst');
    let trees = 0;
    for (let r = 0; r < 120; r++) {
      const directed = rng.bool();
      const g = randomGraph(rng, directed);
      const s = rng.pick(g.nodes);
      const dist = last(stepsOf(g, 'dijkstra', s)).value;
      // Bellman–Ford as the independent method
      const d: Record<string, number> = Object.fromEntries(g.nodes.map((n) => [n, n === s ? 0 : Infinity]));
      for (let k = 0; k < g.nodes.length; k++)
        for (const e of g.edges) {
          d[e.v] = Math.min(d[e.v], d[e.u] + e.w);
          if (!directed) d[e.u] = Math.min(d[e.u], d[e.v] + e.w);
        }
      expect(dist).toEqual(d);
      expect(dist).toEqual(Object.fromEntries(dijkstra(g, s).dist));
      if (directed || g.edges.length > 14) continue;
      const best = lightest(g);
      const [prim, kruskal] = [last(stepsOf(g, 'prim', s)), last(stepsOf(g, 'kruskal'))];
      expect(prim.k).toBe(best === null ? 'unreached' : 'end');
      expect(kruskal.k).toBe(prim.k);
      if (best === null) continue;
      trees++;
      expect([prim.p.sum, kruskal.p.sum]).toEqual([best, best]);
      expect(prim.edges.length).toBe(g.nodes.length - 1);
    }
    expect(trees).toBeGreaterThan(20);
  });
  it('gives an order in which every arrow points forward, or names a cycle', () => {
    const rng = new Rng('cs1-topo');
    const kinds = new Set<string>();
    for (let r = 0; r < 150; r++) {
      const g = randomGraph(rng, true);
      const end = last(stepsOf(g, 'topo'));
      kinds.add(end.k);
      if (end.k === 'end') {
        expect([...end.order].sort()).toEqual(g.nodes);
        for (const e of g.edges) expect(end.order.indexOf(e.u)).toBeLessThan(end.order.indexOf(e.v));
      } else {
        // every vertex left over has an arrow from another one left over
        const left = g.nodes.filter((n) => !end.order.includes(n));
        for (const v of left) expect(g.edges.some((e) => e.v === v && left.includes(e.u))).toBe(true);
      }
    }
    expect(kinds).toEqual(new Set(['end', 'cycle']));
  });
  it('asks for the right kind of graph and stays inside its pseudocode', () => {
    expect(graphTrace(parseGraph('A-B'), 'topo', 'A')).toEqual({ ok: false, need: 'directed' });
    expect(graphTrace(parseGraph('A>B'), 'prim', 'A')).toEqual({ ok: false, need: 'undirected' });
    const rng = new Rng('cs1-lines');
    for (const algo of Object.keys(GRAPH_PSEUDO) as GraphAlgo[])
      for (let r = 0; r < 20; r++) {
        const g = randomGraph(rng, algo === 'topo');
        for (const s of stepsOf(g, algo)) {
          expect(GRAPH_PSEUDO[algo][s.line]).toBeDefined();
          expect(s.edges.every((i) => !!g.edges[i])).toBe(true);
        }
      }
  });
});

describe('review: how the traces end', () => {
  it('ends every algorithm at its loop and says when a graph is not connected', () => {
    const end = (algo: GraphAlgo, text: string) => last(stepsOf(parseGraph(text), algo));
    expect(GRAPH_PSEUDO.bfs[end('bfs', 'A-B, B-C').line]).toContain('while');
    expect(GRAPH_PSEUDO.dijkstra[end('dijkstra', 'A-B, B-C').line]).toContain('while');
    expect(end('prim', 'A-B 4, C-D 1')).toMatchObject({ k: 'unreached', p: { vs: 'C, D', sum: 4 } });
    expect(end('kruskal', 'A-B 4, C-D 1')).toMatchObject({ k: 'unreached', p: { parts: 2, sum: 5 } });
    expect(end('topo', 'A>B, B>C, C>B')).toMatchObject({ k: 'cycle', p: { vs: 'B, C' } });
    // sorted input: bubble sort leaves at "stop", the others when their loop has no pass left
    expect(PSEUDO.bubble[last(sortTrace('bubble', [1, 2, 3])).line]).toContain('stop');
    expect(PSEUDO.heap[last(sortTrace('heap', [1, 2, 3])).line]).toContain('for end');
  });
});

// ---------------------------------------------------------------- B06 data structures
function randomOps(rng: Rng, id: StructId, n: number, hi = 12): Op[] {
  const all = Object.entries(OPS[id]);
  return Array.from({ length: n }, () => {
    const [name, needs] = rng.bool(0.4) ? all[0] : rng.pick(all);
    return { name, v: needs ? rng.int(-hi, hi) : null };
  });
}
describe('data structures against plain models', () => {
  const rng = new Rng('cs1-structures');
  it('stack, queue and linked list', () => {
    for (let r = 0; r < 150; r++) {
      const st: number[] = [];
      for (const s of stackRun(randomOps(rng, 'stack', 30)).slice(1)) {
        const { name, v } = s.op!;
        expect(s.done).toBe(name === 'push' || st.length > 0);
        if (name === 'push') st.push(v!);
        if (name === 'pop') st.pop();
        expect(s.view.cells).toEqual(st);
        expect(s.holds).toBe(true);
      }
      const q: number[] = [];
      const c = rng.int(2, 10);
      for (const s of queueRun(randomOps(rng, 'queue', 30), c).slice(1)) {
        const { name, v } = s.op!;
        expect(s.done).toBe(name === 'enqueue' ? q.length < c : q.length > 0);
        if (name === 'enqueue' && q.length < c) q.push(v!);
        if (name === 'dequeue') q.shift();
        expect(queueList(s.view)).toEqual(q);
        expect(s.view.cells.filter((x) => x !== null).length).toBe(q.length);
        expect(s.holds).toBe(true);
      }
      let l: number[] = [];
      for (const s of listRun(randomOps(rng, 'list', 30)).slice(1)) {
        const { name, v } = s.op!;
        if (name === 'delete' || name === 'find') expect(s.done).toBe(l.includes(v!));
        if (name === 'append') l.push(v!);
        if (name === 'prepend') l.unshift(v!);
        if (name === 'delete' && l.includes(v!)) l.splice(l.indexOf(v!), 1);
        if (name === 'reverse') l = l.reverse();
        expect(listOrder(s.view).map((n) => n.v)).toEqual(l);
        expect(s.holds).toBe(true);
      }
    }
  });
  it('search trees hold a sorted set, and the AVL tree stays low', () => {
    for (let r = 0; r < 150; r++)
      for (const kind of ['bst', 'avl'] as const) {
        const set = new Set<number>();
        for (const s of treeRun(randomOps(rng, kind, 40, 20), kind).slice(1)) {
          const { name, v } = s.op!;
          expect(s.done).toBe(name === 'insert' ? !set.has(v!) : set.has(v!));
          if (name === 'insert') set.add(v!);
          if (name === 'delete') set.delete(v!);
          expect(inorder(s.view.root)).toEqual(asc([...set]));
          expect(s.holds).toBe(true);
          if (kind === 'avl') expect(height(s.view.root)).toBeLessThanOrEqual(1.4405 * Math.log2(set.size + 2));
        }
      }
  });
  it('rotates as known', () => {
    const ins = (...xs: number[]) => xs.map((v): Op => ({ name: 'insert', v }));
    const tree = (ops: Op[]) => preorder(last(treeRun(ops, 'avl')).view.root);
    expect(tree(ins(10, 20, 30))).toEqual([20, 10, 30]);
    expect(tree(ins(30, 20, 10))).toEqual([20, 10, 30]);
    expect(tree(ins(30, 10, 20))).toEqual([20, 10, 30]);
    expect(tree(ins(10, 30, 20))).toEqual([20, 10, 30]);
    expect(tree([...ins(30, 20, 40, 10), { name: 'delete', v: 40 }])).toEqual([20, 10, 30]);
  });
  it('heap and hash table', () => {
    for (let r = 0; r < 150; r++) {
      let h: number[] = [];
      for (const s of heapRun(randomOps(rng, 'heap', 40)).slice(1)) {
        const { name, v } = s.op!;
        expect(s.done).toBe(name === 'insert' || h.length > 0);
        if (name === 'insert') h = asc([...h, v!]);
        if (name === 'removeMin') h.shift();
        expect(asc(s.view.h)).toEqual(h);
        if (h.length) expect(s.view.h[0]).toBe(h[0]);
        expect(s.holds).toBe(true);
      }
      const m = rng.int(2, 13);
      for (const method of ['chaining', 'probing'] as const) {
        const set = new Set<number>();
        for (const s of hashRun(randomOps(rng, 'hash', 40, 30), m, method).slice(1)) {
          const { name, v } = s.op!;
          const full = method === 'probing' && set.size === m;
          expect(s.done).toBe(name === 'insert' ? !set.has(v!) && !full : set.has(v!));
          if (name === 'insert' && !full) set.add(v!);
          if (name === 'delete') set.delete(v!);
          expect(asc(hashKeys(s.view))).toEqual(asc([...set]));
          expect(s.view.size).toBe(set.size);
          expect(s.holds).toBe(true);
        }
      }
    }
  });
  it('shows the same states as the exercises CS05', () => {
    for (const level of [1, 2, 3, 4, 5] as Difficulty[])
      for (const d of drafts<DsData>(dsEngine, `cs1-ds-${level}`, level, 50)) {
        const { kind, ops, keys } = d.data;
        const ins = (keys ?? []).map((v): Op => ({ name: 'insert', v }));
        const tex = d.solutionSteps.map((s) => s.tex);
        if (kind === 'stack') {
          const mine = stackRun(ops!.map((v) => ({ name: v === null ? 'pop' : 'push', v })));
          expect(mine.slice(1).map((s) => arr(s.view.cells))).toEqual(tex);
        } else if (kind === 'queue') {
          const mine = queueRun(
            ops!.map((v) => ({ name: v === null ? 'dequeue' : 'enqueue', v })),
            10,
          );
          expect(mine.slice(1).map((s) => `[${queueList(s.view).join(', ')}]`)).toEqual(tex);
        } else if (kind === 'minHeap') {
          expect(
            heapRun(ins)
              .slice(1)
              .map((s) => arr(s.view.h)),
          ).toEqual(tex);
        } else {
          const { root } = last(treeRun(ins, 'bst')).view;
          expect(arr(kind === 'bstPreorder' ? preorder(root) : post(root))).toBe(last(tex));
        }
      }
  });
  it('says that the queue goes round only when it does', () => {
    const ops = 'enqueue 1, enqueue 2, enqueue 3, dequeue, dequeue, enqueue 4, enqueue 5'.split(', ').map((x) => {
      const [name, v] = x.split(' ');
      return { name, v: v ? Number(v) : null };
    });
    const round = queueRun(ops, 3).map((s) => s.said.some((x) => x.b.en.startsWith('The end of the array')));
    expect(round).toEqual([false, false, false, false, false, false, true, false]);
  });
  it('reads operations and says what is wrong', () => {
    const read = opsReader('stack');
    expect(read('push ٣; POP\npeek')).toEqual({
      ok: true,
      value: [
        { name: 'push', v: 3 },
        { name: 'pop', v: null },
        { name: 'peek', v: null },
      ],
    });
    expect(read('').ok).toBe(true);
    for (const x of [
      'push',
      'pop 3',
      'push 1.5',
      'push 1000',
      'shove 3',
      'ادفع 3',
      'push 3 4',
      'x'.repeat(1e4),
      'pop,'.repeat(41),
    ])
      expect(read(x).ok, x.slice(0, 20)).toBe(false);
  });
});

// ---------------------------------------------------------------- E12 complexity
/** The count of a loop nest by sums over tables instead of running the loops. */
function tableCount(levels: Level[], n: number): number {
  let work: (u: number) => number = () => 1;
  for (let d = levels.length - 1; d >= 0; d--) {
    const inner = work;
    const { k, c } = levels[d];
    const over = (vs: number[]) => vs.reduce((s, v) => s + inner(v), 0);
    const upTo = (step: number) => Array.from({ length: Math.ceil(n / step) }, (_, i) => 1 + i * step);
    if (k === 'outer' || k === 'rest') {
      // a fixed number of passes can lead beyond n
      const top = Math.max(n, c);
      const sum = new Float64Array(top + 1);
      for (let v = 1; v <= top; v++) sum[v] = sum[v - 1] + inner(v);
      work = k === 'outer' ? (u) => sum[u] : (u) => sum[n] - sum[Math.min(u, n + 1) - 1];
    } else if (k === 'multiples') {
      const memo = new Map<number, number>();
      work = (u) => {
        if (!memo.has(u)) {
          let s = 0;
          for (let v = u; v <= n; v += u) s += inner(v);
          memo.set(u, s);
        }
        return memo.get(u)!;
      };
    } else {
      const vs: number[] = [];
      if (k === 'double') for (let v = 1; v < n; v *= c) vs.push(v);
      if (k === 'halve') for (let v = n; v > 1; v = Math.floor(v / c)) vs.push(v);
      const all =
        k === 'n'
          ? over(upTo(1))
          : k === 'step'
            ? over(upTo(c))
            : k === 'const'
              ? over(Array.from({ length: c }, (_, i) => i + 1))
              : over(vs);
      work = () => all;
    }
  }
  return work(0);
}
const LOOPS: LoopKind[] = ['n', 'step', 'const', 'double', 'halve', 'outer', 'rest', 'multiples'];
const nests = (depth: number, c = 2): Level[][] =>
  depth === 0
    ? [[]]
    : nests(depth - 1, c).flatMap((l) =>
        LOOPS.filter((k) => l.length > 0 || !DEPENDENT.includes(k)).map((k) => [...l, { k, c }]),
      );

describe('nested loops', () => {
  it('counts as a table of sums does', () => {
    for (const l of [...nests(1), ...nests(2), ...nests(3), ...nests(2, 3)])
      for (const n of [1, 2, 3, 7, 16, 25]) expect(loopCount(l, n), JSON.stringify([l, n])).toBe(tableCount(l, n));
  });
  it('gives the growth that the counts show, for all patterns up to three loops', () => {
    let covered = 0;
    let open = 0;
    for (const l of [...nests(1), ...nests(2), ...nests(3)]) {
      const g = loopRules(l)[0]?.g;
      if (!g) {
        open++;
        continue;
      }
      covered++;
      expect(g.c).toBe(0);
      const q = (n: number) => tableCount(l, n) / growthAt(g, n);
      // one logarithm too many or too few would change this quotient by a quarter, one power of n by a factor of 16
      expect(Math.abs(q(2 ** 16) / q(2 ** 12) - 1), JSON.stringify(l)).toBeLessThan(0.17);
    }
    expect(covered).toBeGreaterThan(300);
    expect(open).toBeLessThan(covered / 5);
  });
  it('agrees with the exercises CS11', () => {
    const CLASS = [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
      [2, 0],
      [3, 0],
    ];
    const L = (k: LoopKind, c = 2): Level => ({ k, c });
    const same: [Level[], { kind: EngineLoop; a?: number; s?: number; k?: number; c?: number; v?: number }, boolean][] =
      [
        [[L('step', 3)], { kind: 'linearStep', a: 0, s: 3 }, true],
        [[L('double', 3)], { kind: 'doubling', k: 3 }, true],
        [[L('halve', 2)], { kind: 'halving', k: 2 }, true],
        [[L('const', 7)], { kind: 'constant', c: 7 }, true],
        [[L('n'), L('const', 4)], { kind: 'nestedConst', c: 4 }, true],
        [[L('n'), L('outer')], { kind: 'triangular', v: 3 }, true],
        [[L('n'), L('rest')], { kind: 'triangular', v: 0 }, true],
        [[L('n'), L('double')], { kind: 'linearLog' }, true],
        [[L('double'), L('outer')], { kind: 'geometric' }, true],
        [[L('n'), L('n'), L('outer')], { kind: 'triple' }, false],
        [[L('n'), L('multiples')], { kind: 'harmonic' }, false],
      ];
    for (const [mine, theirs, exact] of same) {
      const g = loopRules(mine)[0]!.g;
      expect([g.a, g.b], theirs.kind).toEqual(CLASS[measuredClass(theirs)]);
      if (exact) for (let n = 1; n <= 40; n++) expect(loopCount(mine, n), theirs.kind).toBe(runLoops(theirs, n));
    }
  });
  it('gives polynomials that hold beyond the points they were made from', () => {
    let checked = 0;
    for (const l of [...nests(1, 3), ...nests(2, 3), ...nests(3, 3)]) {
      const p = loopPolynomial(l);
      if (!p) continue;
      checked++;
      for (let n = p.from; n <= p.from + 12; n++) {
        const y = p.coef.reduceRight((s, c) => s.mul(Rat.of(n)).add(c), Rat.ZERO);
        expect(y.eq(loopCount(l, n)!), JSON.stringify([l, n])).toBe(true);
      }
    }
    expect(checked).toBeGreaterThan(30);
  });
  it('stops at the limit', () => {
    const deep: Level[] = Array.from({ length: 4 }, () => ({ k: 'n', c: 2 }));
    expect(loopCount(deep, 1000, 1e4)).toBeNull();
    expect(loopTable(deep).every((r) => r.count <= 2e5)).toBe(true);
  });
});

describe('recurrences', () => {
  const R = (a: number, b: number, k: number, p = 0) => ({ a, b: Rat.of(b), k: Rat.of(k), p });
  it('knows the textbook cases', () => {
    const say = (r: ReturnType<typeof R>) => {
      const m = master(r);
      return m.ok ? [m.case, m.tex.replace(/\\,|\s/g, '')] : m.why;
    };
    expect(say(R(2, 2, 1))).toEqual([2, 'n\\logn']);
    expect(say(R(1, 2, 0))).toEqual([2, '\\logn']);
    expect(say(R(4, 2, 1))).toEqual([1, 'n^{2}']);
    expect(say(R(2, 2, 2))).toEqual([3, 'n^{2}']);
    expect(say(R(2, 2, 1, 1))).toEqual([2, 'n\\log^{2}n']);
    expect(say(R(2, 2, 1, -1))).toEqual([2, 'n\\log\\logn']);
    expect(say(R(2, 2, 1, -2))).toEqual([2, 'n']);
    expect(say(R(0, 2, 1))).toBe('a');
    expect(say(R(1, 1, 1))).toBe('b');
  });
  it('gives bounds that the values of T follow', () => {
    const cases = new Set<number>();
    for (const a of [1, 2, 3, 4, 7, 8, 9])
      for (const b of [2, 3, 4])
        for (const k of [0, 1, 2, 3])
          for (const p of [-2, -1, 0, 1, 2]) {
            const m = master(R(a, b, k, p));
            if (!m.ok) throw new Error('not covered');
            const exact = a - b ** k;
            expect(m.case).toBe(exact > 0 ? 1 : exact < 0 ? 3 : 2);
            cases.add(m.case);
            // near the edge between two cases the values settle only for astronomically large n
            const near = Math.max(a / b ** k, b ** k / a);
            if (exact !== 0 && near < 1.3) continue;
            const top = Math.floor(280 / (Math.log10(b) * Math.max(1, k, Math.log(a) / Math.log(b))));
            const q = new Map<number, number>();
            for (let j = 1, t = 1; j <= top; j++) {
              t = a * t + b ** (j * k) * j ** p;
              if (j === top || j === top >> 1) q.set(j, t / m.at(b ** j));
            }
            expect(Math.abs(q.get(top)! / q.get(top >> 1)! - 1), JSON.stringify([a, b, k, p])).toBeLessThan(0.12);
          }
    expect(cases.size).toBe(3);
  });
  it('adds the levels of the tree up to T(n)', () => {
    for (const [a, b, k, p] of [
      [2, 2, 1, 0],
      [3, 2, 1, 0],
      [1, 2, 0, 0],
      [4, 2, 2, 1],
      [2, 4, 1, 0],
    ]) {
      const t = recursionTree(R(a, b, k, p))!;
      const T = (n: number, j: number): number => (n === 1 ? 1 : a * T(n / b, j - 1) + n ** k * j ** p);
      expect(t.exact).toBe(true);
      expect(t.total).toBe(T(b ** t.m, t.m));
      expect(t.levels.reduce((s, l) => s + l.total, 0)).toBe(t.total);
    }
    expect(recursionTree({ a: 2, b: Rat.of(3, 2), k: Rat.ONE, p: 0 })).toBeNull();
  });
  it('says "stable" exactly for the algorithms that keep equal elements in order', () => {
    const tuples = (n: number): number[][] =>
      n ? tuples(n - 1).flatMap((t) => [0, 1, 2].map((x) => [...t, x])) : [[]];
    for (const id of SORTS) {
      let stable = true;
      for (const n of [2, 3, 4, 5])
        for (const t of tuples(n)) {
          // elements that compare by their key and remember where they stood
          const items = t.map((k, i) => ({ k, i, valueOf: () => k }));
          const out = last(sortTrace(id, items as never)).a as unknown as typeof items;
          for (let j = 1; j < n; j++) {
            expect(out[j - 1].k).toBeLessThanOrEqual(out[j].k);
            if (out[j - 1].k === out[j].k && out[j - 1].i > out[j].i) stable = false;
          }
        }
      const row = KNOWN.find((k) => k.id === (id === 'heap' ? 'heapsort' : id))!;
      expect(row.stable, id).toBe(stable);
    }
  });
  it('states costs that the counted steps follow', () => {
    const rng = new Rng('cs1-known');
    const cost = (id: SortId, a: number[]) => {
      const s = last(sortTrace(id, a));
      return s.comparisons + s.swaps + s.writes;
    };
    const f: Record<string, (n: number) => number> = {
      n: (n) => n,
      'n \\log n': (n) => n * Math.log2(n),
      'n^{2}': (n) => n * n,
    };
    // the quotient of count and formula may not drift when n grows fivefold; a wrong class drifts by 1.5 or more (n log n against n)
    const follows = (id: SortId, tex: string, input: (n: number) => number[]) => {
      const q = [24, 120].map((n) => {
        const runs = Array.from({ length: 6 }, () => cost(id, input(n)));
        return runs.reduce((x, y) => x + y) / runs.length / f[tex](n);
      });
      expect(Math.max(...q) / Math.min(...q), `${id} ${tex}`).toBeLessThan(1.4);
    };
    const up = (n: number) => Array.from({ length: n }, (_, i) => i);
    for (const id of SORTS) {
      const row = KNOWN.find((k) => k.id === (id === 'heap' ? 'heapsort' : id))!;
      if (id !== 'quick') follows(id, row.best!, up);
      follows(id, row.average!, (n) => rng.shuffle(up(n)));
      if (id !== 'heap') follows(id, row.worst, (n) => (id === 'merge' ? up(n) : up(n).reverse()));
    }
  });
  it('explains case 2 by its logarithm and tells close numbers apart', () => {
    const open = (a: string, b: string, k: string, p: string) =>
      renderToStaticMarkup(createElement(complexityAnalyzer[1].View, { start: { a, b, k, p } as never }));
    expect(open('2', '2', '1', '0')).toContain('عامل');
    expect(open('2', '2', '1', '-1')).toContain('فينمو مثل');
    expect(open('2', '2', '1', '-2')).toContain('يبقى محدودًا');
    expect(open('3', '4', '1', '1')).toContain('شرط الانتظام');
  });
  it('gives the count of constant loops for every n', () => {
    expect(loopPolynomial([{ k: 'const', c: 20 }])).toMatchObject({ from: 1 });
    // 1..5 around u..n: for n < 4 some inner loops are empty
    expect(
      loopPolynomial([
        { k: 'const', c: 5 },
        { k: 'rest', c: 2 },
      ])!.from,
    ).toBe(4);
  });
  it('lists known algorithms with a reason in both languages', () => {
    expect(new Set(KNOWN.map((k) => k.id)).size).toBe(KNOWN.length);
    const of = (id: string) => KNOWN.find((k) => k.id.startsWith(id))!;
    expect(of('merge').worst.replace(/\\,|\s/g, '')).toBe('n\\logn');
    expect(of('quick').worst).toBe('n^{2}');
    expect(of('linear').worst).toBe('n');
    for (const k of KNOWN) expect(k.why.en.length * k.why.ar.length).toBeGreaterThan(400);
  });
});

// ---------------------------------------------------------------- B07 dependencies
function randomFds(rng: Rng, n: number, count = rng.int(1, 6)): Fd[] {
  const set = (max: number) => {
    let m = 0;
    for (let i = rng.int(1, max); i > 0; i--) m |= 1 << rng.int(0, n - 1);
    return m;
  };
  return Array.from({ length: count }, () => ({ l: set(3), r: set(2) }));
}
const pairs = (fds: Fd[]) => fds.map((f): [string, string] => [names(f.l), names(f.r)]);
const singles = (fds: Fd[]) => pairs(fds).flatMap(([l, r]) => [...r].map((a): [string, string] => [l, a]));
/** Rows that satisfy the dependencies: random rows, taken in turn as long as nothing is violated. */
function instance(rng: Rng, n: number, fds: Fd[]): number[][] {
  const rows: number[][] = [];
  const same = (x: number[], y: number[], m: number) => x.every((v, j) => !(m & (1 << j)) || v === y[j]);
  for (let i = 0; i < 40 && rows.length < 7; i++) {
    const r = Array.from({ length: n }, () => rng.int(0, 1));
    if (rows.some((q) => q.join() === r.join())) continue;
    if (rows.every((q) => fds.every((f) => !same(q, r, f.l) || same(q, r, f.r)))) rows.push(r);
  }
  return rows;
}
/** The natural join of the projections of `rows` onto the parts. */
function joined(rows: number[][], n: number, parts: number[]): number[][] {
  let out: (number | null)[][] = [Array.from({ length: n }, () => null)];
  for (const p of parts) {
    const next = new Map<string, (number | null)[]>();
    for (const o of out)
      for (const r of rows)
        if (o.every((v, j) => !(p & (1 << j)) || v === null || v === r[j])) {
          const m = o.map((v, j) => (p & (1 << j) ? r[j] : v));
          next.set(m.join(), m);
        }
    out = [...next.values()];
  }
  return out as number[][];
}
describe('functional dependencies', () => {
  it('agrees with the check of the exercises CS12 on closures, keys and normal form', () => {
    const rng = new Rng('cs1-fd');
    const forms = new Set<number>();
    for (let r = 0; r < 400; r++) {
      const n = rng.int(2, 6);
      const fds = randomFds(rng, n);
      const again = recheckDb({ kind: 'closure', n, fds: singles(fds) });
      const x = rng.int(1, (1 << n) - 1);
      const steps = closureSteps(x, fds);
      expect(names(closure(x, fds))).toBe(again.clo(names(x)));
      expect(steps.length ? last(steps).c : x).toBe(closure(x, fds));
      const keys = candidateKeys(n, fds);
      expect(keys.map(names).sort()).toEqual([...again.keys].sort());
      const nf = normalForm(n, fds, keys);
      expect(nf.nf - 1, pairs(fds).join(' ')).toBe(again.nf);
      forms.add(nf.nf);
      if (nf.why) expect(nf.why.r & ~closure(nf.why.l, fds)).toBe(0);
    }
    expect(forms.size).toBe(4);
  });
  it('gives minimal covers', () => {
    const rng = new Rng('cs1-cover');
    let unique = 0;
    for (let r = 0; r < 120; r++) {
      const n = rng.int(3, 5);
      const fds = randomFds(rng, n);
      const { cover } = minimalCover(fds);
      const all = Array.from({ length: (1 << n) - 1 }, (_, i) => i + 1);
      for (const x of all) expect(closure(x, cover)).toBe(closure(x, fds));
      cover.forEach((f, i) => {
        expect(names(f.r).length).toBe(1);
        const rest = cover.filter((_, j) => j !== i);
        expect(closure(f.l, rest) & f.r).toBe(0);
        for (const c of names(f.l)) {
          const less = f.l & ~maskOf(c);
          if (less) expect(closure(less, cover) & f.r).toBe(0);
        }
      });
      const only = recheckFd({ kind: 'minimalCover', n, fds: pairs(fds) }).cover();
      if (!only) continue;
      unique++;
      expect(cover.map((f) => `${names(f.l)}→${names(f.r)}`).sort()).toEqual([...only].sort());
    }
    expect(unique).toBeGreaterThan(20);
  });
  it('tests decompositions as the exercises CS18 do', () => {
    const rng = new Rng('cs1-split');
    const seen = new Set<string>();
    for (let r = 0; r < 90; r++) {
      const n = rng.int(3, 5);
      const fds = randomFds(rng, n);
      const all = (1 << n) - 1;
      const p1 = rng.int(1, all);
      const parts = [p1, (all & ~p1) | (p1 & rng.int(0, all))];
      if (!parts[1]) continue;
      const again = recheckFd({ kind: 'lossless', n, fds: pairs(fds), parts: parts.map(names) });
      const c = chase(n, fds, parts);
      expect(c.lossless).toBe(again.lossless());
      expect(preservation(fds, parts).map((x) => !x.ok)).toEqual(again.lost());
      for (const p of parts) expect(isBcnf(p, fds)).toBe(again.isBcnf(names(p)));
      seen.add(String(c.lossless));
    }
    expect(seen.size).toBe(2);
  });
  it('proves the answer of the chase for several parts', () => {
    const rng = new Rng('cs1-chase');
    const seen = { true: 0, false: 0 };
    for (let r = 0; r < 200; r++) {
      const n = rng.int(3, 5);
      const fds = randomFds(rng, n, rng.int(1, 4));
      const parts = Array.from({ length: 3 }, () => rng.int(1, (1 << n) - 1));
      parts.push(((1 << n) - 1) & ~parts.reduce((x, y) => x | y) || parts[0]);
      const c = chase(n, fds, parts);
      seen[String(c.lossless) as 'true' | 'false']++;
      if (!c.lossless) {
        // the finished table itself is a counterexample: it satisfies F, and the join adds the row of a only
        const { rows } = last(c.steps);
        for (const f of fds)
          for (const x of rows)
            for (const y of rows)
              if (x.every((v, j) => !(f.l & (1 << j)) || v === y[j]))
                expect(x.every((v, j) => !(f.r & (1 << j)) || v === y[j])).toBe(true);
        expect(joined(rows, n, parts).some((x) => x.every((v) => v === 0))).toBe(true);
        expect(rows.some((x) => x.every((v) => v === 0))).toBe(false);
      } else
        for (let i = 0; i < 6; i++) {
          const rows = instance(rng, n, fds);
          expect(joined(rows, n, parts).length).toBe(rows.length);
        }
    }
    expect(Math.min(seen.true, seen.false)).toBeGreaterThan(30);
  });
  it('decomposes without loss: 3NF keeps every dependency, BCNF reaches BCNF', () => {
    const rng = new Rng('cs1-normal');
    for (let r = 0; r < 300; r++) {
      const n = rng.int(2, 8);
      const fds = randomFds(rng, n, rng.int(0, 7));
      const all = (1 << n) - 1;
      const [three, boyce] = [synthesis(n, fds).parts, bcnf(n, fds).parts];
      for (const parts of [three, boyce]) {
        expect(parts.reduce((x, y) => x | y, 0)).toBe(all);
        expect(chase(n, fds, parts).lossless).toBe(true);
        expect(parts.some((p, i) => parts.some((q, j) => i !== j && (p & q) === p))).toBe(false);
      }
      expect(preservation(fds, three).every((x) => x.ok)).toBe(true);
      expect(boyce.every((p) => isBcnf(p, fds))).toBe(true);
      for (const s of three) {
        const subsets = Array.from({ length: s }, (_, i) => i + 1).filter((x) => (x & s) === x);
        const superkeys = subsets.filter((x) => (closure(x, fds) & s) === s);
        const keys = superkeys.filter((x) => !superkeys.some((y) => y !== x && (x & y) === y));
        const prime = keys.reduce((x, y) => x | y, 0);
        for (const x of subsets) if (!superkeys.includes(x)) expect(closure(x, fds) & s & ~x & ~prime).toBe(0);
      }
    }
  });
  it('names the smallest part of a key that breaks 2NF', () => {
    // AC -> D holds as well, but A -> D is the reason
    expect(
      normalForm(4, [
        { l: 7, r: 8 },
        { l: 1, r: 8 },
      ]),
    ).toEqual({ nf: 1, why: { l: 1, r: 8 }, key: 7 });
  });
  it('treats trivial and repeated dependencies and unused attributes correctly', () => {
    const fds = [
      { l: 3, r: 1 },
      { l: 1, r: 2 },
      { l: 1, r: 2 },
    ]; // AB -> A, A -> B twice; C in none
    expect(candidateKeys(3, fds)).toEqual([5]);
    expect(minimalCover(fds).cover).toEqual([{ l: 1, r: 2 }]);
    expect(normalForm(3, fds)).toMatchObject({ nf: 1, why: { l: 1, r: 2 }, key: 5 });
    expect(synthesis(3, fds).parts).toEqual([3, 5]);
    expect(normalForm(3, [{ l: 3, r: 1 }])).toEqual({ nf: 4 });
    const empty = fdsReader(3)('-> A');
    expect(!empty.ok && 'say' in empty.problem && empty.problem.say.en).toContain('on both sides');
  });
  it('reads what is typed and refuses the rest', () => {
    const fds = fdsReader(5);
    expect(fds('ab → c; C->DE\n')).toEqual({
      ok: true,
      value: [
        { l: 3, r: 4 },
        { l: 4, r: 24 },
      ],
    });
    expect(fds('')).toEqual({ ok: true, value: [] });
    const rng = new Rng('cs1-roundtrip');
    for (let r = 0; r < 50; r++) {
      const some = randomFds(rng, 5);
      expect(fds(some.map(fdText).join(', '))).toEqual({ ok: true, value: some });
    }
    for (const x of [
      'A',
      'A -> ',
      '-> B',
      'A -> F',
      'A => B',
      'أ -> ب',
      'A -> B -> C',
      'A->B,'.repeat(13),
      'A'.repeat(1e4),
      'A1 -> B',
    ])
      expect(fds(x).ok, x.slice(0, 20)).toBe(false);
    for (const x of ['', ' ', 'F', '1', 'أ', 'A'.repeat(1e4)]) expect(attrsReader(5)(x).ok).toBe(false);
    for (const x of ['', 'ABCDE', 'AB, CD', 'AB, CDF', 'A,B,C,D,E,A,B', 'x'.repeat(1e4)])
      expect(partsReader(5)(x).ok).toBe(false);
    expect(partsReader(5)('abc, cde')).toEqual({ ok: true, value: [7, 28] });
  });
});

// ---------------------------------------------------------------- B07 entity–relationship schema
describe('entity–relationship schema', () => {
  it('maps like the check of the exercises CS17', () => {
    const rng = new Rng('cs1-er');
    const froms = new Set<string>();
    for (let r = 0; r < 200; r++) {
      let id = 0;
      const attrs = (m: number) => Array.from({ length: rng.int(0, m) }, () => `x${id++}`).join(', ');
      const strong = Array.from({ length: rng.int(2, 4) }, (_, i) => `E${i}`);
      const t: ErText = {
        ents: [
          ...strong.map((name) => ({ name, key: `k${name}`, attrs: attrs(3), multi: attrs(1), owner: '' })),
          ...(rng.bool() ? [{ name: 'W', key: 'kw', attrs: attrs(2), multi: '', owner: rng.pick(strong) }] : []),
        ],
        rels: [],
      };
      // every pair at most once, so that no foreign key needs another name
      for (let i = 0; i < strong.length; i++)
        for (let j = i + 1; j < strong.length; j++)
          if (rng.bool(0.6) && t.rels.length < 6)
            t.rels.push({
              name: `R${i}${j}`,
              l: strong[i],
              r: strong[j],
              lm: rng.pick(MM),
              rm: rng.pick(MM),
              attrs: attrs(1),
            });
      // 1:1 with both or neither side bound: the exercises never ask for it, and either side may hold the key
      for (const q of t.rels)
        if (q.lm[1] === '1' && q.rm[1] === '1') [q.lm, q.rm] = rng.bool() ? ['01', '11'] : ['11', '01'];
      const got = readEr(t);
      if (!got.ok) throw new Error(got.say.en);
      const { out, holderOf } = remap(got.data);
      const plain = (x: { name: string; attrs: string[]; pk: string[]; fk: number }) =>
        `${x.name}(${[...x.attrs].sort().join()}|${[...x.pk].sort().join()}|${x.fk})`;
      expect(
        got.relations
          .map((x) =>
            plain({
              name: x.name,
              attrs: x.attrs.map((a) => a.n),
              pk: x.attrs.filter((a) => a.pk).map((a) => a.n),
              fk: x.attrs.filter((a) => a.ref).length,
            }),
          )
          .sort(),
      ).toEqual(out.map(plain).sort());
      got.data.rels.forEach((q, i) => expect(got.holder[i]).toBe(holderOf(q)));
      for (const x of got.relations) {
        froms.add(x.from);
        for (const a of x.attrs) if (a.ref) expect(a.n).toBe(`k${a.ref}`);
      }
    }
    expect(froms.size).toBe(4);
  });
  const ent = (name: string, key = 'id', attrs = '', multi = '', owner = '') => ({ name, key, attrs, multi, owner });
  const rel = (name: string, l: string, lm: string, r: string, rm: string, attrs = '') => ({
    name,
    l,
    lm,
    r,
    rm,
    attrs,
  });
  const columns = (t: ErText, name: string) => {
    const r = readEr(t);
    return r.ok && r.relations.find((x) => x.name === name)!.attrs.map((a) => a.n + (a.ref ? `>${a.ref}` : ''));
  };
  it('tells foreign keys with the same name apart', () => {
    const t: ErText = {
      ents: [ent('Ship'), ent('Port')],
      rels: [rel('home', 'Ship', '11', 'Port', '0N'), rel('visits', 'Ship', '0N', 'Port', '0N', 'day')],
    };
    expect(columns(t, 'Ship')).toEqual(['id', 'home_id>Port']);
    expect(columns(t, 'visits')).toEqual(['Ship_id>Ship', 'Port_id>Port', 'day']);
    t.rels.push(rel('built', 'Ship', '01', 'Port', '0N'));
    expect(columns(t, 'Ship')).toEqual(['id', 'home_id>Port', 'built_id>Port']);
    expect(columns({ ents: [ent('House'), ent('Room', 'id', '', '', 'House')], rels: [] }, 'Room')).toEqual([
      'House_id>House',
      'id',
    ]);
  });
  it('gives the key of a 1:1 relationship to one side only', () => {
    for (const m of ['01', '11']) {
      const r = readEr({ ents: [ent('A', 'a'), ent('B', 'b')], rels: [rel('r', 'A', m, 'B', m)] });
      expect(r.ok && r.relations.flatMap((x) => x.attrs).filter((a) => a.ref).length).toBe(1);
    }
  });
  it('names what is wrong', () => {
    const A = ent('A', 'a');
    const B = ent('B', 'b');
    const bad: ErText[] = [
      { ents: [ent('')], rels: [] },
      { ents: [ent('كتاب')], rels: [] },
      { ents: [A, A], rels: [] },
      { ents: [ent('A', '')], rels: [] },
      { ents: [ent('A', 'a', 'a')], rels: [] },
      { ents: [ent('A', 'a', 'b c d e f g h i')], rels: [] },
      { ents: [ent('A', 'a', 'x'.repeat(1e4))], rels: [] },
      { ents: [ent('A', 'a', '', '', 'B')], rels: [] },
      { ents: [ent('A', 'a', '', '', 'A')], rels: [] },
      { ents: [A, ent('W', 'w', '', 'm', 'A')], rels: [] },
      { ents: [A, B], rels: [rel('', 'A', '01', 'B', '01')] },
      { ents: [A, B], rels: [rel('A', 'A', '01', 'B', '01')] },
      { ents: [A, B], rels: [rel('r', 'A', '01', 'C', '01')] },
      { ents: [A, B], rels: [rel('r', 'A', '01', 'A', '01')] },
      { ents: [A, B], rels: [rel('r', 'A', '2N', 'B', '01')] },
    ];
    for (const t of bad) expect(readEr(t).ok, JSON.stringify(t).slice(0, 90)).toBe(false);
  });
});

// ---------------------------------------------------------------- B08 SQL
describe('SQL practice', () => {
  const load = initSqlJs();
  const rowsOf = async (db: string, sql: string) => {
    expect(precheck(sql)).toBeNull();
    const o = runQuery(await load, databaseOf(db).tables, sql);
    if (o.type !== 'done') throw new Error(o.message ?? o.code);
    expect(o.result.truncated).toBe(false);
    return o.result;
  };
  const table = (db: string, name: string) => {
    const t = databaseOf(db).tables.find((x) => x.name === name)!;
    return t.rows.map((r) => Object.fromEntries(t.columns.map((c, i) => [c, r[i]])) as Record<string, never>);
  };
  /** The same answers, worked out without SQL. */
  const answers: Record<string, () => SqlValue[][]> = {
    cheap: () =>
      table('bakery', 'product')
        .filter((p) => p.price < 5)
        .sort((x, y) => x.price - y.price)
        .map((p) => [p.name, p.price]),
    kinds: () => {
      const m = new Map<string, number>();
      for (const s of table('bakery', 'sale')) {
        const p = table('bakery', 'product').find((x) => x.pid === s.pid)!;
        m.set(p.kind, (m.get(p.kind) ?? 0) + Number(s.qty));
      }
      return [...m];
    },
    unsold: () =>
      table('bakery', 'product')
        .filter((p) => !table('bakery', 'sale').some((s) => s.pid === p.pid))
        .map((p) => [p.name]),
    running: () => {
      let sum = 0;
      return [1, 2, 3, 4, 5].map((day) => {
        const income = table('bakery', 'sale')
          .filter((s) => s.day === day)
          .reduce((t, s) => t + s.qty * table('bakery', 'product').find((p) => p.pid === s.pid)!.price, 0);
        return [day, income, (sum += income)];
      });
    },
    unknown: () =>
      table('workshop', 'staff')
        .filter((s) => s.wage === null)
        .map((s) => [s.name]),
    bosses: () =>
      table('workshop', 'staff').map((s) => [
        s.name,
        table('workshop', 'staff').find((b) => b.id === s.boss)?.name ?? null,
      ]),
    above: () => {
      const known = table('workshop', 'staff').filter((s) => s.wage !== null);
      const mean = known.reduce((t, s) => t + Number(s.wage), 0) / known.length;
      return known.filter((s) => s.wage > mean).map((s) => [s.name, s.wage]);
    },
    below: () => {
      const staff = table('workshop', 'staff');
      const under = (id: number): SqlValue[][] =>
        staff.filter((s) => s.boss === id).flatMap((s) => [[s.name], ...under(s.id)]);
      return under(staff.find((s) => s.name === 'omar')!.id);
    },
    fastest: () =>
      table('railway', 'station').flatMap((s) => {
        const out = table('railway', 'track').filter((t) => t.a === s.sid);
        return out.length ? [[s.name, Math.min(...out.map((t) => t.minutes))]] : [];
      }),
    reach: () => {
      const seen = new Set<number>([1]);
      for (const x of seen) for (const t of table('railway', 'track')) if (t.a === x) seen.add(t.b);
      return table('railway', 'station')
        .filter((s) => seen.has(s.sid) && s.sid !== 1)
        .map((s) => [s.name]);
    },
    shortest: () => {
      const text = table('railway', 'track').map((t) => `${LET[t.a - 1]}>${LET[t.b - 1]} ${t.minutes}`);
      return [[dijkstra(parseGraph(text.join(', ')), 'A').dist.get('E')!]];
    },
  };
  it('has tasks whose reference query gives the right rows', async () => {
    expect(Object.keys(answers).sort()).toEqual(TASKS.map((t) => t.id).sort());
    for (const t of TASKS) {
      const want = answers[t.id]();
      const got = await rowsOf(t.db, t.ref);
      expect(want.length, t.id).toBeGreaterThan(0);
      expect(compareRows({ cols: want[0].length, rows: want, ordered: t.ordered }, got), t.id).toMatchObject({
        ok: true,
      });
      // the query that a task opens with is not yet its solution
      const first = await rowsOf(t.db, `SELECT * FROM ${databaseOf(t.db).tables[0].name}`);
      expect(compareRows({ cols: want[0].length, rows: want, ordered: t.ordered }, first).ok).toBe(false);
    }
  });
  it('has examples that run and tables whose references exist', async () => {
    for (const x of EXAMPLES) expect((await rowsOf(x.db, x.sql)).rows.length, x.title.en).toBeGreaterThan(0);
    expect((await rowsOf('railway', EXAMPLES[4].sql)).rows).toEqual([['Fir']]);
    for (const d of DATABASES)
      for (const t of d.tables) for (const r of t.rows) expect(r.length).toBe(t.columns.length);
    const ids = new Set(table('bakery', 'product').map((p) => p.pid));
    expect(table('bakery', 'sale').every((s) => ids.has(s.pid))).toBe(true);
  });
  it('explains the plan of every query of the laboratory without running it', async () => {
    const SQL = await load;
    for (const { db, sql } of [...EXAMPLES, ...TASKS.map((t) => ({ db: t.db, sql: t.ref }))]) {
      const o = runQuery(SQL, databaseOf(db).tables, planSql(sql));
      if (o.type !== 'done') throw new Error(`${sql}: ${o.message}`);
      const rows = planRows(o.result.rows);
      expect(rows.length).toBeGreaterThan(0);
      for (const r of rows) {
        expect(r.depth).toBeGreaterThanOrEqual(0);
        expect(planMeaning(r.detail).en, r.detail).not.toContain('No explanation');
      }
    }
    // an endless query has a plan at once
    const endless = 'WITH RECURSIVE x(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM x) SELECT COUNT(*) FROM x';
    expect(runQuery(SQL, [], planSql(endless)).type).toBe('done');
  });
  it('accepts other correct queries and refuses near misses', async () => {
    const verdict = async (id: string, sql: string) => {
      const t = TASKS.find((x) => x.id === id)!;
      const ref = await rowsOf(t.db, t.ref);
      return compareRows({ cols: ref.columns.length, rows: ref.rows, ordered: t.ordered }, await rowsOf(t.db, sql))
        .reason;
    };
    const right: [string, string][] = [
      ['cheap', 'SELECT name AS n, price FROM product WHERE NOT price >= 5 ORDER BY 2'],
      [
        'kinds',
        'SELECT kind, (SELECT SUM(qty) FROM sale JOIN product q USING (pid) WHERE q.kind = p.kind) FROM product p GROUP BY kind ORDER BY 2',
      ],
      ['unsold', 'SELECT name FROM product WHERE pid NOT IN (SELECT pid FROM sale)'],
      ['unsold', 'SELECT name FROM product p WHERE NOT EXISTS (SELECT 1 FROM sale s WHERE s.pid = p.pid)'],
      [
        'running',
        'SELECT day, SUM(qty * price), (SELECT SUM(qty * price) FROM sale t JOIN product USING (pid) WHERE t.day <= s.day) FROM sale s JOIN product USING (pid) GROUP BY day ORDER BY day',
      ],
      ['bosses', 'SELECT name, (SELECT name FROM staff b WHERE b.id = s.boss) FROM staff s ORDER BY name DESC'],
      [
        'above',
        'SELECT name, wage FROM staff WHERE wage * (SELECT COUNT(wage) FROM staff) > (SELECT SUM(wage) FROM staff)',
      ],
      ['fastest', 'SELECT DISTINCT name, MIN(minutes) OVER (PARTITION BY a) FROM track JOIN station ON a = sid'],
    ];
    for (const [id, sql] of right) expect(await verdict(id, sql), sql).toBeNull();
    const wrong: [string, string, string][] = [
      ['cheap', 'SELECT name, price FROM product WHERE price < 5 ORDER BY price DESC', 'order'],
      ['unknown', 'SELECT name FROM staff WHERE wage = NULL', 'rows'],
      ['bosses', 'SELECT s.name, b.name FROM staff s JOIN staff b ON b.id = s.boss', 'rows'],
      ['above', 'SELECT name, wage FROM staff WHERE wage > (SELECT SUM(wage) / COUNT(*) FROM staff)', 'rows'],
      ['below', "SELECT name FROM staff WHERE boss = (SELECT id FROM staff WHERE name = 'omar')", 'rows'],
      ['fastest', 'SELECT name, minutes FROM track JOIN station ON a = sid', 'rows'],
    ];
    for (const [id, sql, why] of wrong) expect(await verdict(id, sql), sql).toBe(why);
  });
  it('reads the steps of a compound query as parts, not as a subquery', () => {
    expect(planMeaning('LEFT-MOST SUBQUERY').en).toContain('combined');
    expect(planMeaning('SCALAR SUBQUERY 1').en).toContain('calculated once');
    expect(planMeaning('CORRELATED SCALAR SUBQUERY 1').en).toContain('every outer row');
  });
  it('runs no hostile text, neither as a query nor for its plan', async () => {
    const SQL = await load;
    const { tables } = databaseOf('bakery');
    // the way of the worker: check, then run the text or ask for its plan
    const send = (text: string, plan: boolean) => {
      const pre = precheck(text);
      return pre ? { type: 'error' as const, code: pre } : runQuery(SQL, tables, plan ? planSql(text) : text);
    };
    // a comment that ends inside a "--" comment hid the first words from the check before Release W
    const disguised = (first: string, rest: string) => `/* -- */ ${first} /*\n*/ ${rest}`;
    const refused = [
      disguised('ATTACH (', "SELECT ':memory:') AS other"),
      disguised('VACUUM INTO (', "SELECT 'copy')"),
      disguised('CREATE TABLE x AS', 'SELECT 1'),
      disguised('INSERT INTO sale', 'SELECT 99, 1, 1, 1'),
      disguised('EXPLAIN', 'SELECT 1'),
      disguised('PRAGMA query_only = OFF;', 'SELECT 1'),
      disguised('; DROP TABLE sale;', 'SELECT 1'),
      "SELECT '/*'; DROP TABLE sale; --*/'",
      'SELECT 1 AS [a"]; DROP TABLE sale; --"',
      "SELECT 1 AS `a'`; PRAGMA query_only = OFF; --'",
      "SELECT 1; ATTACH ':memory:' AS other",
      'SELECT 1\u0000; DROP TABLE sale',
      'PRAGMA max_page_count = 1',
      '; SELECT 1',
      "SELECT load_extension('x')",
      "SELECT writefile('a', 'b')",
      'SELECT * FROM pragma_query_only(0)',
    ];
    for (const x of refused) for (const plan of [false, true]) expect(send(x, plan).type, `${plan} ${x}`).toBe('error');
    // a write behind WITH: refused when run
    for (const x of ['INSERT INTO sale SELECT 1, 2, 3, 4', 'DELETE FROM sale', 'UPDATE sale SET qty = 0'])
      expect(send(`WITH a AS (SELECT 1) ${x}`, false)).toMatchObject({ code: 'readOnly' });
    // and ordinary texts with the same signs still work
    for (const x of [
      '/* -- */ SELECT 1',
      '-- /*\nSELECT 1;',
      "SELECT '--', '/*', ';' /* ; */",
      'SELECT qty AS "a;b", day AS [c;d], sid AS `e;f` FROM sale',
    ])
      expect(send(x, false).type, x).toBe('done');
  });
  it('keeps the rules of the sandbox', async () => {
    // what may be typed did not change: the prefix is the app's own
    for (const x of [
      'EXPLAIN QUERY PLAN SELECT 1',
      'EXPLAIN SELECT 1',
      'DELETE FROM sale',
      'PRAGMA query_only = OFF',
      '',
    ])
      expect(precheck(x), x).not.toBeNull();
    expect(precheck('SELECT 1; DROP TABLE sale')).not.toBeNull();
    const SQL = await load;
    const { tables } = databaseOf('bakery');
    expect(runQuery(SQL, tables, planSql('SELECT 1; SELECT 2')).type).toBe('error');
    // a write behind WITH passes the first check: running it is refused, asking for its plan changes nothing
    const write = 'WITH x AS (SELECT 1) DELETE FROM sale';
    expect(runQuery(SQL, tables, write)).toMatchObject({ type: 'error', code: 'readOnly' });
    const db = new SQL.Database();
    db.run('CREATE TABLE sale (qty); INSERT INTO sale VALUES (1), (2)');
    const ask = (text: string) => {
      const st = db.iterateStatements(text).next().value!;
      const rows: unknown[][] = [];
      while (st.step()) rows.push(st.get());
      return rows;
    };
    ask(planSql(write));
    expect(ask('SELECT COUNT(*) FROM sale')).toEqual([[2]]);
    db.close();
    expect(runQuery(SQL, tables, planSql('SELECT * FROM nowhere'))).toMatchObject({ type: 'error', code: 'sql' });
  });
});

// ---------------------------------------------------------------- the panels
describe('panels', () => {
  const items: Record<string, Panel[]> = {
    algorithms,
    'data-structures': dataStructures,
    'complexity-analyzer': complexityAnalyzer,
    'database-design': databaseDesign,
    sql: sqlLab,
  };
  it('has every panel with texts in both languages', () => {
    expect(Object.fromEntries(Object.entries(items).map(([k, v]) => [k, v.map((p) => p.id)]))).toEqual({
      algorithms: ['sorting', 'searching', 'graph'],
      'data-structures': ['stack', 'queue', 'list', 'bst', 'avl', 'heap', 'hash'],
      'complexity-analyzer': ['loops', 'recurrence', 'known'],
      'database-design': ['dependencies', 'decomposition', 'er'],
      sql: ['practice', 'tasks'],
    });
    const bis = [
      ...Object.values(items).flatMap((ps) =>
        ps.flatMap((p) => [p.title, p.exact, ...p.how, ...p.presets.map((x) => x.title)]),
      ),
      ...KNOWN.flatMap((k) => [k.name, k.why]),
      ...DATABASES.flatMap((d) => [d.title, d.about]),
      ...TASKS.map((t) => t.text),
    ];
    for (const b of bis) {
      expect(b.en, b.ar).not.toMatch(/[\u0600-\u06ff]/);
      // a name such as "n log n" is the same in both languages
      if (b.en !== b.ar) expect(b.ar, b.en).toMatch(/[\u0600-\u06ff]/);
      for (const s of [b.en, b.ar]) expect((s.match(/\$/g) ?? []).length % 2, s).toBe(0);
    }
  });
  it('opens with every example and shows no formula error', () => {
    for (const [id, ps] of Object.entries(items))
      for (const p of ps) {
        expect(p.presets.length).toBeGreaterThanOrEqual(2);
        expect(p.presets.length).toBeLessThanOrEqual(5);
        for (const x of p.presets) {
          const html = renderToStaticMarkup(createElement(p.View, { start: x.start }));
          expect(html.length, `${id}/${p.id}`).toBeGreaterThan(500);
          expect(html, `${id}/${p.id}/${x.title.en}`).not.toMatch(
            /katex-error|fix-input|NaN|undefined|\{\w+\}<\/span>/,
          );
          expect(html).not.toContain('data-good="false" data-testid="invariant"');
        }
      }
  });
  it('says what is wrong with a weight, and shows the stated cases', () => {
    const graph = (g: string, algo = 'dijkstra') =>
      renderToStaticMarkup(createElement(algorithms[2].View, { start: { algo, g, s: 'A' } as never }));
    expect(graph('A-B 4, B-C -2')).toContain('الحافة رقم 2: يجب أن يكون الوزن عددًا صحيحًا من 1 إلى 999');
    expect(graph('A-B 0')).toContain('الحافة رقم 1: يجب أن يكون الوزن');
    expect(graph('A-B 4, A>C 2')).toContain('تعذّرت قراءة الحافة رقم 2');
    // four vertices: the diagonals cross, but their weights stand apart
    const at = [
      ...graph('A-B 1, B-C 1, C-D 1, D-A 1, A-C 7, B-D 8').matchAll(/<text x="([\d.]+)" y="([\d.]+)" font-size="12"/g),
    ];
    expect(new Set(at.map((m) => `${Math.round(+m[1])},${Math.round(+m[2])}`)).size).toBe(6);
  });
  it('asks for a correction instead of failing', () => {
    const panels = Object.values(items).flat();
    const open = (id: string, start: unknown) =>
      renderToStaticMarkup(createElement(panels.find((p) => p.id === id)!.View, { start: start as never }));
    const hostile = [
      '',
      'نص عربي',
      '٣ ٤ س',
      '('.repeat(1e4),
      '9'.repeat(1e4),
      '1/0',
      '<script>',
      '\\frac{',
      '-',
      ',,,',
    ];
    for (const x of hostile) {
      for (const html of [
        open('sorting', { algo: 'quick', a: x }),
        open('searching', { algo: 'binary', a: x, t: x }),
        open('graph', { algo: 'dijkstra', g: x, s: x }),
        open('recurrence', { a: x, b: x, k: x, p: x }),
        open('dependencies', { n: 5, fds: x, x }),
        open('decomposition', { n: 5, fds: x, way: 'own', parts: x }),
      ])
        expect(html, x.slice(0, 20)).toContain('fix-input');
      for (const id of ['stack', 'list', 'bst', 'avl', 'heap']) expect(open(id, x).length).toBeGreaterThan(300);
      open('hash', { ops: x, m: 7, method: 'probing' });
      open('queue', { ops: x, c: 4 });
      expect(open('er', { ents: [{ name: x, key: x, attrs: x, multi: x, owner: '' }], rels: [] })).toContain(
        'er-error',
      );
    }
  });
});
