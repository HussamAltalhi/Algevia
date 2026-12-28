// Algevia 3.5 Release P (D-78): CS23 routing — how routers choose where to send a packet.
// Levels: 1 longest-prefix match in a forwarding table (choice); 2 a router's routing table, next hop and cost to
// every destination, from a topology with link costs (table: tokens and numbers; ties go to the lowest-numbered next
// hop); 3 one distance-vector update from the neighbours' vectors (table, ∞ and "-" as tokens); 4 every router's
// distance vector after k synchronous rounds from the start state (table, ∞ as a token); 5 link state: the order in
// which Dijkstra at a router settles the destinations (order) or the links of its shortest-path tree (multiple
// selection). Topologies of levels 2, 4 and 5 are drawn (data.diagram) and listed in the question.
// The generator uses Dijkstra, synchronous Bellman–Ford rounds and integer masks; verify() re-derives every answer by
// other routes: prefixes compared as binary strings, Floyd–Warshall distances with the next hop read from the
// neighbours, distance vectors as cheapest simple paths of at most k + 1 links found by exhaustive search, the settle
// order as the sort of the Floyd–Warshall distances and the tree as the set of tight links.
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import type { GraphDiagram } from '../../../core/diagram.ts';
import { runChecks, type CategoryEngine, type Draft } from '../../math/common.ts';
import { choice, choiceOf, optionsTex, type ChoiceOption } from '../common.ts';
import { listTex, multiAnswer, orderAnswer, tableAnswer, type TableCell } from '../forms.ts';

/** [a, b, cost] with routers numbered from 1 and a < b */
export type Link = [number, number, number];
export type RouteData =
  | { kind: 'lpm'; dest: string; table: [string, number, number][] }
  | { kind: 'table'; n: number; links: Link[]; src: number; diagram: GraphDiagram }
  | { kind: 'dvUpdate'; n: number; links: Link[]; x: number; k: number }
  | { kind: 'dvRounds'; n: number; links: Link[]; k: number; diagram: GraphDiagram }
  | { kind: 'order'; n: number; links: Link[]; src: number; diagram: GraphDiagram }
  | { kind: 'spt'; n: number; links: Link[]; src: number; diagram: GraphDiagram };

const SUB: Record<RouteData['kind'], string> = {
  lpm: 'longestPrefix',
  table: 'routingTable',
  dvUpdate: 'dvUpdate',
  dvRounds: 'dvRounds',
  order: 'dijkstraOrder',
  spt: 'shortestPathTree',
};
const INF = Infinity;

// ---------------------------------------------------------------- TeX
const rt = (i: number) => `\\mathrm{R${i}}`;
const rn = (i: number) => `R${i}`;
const inf = (v: number) => (v === INF ? '\\infty' : String(v));
const infText = (v: number) => (v === INF ? '∞' : String(v));
const rows4 = (xs: string[]) => {
  const out: string[] = [];
  for (let i = 0; i < xs.length; i += 4) out.push(xs.slice(i, i + 4).join(',\\; '));
  return `\\begin{array}{l}${out.join(' \\\\ ')}\\end{array}`;
};
const linksTex = (links: Link[]) => rows4(links.map(([a, b, c]) => `c(${rt(a)}, ${rt(b)}) = ${c}`));
const vertsTex = (n: number) => `V = \\{${Array.from({ length: n }, (_, i) => rt(i + 1)).join(', ')}\\}`;
const stack = (parts: string[]) => `\\begin{array}{c}${parts.join(' \\\\[4pt] ')}\\end{array}`;
const dvTable = (n: number, rows: number[], D: number[][]) =>
  `\\begin{array}{c|${'c'.repeat(n)}} & ${Array.from({ length: n }, (_, j) => rt(j + 1)).join(' & ')} \\\\ \\hline ${rows
    .map((r) => `D_{${rt(r)}} & ${D[r].slice(1).map(inf).join(' & ')}`)
    .join(' \\\\ ')}\\end{array}`;
const diagramOf = (n: number, links: Link[]): GraphDiagram => ({
  kind: 'graph',
  directed: false,
  nodes: Array.from({ length: n }, (_, i) => rn(i + 1)),
  edges: links.map(([a, b, c]) => [a - 1, b - 1, String(c)]),
});
const numCell = (v: number): TableCell => ({ a: { t: 'num', d: 1, c: [String(v), '0', '0', '0'] } });
const tokCell = (v: string): TableCell => ({ a: { t: 'tok', v } });

