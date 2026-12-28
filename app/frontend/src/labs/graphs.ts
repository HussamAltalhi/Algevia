// B05: graph algorithms step by step on a graph read by viz/models.ts. The rules are those of the exercises (CS20) and of
// the graph tool: neighbours in alphabetical order, ties to the first letter. The tests compare every trace with both.
import { adjacency, type Graph } from '../viz/models.ts';

export type GraphAlgo = 'bfs' | 'dfs' | 'dijkstra' | 'prim' | 'kruskal' | 'topo';
export const GRAPH_PSEUDO: Record<GraphAlgo, string[]> = {
  bfs: [
    'mark s;  put s into the queue',
    'while the queue is not empty',
    '    take u from the front',
    '    for every unmarked neighbour v of u',
    '        mark v;  put v at the back',
  ],
  dfs: [
    'visit(u):',
    '    mark u',
    '    for every neighbour v of u',
    '        if v is not marked: visit(v)',
    '    go back',
  ],
  dijkstra: [
    'd(s) = 0;  d(v) = infinity for all others',
    'while an open vertex has a finite d',
    '    settle the open vertex u with the smallest d',
    '    for every edge from u to an open v with weight w',
    '        if d(u) + w < d(v): d(v) = d(u) + w',
  ],
  prim: [
    'tree = {s}',
    'while an edge leads out of the tree',
    '    take the cheapest edge that leads out',
    '    add its new vertex to the tree',
  ],
  kruskal: [
    'sort the edges by weight',
    'for every edge {u, v} in this order, until one part is left',
    '    if u and v are in different parts',
    '        take the edge;  join the two parts',
  ],
  topo: [
    'count the arrows into every vertex',
    'while a vertex without incoming arrows is left',
    '    write down the first of them;  remove its arrows',
    'if vertices are left over: there is a cycle',
  ],
};

export interface GraphStep {
  k:
    | 'start'
    | 'dequeue'
    | 'visit'
    | 'back'
    | 'settle'
    | 'relax'
    | 'keep'
    | 'grow'
    | 'accept'
    | 'reject'
    | 'take'
    | 'end'
    | 'unreached'
    | 'cycle';
  line: number;
  p: Record<string, string | number>;
  /** the vertex in the centre of the step */
  at: string | null;
  /** finished vertices in the order in which they were finished (visited, settled, taken) */
  order: string[];
  /** queue from front to back; stack from bottom to top; open vertices by distance; free vertices */
  waiting: string[];
  /** indices of the edges that belong to the result so far */
  edges: number[];
  /** the edge looked at now */
  edge: number | null;
  /** value of every vertex: distance, arrows left */
  value: Record<string, number>;
  parent: Record<string, string>;
  /** DFS: discovery and finish times */
  times?: Record<string, [number, number]>;
  /** Kruskal: the parts, each sorted */
  parts?: string[][];
}
export type GraphTrace = { ok: true; steps: GraphStep[] } | { ok: false; need: 'directed' | 'undirected' };

/** The line at which an algorithm stops: its loop finds nothing more to do. */
const LAST_LINE = { bfs: 1, dfs: 4, dijkstra: 1, prim: 1 };
const list = (xs: string[]) => (xs.length ? xs.join(', ') : '–');

