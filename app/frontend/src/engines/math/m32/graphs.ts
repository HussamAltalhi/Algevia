// Algevia 3.5 Release O (D-77): C35 graph theory — simple graphs given by their vertex set and edge list; integer
// answers (answer form "num").
// Purpose: read a graph from its edge list and apply the classic counting and optimisation results. Levels:
// 1 the handshake lemma (a missing vertex degree from the other degrees and |E|), 2 shortest-path distance by
// Dijkstra's algorithm (weighted graph on 5–6 vertices), 3 the weight of a minimum spanning tree by Kruskal's
// algorithm (distinct weights), 4 the number of spanning trees by the matrix-tree theorem (Laplacian cofactor),
// 5 the number of walks of length k between two vertices, (A^k)_{uv}. Level 4 graphs have at most 5 vertices.
// Prerequisites: sets, sums, 3×3 and 4×4 determinants, matrix multiplication.
// Independent check (TypeScript): Havel–Hakimi realises the completed degree sequence; Bellman–Ford distances;
// Prim's algorithm; brute-force enumeration of all (n − 1)-edge subsets that are spanning trees and the Leibniz
// determinant of another cofactor; depth-first enumeration of the walks. scripts/verify/m32/c35.py re-derives every
// step and checks the answer again (Erdős–Gallai, every simple path, every spanning edge subset, SymPy det and A^k).
import { Rat } from '../../../core/rational.ts';
import { QN } from '../../../core/qfield.ts';
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import { leibnizDet, runChecks, type CategoryEngine, type Draft } from '../common.ts';
import type { Form } from '../../../learning/forms.ts';
import { numForm } from '../algebra.ts';
import { det, mat } from '../../../core/matrix.ts';

export interface GraphData {
  kind: 'handshake' | 'dijkstra' | 'mst' | 'spanningTrees' | 'walks';
  /** vertices 1..n */
  n: number;
  /** edges {u, v} with u < v, in increasing order */
  edges?: [number, number][];
  /** edge weights, parallel to edges (Dijkstra, MST) */
  w?: number[];
  /** handshake: |E|, the position of the unknown degree (1-based) and the other degrees in order */
  m?: number;
  hide?: number;
  known?: number[];
  /** Dijkstra: source and target */
  s?: number;
  t?: number;
  /** walks: from u to v, length k */
  u?: number;
  v?: number;
  k?: number;
}
const SUB: Record<Difficulty, GraphData['kind']> = {
  1: 'handshake',
  2: 'dijkstra',
  3: 'mst',
  4: 'spanningTrees',
  5: 'walks',
};
const INSTRUCTION: Record<GraphData['kind'], string> = {
  handshake: 'q.graph.handshake',
  dijkstra: 'q.graph.dijkstra',
  mst: 'q.graph.mst',
  spanningTrees: 'q.graph.spanningTrees',
  walks: 'q.graph.walks',
};

type Edge = [number, number];
const edgeTex = (e: Edge, w?: number) => `\\{${e[0]},${e[1]}\\}${w === undefined ? '' : `{:}\\,${w}`}`;
const texMat = (m: number[][], env = 'bmatrix') =>
  `\\begin{${env}} ${m.map((r) => r.join(' & ')).join(' \\\\ ')} \\end{${env}}`;
const vset = (n: number) => `V = \\{${Array.from({ length: n }, (_, i) => i + 1).join(', ')}\\}`;

const adjacency = (n: number, edges: Edge[]) => {
  const A = Array.from({ length: n }, () => Array<number>(n).fill(0));
  for (const [a, b] of edges) A[a - 1][b - 1] = A[b - 1][a - 1] = 1;
  return A;
};
const laplacian = (n: number, edges: Edge[]) => {
  const A = adjacency(n, edges);
  return A.map((r, i) => r.map((x, j) => (i === j ? r.reduce((s, y) => s + y, 0) : -x)));
};
const matMul = (X: number[][], Y: number[][]) =>
  X.map((r) => Y[0].map((_, j) => r.reduce((s, x, k) => s + x * Y[k][j], 0)));