// ---------------------------------------------------------------- addresses
const ipStr = (x: number) => [24, 16, 8, 0].map((s) => (x >>> s) & 255).join('.');
const maskOf = (len: number) => (len === 0 ? 0 : (0xffffffff << (32 - len)) >>> 0);
const netOf = (a: number, len: number) => (a & maskOf(len)) >>> 0;
const lpmOption = ([net, len, hop]: [string, number, number]): ChoiceOption => ({
  tex: `\\mathtt{${net}/${len}} \\to ${rt(hop)}`,
  text: `${net}/${len} → R${hop}`,
});

// ---------------------------------------------------------------- graphs
function randomGraph(rng: Rng, n: number, m: number, maxC: number): Link[] | null {
  const perm = rng.shuffle(Array.from({ length: n }, (_, i) => i + 1));
  const set = new Map<string, Link>();
  const add = (a: number, b: number, c: number) => {
    if (a === b) return;
    const [u, v] = a < b ? [a, b] : [b, a];
    if (!set.has(`${u}-${v}`)) set.set(`${u}-${v}`, [u, v, c]);
  };
  for (let i = 1; i < n; i++) add(perm[i], perm[rng.int(0, i - 1)], rng.int(1, maxC));
  for (let guard = 0; set.size < m && guard < 200; guard++) add(rng.int(1, n), rng.int(1, n), rng.int(1, maxC));
  if (set.size !== m) return null;
  return [...set.values()].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
}
const adjOf = (n: number, links: Link[]) => {
  const adj: [number, number][][] = Array.from({ length: n + 1 }, () => []);
  for (const [a, b, c] of links) {
    adj[a].push([b, c]);
    adj[b].push([a, c]);
  }
  for (const l of adj) l.sort((p, q) => p[0] - q[0]);
  return adj;
};

export interface Settle {
  v: number;
  d: number;
  /** predecessor shown in the step */
  u: number;
  /** next hop from the source (lowest-numbered of hs) */
  h: number;
  hs: number[];
  /** tentative distances (router, d) of the unsettled routers when v was chosen */
  cand: [number, number][];
}
/** Dijkstra from s; ties in distance settle the lower-numbered router first. Next hops: the set of first hops of all
 * shortest paths; the chosen one is the lowest-numbered. */
export function dijkstra(n: number, links: Link[], s: number): { dist: number[]; settles: Settle[] } {
  const adj = adjOf(n, links);
  const dist = Array<number>(n + 1).fill(INF);
  const done = Array<boolean>(n + 1).fill(false);
  const hopSet: number[][] = Array.from({ length: n + 1 }, () => []);
  dist[s] = 0;
  const settles: Settle[] = [];
  for (;;) {
    let v = 0;
    for (let i = 1; i <= n; i++) if (!done[i] && dist[i] < INF && (v === 0 || dist[i] < dist[v])) v = i;
    if (!v) break;
    const cand: [number, number][] = [];
    for (let i = 1; i <= n; i++) if (!done[i] && dist[i] < INF) cand.push([i, dist[i]]);
    done[v] = true;
    if (v !== s) {
      const preds = adj[v].filter(([u, c]) => done[u] && dist[u] + c === dist[v]).map(([u]) => u);
      const firstOf = (u: number) => (u === s ? [v] : hopSet[u]);
      hopSet[v] = [...new Set(preds.flatMap(firstOf))].sort((a, b) => a - b);
      const h = hopSet[v][0];
      const u = preds.filter((p) => firstOf(p)[0] === h)[0];
      settles.push({ v, d: dist[v], u, h, hs: hopSet[v], cand });
    }
    for (const [w, c] of adj[v]) if (!done[w] && dist[v] + c < dist[w]) dist[w] = dist[v] + c;
  }
  return { dist, settles };
}
/** Synchronous distance-vector rounds: D[r][i][j] for r = 0..k (round 0 = the start state, own links only). */
export function dvRounds(n: number, links: Link[], k: number): number[][][] {
  const adj = adjOf(n, links);
  const D0 = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (i === j ? 0 : INF)));
  for (const [a, b, c] of links) D0[a][b] = D0[b][a] = c;
  const out = [D0];
  for (let r = 1; r <= k; r++) {
    const P = out[r - 1];
    out.push(
      P.map((_, i) =>
        P.map((__, j) => (i === j ? 0 : Math.min(INF, ...adj[i].map(([v, c]) => (i === 0 ? INF : c + P[v][j]))))),
      ),
    );
  }
  return out;
}

