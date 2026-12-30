// Widgets shared by the laboratories of operating systems and networks and by the tools for subnets, numbers and encodings.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { circleLayout } from '../../core/diagram.ts';
import { int, type Problem } from '../../labs/read.ts';
import type { Bi } from '../../learn/types.ts';
import { drawnEdges } from '../Diagram.tsx';
import { Btn } from '../kit.tsx';
import { FieldError, TableFrame } from '../parts.tsx';
import { bi, useBi, useProblem } from './kit.tsx';

/** Numbers, addresses and code inside a sentence that is not marked up. */
export const ltr = (s: string | number) => `\u2066${s}\u2069`;
export const Mono = ({
  children,
  testId,
  whole,
}: {
  children: ReactNode;
  testId?: string;
  /** never broken into lines, for cells of a table that scrolls */
  whole?: boolean;
}) => (
  <bdi dir="ltr" className={`font-mono text-sm ${whole ? 'whitespace-nowrap' : 'break-all'}`} data-testid={testId}>
    {children}
  </bdi>
);

/** Keeps the element of the current step in sight inside its box that scrolls sideways; the page itself never moves. */
export function useFollow<T extends Element>(at: unknown) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const box = ref.current?.closest('.overflow-x-auto');
    if (!ref.current || !box) return;
    const [a, b] = [ref.current.getBoundingClientRect(), box.getBoundingClientRect()];
    if (a.left < b.left) box.scrollLeft -= b.left - a.left + 24;
    else if (a.right > b.right) box.scrollLeft += a.right - b.right + 24;
  }, [at]);
  return ref;
}
/** The value of the current step in a table that can be wider than the page. */
export function Current({ children, at }: { children: ReactNode; at: number }) {
  return (
    <strong ref={useFollow<HTMLElement>(at)} className="rounded bg-accent px-1 text-accent-ink">
      {children}
    </strong>
  );
}