const dropRowCol = (M: number[][], i: number) => M.filter((_, r) => r !== i).map((r) => r.filter((_, c) => c !== i));
const neighbours = (d: GraphData) => {
  const adj = new Map<number, [number, number][]>();
  for (let v = 1; v <= d.n; v++) adj.set(v, []);
  d.edges!.forEach(([a, b], i) => {
    const w = d.w ? d.w[i] : 1;
    adj.get(a)!.push([b, w]);
    adj.get(b)!.push([a, w]);
  });
  return adj;
};

/** union–find "same component" test on a set of edges */
function components(n: number) {
  const parent = Array.from({ length: n + 1 }, (_, i) => i);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  return {
    find,
    join: (a: number, b: number) => {
      const [ra, rb] = [find(a), find(b)];
      if (ra === rb) return false;
      parent[ra] = rb;
      return true;
    },
  };
}

interface Settle {
  v: number;
  d: number;
  /** the settled predecessor with the smallest label that gives d */
  u: number;
  w: number;
}
/** Dijkstra from s until t is settled; ties go to the smallest label */
function dijkstra(d: GraphData): Settle[] {
  const adj = neighbours(d);
  const dist = new Map<number, number>([[d.s!, 0]]);
  const done: Settle[] = [];
  const settled = new Set<number>();
  for (let round = 0; round < d.n; round++) {
    let best = -1;
    for (const [v, x] of dist)
      if (!settled.has(v) && (best < 0 || x < dist.get(best)! || (x === dist.get(best)! && v < best))) best = v;
    if (best < 0) break;
    const db = dist.get(best)!;
    const pred = done
      .filter((p) => adj.get(best)!.some(([y, w]) => y === p.v && p.d + w === db))
      .sort((a, b) => a.v - b.v)[0];
    done.push({ v: best, d: db, u: pred?.v ?? best, w: pred ? adj.get(best)!.find(([y]) => y === pred.v)![1] : 0 });
    settled.add(best);
    if (best === d.t) break;
    for (const [y, w] of adj.get(best)!)
      if (!settled.has(y) && (!dist.has(y) || db + w < dist.get(y)!)) dist.set(y, db + w);
  }
  return done;
}

interface KStep {
  e: Edge;
  w: number;
  ok: boolean;
}
/** Kruskal: edges by increasing weight until n − 1 are accepted */
function kruskal(d: GraphData): KStep[] {
  const order = d.edges!.map((e, i) => ({ e, w: d.w![i] })).sort((a, b) => a.w - b.w);
  const uf = components(d.n);
  const out: KStep[] = [];
  let taken = 0;
  for (const { e, w } of order) {
    if (taken === d.n - 1) break;
    const ok = uf.join(e[0], e[1]);
    if (ok) taken++;
    out.push({ e, w, ok });
  }
  return out;
}

/** The answer by the method the steps show. */
export function graphValue(d: GraphData): number {
  if (d.kind === 'handshake') return 2 * d.m! - d.known!.reduce((a, b) => a + b, 0);
  if (d.kind === 'dijkstra') return dijkstra(d).at(-1)!.d;
  if (d.kind === 'mst') return kruskal(d).reduce((s, x) => s + (x.ok ? x.w : 0), 0);
  if (d.kind === 'spanningTrees') return det(mat(dropRowCol(laplacian(d.n, d.edges!), d.n - 1))).toInt();
  let P = adjacency(d.n, d.edges!);
  const A = P;
  for (let e = 2; e <= d.k!; e++) P = matMul(P, A);
  return P[d.u! - 1][d.v! - 1];
}