// ---------------------------------------------------------------- independent routes (verify)
function floyd(n: number, links: Link[]): number[][] {
  const D = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (i === j ? 0 : INF)));
  for (const [a, b, c] of links) D[a][b] = D[b][a] = Math.min(D[a][b], c);
  for (let m = 1; m <= n; m++)
    for (let i = 1; i <= n; i++) for (let j = 1; j <= n; j++) D[i][j] = Math.min(D[i][j], D[i][m] + D[m][j]);
  return D;
}
/** Cheapest simple path of at most h links from s to every router, by exhaustive search. */
function boundedPaths(n: number, links: Link[], s: number, h: number): number[] {
  const cost = new Map<string, number>();
  for (const [a, b, c] of links) {
    cost.set(`${a},${b}`, c);
    cost.set(`${b},${a}`, c);
  }
  const best = Array<number>(n + 1).fill(INF);
  const seen = new Set<number>([s]);
  const walk = (v: number, d: number, len: number) => {
    best[v] = Math.min(best[v], d);
    if (len === h) return;
    for (let w = 1; w <= n; w++) {
      const c = cost.get(`${v},${w}`);
      if (c === undefined || seen.has(w)) continue;
      seen.add(w);
      walk(w, d + c, len + 1);
      seen.delete(w);
    }
  };
  walk(s, 0, 0);
  return best;
}
const bits = (ip: string) =>
  ip
    .split('.')
    .map((o) => Number(o).toString(2).padStart(8, '0'))
    .join('');

// ---------------------------------------------------------------- levels
function lpm(rng: Rng): Draft | null {
  const first = rng.bool(0.5) ? rng.pick([10, 172, 192]) : rng.int(1, 223);
  const d = (first * 2 ** 24 + rng.int(0, 2 ** 24 - 1)) >>> 0;
  const pool = [8, 12, 14, 16, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28];
  const lens = rng
    .shuffle([...pool])
    .slice(0, rng.int(2, 3))
    .sort((a, b) => a - b);
  const Lm = lens[lens.length - 1];
  if (Lm < 20) return null;
  const entries: [number, number][] = lens.map((l) => [netOf(d, l), l]);
  const flip = (x: number, p: number) => (x ^ ((2 ** (31 - p)) | 0)) >>> 0;
  const Ld = rng.int(Lm + 1, Math.min(Lm + 4, 30));
  entries.push([flip(netOf(d, Ld), rng.int(Lm, Ld - 1)), Ld]);
  if (rng.bool(0.6)) entries.push([flip(netOf(d, Lm), rng.int(Lm - 4, Lm - 1)), Lm]);
  if (rng.bool(0.4)) {
    const l = rng.pick(pool.filter((x) => x < Lm));
    entries.push([flip(netOf(d, l), rng.int(Math.max(1, l - 6), l - 1)), l]);
  }
  if (rng.bool(0.5)) entries.push([0, 0]);
  if (entries.length < 4 || entries.length > 6) return null;
  if (new Set(entries.map(([x, l]) => `${x}/${l}`)).size !== entries.length) return null;
  rng.shuffle(entries);
  const table: [string, number, number][] = entries.map(([x, l]) => [ipStr(x), l, rng.int(1, 6)]);
  const dest = ipStr(d);
  const data: RouteData = { kind: 'lpm', dest, table };
  const options = table.map(lpmOption);
  const matches = entries.map(([x, l]) => netOf(d, l) === x);
  const k = entries.findIndex(([, l], i) => matches[i] && l === Lm);
  const steps: Step[] = table.map(([net, len], i) => ({
    k: matches[i] ? 'route.match' : 'route.noMatch',
    p: { len },
    tex: `\\mathtt{${dest}} \\mathbin{\\&} \\mathtt{${ipStr(maskOf(len))}} = \\mathtt{${ipStr(netOf(d, len))}} ${matches[i] ? '=' : '\\neq'} \\mathtt{${net}}`,
  }));
  const ml = entries.filter((_, i) => matches[i]).map(([, l]) => l);
  steps.push({ k: 'route.longest', p: { len: Lm }, tex: `\\max\\{${ml.join(', ')}\\} = ${Lm}` });
  steps.push({ k: 'result', tex: options[k].tex });
  return {
    subcategory: SUB.lpm,
    difficulty: 1,
    question: {
      latex: stack([`D = \\mathtt{${dest}}`, optionsTex(options)]),
      plainText: `D = ${dest}; ${options.map((o) => o.text).join(', ')}`,
      instructionKey: `q.route.${SUB.lpm}`,
    },
    data,
    answer: choice(options, k),
    solutionSteps: steps,
    canonical: `lpm|${dest}|${table
      .map((e) => e.join(':'))
      .sort()
      .join(',')}`,
    handwritingCells: steps.length * 6,
  };
}

