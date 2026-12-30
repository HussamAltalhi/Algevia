// Algevia 3.0 Release E (D-67): one SVG coordinate plane for every graphing tool. Mathematical coordinates are
// mapped to the width the drawing has on the page; the plane is always left-to-right (also in Arabic).
import { ChartFrame } from '../parts.tsx';
import { useId, useState, type ReactNode } from 'react';
import type { Pt } from '../../viz/numeric.ts';
import { fmt, ticks, withinBand } from '../../viz/numeric.ts';
import { FINGERS, useDrawnWidth } from './drawn.ts';

export interface View {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
export const SERIES = ['rgb(var(--viz-1))', 'rgb(var(--viz-2))', 'rgb(var(--viz-3))'] as const;
export const DASHES = ['', '7 4', '2 3'] as const;
export interface Curve {
  pieces: Pt[][];
  color: string;
  dash?: string;
  width?: number;
}
export interface Region {
  pts: Pt[];
  color: string;
  opacity?: number;
}
export interface Arrow {
  from: Pt;
  to: Pt;
  color: string;
  label?: string;
  dash?: string;
}
export interface Dot {
  p: Pt;
  color: string;
  label?: string;
  hollow?: boolean;
}
export interface HoverRow {
  label: string;
  color: string;
  value: string;
}

const PAD = 4;

export function Plot({
  view,
  curves = [],
  regions = [],
  arrows = [],
  dots = [],
  hover,
  label,
  equal = false,
}: {
  view: View;
  curves?: Curve[];
  regions?: Region[];
  arrows?: Arrow[];
  dots?: Dot[];
  /** values shown at the pointer's x (a crosshair and a small table) */
  hover?: (x: number) => HoverRow[];
  label: string;
  /** keep one unit the same length on both axes (vectors, transformations) */
  equal?: boolean;
}) {
  const [box, W] = useDrawnWidth();
  const H = W * (W < 480 ? 0.8 : 0.625);
  let { x0, x1, y0, y1 } = view;
  if (equal) {
    // widen the shorter side so that a unit has the same length horizontally and vertically
    const sx = (x1 - x0) / (W - 2 * PAD);
    const sy = (y1 - y0) / (H - 2 * PAD);
    if (sx > sy) {
      const c = (y0 + y1) / 2;
      const h = (sx * (H - 2 * PAD)) / 2;
      y0 = c - h;
      y1 = c + h;
    } else {
      const c = (x0 + x1) / 2;
      const w = (sy * (W - 2 * PAD)) / 2;
      x0 = c - w;
      x1 = c + w;
    }
  }
  const X = (x: number) => PAD + ((x - x0) / (x1 - x0)) * (W - 2 * PAD);
  const Y = (y: number) => PAD + ((y1 - y) / (y1 - y0)) * (H - 2 * PAD);
  const path = (pts: Pt[]) =>
    withinBand(
      pts.map((p) => ({ x: X(p.x), y: Y(p.y) })),
      -H,
      2 * H,
    )
      .map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)},${p.y.toFixed(2)}`)
      .join('');
  const xt = ticks(x0, x1, Math.max(4, Math.round(W / 80)));
  const yt = ticks(y0, y1, Math.max(4, Math.round(H / 67)));
  const [hx, setHx] = useState<number | null>(null);
  const move = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    setHx(x0 + ((px - PAD) / (W - 2 * PAD)) * (x1 - x0));
  };
  // the pointer may stand beside the grid, and the view may change under a finger that has gone
  const at = hx !== null && hx >= x0 && hx <= x1 ? hx : null;
  const rows = hover && at !== null ? hover(at) : [];
  const axisX = y0 <= 0 && y1 >= 0 ? Y(0) : null;
  const axisY = x0 <= 0 && x1 >= 0 ? X(0) : null;
  const id = `clip-${useId().replace(/\W/g, '')}`;
  // the numbers of the outermost grid lines stay inside the frame
  const side = (at: number) => (at < PAD + 12 ? 'start' : at > W - PAD - 12 ? 'end' : 'middle');
  const yLeft = axisY === null || axisY < W - PAD - 32; // beside the axis, on its right where there is room
  const yLabel = (at: number) => (at < PAD + 12 ? at + 11 : axisX === null && at > H - PAD - 12 ? at - 16 : at - 3);
  const plot = (
    <div className="relative" dir="ltr">
      <svg
        ref={box}
        viewBox={`0 0 ${W} ${H}`}
        className={`h-auto w-full select-none rounded-md border border-line bg-surface ${FINGERS}`}
        role="img"
        aria-label={label}
        data-testid="plot"
        onPointerMove={hover ? move : undefined}
        onPointerDown={hover ? move : undefined}
        onPointerLeave={(e) => e.pointerType !== 'touch' && setHx(null)}
      >
        <defs>
          <clipPath id={id}>
            <rect x={PAD} y={PAD} width={W - 2 * PAD} height={H - 2 * PAD} />
          </clipPath>
          <marker
            id={`${id}-arrow`}
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L10,5 L0,10 z" fill="context-stroke" />
          </marker>
        </defs>
        {/* recessive grid and axes */}
        <g stroke="rgb(var(--line))" strokeWidth={1}>
          {xt.map((t) => (
            <line key={`gx${t}`} x1={X(t)} x2={X(t)} y1={PAD} y2={H - PAD} />
          ))}
          {yt.map((t) => (
            <line key={`gy${t}`} y1={Y(t)} y2={Y(t)} x1={PAD} x2={W - PAD} />
          ))}
        </g>
        <g stroke="rgb(var(--sub))" strokeWidth={1.25}>
          {axisX !== null && <line x1={PAD} x2={W - PAD} y1={axisX} y2={axisX} />}
          {axisY !== null && <line y1={PAD} y2={H - PAD} x1={axisY} x2={axisY} />}
        </g>
        <g fill="rgb(var(--sub))" fontSize={11} className="tabular-nums">
          {xt.map((t) =>
            t === 0 && axisY !== null ? null : (
              <text key={`tx${t}`} x={X(t)} y={Math.min(H - PAD - 3, (axisX ?? H - PAD) + 13)} textAnchor={side(X(t))}>
                {fmt(t, 4)}
              </text>
            ),
          )}
          {yt.map((t) =>
            t === 0 && axisX !== null ? null : (
              <text
                key={`ty${t}`}
                x={Math.max(PAD + 3, (axisY ?? PAD) + (yLeft ? 4 : -4))}
                y={yLabel(Y(t))}
                textAnchor={yLeft ? 'start' : 'end'}
              >
                {fmt(t, 4)}
              </text>
            ),
          )}
        </g>
        <g clipPath={`url(#${id})`}>
          {regions.map((r, i) => (
            <path
              key={`r${i}`}
              d={`${path(r.pts)}Z`}
              fill={r.color}
              fillOpacity={r.opacity ?? 0.18}
              stroke="rgb(var(--surface))"
              strokeWidth={1}
            />
          ))}
          {curves.map((c, i) =>
            c.pieces.map((p, j) => (
              <path
                key={`c${i}-${j}`}
                d={path(p)}
                fill="none"
                stroke={c.color}
                strokeWidth={c.width ?? 2}
                strokeDasharray={c.dash || undefined}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )),
          )}
          {arrows.map((a, i) => (
            <g key={`a${i}`}>
              <line
                x1={X(a.from.x)}
                y1={Y(a.from.y)}
                x2={X(a.to.x)}
                y2={Y(a.to.y)}
                stroke={a.color}
                strokeWidth={2}
                strokeDasharray={a.dash}
                markerEnd={`url(#${id}-arrow)`}
              />
              {a.label && (
                <text
                  x={X(a.to.x) + 6}
                  y={Y(a.to.y) - 6}
                  fontSize={13}
                  fill="rgb(var(--ink))"
                  fontStyle="italic"
                  paintOrder="stroke"
                  stroke="rgb(var(--surface))"
                  strokeWidth={3}
                >
                  {a.label}
                </text>
              )}
            </g>
          ))}
          {dots.map((d, i) => (
            <g key={`d${i}`}>
              <circle
                cx={X(d.p.x)}
                cy={Y(d.p.y)}
                r={4.5}
                fill={d.hollow ? 'rgb(var(--surface))' : d.color}
                stroke={d.hollow ? d.color : 'rgb(var(--surface))'}
                strokeWidth={2}
              />
              {d.label && (
                <text
                  x={X(d.p.x) + 7}
                  y={Y(d.p.y) - 7}
                  fontSize={11}
                  fill="rgb(var(--ink))"
                  paintOrder="stroke"
                  stroke="rgb(var(--surface))"
                  strokeWidth={3}
                >
                  {d.label}
                </text>
              )}
            </g>
          ))}
          {at !== null && (
            <line x1={X(at)} x2={X(at)} y1={PAD} y2={H - PAD} stroke="rgb(var(--sub))" strokeDasharray="3 3" />
          )}
        </g>
      </svg>
      {rows.length > 0 && at !== null && (
        <div
          className="pointer-events-none absolute end-2 top-2 rounded-md border border-line bg-surface/95 px-2 py-1 text-xs shadow-sm tabular-nums"
          data-testid="plot-hover"
        >
          <div className="text-sub">x = {fmt(at, 5)}</div>
          {rows.map((r) => (
            <div key={r.label} className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-3" style={{ background: r.color }} />
              <span>
                {r.label} = {r.value}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
  if (!hover) return plot;
  // the values a mouse shows at the crosshair, at every grid line of x
  return (
    <ChartFrame
      label={label}
      table={() => {
        const at = ticks(x0, x1).map((x) => ({ x, rows: hover(x) }));
        const names = [...new Set(at.flatMap((a) => a.rows.map((r) => r.label)))];
        return {
          head: ['x', ...names],
          rows: at.map((a) => [fmt(a.x, 5), ...names.map((n) => a.rows.find((r) => r.label === n)?.value ?? '—')]),
        };
      }}
    >
      {plot}
    </ChartFrame>
  );
}

/** Legend: a short sample of each line style next to its name (identity never by colour alone). */
export function Legend({ items }: { items: { label: ReactNode; color: string; dash?: string }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm" dir="ltr" data-testid="legend">
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1.5">
          <svg width="22" height="8" aria-hidden="true">
            <line
              x1="1"
              x2="21"
              y1="4"
              y2="4"
              stroke={it.color}
              strokeWidth="2.5"
              strokeDasharray={it.dash || undefined}
            />
          </svg>
          {it.label}
        </span>
      ))}
    </div>
  );
}
