// Algevia 3.5 Release P (D-78): CS20 graph algorithms — how the classic algorithms behave, step by step (the
// mathematics category C35 asks for a shortest-path length or an MST weight; here the order and the tables matter).
// Vertices are A, B, C, …; "in increasing order" means alphabetical. Levels:
//   L1 breadth-first search: the visiting order (order form) or the BFS-tree parents (table of tokens);
//   L2 depth-first search: the visiting order (order form) or discovery/finish times of every vertex (table);
//   L3 the topological order of a DAG with the smallest-available-label rule (order form), or every vertex that lies
//      on a directed cycle (multiple selection);
//   L4 Dijkstra: the table of settled vertices and tentative distances (table; ∞ a token) or the settle order;
//   L5 Kruskal: the edges of the (unique, distinct weights) minimum spanning tree (multiple selection), or
//      Bellman–Ford distances after k rounds with the edges relaxed in the listed order (table).
// Every graph is also drawn (data.diagram) and listed in the question. verify() re-derives each answer by another
// algorithm: BFS by distance layers, DFS with an explicit stack, the topological rule through reachability (Warshall),
// cycles through Warshall's closure, Dijkstra through Floyd–Warshall distances, the MST by trying every (n − 1)-edge
// subset, and Bellman–Ford by enumerating simple paths and counting their ascending runs in the edge order.
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import type { GraphDiagram } from '../../../core/diagram.ts';
import type { Form } from '../../../learning/forms.ts';
import { runChecks, type CategoryEngine, type Draft } from '../../math/common.ts';
import { listTex, multiAnswer, orderAnswer, tableAnswer, type ChoiceOption, type TableCell } from '../forms.ts';

export type GalgKind =
  | 'bfsOrder'
  | 'bfsTree'
  | 'dfsOrder'
  | 'dfsTimes'
  | 'topoOrder'
  | 'cycleVertices'
  | 'dijkstraTable'
  | 'dijkstraOrder'
  | 'mstEdges'
  | 'bellmanFord';
export interface GalgData {
  kind: GalgKind;
  n: number;
  directed: boolean;
  /** [u, v] or [u, v, weight]; undirected edges have u < v and are sorted; Bellman–Ford keeps the relaxation order */
  edges: number[][];
  /** start / source vertex */
  s?: number;
  /** Bellman–Ford: the number of rounds asked */
  rounds?: number;
  diagram: GraphDiagram;
}
const LEVELS: Record<Difficulty, GalgKind[]> = {
  1: ['bfsOrder', 'bfsTree'],
  2: ['dfsOrder', 'dfsTimes'],
  3: ['topoOrder', 'cycleVertices'],
  4: ['dijkstraTable', 'dijkstraOrder'],
  5: ['mstEdges', 'bellmanFord'],
};
const LET = 'ABCDEFGHIJ';
const INF = Infinity;
const V = (i: number) => `\\mathrm{${LET[i]}}`;
const dTex = (x: number) => (x === INF ? '\\infty' : String(x));
const arr = (lines: string[]) => `\\begin{array}{l}${lines.join(' \\\\ ')}\\end{array}`;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const vertexItems = (n: number): ChoiceOption[] => range(n).map((i) => ({ tex: V(i), text: LET[i] }));
const numCell = (x: number): TableCell => ({ a: { t: 'num', d: 1, c: [String(x), '0', '0', '0'] } });
const tokCell = (v: string): TableCell => ({ a: { t: 'tok', v } });
const distCell = (x: number): TableCell => (x === INF ? tokCell('∞') : numCell(x));
const distText = (x: number) => (x === INF ? '∞' : String(x));

export function edgeTex(e: number[], directed: boolean): string {
  const base = directed ? `${V(e[0])}\\to ${V(e[1])}` : `\\{${V(e[0])},${V(e[1])}\\}`;
  return e.length === 3 ? `${base}{:}\\,${e[2]}` : base;
}
function graphLines(d: GalgData, withEdges = true): string[] {
  const lines = [`V = \\{${range(d.n).map(V).join(',')}\\}`];
  if (withEdges) {
    const es = d.edges.map((e) => edgeTex(e, d.directed));
    for (let i = 0; i < es.length; i += 4)
      lines.push(`${i === 0 ? 'E:\\ ' : '\\quad '}${es.slice(i, i + 4).join(',\\ ')}`);
  }
  if (d.s !== undefined) lines.push(`s = ${V(d.s)}`);
  if (d.rounds !== undefined) lines.push(`k = ${d.rounds}`);
  return lines;
}
export const diagramOf = (n: number, directed: boolean, edges: number[][]): GraphDiagram => ({
  kind: 'graph',
  directed,
  nodes: range(n).map((i) => LET[i]),
  edges: edges.map((e) => (e.length === 3 ? [e[0], e[1], String(e[2])] : [e[0], e[1]])),
});