function routingTable(rng: Rng): Draft | null {
  const n = rng.int(5, 6);
  const links = randomGraph(rng, n, n - 1 + rng.int(2, 3), 9);
  if (!links) return null;
  const src = rng.int(1, n);
  const { dist, settles } = dijkstra(n, links, src);
  if (settles.filter((s) => s.h !== s.v).length < 2) return null;
  const data: RouteData = { kind: 'table', n, links, src, diagram: diagramOf(n, links) };
  const dests = settles.map((s) => s.v).sort((a, b) => a - b);
  const by = new Map(settles.map((s) => [s.v, s]));
  const cells = dests.map((v) => [tokCell(rn(by.get(v)!.h)), numCell(dist[v])]);
  const text = dests.flatMap((v) => [rn(by.get(v)!.h), String(dist[v])]);
  const steps: Step[] = [{ k: 'route.source', p: { s: rn(src) }, tex: `d(${rt(src)}) = 0` }];
  for (const s of settles) {
    steps.push({
      k: 'route.settle',
      p: { r: rn(s.v), d: s.d, h: rn(s.h) },
      tex: `d(${rt(s.v)}) = d(${rt(s.u)}) + c(${rt(s.u)}, ${rt(s.v)}) = ${dist[s.u]} + ${s.d - dist[s.u]} = ${s.d},\\quad h(${rt(s.v)}) = ${rt(s.h)}`,
    });
    if (s.hs.length > 1)
      steps.push({
        k: 'route.tie',
        p: { r: rn(s.v) },
        tex: `h(${rt(s.v)}) \\in \\{${s.hs.map(rt).join(', ')}\\} \\Rightarrow ${rt(s.h)}`,
      });
  }
  steps.push({
    k: 'result',
    tex: dests.map((v) => `${rt(v)}{:}\\,(${rt(by.get(v)!.h)}, ${dist[v]})`).join(';\\; '),
  });
  return {
    subcategory: SUB.table,
    difficulty: 2,
    question: {
      latex: stack([vertsTex(n), linksTex(links), `s = ${rt(src)}`]),
      plainText: `${links.map(([a, b, c]) => `R${a}-R${b}: ${c}`).join(', ')}; s = R${src}`,
      instructionKey: `q.route.${SUB.table}`,
    },
    data,
    answer: tableAnswer(['h', 'd'], dests.map(rt), cells, text),
    solutionSteps: steps,
    canonical: `table|${n}|${links.map((l) => l.join(':')).join(',')}|${src}`,
    handwritingCells: steps.length * 8,
  };
}