/** Havel–Hakimi: is the sequence the degree sequence of a simple graph? */
function graphical(seq: number[]): boolean {
  let s = [...seq];
  for (let guard = 0; guard <= seq.length; guard++) {
    s = s.filter((x) => x > 0).sort((a, b) => b - a);
    if (s.length === 0) return true;
    const k = s.shift()!;
    if (k > s.length) return false;
    for (let i = 0; i < k; i++) s[i]--;
    if (s.some((x) => x < 0)) return false;
  }
  return false;
}
/** Bellman–Ford distance from s to t */
function bellmanFord(d: GraphData): number {
  const dist = Array<number>(d.n + 1).fill(Infinity);
  dist[d.s!] = 0;
  for (let r = 1; r < d.n; r++)
    d.edges!.forEach(([a, b], i) => {
      const w = d.w![i];
      if (dist[a] + w < dist[b]) dist[b] = dist[a] + w;
      if (dist[b] + w < dist[a]) dist[a] = dist[b] + w;
    });
  return dist[d.t!];
}
/** Prim from vertex 1 */
function prim(d: GraphData): number {
  const inTree = new Set([1]);
  let total = 0;
  while (inTree.size < d.n) {
    let best = -1;
    d.edges!.forEach(([a, b], i) => {
      if (inTree.has(a) !== inTree.has(b) && (best < 0 || d.w![i] < d.w![best])) best = i;
    });
    if (best < 0) return -1;
    total += d.w![best];
    inTree.add(d.edges![best][0]).add(d.edges![best][1]);
  }
  return total;
}
/** number of (n − 1)-edge subsets that connect all n vertices */
function countSpanningTrees(n: number, edges: Edge[]): number {
  let count = 0;
  const pick = (start: number, chosen: Edge[]) => {
    if (chosen.length === n - 1) {
      const uf = components(n);
      if (chosen.every(([a, b]) => uf.join(a, b))) count++;
      return;
    }
    for (let i = start; i <= edges.length - (n - 1 - chosen.length); i++) pick(i + 1, [...chosen, edges[i]]);
  };
  pick(0, []);
  return count;
}
/** walks of length k from u to v, one by one */
function countWalks(d: GraphData): number {
  const adj = neighbours(d);
  const go = (x: number, left: number): number =>
    left === 0 ? (x === d.v ? 1 : 0) : adj.get(x)!.reduce((s, [y]) => s + go(y, left - 1), 0);
  return go(d.u!, d.k!);
}

export function graphIndependent(d: GraphData, v: number): [string, () => boolean][] {
  if (d.kind === 'handshake')
    return [
      ['degreeInRange', () => v >= 1 && v <= d.n - 1],
      ['graphicalSequence', () => graphical([...d.known!.slice(0, d.hide! - 1), v, ...d.known!.slice(d.hide! - 1)])],
    ];
  const connected = () => {
    const uf = components(d.n);
    d.edges!.forEach(([a, b]) => uf.join(a, b));
    return Array.from({ length: d.n }, (_, i) => uf.find(i + 1)).every((r, _, all) => r === all[0]);
  };
  const simple = () =>
    d.edges!.every(([a, b], i) => a >= 1 && a < b && b <= d.n && (i === 0 || cmpEdge(d.edges![i - 1], [a, b]) < 0));
  if (d.kind === 'dijkstra')
    return [
      ['connectedSimple', () => connected() && simple()],
      ['bellmanFord', () => bellmanFord(d) === v],
      ['notAdjacent', () => !d.edges!.some(([a, b]) => (a === d.s && b === d.t) || (a === d.t && b === d.s))],
    ];
  if (d.kind === 'mst')
    return [
      ['connectedSimple', () => connected() && simple()],
      ['distinctWeights', () => new Set(d.w).size === d.w!.length],
      ['prim', () => prim(d) === v],
    ];
  if (d.kind === 'spanningTrees')
    return [
      ['connectedSimple', () => connected() && simple()],
      ['bruteForceTrees', () => countSpanningTrees(d.n, d.edges!) === v],
      ['otherCofactorLeibniz', () => leibnizDet(mat(dropRowCol(laplacian(d.n, d.edges!), 0))).eq(Rat.of(v))],
    ];
  return [
    ['connectedSimple', () => connected() && simple()],
    ['walkEnumeration', () => countWalks(d) === v],
    ['positive', () => v > 0],
  ];
}
const cmpEdge = (x: Edge, y: Edge) => x[0] - y[0] || x[1] - y[1];

export function graphQuestion(d: GraphData): string {
  if (d.kind === 'handshake') {
    const seq = [...d.known!.slice(0, d.hide! - 1).map(String), 'd', ...d.known!.slice(d.hide! - 1).map(String)];
    return `\\left(\\deg v_{1}, \\ldots, \\deg v_{${d.n}}\\right) = \\left(${seq.join(', ')}\\right),\\quad |E| = ${d.m}`;
  }
  const list = d.edges!.map((e, i) => edgeTex(e, d.w?.[i])).join(',\\; ');
  const g = `${vset(d.n)},\\quad E = \\{${list}\\}`;
  if (d.kind === 'dijkstra') return `${g};\\quad s = ${d.s},\\; t = ${d.t}`;
  if (d.kind === 'walks') return `${g};\\quad u = ${d.u},\\; v = ${d.v},\\; k = ${d.k}`;
  return g;
}