// ---------------------------------------------------------------- random graphs
const lex = (a: number[], b: number[]) => a[0] - b[0] || a[1] - b[1];
function connected(rng: Rng, n: number, m: number): number[][] | null {
  const perm = rng.shuffle(range(n));
  const keys = new Set<number>();
  const edges: number[][] = [];
  const add = (a: number, b: number) => {
    const [u, v] = a < b ? [a, b] : [b, a];
    if (a === b || keys.has(u * 16 + v)) return;
    keys.add(u * 16 + v);
    edges.push([u, v]);
  };
  for (let i = 1; i < n; i++) add(perm[i], perm[rng.int(0, i - 1)]);
  for (let g = 0; edges.length < m && g < 300; g++) add(rng.int(0, n - 1), rng.int(0, n - 1));
  return edges.length === m ? edges.sort(lex) : null;
}
/** Directed, no loops, no antiparallel pairs. */
function digraph(rng: Rng, n: number, m: number): number[][] | null {
  const keys = new Set<number>();
  const edges: number[][] = [];
  for (let g = 0; edges.length < m && g < 400; g++) {
    const a = rng.int(0, n - 1);
    const b = rng.int(0, n - 1);
    if (a === b || keys.has(a * 16 + b) || keys.has(b * 16 + a)) continue;
    keys.add(a * 16 + b);
    edges.push([a, b]);
  }
  return edges.length === m ? edges.sort(lex) : null;
}
function adjOf(n: number, edges: number[][], directed: boolean): number[][] {
  const adj: number[][] = range(n).map(() => []);
  for (const [u, v] of edges) {
    adj[u].push(v);
    if (!directed) adj[v].push(u);
  }
  return adj.map((a) => a.sort((x, y) => x - y));
}
function weightMatrix(n: number, edges: number[][], directed: boolean): number[][] {
  const w = range(n).map(() => range(n).map(() => INF));
  for (const [u, v, x] of edges) {
    w[u][v] = x;
    if (!directed) w[v][u] = x;
  }
  return w;
}