function dvUpdate(rng: Rng): Draft | null {
  const n = rng.int(5, 7);
  const links = randomGraph(rng, n, n - 1 + rng.int(1, 3), 9);
  if (!links) return null;
  const x = rng.int(1, n);
  const k = rng.int(0, 2);
  const adj = adjOf(n, links);
  const nb = adj[x];
  if (nb.length < 2 || nb.length > 4) return null;
  const D = dvRounds(n, links, k + 1);
  const P = D[k];
  const after = D[k + 1][x];
  if (after.every((v, j) => v === D[0][x][j])) return null;
  const data: RouteData = { kind: 'dvUpdate', n, links, x, k };
  const dests = Array.from({ length: n }, (_, i) => i + 1).filter((y) => y !== x);
  const hopOf = (y: number) => (after[y] === INF ? '-' : rn(nb.find(([v, c]) => c + P[v][y] === after[y])![0]));
  const cells = [
    dests.map((y) => (after[y] === INF ? tokCell('∞') : numCell(after[y]))),
    dests.map((y) => tokCell(hopOf(y))),
  ];
  const text = [...dests.map((y) => infText(after[y])), ...dests.map(hopOf)];
  const steps: Step[] = dests.map((y) => ({
    k: 'route.dvMin',
    p: { y: rn(y), d: infText(after[y]), h: hopOf(y) },
    tex: `D_{${rt(x)}}(${rt(y)}) = \\min\\{${nb.map(([v, c]) => `${c} + ${inf(P[v][y])}`).join(',\\; ')}\\} = ${inf(after[y])}`,
  }));
  steps.push({ k: 'result', tex: `D_{${rt(x)}} = (${after.slice(1).map(inf).join(', ')})` });
  const own = nb.map(([v, c]) => `c(${rt(x)}, ${rt(v)}) = ${c}`).join(',\\; ');
  const vecs = nb.map(([v]) => v);
  return {
    subcategory: SUB.dvUpdate,
    difficulty: 3,
    question: {
      latex: stack([own, dvTable(n, vecs, P)]),
      plainText: `${nb.map(([v, c]) => `c(R${x},R${v}) = ${c}`).join(', ')}; ${vecs
        .map((v) => `D_R${v} = (${P[v].slice(1).map(infText).join(', ')})`)
        .join('; ')}`,
      instructionKey: `q.route.${SUB.dvUpdate}`,
    },
    data,
    answer: tableAnswer(dests.map(rt), [`D_{${rt(x)}}`, 'h'], cells, text),
    solutionSteps: steps,
    canonical: `dvu|${x}|${nb.map(([v, c]) => `${v}:${c}`).join(',')}|${vecs.map((v) => P[v].slice(1).map(infText).join(':')).join(',')}`,
    handwritingCells: steps.length * 8,
  };
}

function dvRoundsLevel(rng: Rng): Draft | null {
  const n = rng.int(4, 5);
  const links = randomGraph(rng, n, n - 1 + rng.int(0, 2), 9);
  if (!links) return null;
  const D = dvRounds(n, links, 3);
  const changes = (r: number) => {
    const out: string[] = [];
    for (let i = 1; i <= n; i++)
      for (let j = 1; j <= n; j++)
        if (D[r][i][j] !== D[r - 1][i][j])
          out.push(`D_{${rt(i)}}(${rt(j)}){:}\\ ${inf(D[r - 1][i][j])} \\to ${D[r][i][j]}`);
    return out;
  };
  // k: a round (1–3) that still changes some vector
  const live = [1, 2, 3].filter((r) => changes(r).length);
  if (!live.length) return null;
  const k = rng.bool(0.5) ? live[live.length - 1] : rng.pick(live);
  const data: RouteData = { kind: 'dvRounds', n, links, k, diagram: diagramOf(n, links) };
  const R = Array.from({ length: n }, (_, i) => i + 1);
  const F = D[k];
  const cells = R.map((i) => R.map((j) => (i === j ? { g: '0' } : F[i][j] === INF ? tokCell('∞') : numCell(F[i][j]))));
  const text = R.flatMap((i) => R.filter((j) => j !== i).map((j) => infText(F[i][j])));
  const steps: Step[] = [{ k: 'route.dvStart', tex: dvTable(n, R, D[0]) }];
  for (let r = 1; r <= k; r++) steps.push({ k: 'route.dvRound', p: { k: r }, tex: rows4(changes(r)) });
  steps.push({ k: 'result', tex: dvTable(n, R, F) });
  return {
    subcategory: SUB.dvRounds,
    difficulty: 4,
    question: {
      latex: stack([vertsTex(n), linksTex(links), `k = ${k}`]),
      plainText: `${links.map(([a, b, c]) => `R${a}-R${b}: ${c}`).join(', ')}; k = ${k}`,
      instructionKey: `q.route.${SUB.dvRounds}`,
    },
    data,
    answer: tableAnswer(
      R.map(rt),
      R.map((i) => `D_{${rt(i)}}`),
      cells,
      text,
    ),
    solutionSteps: steps,
    canonical: `dvr|${n}|${links.map((l) => l.join(':')).join(',')}|${k}`,
    handwritingCells: steps.length * 12,
  };
}

