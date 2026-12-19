// Algevia 3.5 Release Q: a logic circuit for a Boolean expression (BExpr from models.ts). The expression tree becomes a
// gate netlist: each input variable and each constant is ONE source drawn once (its wire branches to every gate that
// reads it); NOT is a one-input gate; a chain of the same associative operator (A·B·C, A+B+C, A⊕B⊕C) becomes ONE gate
// with several inputs. A several-input XOR is the parity of its inputs (1 when an odd number of inputs are 1), which is
// exactly a chain of two-input XORs because XOR is associative and commutative. The layout puts the sources in column 0
// and every gate one column to the right of its deepest input; inside a column gates follow the mean height of their
// inputs and are pushed apart so they never overlap. Pure module: no DOM, deterministic, integers 0/1 only.
import type { BExpr } from './models.ts';

export type GateKind = 'not' | 'and' | 'or' | 'xor';
export type NodeKind = 'input' | 'const' | GateKind;
export interface CircuitNode {
  id: number;
  kind: NodeKind;
  /** the variable of an input source */
  name?: string;
  /** the fixed value of a constant source */
  value?: 0 | 1;
  /** ids of the nodes that drive this gate's inputs (empty for sources) */
  inputs: number[];
}
export interface Netlist {
  /** sources first (variables in alphabetical order, then constants 0, 1), then gates; every gate after its inputs */
  nodes: CircuitNode[];
  /** the node whose output is F */
  out: number;
  /** number of gates (sources not counted) */
  gates: number;
}
/** Above this many gates the diagram is not drawn (the count is still reported). */
export const MAX_GATES = 15;

const isGate = (k: NodeKind): k is GateKind => k !== 'input' && k !== 'const';

/** Operands of a maximal chain of the same binary operator, left to right. */
function chain(e: BExpr, op: 'and' | 'or' | 'xor', acc: BExpr[] = []): BExpr[] {
  if (e.t === op) {
    chain(e.a, op, acc);
    chain(e.b, op, acc);
  } else acc.push(e);
  return acc;
}
function sources(e: BExpr, vars: Set<string>, consts: Set<0 | 1>) {
  if (e.t === 'var') vars.add(e.v);
  else if (e.t === 'const') consts.add(e.v);
  else if (e.t === 'not') sources(e.a, vars, consts);
  else {
    sources(e.a, vars, consts);
    sources(e.b, vars, consts);
  }
}

export function toNetlist(e: BExpr): Netlist {
  const vars = new Set<string>();
  const consts = new Set<0 | 1>();
  sources(e, vars, consts);
  const nodes: CircuitNode[] = [];
  const src = new Map<string, number>();
  for (const v of [...vars].sort()) {
    src.set(v, nodes.length);
    nodes.push({ id: nodes.length, kind: 'input', name: v, inputs: [] });
  }
  for (const c of [0, 1] as const)
    if (consts.has(c)) {
      src.set(String(c), nodes.length);
      nodes.push({ id: nodes.length, kind: 'const', value: c, inputs: [] });
    }
  const build = (x: BExpr): number => {
    if (x.t === 'var') return src.get(x.v)!;
    if (x.t === 'const') return src.get(String(x.v))!;
    const inputs = x.t === 'not' ? [build(x.a)] : chain(x, x.t).map(build);
    nodes.push({ id: nodes.length, kind: x.t, inputs });
    return nodes.length - 1;
  };
  const out = build(e);
  return { nodes, out, gates: nodes.filter((n) => isGate(n.kind)).length };
}

/** The value (0 or 1) on the output wire of every node, indexed by node id; F = values[net.out]. */
export function evalNetlist(net: Netlist, env: Record<string, number>): number[] {
  const val: number[] = [];
  for (const n of net.nodes) {
    const ins = n.inputs.map((i) => val[i]);
    switch (n.kind) {
      case 'input':
        val.push(env[n.name!] ? 1 : 0);
        break;
      case 'const':
        val.push(n.value!);
        break;
      case 'not':
        val.push(1 - ins[0]);
        break;
      case 'and':
        val.push(ins.every((v) => v === 1) ? 1 : 0);
        break;
      case 'or':
        val.push(ins.some((v) => v === 1) ? 1 : 0);
        break;
      case 'xor':
        val.push(ins.filter((v) => v === 1).length % 2); // parity
        break;
    }
  }
  return val;
}

