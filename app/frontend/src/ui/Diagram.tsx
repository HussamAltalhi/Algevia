// Algevia 3.5 Release P (D-78): a question's graph or state-machine diagram (src/core/diagram.ts), drawn as SVG in
// the page's own colours (currentColor), left to right in both languages. QuestionTex shows a question's formula
// and, when its data carries one, the diagram under it.
import { useId } from 'react';
import type { Exercise } from '../core/types.ts';
import { circleLayout, readDiagram, type Diagram } from '../core/diagram.ts';
import { useT } from './kit.tsx';
import { MathTex } from './math.tsx';

const R = 17; // vertex radius
const SIZE = 300;

/** the point on the segment from a towards b at distance d from a */
const toward = (a: [number, number], b: [number, number], d: number): [number, number] => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [a[0] + ((b[0] - a[0]) * d) / len, a[1] + ((b[1] - a[1]) * d) / len];
};

/** the width of a label in the drawing's own units, on the safe side for the 11-unit font */
export const textWidth = (label: string) => label.length * 6.6;

/** The direction in which a loop has most room: away from the other arrows of its vertex and from the start arrow. */
function freeSide(v: number, edges: Diagram['edges'], pos: [number, number][], start?: number): number {
  const taken = edges
    .filter(([a, b]) => a !== b && (a === v || b === v))
    .map(([a, b]) => {
      const o = pos[a === v ? b : a];
      return Math.atan2(o[1] - pos[v][1], o[0] - pos[v][0]);
    });
  if (start === v) taken.push(Math.PI);
  const gap = (x: number, y: number) => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y)));
  const up = -Math.PI / 2;
  // upwards when there is room enough, otherwise the widest gap
  const room = (x: number) => Math.min(1.2, ...taken.map((y) => gap(x, y)));
  return Array.from({ length: 24 }, (_, i) => up + (i * Math.PI) / 12).sort(
    (x, y) => room(y) - room(x) || gap(x, up) - gap(y, up),
  )[0];
}

/** Whether the segment p–q runs through the box around (x, y). */
function crosses(p: [number, number], q: [number, number], x: number, y: number, w: number, h: number): boolean {
  let [from, to] = [0, 1];
  for (const [s, d, lo, hi] of [
    [p[0], q[0] - p[0], x - w, x + w],
    [p[1], q[1] - p[1], y - h, y + h],
  ]) {
    if (d === 0) {
      if (s < lo || s > hi) return false;
      continue;
    }
    const [t1, t2] = [(lo - s) / d, (hi - s) / d];
    from = Math.max(from, Math.min(t1, t2));
    to = Math.min(to, Math.max(t1, t2));
  }
  return from <= to;
}

/** The arrows as paths, and where their labels stand: beside the own arrow, clear of it however long the label is. */
export function drawnEdges(edges: Diagram['edges'], pos: [number, number][], directed: boolean, start?: number) {
  const pairs = new Set(edges.map(([a, b]) => `${a}>${b}`));
  const placed: { x: number; y: number; w: number }[] = [];
  return edges.map(([a, b, label]): { path: string; loop: boolean; label?: string; at: [number, number] } => {
    if (a === b) {
      const [x, y] = pos[a];
      const up = freeSide(a, edges, pos, start);
      const [ux, uy] = [Math.cos(up), Math.sin(up)];
      // `out` away from the vertex, `side` to the right of that direction
      const at = (side: number, out: number): [number, number] => [x - uy * side + ux * out, y + ux * side + uy * out];
      const far = R + 25 + Math.abs(ux) * (textWidth(label ?? '') / 2) + Math.abs(uy) * 6;
      return {
        path: `M${at(-8, R - 2)} C${at(-26, R + 30)} ${at(26, R + 30)} ${at(8, R - 2)}`,
        loop: true,
        label,
        at: at(0, far),
      };
    }
    // a pair with arrows both ways bends each arrow to its own side
    const bend = directed && pairs.has(`${b}>${a}`) ? 18 : 0;
    const p = toward(pos[a], pos[b], R);
    const q = toward(pos[b], pos[a], R + (directed ? 2 : 0));
    const mx = (p[0] + q[0]) / 2;
    const my = (p[1] + q[1]) / 2;
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const nx = -(q[1] - p[1]) / len;
    const ny = (q[0] - p[0]) / len;
    // on a straight arrow the label may slide, or change its side, until no other label, arrow or vertex is in the way
    const [w, h] = [textWidth(label ?? '') / 2, 6];
    const clear = (x: number, y: number) =>
      placed.filter((l) => Math.abs(l.x - x) < l.w + w && Math.abs(l.y - y) < 2 * h).length * 4 +
      pos.filter(([vx, vy]) => Math.abs(vx - x) < R + w && Math.abs(vy - y) < R + h).length * 4 +
      edges.filter(([c, d2]) => c !== d2 && !(c === a && d2 === b) && crosses(pos[c], pos[d2], x, y, w, h)).length;
    const off = bend + 3 + Math.abs(nx) * (textWidth(label ?? '') / 2) + Math.abs(ny) * 6;
    const place = ([cx, cy]: [number, number], [dx, dy]: [number, number]): [number, number] => {
      const spots = (bend || !label ? [0] : [0, -0.14, 0.14, -0.25, 0.25]).flatMap((t) =>
        (bend ? [1] : [1, -1]).map((side): [number, number] => [
          cx + dx * t + nx * off * side,
          cy + dy * t + ny * off * side,
        ]),
      );
      const cost = spots.map(([x, y]) => (label ? clear(x, y) : 0));
      const best = spots[cost.indexOf(Math.min(...cost))];
      if (label) placed.push({ x: best[0], y: best[1], w });
      return best;
    };
    return {
      path: `M${p[0]},${p[1]} Q${mx + 2 * nx * bend},${my + 2 * ny * bend} ${q[0]},${q[1]}`,
      loop: false,
      label,
      at: place([mx, my], [q[0] - p[0], q[1] - p[1]]),
    };
  });
}

