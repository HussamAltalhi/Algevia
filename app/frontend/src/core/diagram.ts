// Algevia 3.5 Release P (D-78): diagrams carried by an exercise's data (data.diagram): a graph, or a finite state
// machine. The question text still states every vertex, edge and transition (for copying, printing and screen
// readers); the diagram is drawn beside it. Read strictly: anything unexpected means "no diagram".

export interface GraphDiagram {
  kind: 'graph';
  directed: boolean;
  /** vertex labels; an edge refers to a vertex by its index */
  nodes: string[];
  /** [from, to] or [from, to, label] */
  edges: [number, number, string?][];
}
export interface FsmDiagram {
  kind: 'fsm';
  states: string[];
  start: number;
  accept: number[];
  /** [from, to, label]: one arrow per pair, its label lists the symbols */
  edges: [number, number, string][];
}
export type Diagram = GraphDiagram | FsmDiagram;

const LABEL = (s: unknown, max: number): s is string => typeof s === 'string' && s.length >= 1 && s.length <= max;
const idx = (x: unknown, n: number): x is number => Number.isSafeInteger(x) && (x as number) >= 0 && (x as number) < n;

export function readDiagram(data: unknown): Diagram | null {
  const d = (data as { diagram?: unknown } | null)?.diagram;
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  const o = d as Record<string, unknown>;
  const names = o.kind === 'graph' ? o.nodes : o.states;
  if (!Array.isArray(names) || names.length < 1 || names.length > 12 || !names.every((x) => LABEL(x, 8))) return null;
  const n = names.length;
  if (!Array.isArray(o.edges) || o.edges.length > 40) return null;
  if (o.kind === 'graph') {
    if (typeof o.directed !== 'boolean') return null;
    const edges: [number, number, string?][] = [];
    for (const e of o.edges) {
      if (!Array.isArray(e) || e.length < 2 || e.length > 3 || !idx(e[0], n) || !idx(e[1], n)) return null;
      if (e.length === 3 && !LABEL(e[2], 12)) return null;
      edges.push(e.length === 3 ? [e[0], e[1], e[2] as string] : [e[0], e[1]]);
    }
    return { kind: 'graph', directed: o.directed, nodes: [...(names as string[])], edges };
  }
  if (o.kind === 'fsm') {
    if (!idx(o.start, n) || !Array.isArray(o.accept) || !o.accept.every((a) => idx(a, n))) return null;
    const edges: [number, number, string][] = [];
    for (const e of o.edges) {
      if (!Array.isArray(e) || e.length !== 3 || !idx(e[0], n) || !idx(e[1], n) || !LABEL(e[2], 20)) return null;
      edges.push([e[0], e[1], e[2]]);
    }
    return {
      kind: 'fsm',
      states: [...(names as string[])],
      start: o.start,
      accept: [...(o.accept as number[])],
      edges,
    };
  }
  return null;
}

/** Vertex positions on a circle (first vertex at the top, clockwise), in a size × size box. */
export function circleLayout(n: number, size = 300, margin = 40): [number, number][] {
  const c = size / 2;
  const r = n === 1 ? 0 : c - margin;
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return [Math.round((c + r * Math.cos(a)) * 10) / 10, Math.round((c + r * Math.sin(a)) * 10) / 10];
  });
}