// ---------------------------------------------------------------- the algorithms as taught (generator side)
function bfs(adj: number[][], s: number) {
  const seen = new Set([s]);
  const queue = [s];
  const order: number[] = [];
  const parent = adj.map(() => -1);
  const trace: { u: number; added: number[] }[] = [];
  while (queue.length) {
    const u = queue.shift() as number;
    order.push(u);
    const added = adj[u].filter((v) => !seen.has(v));
    for (const v of added) {
      seen.add(v);
      parent[v] = u;
      queue.push(v);
    }
    trace.push({ u, added });
  }
  return { order, parent, trace };
}
function dfs(adj: number[][], roots: number[]) {
  const d = adj.map(() => 0);
  const f = adj.map(() => 0);
  const order: number[] = [];
  const tree: [number, number][] = [];
  const events: ['d' | 'f', number, number][] = [];
  let t = 0;
  const visit = (u: number) => {
    d[u] = ++t;
    order.push(u);
    events.push(['d', u, t]);
    for (const v of adj[u])
      if (!d[v]) {
        tree.push([u, v]);
        visit(v);
      }
    f[u] = ++t;
    events.push(['f', u, t]);
  };
  for (const r of roots) if (!d[r]) visit(r);
  return { d, f, order, tree, events };
}
function kahn(n: number, edges: number[][]) {
  const indeg = range(n).map((v) => edges.filter((e) => e[1] === v).length);
  const deg = [...indeg];
  const order: number[] = [];
  const trace: { avail: number[]; v: number }[] = [];
  const done = new Set<number>();
  while (order.length < n) {
    const avail = range(n).filter((v) => !done.has(v) && deg[v] === 0);
    if (!avail.length) return null;
    const v = avail[0];
    trace.push({ avail, v });
    done.add(v);
    order.push(v);
    for (const e of edges) if (e[0] === v) deg[e[1]]--;
  }
  return { indeg, order, trace };
}
/** The shortest cycle through v, found by BFS from v (neighbours in increasing order); null when there is none. */
function cycleThrough(adj: number[][], v: number): number[] | null {
  const parent = new Map<number, number>([[v, -1]]);
  const queue = [v];
  while (queue.length) {
    const u = queue.shift() as number;
    for (const w of adj[u]) {
      if (w === v) {
        const path = [u];
        while (path[0] !== v) path.unshift(parent.get(path[0]) as number);
        return [...path, v];
      }
      if (!parent.has(w)) {
        parent.set(w, u);
        queue.push(w);
      }
    }
  }
  return null;
}
function dijkstra(w: number[][], s: number) {
  const n = w.length;
  const dist = range(n).map(() => INF);
  dist[s] = 0;
  const done = range(n).map(() => false);
  const order: number[] = [];
  const rows: number[][] = [];
  for (let k = 0; k < n; k++) {
    const cand = range(n).filter((v) => !done[v] && dist[v] < INF);
    if (!cand.length) return null;
    const best = Math.min(...cand.map((v) => dist[v]));
    const at = cand.filter((v) => dist[v] === best);
    if (at.length > 1) return null; // a tie: the settle order would depend on a tie rule
    const u = at[0];
    done[u] = true;
    order.push(u);
    for (let v = 0; v < n; v++)
      if (!done[v] && w[u][v] < INF && dist[u] + w[u][v] < dist[v]) dist[v] = dist[u] + w[u][v];
    rows.push([...dist]);
  }
  return { order, rows };
}
function find(p: number[], x: number): number {
  while (p[x] !== x) x = p[x];
  return x;
}
function kruskal(n: number, edges: number[][]) {
  const p = range(n);
  const idx = range(edges.length).sort((a, b) => edges[a][2] - edges[b][2]);
  const trace: { e: number; take: boolean }[] = [];
  const chosen: number[] = [];
  for (const i of idx) {
    if (chosen.length === n - 1) break;
    const a = find(p, edges[i][0]);
    const b = find(p, edges[i][1]);
    trace.push({ e: i, take: a !== b });
    if (a !== b) {
      p[a] = b;
      chosen.push(i);
    }
  }
  return { chosen: chosen.sort((a, b) => a - b), trace };
}
function bellmanFord(n: number, edges: number[][], s: number, rounds: number) {
  const d = range(n).map(() => INF);
  d[s] = 0;
  const rows: number[][] = [];
  const updates: [number, number][][] = [];
  for (let r = 0; r < rounds; r++) {
    const ups: [number, number][] = [];
    for (const [u, v, x] of edges)
      if (d[u] < INF && d[u] + x < d[v]) {
        d[v] = d[u] + x;
        ups.push([v, d[v]]);
      }
    rows.push([...d]);
    updates.push(ups);
  }
  return { rows, updates };
}

// ---------------------------------------------------------------- drafts
const vlist = (xs: number[]) => (xs.length ? xs.map(V).join(',\\ ') : '\\varnothing');
const distList = (row: number[]) => row.map((x, v) => `${V(v)}{:}\\,${dTex(x)}`).join(',\\ ');
const isIdentity = (o: number[]) => o.every((x, i) => x === i);

