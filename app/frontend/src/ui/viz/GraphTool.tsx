// Traversals and shortest paths of a typed graph.
import { useMemo, useState } from 'react';
import { Field, Select, useT } from '../kit.tsx';
import { FieldError } from '../parts.tsx';
import { GraphError, bfs, dfs, dijkstra, parseGraph, type Graph } from '../../viz/models.ts';
import { SERIES } from './Plot.tsx';
import { Note } from './controls.tsx';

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

const DEFAULT_GRAPH = 'A-B 4, A-C 2, B-C 1, B-D 5, C-D 8, C-E 10, D-E 2, D-F 6, E-F 2';
export default function GraphTool() {
  const t = useT();
  const [src, setSrc] = useState(DEFAULT_GRAPH);
  const [algo, setAlgo] = useState<'bfs' | 'dfs' | 'dijkstra'>('dijkstra');
  const [start, setStart] = useState('A');
  const [target, setTarget] = useState('F');
  const parsed = useMemo(() => {
    try {
      return { g: parseGraph(src), error: '' };
    } catch (e) {
      if (e instanceof GraphError) return { g: null, error: t('viz.disc.graphError', { n: e.line }) };
      throw e;
    }
  }, [src, t]);
  const g = parsed.g;
  const s = g && g.nodes.includes(start) ? start : (g?.nodes[0] ?? 'A');
  const tg = g && g.nodes.includes(target) ? target : (g?.nodes[g.nodes.length - 1] ?? 'A');
  const order = g ? (algo === 'bfs' ? bfs(g, s) : algo === 'dfs' ? dfs(g, s) : null) : null;
  const dj = g && algo === 'dijkstra' ? dijkstra(g, s) : null;
  const path = dj ? dj.path(tg) : null;
  const onPath = (u: string, v: string) =>
    !!path &&
    path.some((x, i) => i > 0 && ((path[i - 1] === u && x === v) || (!g!.directed && path[i - 1] === v && x === u)));
  const rank = new Map((order ?? dj?.settled.map((x) => x.node) ?? []).map((n, i) => [n, i + 1]));
  return (
    <div className="flex flex-col gap-2">
      <Field label={t('viz.disc.edges')}>
        <textarea
          dir="ltr"
          rows={2}
          value={src}
          maxLength={600}
          onChange={(e) => setSrc(e.target.value)}
          data-testid="graph-edges"
          className={`focus-ring rounded-md border bg-surface px-2 py-1.5 font-mono text-sm ${parsed.error ? 'border-danger' : 'border-control'}`}
        />
        {parsed.error && <FieldError>{parsed.error}</FieldError>}
      </Field>
      <Note>{t('viz.disc.graphSyntax')}</Note>
      {g && (
        <>
          <div className="grid grid-cols-3 gap-2 sm:max-w-lg">
            <Field label={t('viz.disc.algorithm')}>
              <Select value={algo} onChange={(e) => setAlgo(e.target.value as typeof algo)} data-testid="graph-algo">
                {(['bfs', 'dfs', 'dijkstra'] as const).map((x) => (
                  <option key={x} value={x}>
                    {t(`viz.algo.${x}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('viz.disc.start')}>
              <Select value={s} onChange={(e) => setStart(e.target.value)}>
                {g.nodes.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </Select>
            </Field>
            {algo === 'dijkstra' && (
              <Field label={t('viz.disc.target')}>
                <Select value={tg} onChange={(e) => setTarget(e.target.value)} data-testid="graph-target">
                  {g.nodes.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </Select>
              </Field>
            )}
          </div>
          <div className="grid items-start gap-3 md:grid-cols-2">
            <GraphDrawing
              g={g}
              label={t('viz.disc.graph')}
              testId="graph-svg"
              filled={(n) => n === s}
              hot={onPath}
              note={(n) => (rank.has(n) ? String(rank.get(n)) : '')}
            />
            <div className="text-sm" data-testid="graph-result">
              {order && (
                <p>
                  {t('viz.disc.visitOrder')}:{' '}
                  <span dir="ltr" className="font-mono">
                    {order.join(' → ')}
                  </span>
                </p>
              )}
              {dj && (
                <>
                  <p>
                    {t('viz.disc.shortest', { s, t: tg })}:{' '}
                    {path ? (
                      <span dir="ltr" className="font-mono">
                        {path.join(' → ')} ({dj.dist.get(tg)})
                      </span>
                    ) : (
                      t('viz.disc.unreachable')
                    )}
                  </p>
                  <table className="mt-2 tabular-nums" dir="ltr">
                    <thead className="text-sub">
                      <tr>
                        <th className="px-2 text-start">#</th>
                        <th className="px-2 text-start">{t('viz.disc.node')}</th>
                        <th className="px-2 text-end">{t('viz.disc.distance')}</th>
                        <th className="px-2 text-start">{t('viz.disc.via')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dj.settled.map((x, i) => (
                        <tr key={x.node}>
                          <td className="px-2">{i + 1}</td>
                          <td className="px-2">{x.node}</td>
                          <td className="px-2 text-end">{x.dist}</td>
                          <td className="px-2">{dj.prev.get(x.node) ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
              <Note>{t(algo === 'dijkstra' ? 'viz.disc.dijkstraNote' : 'viz.disc.searchNote')}</Note>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