function linkState(rng: Rng, spt: boolean): Draft | null {
  const n = spt ? rng.int(5, 6) : rng.int(6, 7);
  const m = spt ? (n === 5 ? rng.int(7, 8) : 8) : n - 1 + rng.int(2, 4);
  const links = randomGraph(rng, n, m, 9);
  if (!links) return null;
  const src = rng.int(1, n);
  const { dist, settles } = dijkstra(n, links, src);
  const kind = spt ? 'spt' : 'order';
  const data: RouteData = { kind, n, links, src, diagram: diagramOf(n, links) };
  const head = [vertsTex(n)];
  const steps: Step[] = [{ k: 'route.lsInit', p: { s: rn(src) }, tex: `d(${rt(src)}) = 0` }];
  let answer;
  let plain: string;
  if (!spt) {
    const ds = settles.map((s) => s.d);
    if (new Set(ds).size !== ds.length) return null;
    const items: ChoiceOption[] = Array.from({ length: n }, (_, i) => i + 1)
      .filter((v) => v !== src)
      .map((v) => ({ tex: rt(v), text: rn(v) }));
    const order = settles.map((s) => items.findIndex((it) => it.text === rn(s.v)));
    if (order.every((o, i) => o === i)) return null;
    for (const s of settles)
      steps.push({
        k: 'route.lsSettle',
        p: { r: rn(s.v), d: s.d },
        tex: `${s.cand.map(([v, d]) => `${rt(v)}{:}\\,${d}`).join(',\\; ')} \\;\\Rightarrow\\; ${rt(s.v)}`,
      });
    answer = orderAnswer(items, order);
    steps.push({ k: 'result', tex: answer.latex });
    head.push(linksTex(links), `s = ${rt(src)}`, listTex(items));
    plain = `${links.map(([a, b, c]) => `R${a}-R${b}: ${c}`).join(', ')}; s = R${src}`;
  } else {
    // unique shortest paths: every router has exactly one tight link towards the source
    const adj = adjOf(n, links);
    for (let v = 1; v <= n; v++)
      if (v !== src && adj[v].filter(([u, c]) => dist[u] + c === dist[v]).length !== 1) return null;
    const options: ChoiceOption[] = links.map(([a, b, c]) => ({
      tex: `${rt(a)}\\!-\\!${rt(b)}{:}\\ ${c}`,
      text: `R${a}-R${b}: ${c}`,
    }));
    const ks = settles
      .map((s) => links.findIndex(([a, b]) => (a === s.u && b === s.v) || (a === s.v && b === s.u)))
      .sort((a, b) => a - b);
    for (const s of settles)
      steps.push({
        k: 'route.lsTree',
        p: { r: rn(s.v), u: rn(s.u) },
        tex: `d(${rt(s.v)}) = d(${rt(s.u)}) + c(${rt(s.u)}, ${rt(s.v)}) = ${dist[s.u]} + ${s.d - dist[s.u]} = ${s.d}`,
      });
    answer = multiAnswer(options, ks);
    steps.push({ k: 'result', tex: answer.latex });
    head.push(`s = ${rt(src)}`, listTex(options));
    plain = `s = R${src}; ${options.map((o) => o.text).join(', ')}`;
  }
  return {
    subcategory: SUB[kind],
    difficulty: 5,
    question: { latex: stack(head), plainText: plain, instructionKey: `q.route.${SUB[kind]}` },
    data,
    answer,
    solutionSteps: steps,
    canonical: `${kind}|${n}|${links.map((l) => l.join(':')).join(',')}|${src}`,
    handwritingCells: steps.length * 6,
  };
}

const LEVELS: Record<Difficulty, (rng: Rng) => Draft | null> = {
  1: lpm,
  2: routingTable,
  3: dvUpdate,
  4: dvRoundsLevel,
  5: (rng) => {
    const spt = rng.bool(0.5);
    for (let i = 0; i < 6; i++) {
      const d = linkState(rng, spt);
      if (d) return d;
    }
    return null;
  },
};

// ---------------------------------------------------------------- verify
type TableForm = { cells: TableCell[][] };
const askedOf = (ex: Exercise) =>
  (ex.answer.value as { form: TableForm }).form.cells.flatMap((row) =>
    row.flatMap((c) => ('a' in c ? [c.a.t === 'num' ? c.a.c[0] : c.a.v] : [])),
  );