function draft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const kind = rng.pick(LEVELS[L]);
  const steps: Step[] = [];
  let d: GalgData;
  let answer: { latex: string; plainText: string; value: unknown };
  let extra: string[] = [];
  let withEdges = true;
  const mk = (n: number, directed: boolean, edges: number[][], more: Partial<GalgData> = {}): GalgData => ({
    kind,
    n,
    directed,
    edges,
    ...more,
    diagram: diagramOf(n, directed, edges),
  });
  if (kind === 'bfsOrder' || kind === 'bfsTree' || kind === 'dfsOrder') {
    const n = rng.int(6, 8);
    const edges = connected(rng, n, rng.int(n, n + 3));
    if (!edges) return null;
    const s = rng.int(0, n - 1);
    d = mk(n, false, edges, { s });
    const adj = adjOf(n, edges, false);
    if (kind === 'dfsOrder') {
      const r = dfs(adj, [s]);
      if (isIdentity(r.order)) return null;
      for (const [u, v] of r.tree)
        steps.push({ k: 'galg.tree', p: { u: LET[u], v: LET[v] }, tex: `${V(u)}\\to ${V(v)}` });
      answer = orderAnswer(vertexItems(n), r.order);
      extra = [listTex(vertexItems(n))];
    } else {
      const r = bfs(adj, s);
      for (const t of r.trace)
        steps.push({ k: 'galg.dequeue', p: { v: LET[t.u] }, tex: `${V(t.u)}:\\ ${vlist(t.added)}` });
      if (kind === 'bfsOrder') {
        if (isIdentity(r.order)) return null;
        answer = orderAnswer(vertexItems(n), r.order);
        extra = [listTex(vertexItems(n))];
      } else {
        const others = range(n).filter((v) => v !== s);
        answer = tableAnswer(
          others.map(V),
          ['\\pi'],
          [others.map((v) => tokCell(LET[r.parent[v]]))],
          others.map((v) => LET[r.parent[v]]),
        );
      }
    }
  } else if (kind === 'dfsTimes') {
    const n = rng.int(5, 6);
    const edges = digraph(rng, n, rng.int(n, n + 2));
    if (!edges) return null;
    d = mk(n, true, edges);
    const r = dfs(adjOf(n, edges, true), range(n));
    for (const [e, v, t] of r.events)
      steps.push({ k: e === 'd' ? 'galg.discover' : 'galg.finish', p: { v: LET[v], t }, tex: `${e}(${V(v)}) = ${t}` });
    answer = tableAnswer(
      ['d', 'f'],
      range(n).map(V),
      range(n).map((v) => [numCell(r.d[v]), numCell(r.f[v])]),
      range(n).flatMap((v) => [String(r.d[v]), String(r.f[v])]),
    );
  } else if (kind === 'topoOrder') {
    const n = rng.int(6, 8);
    const perm = rng.shuffle(range(n));
    const pairs: number[][] = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push([perm[i], perm[j]]);
    const edges = rng
      .shuffle(pairs)
      .slice(0, rng.int(n, n + 3))
      .sort(lex);
    d = mk(n, true, edges);
    const r = kahn(n, edges);
    if (!r || isIdentity(r.order)) return null;
    steps.push({ k: 'galg.indegree', tex: r.indeg.map((x, v) => `${V(v)}{:}\\,${x}`).join(',\\ ') });
    for (const t of r.trace)
      steps.push({
        k: 'galg.take',
        p: { v: LET[t.v] },
        tex: `\\{${t.avail.map(V).join(',')}\\} \\Rightarrow ${V(t.v)}`,
      });
    answer = orderAnswer(vertexItems(n), r.order);
    extra = [listTex(vertexItems(n))];
  } else if (kind === 'cycleVertices') {
    const n = rng.int(6, 8);
    const edges = digraph(rng, n, rng.int(n, n + 3));
    if (!edges) return null;
    d = mk(n, true, edges);
    const adj = adjOf(n, edges, true);
    const cyc = range(n).map((v) => cycleThrough(adj, v));
    const on = range(n).filter((v) => cyc[v]);
    if (on.length < 2 || on.length > n - 2) return null;
    for (const v of on)
      steps.push({ k: 'galg.cycle', p: { v: LET[v] }, tex: (cyc[v] as number[]).map(V).join('\\to ') });
    steps.push({ k: 'galg.noCycle', tex: vlist(range(n).filter((v) => !cyc[v])) });
    answer = multiAnswer(vertexItems(n), on);
    extra = [listTex(vertexItems(n))];
  } else if (kind === 'dijkstraTable' || kind === 'dijkstraOrder') {
    const n = kind === 'dijkstraTable' ? 5 : rng.int(6, 7);
    const edges = connected(rng, n, rng.int(n, n + 3));
    if (!edges) return null;
    for (const e of edges) e.push(rng.int(1, 12));
    const s = rng.int(0, n - 1);
    d = mk(n, false, edges, { s });
    const r = dijkstra(weightMatrix(n, edges, false), s);
    if (!r) return null;
    r.order.forEach((u, k) =>
      steps.push({ k: 'galg.settle', p: { v: LET[u], d: r.rows[k][u] }, tex: distList(r.rows[k]) }),
    );
    if (kind === 'dijkstraOrder') {
      if (isIdentity(r.order)) return null;
      answer = orderAnswer(vertexItems(n), r.order);
      extra = [listTex(vertexItems(n))];
    } else {
      if (!r.rows[0].includes(INF)) return null; // the table should show ∞ at least at the start
      const cells: TableCell[][] = r.rows.map((row, k) =>
        k === 0
          ? [{ g: V(r.order[0]) }, ...row.map((x) => ({ g: dTex(x) }))]
          : [tokCell(LET[r.order[k]]), ...row.map(distCell)],
      );
      const text = r.rows.slice(1).flatMap((row, k) => [LET[r.order[k + 1]], ...row.map(distText)]);
      answer = tableAnswer(
        ['u_{k}', ...range(n).map(V)],
        range(n).map((k) => String(k + 1)),
        cells,
        text,
      );
    }
  } else if (kind === 'mstEdges') {
    const n = rng.int(5, 6);
    const m = n === 5 ? rng.int(7, 8) : 8;
    const edges = connected(rng, n, m);
    if (!edges) return null;
    const ws = rng.shuffle(range(15).map((i) => i + 1)).slice(0, m);
    edges.forEach((e, i) => e.push(ws[i]));
    d = mk(n, false, edges);
    const r = kruskal(n, edges);
    for (const t of r.trace)
      steps.push({
        k: t.take ? 'galg.accept' : 'galg.reject',
        p: { e: `${LET[edges[t.e][0]]}–${LET[edges[t.e][1]]}`, w: edges[t.e][2] },
        tex: edgeTex(edges[t.e], false),
      });
    const options = edges.map((e) => ({ tex: edgeTex(e, false), text: `{${LET[e[0]]},${LET[e[1]]}}: ${e[2]}` }));
    answer = multiAnswer(options, r.chosen);
    withEdges = false;
    extra = [listTex(options)];
  } else {
    const n = rng.int(5, 6);
    const base = digraph(rng, n, rng.int(n + 1, n + 3));
    if (!base) return null;
    const edges = rng.shuffle(base.map((e) => [e[0], e[1], rng.int(-3, 8)]));
    if (!edges.some((e) => e[2] < 0)) return null;
    const s = rng.int(0, n - 1);
    const rounds = rng.int(2, 3);
    const full = bellmanFord(n, edges, s, n);
    if (full.updates[n - 1].length) return null; // a negative cycle is reachable
    const r = bellmanFord(n, edges, s, rounds);
    if (r.updates.some((u) => !u.length)) return null;
    if (r.rows[0].every((x, v) => x === full.rows[n - 1][v])) return null; // one round already finishes: too easy
    d = mk(n, true, edges, { s, rounds });
    r.updates.forEach((ups, i) =>
      steps.push({
        k: 'galg.round',
        p: { r: i + 1 },
        tex: ups.map(([v, x]) => `d(${V(v)}) = ${x}`).join(',\\ '),
      }),
    );
    const row0 = range(n).map((v) => (v === s ? 0 : INF));
    answer = tableAnswer(
      range(n).map(V),
      range(rounds + 1).map(String),
      [row0.map((x) => ({ g: dTex(x) })), ...r.rows.map((row) => row.map(distCell))],
      r.rows.flatMap((row) => row.map(distText)),
    );
  }
  steps.push({ k: 'result', tex: answer.latex });
  const lines = [...graphLines(d, withEdges), ...extra];
  return {
    subcategory: kind,
    difficulty: L,
    question: {
      latex: arr(lines),
      plainText: `${d.directed ? 'Directed' : 'Undirected'} graph on ${LET.slice(0, d.n)}; edges ${d.edges
        .map((e) => `${LET[e[0]]}${d.directed ? '→' : '–'}${LET[e[1]]}${e.length === 3 ? `:${e[2]}` : ''}`)
        .join(
          ', ',
        )}${d.s !== undefined ? `; s = ${LET[d.s]}` : ''}${d.rounds !== undefined ? `; k = ${d.rounds}` : ''}`,
      instructionKey: `q.galg.${kind}`,
    },
    data: d,
    answer,
    solutionSteps: steps,
    canonical: `${kind}|${d.n}|${d.directed}|${JSON.stringify(d.edges)}|${d.s ?? ''}|${d.rounds ?? ''}`,
    handwritingCells: steps.length * 4,
  };
}

