// Algevia 3.5 Release Q: the logic circuit model (src/viz/circuit.ts) against the expression evaluator evalBool for
// every input assignment, hand-made gate counts after merging chains, and the layout's column and overlap rules.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { evalBool, parseBool, type BExpr } from '../../src/viz/models.ts';
import { MAX_GATES, colLeft, evalNetlist, gateCounts, layoutCircuit, toNetlist } from '../../src/viz/circuit.ts';

const VARS = ['A', 'B', 'C', 'D'];
const envs = VARS.reduce<Record<string, number>[]>(
  (acc, v) =>
    acc.flatMap((e) => [
      { ...e, [v]: 0 },
      { ...e, [v]: 1 },
    ]),
  [{}],
);

// BExpr of depth ≤ 4 over A–D and the constants
const { expr } = fc.letrec<{ expr: BExpr; leaf: BExpr }>((tie) => ({
  leaf: fc.oneof(
    fc.constantFrom(...VARS).map((v): BExpr => ({ t: 'var', v })),
    fc.constantFrom(0 as const, 1 as const).map((v): BExpr => ({ t: 'const', v })),
  ),
  expr: fc.oneof(
    { depthSize: 'small', maxDepth: 4 },
    tie('leaf'),
    tie('expr').map((a): BExpr => ({ t: 'not', a })),
    fc
      .tuple(fc.constantFrom('and' as const, 'or' as const, 'xor' as const), tie('expr'), tie('expr'))
      .map(([t, a, b]): BExpr => ({ t, a, b })),
  ),
}));
const depth = (e: BExpr): number =>
  e.t === 'var' || e.t === 'const' ? 0 : e.t === 'not' ? 1 + depth(e.a) : 1 + Math.max(depth(e.a), depth(e.b));

describe('logic circuit netlist', () => {
  it('evaluates like evalBool for every assignment (random expressions, depth ≤ 4)', () => {
    fc.assert(
      fc.property(expr, (e) => {
        expect(depth(e)).toBeLessThanOrEqual(4);
        const net = toNetlist(e);
        for (const env of envs) expect(evalNetlist(net, env)[net.out]).toBe(evalBool(e, env));
      }),
      { numRuns: 600 },
    );
  });

  it('each source is drawn once and every gate comes after its inputs', () => {
    fc.assert(
      fc.property(expr, (e) => {
        const net = toNetlist(e);
        const names = net.nodes.filter((n) => n.kind === 'input').map((n) => n.name);
        expect(new Set(names).size).toBe(names.length);
        const consts = net.nodes.filter((n) => n.kind === 'const').map((n) => n.value);
        expect(new Set(consts).size).toBe(consts.length);
        net.nodes.forEach((n, i) => {
          expect(n.id).toBe(i);
          for (const j of n.inputs) expect(j).toBeLessThan(i);
        });
        // no gate feeds a gate of the same associative kind (chains are merged)
        for (const n of net.nodes)
          if (n.kind === 'and' || n.kind === 'or' || n.kind === 'xor')
            for (const j of n.inputs) expect(net.nodes[j].kind).not.toBe(n.kind);
      }),
      { numRuns: 300 },
    );
  });

  it('gate counts after merging chains', () => {
    const count = (s: string) => {
      const net = toNetlist(parseBool(s));
      return { gates: net.gates, ...gateCounts(net), ins: net.nodes[net.out].inputs.length };
    };
    expect(count('A·B·C')).toEqual({ gates: 1, and: 1, or: 0, xor: 0, not: 0, ins: 3 });
    expect(count('A(BC)')).toEqual({ gates: 1, and: 1, or: 0, xor: 0, not: 0, ins: 3 });
    expect(count("(A+B)'")).toEqual({ gates: 2, and: 0, or: 1, xor: 0, not: 1, ins: 1 });
    // chosen: A⊕B⊕C is ONE XOR gate with three inputs (parity)
    expect(count('A⊕B⊕C')).toEqual({ gates: 1, and: 0, or: 0, xor: 1, not: 0, ins: 3 });
    expect(count('A⊕B⊕C⊕D')).toEqual({ gates: 1, and: 0, or: 0, xor: 1, not: 0, ins: 4 });
    expect(count("A'B + AB'")).toEqual({ gates: 5, and: 2, or: 1, xor: 0, not: 2, ins: 2 });
    expect(count("A''")).toEqual({ gates: 2, and: 0, or: 0, xor: 0, not: 2, ins: 1 });
    expect(count('A + B·C + D')).toEqual({ gates: 2, and: 1, or: 1, xor: 0, not: 0, ins: 3 });
    expect(count('A')).toEqual({ gates: 0, and: 0, or: 0, xor: 0, not: 0, ins: 0 });
    expect(count('1')).toEqual({ gates: 0, and: 0, or: 0, xor: 0, not: 0, ins: 0 });
    // shared input: A·B + A·C has ONE source A feeding two AND gates
    const net = toNetlist(parseBool('AB + AC'));
    expect(net.nodes.filter((n) => n.kind === 'input').map((n) => n.name)).toEqual(['A', 'B', 'C']);
    expect(net.nodes.filter((n) => n.inputs.includes(0))).toHaveLength(2);
    expect(layoutCircuit(net).junctions.filter((j) => j.from === 0)).toHaveLength(1);
    // A'B + AB': A and B also feed column 2, so each crosses column 1 through a pass-through slot beside the NOTs
    const xorLike = layoutCircuit(toNetlist(parseBool("A'B + AB'")));
    expect(xorLike.passes.map((p) => [p.from, p.col])).toEqual([
      [0, 1],
      [1, 1],
    ]);
    expect(xorLike.junctions).toHaveLength(2);
  });

  it('a several-input XOR is the parity of its inputs', () => {
    const net = toNetlist(parseBool('A⊕B⊕C⊕D'));
    for (const env of envs) expect(evalNetlist(net, env)[net.out]).toBe((env.A + env.B + env.C + env.D) % 2);
  });

  it('counts gates beyond the drawing cap', () => {
    const e = parseBool("(A'B ⊕ C)' + (B'C ⊕ D)' + (C'D ⊕ A)' + (D'A ⊕ B)' + A'''''");
    const net = toNetlist(e);
    expect(net.gates).toBeGreaterThan(MAX_GATES);
    for (const env of envs) expect(evalNetlist(net, env)[net.out]).toBe(evalBool(e, env));
  });
});