function graphSteps(d: GraphData, val: number): Step[] {
  if (d.kind === 'handshake') {
    const K = d.known!.reduce((a, b) => a + b, 0);
    return [
      {
        k: 'graph.handshake',
        tex: `\\sum_{i=1}^{${d.n}} \\deg v_{i} = 2|E| = 2\\cdot ${d.m} = ${2 * d.m!}`,
      },
      { k: 'graph.knownSum', tex: `${d.known!.join(' + ')} = ${K}` },
      { k: 'result', tex: `d = ${2 * d.m!} - ${K} = ${val}` },
    ];
  }
  if (d.kind === 'dijkstra') {
    const st = dijkstra(d);
    const line = (x: Settle) => `d(${x.v}) = d(${x.u}) + w(${x.u},${x.v}) = ${x.d - x.w} + ${x.w} = ${x.d}`;
    return [
      { k: 'graph.source', p: { s: d.s! }, tex: `d(${d.s}) = 0` },
      ...st.slice(1, -1).map((x): Step => ({ k: 'graph.settle', p: { v: x.v, d: x.d }, tex: line(x) })),
      { k: 'result', tex: line(st.at(-1)!) },
    ];
  }
  if (d.kind === 'mst') {
    const ks = kruskal(d);
    const sorted = d.edges!.map((e, i) => ({ e, w: d.w![i] })).sort((a, b) => a.w - b.w);
    const acc = ks.filter((x) => x.ok).map((x) => x.w);
    return [
      { k: 'graph.sorted', tex: sorted.map((x) => edgeTex(x.e, x.w)).join(',\\; ') },
      ...ks.map((x): Step => ({ k: x.ok ? 'graph.accept' : 'graph.reject', p: { w: x.w }, tex: edgeTex(x.e, x.w) })),
      { k: 'result', tex: `w(T) = ${acc.join(' + ')} = ${val}` },
    ];
  }
  if (d.kind === 'spanningTrees') {
    const L = laplacian(d.n, d.edges!);
    return [
      { k: 'graph.laplacian', tex: `L = D - A = ${texMat(L)}` },
      { k: 'graph.minor', p: { n: d.n }, tex: `${texMat(dropRowCol(L, d.n - 1), 'vmatrix')} = ${val}` },
      { k: 'result', tex: `\\tau(G) = ${val}` },
    ];
  }
  const A = adjacency(d.n, d.edges!);
  const steps: Step[] = [{ k: 'graph.adjacency', tex: `A = ${texMat(A)}` }];
  let P = A;
  for (let e = 2; e < d.k!; e++) {
    P = matMul(P, A);
    steps.push({
      k: 'graph.power',
      p: { k: e },
      tex: `A^{${e}} = ${e === 2 ? 'A\\,A' : `A^{${e - 1}}A`} = ${texMat(P)}`,
    });
  }
  const [u, v, k] = [d.u!, d.v!, d.k!];
  const left = k === 2 ? `A_{${u},j}` : `(A^{${k - 1}})_{${u},j}`;
  const terms = P[u - 1].map((x, j) => `${x}\\cdot ${A[j][v - 1]}`).join(' + ');
  steps.push({ k: 'result', tex: `(A^{${k}})_{${u},${v}} = \\sum_{j} ${left}\\,A_{j,${v}} = ${terms} = ${val}` });
  return steps;
}