// ---------------------------------------------------------------- independent re-derivations (verify)
/** Floyd–Warshall on a weight matrix (INF = no edge). */
function floyd(w: number[][]): number[][] {
  const n = w.length;
  const D = w.map((r, i) => r.map((x, j) => (i === j ? Math.min(0, x) : x)));
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) if (D[i][k] + D[k][j] < D[i][j]) D[i][j] = D[i][k] + D[k][j];
  return D;
}
/** Warshall's transitive closure: R[i][j] when a path of length ≥ 1 leads from i to j. */
function closure(n: number, edges: number[][], directed: boolean): boolean[][] {
  const R = range(n).map(() => range(n).map(() => false));
  for (const [u, v] of edges) {
    R[u][v] = true;
    if (!directed) R[v][u] = true;
  }
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (R[i][k] && R[k][j]) R[i][j] = true;
  return R;
}
/** BFS order and parents by distance layers: a layer is sorted by the earliest-ordered parent, then by label. */
function bfsByLayers(d: GalgData) {
  const n = d.n;
  const has = (u: number, v: number) =>
    d.edges.some((e) => (e[0] === u && e[1] === v) || (!d.directed && e[0] === v && e[1] === u));
  const unit = range(n).map((i) => range(n).map((j) => (has(i, j) ? 1 : INF)));
  const D = floyd(unit)[d.s as number];
  const order = [d.s as number];
  const parent = range(n).map(() => -1);
  for (let k = 1; k < n; k++) {
    const layer = range(n)
      .filter((v) => D[v] === k)
      .map((v) => ({ v, p: order.findIndex((u) => D[u] === k - 1 && has(u, v)) }))
      .sort((a, b) => a.p - b.p || a.v - b.v);
    for (const x of layer) {
      parent[x.v] = order[x.p];
      order.push(x.v);
    }
  }
  return { order, parent };
}
/** DFS with an explicit stack of (vertex, next neighbour index): preorder and discovery/finish times. */
function dfsByStack(d: GalgData, roots: number[]) {
  const n = d.n;
  const nb = range(n).map((u) =>
    range(n).filter((v) =>
      d.edges.some((e) => (e[0] === u && e[1] === v) || (!d.directed && e[0] === v && e[1] === u)),
    ),
  );
  const disc = range(n).map(() => 0);
  const fin = range(n).map(() => 0);
  const order: number[] = [];
  let t = 0;
  for (const r of roots) {
    if (disc[r]) continue;
    const stack: [number, number][] = [[r, 0]];
    disc[r] = ++t;
    order.push(r);
    while (stack.length) {
      const top = stack[stack.length - 1];
      const nxt = nb[top[0]].slice(top[1]).find((v) => !disc[v]);
      if (nxt === undefined) {
        fin[top[0]] = ++t;
        stack.pop();
        continue;
      }
      top[1] = nb[top[0]].indexOf(nxt) + 1;
      disc[nxt] = ++t;
      order.push(nxt);
      stack.push([nxt, 0]);
    }
  }
  return { order, disc, fin };
}
/** The order is a topological order and, at every position, no smaller unplaced vertex was free (all of its
 * ancestors already placed) — ancestors read from the transitive closure. */
