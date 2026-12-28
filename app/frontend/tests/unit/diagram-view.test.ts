// The drawing of graphs and state machines: labels stay clear of their own arrow, loops stand on a free side.
import { describe, expect, it } from 'vitest';
import { circleLayout } from '../../src/core/diagram.ts';
import { drawnEdges, textWidth } from '../../src/ui/Diagram.tsx';

const numbers = (path: string) => [...path.matchAll(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g)].map((m) => Number(m[0]));

describe('diagram drawing', () => {
  it('no label touches its own arrow, however long it is and wherever the arrow points', () => {
    for (const n of [2, 3, 5, 8])
      for (const label of ['a', 'a,b', 'a,Z/AZ; a,A/AA']) {
        const pos = circleLayout(n, 300);
        const edges = pos.flatMap((_, a) =>
          pos.flatMap((_, b) => (a < b ? [[a, b, label] as [number, number, string]] : [])),
        );
        for (const e of drawnEdges(edges, pos, true)) {
          const [x1, y1, , , x2, y2] = numbers(e.path);
          const [w, h] = [textWidth(label) / 2, 5];
          for (let i = 0; i <= 200; i++) {
            const [x, y] = [x1 + ((x2 - x1) * i) / 200, y1 + ((y2 - y1) * i) / 200];
            expect(Math.abs(x - e.at[0]) < w && Math.abs(y - e.at[1]) < h, `${n} ${label} ${e.path}`).toBe(false);
          }
        }
      }
  });

  it('a loop keeps away from the other arrows of its vertex and from the start arrow', () => {
    const pos = circleLayout(3, 300);
    const edges: [number, number, string][] = [
      [2, 2, 'b'],
      [2, 0, 'a'],
      [2, 1, 'c'],
    ];
    const [loop] = drawnEdges(edges, pos, true, 2);
    const [x, y] = pos[2];
    const angle = (p: [number, number]) => Math.atan2(p[1] - y, p[0] - x);
    const own = angle(loop.at);
    for (const other of [angle(pos[0]), angle(pos[1]), Math.PI]) {
      const d = Math.abs(Math.atan2(Math.sin(own - other), Math.cos(own - other)));
      expect((d * 180) / Math.PI).toBeGreaterThan(45);
    }
    // alone, it stands above the vertex as before
    const [only] = drawnEdges([[0, 0, 'a']], [[150, 150]], true, 0);
    expect(only.at[0]).toBeCloseTo(150);
    expect(only.at[1]).toBeLessThan(150);
  });

  it('labels do not cover each other where arrows cross', () => {
    for (const n of [4, 5, 6]) {
      const pos = circleLayout(n, 300);
      const edges = pos.flatMap((_, a) =>
        pos.flatMap((_, b) => (a < b ? [[a, b, '12'] as [number, number, string]] : [])),
      );
      const at = drawnEdges(edges, pos, false).map((e) => e.at);
      for (const [i, p] of at.entries())
        for (const q of at.slice(i + 1))
          expect(Math.abs(p[0] - q[0]) >= textWidth('12') || Math.abs(p[1] - q[1]) >= 11, `${n}: ${p} ${q}`).toBe(true);
    }
  });
});