/** all pairs u < v, shuffled */
const pairs = (rng: Rng, n: number): Edge[] => {
  const out: Edge[] = [];
  for (let a = 1; a <= n; a++) for (let b = a + 1; b <= n; b++) out.push([a, b]);
  return rng.shuffle(out);
};
/** a random connected simple graph with m edges: a random spanning tree plus random further edges */
function connectedGraph(rng: Rng, n: number, m: number): Edge[] {
  const perm = rng.shuffle(Array.from({ length: n }, (_, i) => i + 1));
  const key = (a: number, b: number): Edge => (a < b ? [a, b] : [b, a]);
  const edges: Edge[] = [];
  for (let i = 1; i < n; i++) edges.push(key(perm[i], perm[rng.int(0, i - 1)]));
  const has = new Set(edges.map((e) => e.join()));
  for (const e of pairs(rng, n)) {
    if (edges.length >= m) break;
    if (!has.has(e.join())) edges.push(e);
  }
  return edges.sort(cmpEdge);
}

function graphDraft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const kind = SUB[L];
  let d: GraphData;
  if (L === 1) {
    const n = rng.int(6, 9);
    const m = rng.int(n - 1, 2 * n);
    const edges = pairs(rng, n).slice(0, m);
    const deg = Array.from({ length: n }, (_, i) => edges.filter((e) => e.includes(i + 1)).length);
    const hide = rng.int(1, n);
    if (deg[hide - 1] === 0) return null;
    d = { kind, n, m, hide, known: deg.filter((_, i) => i !== hide - 1) };
  } else if (L === 2) {
    const n = rng.int(5, 6);
    const edges = connectedGraph(rng, n, rng.int(n + 1, 2 * n - 1));
    const w = edges.map(() => rng.int(1, 9));
    const s = rng.int(1, n);
    // a target that is not a neighbour of s and is settled after at least two other vertices
    const order = dijkstra({ kind, n, edges, w, s });
    const far = order.slice(3).filter((x) => !edges.some(([a, b]) => (a === s && b === x.v) || (a === x.v && b === s)));
    if (far.length === 0) return null;
    d = { kind, n, edges, w, s, t: rng.pick(far).v };
  } else if (L === 3) {
    const n = rng.int(5, 6);
    const edges = connectedGraph(rng, n, rng.int(n + 2, 10));
    // weights 1..15, all different; reshuffle a few times until Kruskal has to skip an edge
    d = { kind, n, edges, w: [] };
    for (let tries = 0; tries < 6; tries++) {
      d.w = rng.shuffle(Array.from({ length: 15 }, (_, i) => i + 1)).slice(0, edges.length);
      if (kruskal(d).some((x) => !x.ok)) break;
    }
    if (kruskal(d).every((x) => x.ok)) return null;
  } else if (L === 4) {
    // at most 5 vertices, so the cofactor determinant is at most 4×4 by hand (D-77 review)
    const n = rng.pick([4, 5, 5, 5]);
    const m = n === 4 ? rng.int(4, 6) : rng.int(5, 9);
    d = { kind, n, edges: connectedGraph(rng, n, m) };
  } else {
    const n = rng.int(4, 5);
    d = { kind, n, edges: connectedGraph(rng, n, rng.int(n, n === 4 ? 5 : 8)) };
    d.u = rng.int(1, n);
    d.v = rng.int(1, n);
    d.k = rng.int(2, 4);
  }
  const val = graphValue(d);
  if (L === 5 && (val === 0 || val > 60)) return null;
  const latex = graphQuestion(d);
  const v = Rat.of(val);
  return {
    subcategory: kind,
    difficulty: L,
    question: { latex, plainText: latex, instructionKey: INSTRUCTION[kind] },
    data: d,
    answer: { latex: v.tex(), plainText: v.toString(), value: { form: numForm(QN.rat(v)) } },
    solutionSteps: graphSteps(d, val),
    // edges are kept in increasing order, so equal graphs have equal data
    canonical: JSON.stringify(d),
  };
}

export const graphEngine: CategoryEngine = {
  id: 'C35',
  version: '1.0.0',
  subcategories: Object.values(SUB),
  generate: (rng, opts) => graphDraft(rng, opts),
  verify(ex: Exercise) {
    const d = ex.data as GraphData;
    const form = (ex.answer.value as { form: Form }).form;
    const q = form.t === 'num' ? QN.fromJSON(form) : null;
    const ok = q !== null && q.isRational() && q.a.isInt();
    return runChecks('independent-graph-algorithms@1', [
      ['integerNumber', () => ok],
      ...graphIndependent(d, ok ? q!.a.toInt() : NaN),
    ]);
  },
};