function topoMinimal(d: GalgData, order: number[]): boolean {
  const R = closure(d.n, d.edges, true);
  if (order.length !== d.n || new Set(order).size !== d.n) return false;
  const pos = range(d.n).map((v) => order.indexOf(v));
  if (d.edges.some(([u, v]) => pos[u] > pos[v])) return false;
  return order.every((v, i) => {
    const rest = order.slice(i);
    return rest.every((w) => w >= v || rest.some((a) => a !== w && R[a][w]));
  });
}
function dijkstraByFloyd(d: GalgData) {
  const w = weightMatrix(d.n, d.edges, d.directed);
  const D = floyd(w)[d.s as number];
  if (new Set(D).size !== d.n || D.includes(INF)) return null;
  const order = range(d.n).sort((a, b) => D[a] - D[b]);
  const rows = order.map((_, k) => {
    const S = order.slice(0, k + 1);
    return range(d.n).map((v) => (S.includes(v) ? D[v] : Math.min(INF, ...S.map((u) => D[u] + w[u][v]))));
  });
  return { order, rows };
}
function mstBrute(d: GalgData): number[] | null {
  const m = d.edges.length;
  let best: number[] | null = null;
  let bestW = INF;
  let ties = 0;
  const pick = (start: number, chosen: number[]) => {
    if (chosen.length === d.n - 1) {
      const p = range(d.n);
      for (const i of chosen) p[find(p, d.edges[i][0])] = find(p, d.edges[i][1]);
      if (new Set(range(d.n).map((v) => find(p, v))).size !== 1) return;
      const wt = chosen.reduce((a, i) => a + d.edges[i][2], 0);
      if (wt < bestW) {
        bestW = wt;
        best = [...chosen];
        ties = 0;
      } else if (wt === bestW) ties++;
      return;
    }
    for (let i = start; i < m; i++) pick(i + 1, [...chosen, i]);
  };
  pick(0, []);
  return ties ? null : best;
}
/** Distance after k in-place rounds = the lightest simple path whose edge indices form at most k ascending runs. */
function bellmanByPaths(d: GalgData, k: number): number[] {
  const best = range(d.n).map((v) => (v === d.s ? 0 : INF));
  const walk = (v: number, seen: Set<number>, w: number, last: number, runs: number) => {
    d.edges.forEach((e, i) => {
      if (e[0] !== v || seen.has(e[1])) return;
      const r = runs === 0 ? 1 : i > last ? runs : runs + 1;
      if (r > k) return;
      const x = w + e[2];
      if (x < best[e[1]]) best[e[1]] = x;
      walk(e[1], new Set([...seen, e[1]]), x, i, r);
    });
  };
  walk(d.s as number, new Set([d.s as number]), 0, -1, 0);
  return best;
}