export function gateCounts(net: Netlist): Record<GateKind, number> {
  const c: Record<GateKind, number> = { not: 0, and: 0, or: 0, xor: 0 };
  for (const n of net.nodes) if (isGate(n.kind)) c[n.kind as GateKind]++;
  return c;
}

// ------------------------------------------------------------------ layout (SVG user units, left to right)
export const GATE_W = 44;
/** XOR: the OR body starts this far right of the extra back curve */
export const XOR_SHIFT = 7;
const PIN_GAP = 16;
const GAP = 60; // horizontal room for wires between columns
const COL_W = GATE_W + GAP;
const MARGIN = 18;
const X_IN = 40; // where the source wires start
const X1 = X_IN + GAP + 20; // left edge of the gates in column 1 (a little more room for the input branches)
const ROW_GAP = 14; // least vertical space between two gates of a column
const SRC_GAP = 40;
/** Height of a gate with n inputs. */
export const gateHeight = (kind: NodeKind, n: number) => (kind === 'not' ? 26 : Math.max(36, PIN_GAP * n + 4));

export interface Placed {
  id: number;
  kind: NodeKind;
  /** 0 for sources, otherwise 1 + the largest column of the gate's inputs */
  col: number;
  /** position inside the column, top to bottom */
  row: number;
  /** left edge (gates) or wire start (sources) */
  x: number;
  /** vertical centre */
  y: number;
  /** drawn height (0 for sources) */
  h: number;
}
/**
 * A wire from a source to one input pin. It crosses every column between them through a pass-through slot (shared by
 * all wires of the same source), so it never runs through a gate; it changes height only in the gaps between columns.
 */
export interface PlacedWire {
  from: number;
  to: number;
  /** input pin of the target gate, top to bottom */
  pin: number;
  /** column of the source and of the target gate */
  c0: number;
  c1: number;
  sx: number;
  px: number;
  /** the wire's height at column c0 (= the source), c0 + 1, …, c1 - 1 (pass-through slots), and at the pin */
  ys: number[];
}
export interface Pass {
  from: number;
  col: number;
  row: number;
  y: number;
}
export interface CircuitLayout {
  net: Netlist;
  /** indexed by node id */
  place: Placed[];
  /** pass-through slots of wires that skip columns */
  passes: Pass[];
  wires: PlacedWire[];
  /** branch points of wires that fan out from one source */
  junctions: { x: number; y: number; from: number }[];
  /** the output wire runs from (sx, y) to the F label at x */
  out: { sx: number; x: number; y: number };
  cols: number;
  width: number;
  height: number;
}

/** x of the input pin at relative height s ∈ (0, 1) on the back of a gate whose left edge is x0. */
export function pinX(kind: NodeKind, x0: number, s: number): number {
  // OR and XOR have a curved back: a quadratic Bézier from top to bottom through control (x0 + 0.3·W, centre)
  // (the extra curve of XOR has the same shape at x0; its body starts XOR_SHIFT further right)
  return kind === 'or' || kind === 'xor' ? x0 + 0.6 * GATE_W * s * (1 - s) : x0;
}
/** x of the output point of a node. */
export const outX = (p: Placed) => (p.kind === 'input' || p.kind === 'const' ? p.x : p.x + GATE_W);
/** Left edge of the gates of column c ≥ 1. */
export const colLeft = (c: number) => X1 + (c - 1) * COL_W;
const BEND = 50; // a wire starts to change height this far before the next column

/** SVG path of a wire: horizontal inside columns, a smooth S-bend in the gap before each column. */
export function wirePath(w: PlacedWire): string {
  let d = `M${w.sx} ${w.ys[0]}`;
  for (let j = 1; j < w.ys.length; j++) {
    const L = colLeft(w.c0 + j);
    const [a, b] = [w.ys[j - 1], w.ys[j]];
    d += `H${L - BEND}C${L - 32} ${a} ${L - 32} ${b} ${L - 14} ${b}H${j === w.ys.length - 1 ? w.px : L + GATE_W}`;
  }
  return d;
}

