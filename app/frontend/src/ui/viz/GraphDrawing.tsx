// The drawing of a typed graph.
import type { Graph } from '../../viz/models.ts';
import { SERIES } from './Plot.tsx';

/** The graph on a circle. What is marked is said by the caller: filled vertices, thick edges and a note at a vertex. */
export function GraphDrawing({
  g,
  label,
  testId,
  filled,
  hot,
  note,
  apart,
}: {
  g: Graph;
  /** says in words what the picture shows */
  label: string;
  testId?: string;
  filled: (n: string) => boolean;
  /** the edge between u and v; k is its place in g.edges */
  hot: (u: string, v: string, k: number) => boolean;
  note: (n: string) => string;
  /** moves the weights of crossing or parallel edges away from each other */
  apart?: boolean;
}) {
  const R = 120;
  const pos = new Map(
    g.nodes.map((n, i) => [
      n,
      {
        x: 160 + R * Math.cos((2 * Math.PI * i) / g.nodes.length - Math.PI / 2),
        y: 150 + R * Math.sin((2 * Math.PI * i) / g.nodes.length - Math.PI / 2),
      },
    ]),
  );
  const taken: { x: number; y: number }[] = [];
  const weightAt = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const on = (t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - 4 });
    if (!apart) return on(0.5);
    const free = [0.5, 0.4, 0.6, 0.32, 0.68, 0.25, 0.75]
      .map(on)
      .find((p) => taken.every((q) => Math.abs(p.x - q.x) > 20 || Math.abs(p.y - q.y) > 13));
    taken.push(free ?? on(0.5));
    return free ?? on(0.5);
  };
  return (
    <svg
      viewBox="0 0 320 300"
      className="h-auto w-full max-w-md rounded-md border border-line bg-surface"
      style={{ direction: 'ltr' }}
      role="img"
      aria-label={label}
      data-testid={testId}
    >
      <defs>
        <marker id="g-arrow" viewBox="0 0 10 10" refX="22" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" fill="context-stroke" />
        </marker>
      </defs>
      {g.edges.map((e, i) => {
        const a = pos.get(e.u)!;
        const b = pos.get(e.v)!;
        const on = hot(e.u, e.v, i);
        const at = weightAt(a, b);
        return (
          <g key={i}>
            <line
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={on ? SERIES[1] : 'rgb(var(--control))'}
              strokeWidth={on ? 3.5 : 1.5}
              markerEnd={g.directed ? 'url(#g-arrow)' : undefined}
            />
            <text
              x={at.x}
              y={at.y}
              fontSize={12}
              textAnchor="middle"
              fill="rgb(var(--ink))"
              paintOrder="stroke"
              stroke="rgb(var(--surface))"
              strokeWidth={4}
            >
              {e.w}
            </text>
          </g>
        );
      })}
      {g.nodes.map((n) => {
        const p = pos.get(n)!;
        return (
          <g key={n}>
            <circle
              cx={p.x}
              cy={p.y}
              r={16}
              fill={filled(n) ? SERIES[0] : 'rgb(var(--muted))'}
              stroke="rgb(var(--sub))"
            />
            <text
              x={p.x}
              y={p.y + 5}
              textAnchor="middle"
              fontSize={14}
              fontWeight={600}
              fill={filled(n) ? 'rgb(var(--surface))' : 'rgb(var(--ink))'}
            >
              {n}
            </text>
            {note(n) && (
              <text x={p.x + 18} y={p.y - 14} fontSize={11} fill="rgb(var(--sub))">
                {note(n)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