type Cells = Extract<Form, { t: 'table' }>['cells'];
const cellVal = (c: Cells[number][number]) =>
  'g' in c ? null : c.a.t === 'num' ? Number(c.a.c[0]) : c.a.v === '∞' ? INF : c.a.v;
const sameArr = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

export const graphAlgEngine: CategoryEngine = {
  id: 'CS20',
  version: '1.0.0',
  subcategories: Object.values(LEVELS).flat(),
  generate: draft,
  verify(ex: Exercise) {
    const d = ex.data as GalgData;
    const f = (ex.answer.value as { form: Form }).form;
    const diagramOk = () => JSON.stringify(d.diagram) === JSON.stringify(diagramOf(d.n, d.directed, d.edges));
    const order = () => (f.t === 'order' ? f.order : []);
    const ks = () => (f.t === 'multi' ? f.ks : []);
    const cells = () => (f.t === 'table' ? f.cells : []);
    const check: Record<GalgKind, () => boolean> = {
      bfsOrder: () => sameArr(order(), bfsByLayers(d).order),
      bfsTree: () => {
        const p = bfsByLayers(d).parent;
        const others = range(d.n).filter((v) => v !== d.s);
        return sameArr(
          cells()[0].map(cellVal),
          others.map((v) => LET[p[v]]),
        );
      },
      dfsOrder: () => sameArr(order(), dfsByStack(d, [d.s as number]).order),
      dfsTimes: () => {
        const r = dfsByStack(d, range(d.n));
        return cells().every((row, v) => cellVal(row[0]) === r.disc[v] && cellVal(row[1]) === r.fin[v]);
      },
      topoOrder: () => topoMinimal(d, order()),
      cycleVertices: () => {
        const R = closure(d.n, d.edges, true);
        return sameArr(
          ks(),
          range(d.n).filter((v) => R[v][v]),
        );
      },
      dijkstraOrder: () => sameArr(order(), dijkstraByFloyd(d)?.order ?? []),
      dijkstraTable: () => {
        const r = dijkstraByFloyd(d);
        if (!r) return false;
        return cells().every((row, k) => {
          const u =
            'g' in row[0] ? (row[0].g === V(r.order[0]) ? r.order[0] : -1) : LET.indexOf(String(cellVal(row[0])));
          const ds = row.slice(1).map((c) => ('g' in c ? (c.g === '\\infty' ? INF : Number(c.g)) : cellVal(c)));
          return u === r.order[k] && sameArr(ds, r.rows[k]);
        });
      },
      mstEdges: () => sameArr(ks(), mstBrute(d) ?? []),
      bellmanFord: () =>
        cells()
          .slice(1)
          .every((row, k) => sameArr(row.map(cellVal), bellmanByPaths(d, k + 1))),
    };
    return runChecks('graph-independent@1', [
      ['diagramMatchesEdges', diagramOk],
      ['recomputedByAnotherAlgorithm', check[d.kind]],
    ]);
  },
};