export function graphTrace(g: Graph, algo: GraphAlgo, start: string): GraphTrace {
  if (algo === 'topo' && !g.directed) return { ok: false, need: 'directed' };
  if ((algo === 'prim' || algo === 'kruskal') && g.directed) return { ok: false, need: 'undirected' };
  const adj = adjacency(g);
  const steps: GraphStep[] = [];
  const order: string[] = [];
  const edges: number[] = [];
  const parent: Record<string, string> = {};
  let value: Record<string, number> = {};
  let waiting: string[] = [];
  const put = (
    k: GraphStep['k'],
    line: number,
    at: string | null,
    p: GraphStep['p'] = {},
    more: Partial<GraphStep> = {},
  ) =>
    steps.push({
      k,
      line,
      at,
      p,
      order: [...order],
      waiting: [...waiting],
      edges: [...edges],
      edge: null,
      value: { ...value },
      parent: { ...parent },
      ...more,
    });
  /** the lightest edge between u and v */
  const between = (u: string, v: string) => {
    let best = -1;
    g.edges.forEach((e, i) => {
      if ((e.u === u && e.v === v) || (!g.directed && e.u === v && e.v === u))
        if (best < 0 || e.w < g.edges[best].w) best = i;
    });
    return best;
  };
  const unreached = (line: number) => {
    const left = g.nodes.filter((n) => !order.includes(n));
    if (left.length) put('unreached', line, null, { s: start, vs: list(left) });
    else put('end', line, null, { vs: list(order) });
  };

  if (algo === 'bfs') {
    const seen = new Set([start]);
    waiting = [start];
    put('start', 0, start, { s: start });
    while (waiting.length) {
      const u = waiting.shift()!;
      order.push(u);
      const added: string[] = [];
      for (const { to } of adj.get(u)!)
        if (!seen.has(to)) {
          seen.add(to);
          parent[to] = u;
          edges.push(between(u, to));
          added.push(to);
          waiting.push(to);
        }
      put('dequeue', added.length ? 4 : 3, u, { u, vs: list(added) });
    }
    unreached(LAST_LINE.bfs);
  }

  if (algo === 'dfs') {
    let t = 0;
    const times: Record<string, [number, number]> = {};
    const now = () => Object.fromEntries(Object.entries(times).map(([n, x]) => [n, [...x] as [number, number]]));
    put('start', 0, start, { s: start }, { times: {} });
    // at most 12 vertices, so the recursion is at most 12 deep
    const visit = (u: string, from: string | null) => {
      times[u] = [++t, 0];
      order.push(u);
      waiting.push(u);
      if (from) {
        parent[u] = from;
        edges.push(between(from, u));
      }
      put('visit', 1, u, { u, t, from: from ?? '–' }, { times: now() });
      for (const { to } of adj.get(u)!) if (!times[to]) visit(to, u);
      times[u][1] = ++t;
      waiting.pop();
      put('back', 4, u, { u, t, to: waiting[waiting.length - 1] ?? '–' }, { times: now() });
    };
    visit(start, null);
    unreached(LAST_LINE.dfs);
    steps[steps.length - 1].times = now();
  }

  if (algo === 'dijkstra') {
    value = Object.fromEntries(g.nodes.map((n) => [n, Infinity]));
    value[start] = 0;
    const open = () =>
      g.nodes
        .filter((n) => !order.includes(n) && value[n] < Infinity)
        .sort((x, y) => value[x] - value[y] || (x < y ? -1 : 1));
    waiting = open();
    put('start', 0, start, { s: start });
    while (waiting.length) {
      const u = waiting[0];
      order.push(u);
      waiting = open();
      put('settle', 2, u, { u, d: value[u] });
      for (const { to, w } of adj.get(u)!) {
        if (order.includes(to)) continue;
        const [old, sum] = [value[to], value[u] + w];
        const better = sum < old;
        if (better) {
          value[to] = sum;
          parent[to] = u;
          waiting = open();
        }
        const edge = g.edges.findIndex(
          (e) => e.w === w && ((e.u === u && e.v === to) || (!g.directed && e.u === to && e.v === u)),
        );
        // the tree so far: the edge to the parent of every vertex that has one
        edges.splice(0, edges.length, ...Object.entries(parent).map(([v, q]) => between(q, v)));
        put(
          better ? 'relax' : 'keep',
          4,
          u,
          { u, v: to, du: value[u], w, sum, old: old === Infinity ? '\\infty' : old },
          { edge },
        );
      }
    }
    unreached(LAST_LINE.dijkstra);
  }

  if (algo === 'prim') {
    const inside = new Set([start]);
    order.push(start);
    let total = 0;
    const out = () =>
      g.edges
        .map((e, i) => ({ i, ...e }))
        .filter((e) => inside.has(e.u) !== inside.has(e.v))
        .sort((x, y) => x.w - y.w || x.i - y.i);
    const names = () => out().map((e) => `${e.u}-${e.v} ${e.w}`);
    waiting = names();
    put('start', 0, start, { s: start });
    for (let next = out()[0]; next; next = out()[0]) {
      const [from, to] = inside.has(next.u) ? [next.u, next.v] : [next.v, next.u];
      inside.add(to);
      order.push(to);
      parent[to] = from;
      edges.push(next.i);
      total += next.w;
      waiting = names();
      put('grow', 3, to, { u: from, v: to, w: next.w, sum: total }, { edge: next.i });
    }
    unreached(LAST_LINE.prim);
    steps[steps.length - 1].p.sum = total;
  }

  if (algo === 'kruskal') {
    let parts = g.nodes.map((n) => [n]);
    const sorted = g.edges.map((e, i) => ({ i, ...e })).sort((x, y) => x.w - y.w || x.i - y.i);
    waiting = sorted.map((e) => `${e.u}-${e.v} ${e.w}`);
    const copy = () => parts.map((q) => [...q]);
    let total = 0;
    put('start', 0, null, { n: g.nodes.length }, { parts: copy() });
    for (const e of sorted) {
      if (parts.length === 1) break;
      waiting.shift();
      const [p, q] = [parts.find((x) => x.includes(e.u))!, parts.find((x) => x.includes(e.v))!];
      if (p === q) put('reject', 2, null, { u: e.u, v: e.v, w: e.w }, { edge: e.i, parts: copy() });
      else {
        parts = [...parts.filter((x) => x !== p && x !== q), [...p, ...q].sort()].sort((x, y) =>
          x[0] < y[0] ? -1 : 1,
        );
        edges.push(e.i);
        total += e.w;
        put('accept', 3, null, { u: e.u, v: e.v, w: e.w, sum: total }, { edge: e.i, parts: copy() });
      }
    }
    if (parts.length > 1) put('unreached', 1, null, { parts: parts.length, sum: total }, { parts: copy() });
    else put('end', 1, null, { sum: total }, { parts: copy() });
  }

  if (algo === 'topo') {
    value = Object.fromEntries(g.nodes.map((n) => [n, 0]));
    for (const e of g.edges) value[e.v]++;
    const free = () => g.nodes.filter((n) => !order.includes(n) && value[n] === 0);
    waiting = free();
    put('start', 0, null);
    while (waiting.length) {
      const v = waiting[0];
      const avail = waiting;
      order.push(v);
      for (const e of g.edges) if (e.u === v) value[e.v]--;
      waiting = free();
      put('take', 2, v, { v, vs: list(avail), out: g.edges.filter((e) => e.u === v).length });
    }
    const left = g.nodes.filter((n) => !order.includes(n));
    if (left.length) put('cycle', 3, null, { vs: list(left) });
    else put('end', 3, null, { vs: list(order) });
  }
  return { ok: true, steps };
}