/** `note` ends the name of the picture: where else its content stands. */
export function DiagramView({ d, note }: { d: Diagram; note?: string }) {
  const t = useT();
  const arrow = `dg-${useId().replace(/:/g, '')}`;
  const names = d.kind === 'graph' ? d.nodes : d.states;
  const pos = circleLayout(names.length, SIZE);
  const directed = d.kind === 'fsm' || d.directed;
  const edges = drawnEdges(d.edges, pos, directed, d.kind === 'fsm' ? d.start : undefined);
  // the picture grows where a label would leave it (a loop above the first vertex, a long label at the side)
  const box = edges.reduce(
    (o, { label: l, loop, at: [x, y] }) =>
      l || loop
        ? {
            x0: Math.min(o.x0, x - textWidth(l ?? '') / 2 - 2),
            x1: Math.max(o.x1, x + textWidth(l ?? '') / 2 + 2),
            y0: Math.min(o.y0, y - 9),
            y1: Math.max(o.y1, y + 9),
          }
        : o,
    { x0: 0, x1: SIZE, y0: 0, y1: SIZE },
  );
  const label =
    d.kind === 'graph'
      ? t('diagram.graph', { n: names.length, m: d.edges.length })
      : t('diagram.fsm', { n: names.length, m: d.edges.length });
  return (
    <svg
      viewBox={`${box.x0} ${box.y0} ${box.x1 - box.x0} ${box.y1 - box.y0}`}
      className="mt-2 w-full max-w-xs text-ink"
      direction="ltr"
      role="img"
      aria-label={note ? `${label} ${note}` : label}
      data-testid="question-diagram"
      data-kind={d.kind}
    >
      <defs>
        <marker id={arrow} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" fill="currentColor" />
        </marker>
      </defs>
      {edges.map((e, i) => (
        <path
          key={i}
          d={e.path}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          markerEnd={directed || e.loop ? `url(#${arrow})` : undefined}
        />
      ))}
      {names.map((nm, i) => {
        const [x, y] = pos[i];
        const accept = d.kind === 'fsm' && d.accept.includes(i);
        return (
          <g key={i} data-testid="diagram-node">
            <circle cx={x} cy={y} r={R} className="fill-surface" stroke="currentColor" strokeWidth="1.5" />
            {accept && <circle cx={x} cy={y} r={R - 4} fill="none" stroke="currentColor" strokeWidth="1.2" />}
            {d.kind === 'fsm' && d.start === i && (
              <path
                d={`M${x - R - 22},${y} L${x - R - 2},${y}`}
                stroke="currentColor"
                strokeWidth="1.5"
                markerEnd={`url(#${arrow})`}
              />
            )}
            <text x={x} y={y} textAnchor="middle" dominantBaseline="central" className="fill-current text-[12px]">
              {nm}
            </text>
          </g>
        );
      })}
      {/* the labels come last, with a rim in the colour of the page, so that no other arrow crosses them */}
      {edges.map(
        (e, i) =>
          e.label && (
            <text
              key={i}
              x={e.at[0]}
              y={e.at[1]}
              textAnchor="middle"
              dominantBaseline="central"
              className="fill-current stroke-surface text-[11px]"
              strokeWidth="3"
              paintOrder="stroke"
              data-testid="diagram-label"
            >
              {e.label}
            </text>
          ),
      )}
    </svg>
  );
}

/** A question's formula and, when its data carries one, its diagram. */
export function QuestionTex({ ex, display = false }: { ex: Pick<Exercise, 'question' | 'data'>; display?: boolean }) {
  const t = useT();
  const d = readDiagram(ex.data);
  return (
    <>
      <MathTex tex={ex.question.latex} display={display} />
      {d && <DiagramView d={d} note={t('diagram.listed')} />}
    </>
  );
}