const PASS_H = 4;
export function layoutCircuit(net: Netlist): CircuitLayout {
  const place: Placed[] = [];
  let srcRow = 0;
  for (const n of net.nodes) {
    if (isGate(n.kind)) {
      const col = 1 + Math.max(...n.inputs.map((i) => place[i].col));
      place.push({ id: n.id, kind: n.kind, col, row: 0, x: colLeft(col), y: 0, h: 0 });
    } else {
      place.push({ id: n.id, kind: n.kind, col: 0, row: srcRow, x: X_IN, y: MARGIN + 10 + srcRow * SRC_GAP, h: 0 });
      srcRow++;
    }
  }
  const cols = Math.max(0, ...place.map((p) => p.col));
  // reach[s] = the last column that reads node s
  const reach = net.nodes.map(() => 0);
  for (const n of net.nodes) for (const i of n.inputs) reach[i] = Math.max(reach[i], place[n.id].col);
  // at[c].get(s) = the height of node s's signal inside column c (its own position, or its pass-through slot)
  const at: Map<number, number>[] = [new Map(place.filter((p) => p.col === 0).map((p) => [p.id, p.y]))];
  const passes: Pass[] = [];
  for (let c = 1; c <= cols; c++) {
    const prev = at[c - 1];
    type Item = { gate: Placed | null; from: number; want: number; h: number; y: number };
    const items: Item[] = [];
    for (const p of place)
      if (p.col === c) {
        const ys = net.nodes[p.id].inputs.map((i) => prev.get(i)!);
        p.h = gateHeight(p.kind, ys.length);
        items.push({ gate: p, from: p.id, want: ys.reduce((a, b) => a + b, 0) / ys.length, h: p.h, y: 0 });
      } else if (p.col < c && reach[p.id] > c)
        items.push({ gate: null, from: p.id, want: prev.get(p.id)!, h: PASS_H, y: 0 });
    // by wished height; ties: gates first, then by node id (deterministic)
    items.sort((a, b) => a.want - b.want || Number(!a.gate) - Number(!b.gate) || a.from - b.from);
    const here = new Map<number, number>();
    let prevBottom = -Infinity;
    let prevGate = true;
    let row = 0;
    let passRow = 0;
    for (const it of items) {
      const gap = it.gate || prevGate ? ROW_GAP : 6;
      it.y = Math.max(it.want, MARGIN + it.h / 2, prevBottom + gap + it.h / 2);
      prevBottom = it.y + it.h / 2;
      prevGate = !!it.gate;
      here.set(it.from, it.y);
      if (it.gate) {
        it.gate.y = it.y;
        it.gate.row = row++;
      } else passes.push({ from: it.from, col: c, row: passRow++, y: it.y });
    }
    at.push(here);
  }
  const wires: PlacedWire[] = [];
  for (const n of net.nodes) {
    if (!isGate(n.kind)) continue;
    const g = place[n.id];
    const prev = at[g.col - 1];
    // pins top to bottom in the order of their arriving wires (all gates are commutative), so wires cross less
    const ins = [...n.inputs].sort((a, b) => prev.get(a)! - prev.get(b)! || a - b);
    ins.forEach((from, pin) => {
      const s = place[from];
      const py = n.kind === 'not' ? g.y : g.y + (pin - (ins.length - 1) / 2) * PIN_GAP;
      const px = pinX(n.kind, g.x, (py - (g.y - g.h / 2)) / g.h);
      const ys = [];
      for (let c = s.col; c < g.col; c++) ys.push(at[c].get(from)!);
      ys.push(py);
      wires.push({ from, to: n.id, pin, c0: s.col, c1: g.col, sx: outX(s), px, ys });
    });
  }
  // a source's wires share their path up to a column; where some end there and others go on, they branch
  const junctions: CircuitLayout['junctions'] = [];
  for (const n of net.nodes) {
    const ws = wires.filter((w) => w.from === n.id);
    for (let c = place[n.id].col + 1; c <= reach[n.id]; c++) {
      const ending = ws.filter((w) => w.c1 === c).length;
      const going = ws.some((w) => w.c1 > c) ? 1 : 0;
      if (ending + going > 1) junctions.push({ x: colLeft(c) - BEND, y: at[c - 1].get(n.id)!, from: n.id });
    }
  }
  const o = place[net.out];
  const fx = colLeft(cols + 1) - GAP + 36;
  const bottom = Math.max(...place.map((p) => p.y + p.h / 2 + 10), ...passes.map((p) => p.y + 10));
  return {
    net,
    place,
    passes,
    wires,
    junctions,
    out: { sx: outX(o), x: fx, y: o.y },
    cols,
    width: fx + 30,
    height: bottom + MARGIN,
  };
}