describe('logic circuit layout', () => {
  it('columns grow left to right, gates never share a position or overlap', () => {
    fc.assert(
      fc.property(expr, (e) => {
        const lay = layoutCircuit(toNetlist(e));
        const gates = lay.place.filter((p) => p.kind !== 'input' && p.kind !== 'const');
        for (const g of gates)
          for (const i of lay.net.nodes[g.id].inputs) expect(g.col).toBeGreaterThan(lay.place[i].col);
        for (const p of lay.place.filter((q) => q.col === 0))
          expect(p.kind === 'input' || p.kind === 'const').toBe(true);
        const keys = lay.place.map((p) => `${p.col}:${p.row}`);
        expect(new Set(keys).size).toBe(keys.length);
        for (const a of gates)
          for (const b of gates)
            if (a.id < b.id && a.col === b.col) {
              expect(a.x).toBe(b.x);
              expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual((a.h + b.h) / 2);
            } else if (a.col !== b.col) expect(a.x).not.toBe(b.x);
        // everything inside the drawing; F to the right of every gate; wires run left to right
        for (const p of lay.place) {
          expect(p.y - p.h / 2).toBeGreaterThanOrEqual(0);
          expect(p.y + p.h / 2).toBeLessThanOrEqual(lay.height);
          expect(p.x).toBeLessThan(lay.out.x);
        }
        expect(lay.out.x).toBeLessThan(lay.width);
        expect(lay.wires.length).toBe(gates.reduce((s, g) => s + lay.net.nodes[g.id].inputs.length, 0));
        for (const w of lay.wires) {
          // one height per column crossed, ending at a pin inside the target gate
          const g = lay.place[w.to];
          expect(w.c0).toBe(lay.place[w.from].col);
          expect(w.c1).toBe(g.col);
          expect(w.ys).toHaveLength(w.c1 - w.c0 + 1);
          expect(Math.abs(w.ys[w.ys.length - 1] - g.y)).toBeLessThan(g.h / 2);
          expect(w.sx).toBeLessThan(colLeft(w.c0 + 1) - 50);
          expect(w.px).toBeGreaterThanOrEqual(g.x);
          // no wire runs through a gate: inside every column it crosses it keeps clear of that column's gates
          for (let j = 1; j < w.ys.length - 1; j++)
            for (const o of gates.filter((q) => q.col === w.c0 + j))
              expect(Math.abs(w.ys[j] - o.y)).toBeGreaterThanOrEqual(o.h / 2 + 2);
        }
        // pass-through slots of different sources never coincide
        const slots = lay.passes.map((p) => `${p.col}:${p.y}`);
        expect(new Set(slots).size).toBe(slots.length);
        for (const p of lay.passes) expect(p.y).toBeLessThanOrEqual(lay.height);
      }),
      { numRuns: 300 },
    );
  });

  it('is deterministic', () => {
    const s = "(A+B)'·C ⊕ AB + D'";
    expect(layoutCircuit(toNetlist(parseBool(s)))).toEqual(layoutCircuit(toNetlist(parseBool(s))));
  });
});