/** Names with their values. */
export function Facts({ rows, testId }: { rows: [label: string, value: ReactNode][]; testId?: string }) {
  return (
    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2" data-testid={testId}>
      {rows.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-sub">{k}</dt>
          <dd className="min-w-0">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

// ---------------------------------------------------------------- a table of whole numbers to edit
export interface GridColumn {
  title: Bi;
  lo: number;
  hi: number;
}
export interface GridState {
  text: string[][];
  setText: (x: string[][]) => void;
  value: number[][] | null;
  problem: Problem | null;
}
export function useGrid(start: number[][], cols: GridColumn[]): GridState {
  const [text, setText] = useState(() => start.map((r) => r.map(String)));
  const cells = text.map((r) => r.map((x, j) => int(cols[j].lo, cols[j].hi)(x)));
  const wrong = cells.flat().find((c) => !c.ok);
  return {
    text,
    setText,
    value: wrong ? null : cells.map((r) => r.map((c) => (c.ok ? c.value : 0))),
    problem: wrong && !wrong.ok ? wrong.problem : null,
  };
}
export function GridField({
  label,
  g,
  cols,
  rowName,
  fresh,
  max = 8,
  testId,
}: {
  label: string;
  g: GridState;
  cols: GridColumn[];
  rowName: (i: number) => string;
  /** a new row; without it the number of rows is fixed */
  fresh?: number[];
  max?: number;
  testId: string;
}) {
  const w = useBi();
  const say = useProblem();
  const id = useId();
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      <div dir="ltr" className="relative w-fit max-w-full">
        <TableFrame label={label}>
          <table className="text-sm" dir="ltr">
            <thead>
              <tr>
                <td />
                {cols.map((c, j) => (
                  <th key={j} scope="col" className="px-1 py-1 text-xs font-medium text-sub" dir="auto">
                    {w(c.title)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {g.text.map((r, i) => (
                <tr key={i}>
                  <th scope="row" className="pe-2 font-mono font-medium">
                    {rowName(i)}
                  </th>
                  {r.map((x, j) => {
                    const good = int(cols[j].lo, cols[j].hi)(x).ok;
                    return (
                      <td key={j} className="p-0.5">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={x}
                          maxLength={8}
                          aria-label={`${rowName(i)}, ${w(cols[j].title)}`}
                          aria-invalid={!good}
                          aria-describedby={good ? undefined : id}
                          data-testid={`${testId}-${i}-${j}`}
                          onChange={(e) =>
                            g.setText(g.text.map((q, a) => q.map((y, b) => (a === i && b === j ? e.target.value : y))))
                          }
                          className={`focus-ring h-9 w-14 rounded-md border bg-surface px-1 text-center tabular-nums ${good ? 'border-control' : 'border-danger'}`}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
      </div>
      {g.problem && (
        <span id={id}>
          <FieldError testId={`${testId}-error`}>{say(g.problem)}</FieldError>
        </span>
      )}
      {fresh && (
        <div className="no-print flex flex-wrap items-center gap-2">
          <Btn
            onClick={() => g.setText([...g.text, fresh.map(String)])}
            disabled={g.text.length >= max}
            data-testid={`${testId}-add`}
          >
            <Plus size={14} aria-hidden /> {w(bi('Add a row', 'إضافة صف'))}
          </Btn>
          <Btn
            onClick={() => g.setText(g.text.slice(0, -1))}
            disabled={g.text.length <= 1}
            data-testid={`${testId}-remove`}
          >
            <Trash2 size={14} aria-hidden /> {w(bi('Remove the last row', 'حذف آخر صف'))}
          </Btn>
          <span className="text-xs text-sub">{w(bi('At most {n} rows', 'الحد الأقصى {n} صفوف'), { n: max })}</span>
        </div>
      )}
    </fieldset>
  );
}

// ---------------------------------------------------------------- a network of routers
export function NetGraph({
  n,
  links,
  hot,
  done,
  label,
}: {
  n: number;
  links: [number, number, number][];
  /** links to emphasise, as "a-b" with a < b; they are drawn thicker */
  hot: Set<string>;
  /** routers with a double ring */
  done: Set<number>;
  label: string;
}) {
  const pos = circleLayout(n, 300);
  const edges = drawnEdges(
    links.map(([a, b, c]) => [a - 1, b - 1, String(c)]),
    pos,
    false,
  );
  const [xs, ys] = [pos.map((p) => p[0]), pos.map((p) => p[1])];
  const [x, y] = [Math.min(...xs) - 26, Math.min(...ys) - 20];
  const [wide, high] = [Math.max(...xs) + 26 - x, Math.max(...ys) + 20 - y];
  return (
    <svg
      viewBox={`${x} ${y} ${wide} ${high}`}
      width={wide * 1.1}
      className="h-auto max-w-full text-ink"
      direction="ltr"
      role="img"
      aria-label={label}
    >
      {edges.map((e, i) => {
        const on = hot.has(`${links[i][0]}-${links[i][1]}`);
        return (
          <path
            key={i}
            d={e.path}
            fill="none"
            stroke={on ? 'rgb(var(--accent))' : 'currentColor'}
            strokeWidth={on ? 4 : 1.2}
          />
        );
      })}
      {pos.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={17} className="fill-surface" stroke="currentColor" strokeWidth="1.5" />
          {done.has(i + 1) && <circle cx={x} cy={y} r={13} fill="none" stroke="currentColor" strokeWidth="1.2" />}
          <text x={x} y={y} textAnchor="middle" dominantBaseline="central" className="fill-current text-[11px]">
            {`R${i + 1}`}
          </text>
        </g>
      ))}
      {edges.map((e, i) => (
        <text
          key={i}
          x={e.at[0]}
          y={e.at[1]}
          textAnchor="middle"
          dominantBaseline="central"
          className="fill-current stroke-surface text-[13px] font-semibold"
          strokeWidth="6"
          paintOrder="stroke"
        >
          {e.label}
        </text>
      ))}
    </svg>
  );
}

// ---------------------------------------------------------------- messages between two sides
export interface Message {
  /** to the right, to the left, or an event on the left side */
  dir: 'right' | 'left' | 'here';
  text: string;
  /** ends half way with a cross */
  lost?: boolean;
  /** arrives and is thrown away: ends with a bar */
  dropped?: boolean;
}
/** One message per line, downwards in time. The same content stands in a table beside it. */
export function Messages({
  left,
  right,
  rows,
  label,
  testId,
}: {
  left: string;
  right: string;
  rows: Message[];
  label: string;
  testId?: string;
}) {
  const H = 30;
  const [x0, x1] = [36, 284];
  const arrow = `msg-${useId().replace(/:/g, '')}`;
  const bottom = 30 + rows.length * H;
  return (
    <svg
      viewBox={`0 0 320 ${bottom + 8}`}
      className="w-full max-w-md text-ink"
      style={{ direction: 'ltr' }}
      role="img"
      aria-label={label}
      data-testid={testId}
    >
      <defs>
        <marker id={arrow} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" fill="currentColor" />
        </marker>
      </defs>
      {[
        { x: x0, s: left },
        { x: x1, s: right },
      ].map(({ x, s }) => (
        <g key={x}>
          <text x={x} y={14} textAnchor="middle" className="fill-current text-[12px] font-semibold">
            {s}
          </text>
          <line x1={x} x2={x} y1={20} y2={bottom} stroke="rgb(var(--control))" strokeWidth="2" />
        </g>
      ))}
      {rows.map((r, i) => {
        const y = 34 + i * H;
        if (r.dir === 'here')
          return (
            <text key={i} x={160} y={y + 10} textAnchor="middle" className="fill-current text-[11px] font-semibold">
              {r.text}
            </text>
          );
        const [a, b] = r.dir === 'right' ? [x0, x1] : [x1, x0];
        const end = r.lost ? (a + b) / 2 + 30 : b;
        const down = r.lost ? 8 : 14;
        return (
          <g key={i}>
            <line
              x1={a}
              y1={y}
              x2={end}
              y2={y + down}
              stroke="currentColor"
              strokeWidth="1.5"
              strokeDasharray={r.dir === 'left' ? '5 3' : undefined}
              markerEnd={r.lost || r.dropped ? undefined : `url(#${arrow})`}
            />
            {r.lost && (
              <path
                d={`M${end - 5},${y + down - 5} l10,10 m0,-10 l-10,10`}
                stroke="rgb(var(--danger))"
                strokeWidth="2.5"
              />
            )}
            {r.dropped && <path d={`M${b - 4},${y + down - 7} v14`} stroke="currentColor" strokeWidth="3" />}
            <text
              x={r.lost ? (a + end) / 2 : 160}
              y={y + down / 2}
              textAnchor="middle"
              dominantBaseline="central"
              className="fill-current stroke-surface text-[11px]"
              strokeWidth="5"
              paintOrder="stroke"
            >
              {r.text}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// ---------------------------------------------------------------- bits
/** Bits in two parts: the first is underlined, so that the border does not depend on colour. */
export function BitParts({
  bits,
  cut,
  group = 8,
  whole,
}: {
  bits: string;
  cut: number;
  group?: number;
  /** never broken into lines */
  whole?: boolean;
}) {
  return (
    <bdi dir="ltr" className={`inline-flex w-fit max-w-full font-mono text-sm ${whole ? '' : 'flex-wrap'}`}>
      {[...bits].map((b, i) => (
        <span
          key={i}
          className={`${i < cut ? 'border-b-2 border-accent font-semibold' : 'text-sub'} ${i > 0 && i % group === 0 ? 'ms-1.5' : ''}`}
        >
          {b}
        </span>
      ))}
    </bdi>
  );
}