const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
const tokOf = (v: number) => (v === INF ? '∞' : String(v));
const linkKey = (links: Link[]) => links.every(([a, b, c]) => a < b && c >= 1);
const diagramOk = (d: { n: number; links: Link[]; diagram: GraphDiagram }) =>
  JSON.stringify(d.diagram) === JSON.stringify(diagramOf(d.n, d.links));

function recheck(ex: Exercise): boolean {
  const d = ex.data as RouteData;
  if (d.kind === 'lpm') {
    const b = bits(d.dest);
    const hits = d.table.map(
      ([net, len]) => b.slice(0, len) === bits(net).slice(0, len) && /^0*$/.test(bits(net).slice(len)),
    );
    const best = Math.max(...d.table.map(([, len], i) => (hits[i] ? len : -1)));
    const k = choiceOf(ex);
    const opts = (ex.answer.value as { form: { options: ChoiceOption[] } }).form.options;
    return (
      hits[k] &&
      d.table[k][1] === best &&
      hits.filter((h, i) => h && d.table[i][1] === best).length === 1 &&
      opts[k].text === `${d.table[k][0]}/${d.table[k][1]} → R${d.table[k][2]}`
    );
  }
  if (!linkKey(d.links)) return false;
  const adj = adjOf(d.n, d.links);
  if (d.kind === 'table') {
    if (!diagramOk(d)) return false;
    const F = floyd(d.n, d.links);
    const want: string[] = [];
    for (let v = 1; v <= d.n; v++) {
      if (v === d.src) continue;
      const h = adj[d.src].filter(([w, c]) => c + F[w][v] === F[d.src][v]).map(([w]) => w);
      want.push(`R${Math.min(...h)}`, String(F[d.src][v]));
    }
    return sameList(askedOf(ex), want);
  }
  if (d.kind === 'dvUpdate') {
    const near = adj[d.x].map(([v, c]) => [v, c, boundedPaths(d.n, d.links, v, d.k + 1)] as const);
    const best = boundedPaths(d.n, d.links, d.x, d.k + 2);
    const ys = Array.from({ length: d.n }, (_, i) => i + 1).filter((y) => y !== d.x);
    const hop = (y: number) => {
      if (best[y] === INF) return '-';
      return `R${near.filter(([, c, B]) => c + B[y] === best[y])[0][0]}`;
    };
    return sameList(askedOf(ex), [...ys.map((y) => tokOf(best[y])), ...ys.map(hop)]);
  }
  if (d.kind === 'dvRounds') {
    if (!diagramOk(d)) return false;
    const want: string[] = [];
    for (let i = 1; i <= d.n; i++) {
      const B = boundedPaths(d.n, d.links, i, d.k + 1);
      for (let j = 1; j <= d.n; j++) if (j !== i) want.push(tokOf(B[j]));
    }
    return sameList(askedOf(ex), want);
  }
  if (!diagramOk(d)) return false;
  const F = floyd(d.n, d.links)[d.src];
  if (d.kind === 'order') {
    const f = (ex.answer.value as { form: { items: ChoiceOption[]; order: number[] } }).form;
    const got = f.order.map((i) => f.items[i].text);
    const want = Array.from({ length: d.n }, (_, i) => i + 1)
      .filter((v) => v !== d.src)
      .sort((a, b) => F[a] - F[b]);
    return new Set(want.map((v) => F[v])).size === want.length && sameList(got, want.map(rn));
  }
  const f = (ex.answer.value as { form: { options: ChoiceOption[]; ks: number[] } }).form;
  const tight = d.links.flatMap(([a, b, c], i) => (F[a] + c === F[b] || F[b] + c === F[a] ? [i] : []));
  return (
    tight.length === d.n - 1 && sameList(f.ks.map(String), tight.map(String)) && f.options.length === d.links.length
  );
}

export const routingEngine: CategoryEngine = {
  id: 'CS23',
  version: '1.0.0',
  subcategories: Object.values(SUB),
  generate(rng: Rng, opts: GenOptions) {
    return LEVELS[opts.difficulty](rng);
  },
  verify(ex: Exercise) {
    return runChecks('routing-independent@1', [['recomputed', () => recheck(ex)]]);
  },
};
