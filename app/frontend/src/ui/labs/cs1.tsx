// Shared by the laboratories on algorithms, data structures, complexity and databases (B05–B08, E12).
import type { ReactNode } from 'react';
import { CircleCheck, CircleX } from 'lucide-react';
import type { Tree } from '../../labs/structures.ts';
import type { Bi } from '../../learn/types.ts';
import { TableFrame } from '../parts.tsx';
import { SERIES } from '../viz/Plot.tsx';
import { bi, Text, useBi } from './kit.tsx';

/** Wide content that reads left to right: in Arabic, too, the part seen first is its beginning. */
export const Ltr = ({ children }: { children: ReactNode }) => (
  <div dir="ltr" className="w-fit min-w-0 max-w-full">
    {children}
  </div>
);

/** Code with the current line marked by an arrow, a background and aria-current. Long lines wrap below their indent. */
export function Pseudo({ lines, at, testId }: { lines: string[]; at?: number; testId?: string }) {
  const w = useBi();
  return (
    <ol
      dir="ltr"
      aria-label={w(bi('Pseudocode', 'شيفرة توضيحية'))}
      className="code min-w-0 self-start rounded-md border border-line bg-surface py-1 text-sm"
      data-testid={testId}
    >
      {lines.map((l, i) => (
        <li
          key={i}
          aria-current={i === at ? 'step' : undefined}
          className={`flex gap-1 px-2 ${i === at ? 'bg-accent/15 font-semibold' : ''}`}
        >
          <span aria-hidden className="w-4 shrink-0">
            {i === at ? '▶' : ''}
          </span>
          <span className="min-w-0 break-words" style={{ paddingLeft: `${l.length - l.trimStart().length}ch` }}>
            {l.trim()}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** A statement that holds or does not, with a sign and a word. */
export function Verdict({ good, children, testId }: { good: boolean; children: ReactNode; testId?: string }) {
  const Icon = good ? CircleCheck : CircleX;
  return (
    <p
      className={`flex items-start gap-2 text-sm font-medium ${good ? 'text-success' : 'text-danger'}`}
      data-testid={testId}
      data-good={good}
    >
      <Icon size={16} aria-hidden className="mt-1 shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/** Lines of code with what they mean: side by side when there is room, otherwise one below the other. */
export function CodeNotes({
  label,
  items,
  testId,
}: {
  label: string;
  items: { code: ReactNode; note: ReactNode; depth?: number }[];
  testId?: string;
}) {
  return (
    <ol aria-label={label} className="flex max-w-3xl flex-col text-sm" data-testid={testId}>
      {items.map((x, i) => (
        <li key={i} className="grid gap-x-4 gap-y-0.5 border-t border-line py-1.5 first:border-t-0 sm:grid-cols-2">
          <span dir="ltr" className="min-w-0" style={{ paddingLeft: `${2 * (x.depth ?? 0)}ch` }}>
            <code className="break-words font-mono">{x.code}</code>
          </span>
          <span className="min-w-0 text-sub">{x.note}</span>
        </li>
      ))}
    </ol>
  );
}

export const Heading = ({ b }: { b: Bi }) => (
  <h2 className="text-sm font-semibold">
    <Text b={b} />
  </h2>
);

const [DX, DY, R] = [38, 52, 16];
/** A binary tree: the horizontal place is the place in the inorder sequence, so smaller keys stand further left. */
export function TreeDrawing({
  root,
  marked,
  label,
  note,
}: {
  root: Tree | undefined;
  /** by the number of the node in level order from 0 at the root: children of i are 2i+1 and 2i+2 */
  marked: (v: number, place: number) => boolean;
  /** says in words what the picture shows */
  label: string;
  note?: (n: Tree) => string;
}) {
  const nodes: { n: Tree; x: number; y: number; place: number; up?: [number, number] }[] = [];
  let next = 0;
  let deep = 0;
  const walk = (n: Tree, d: number, place: number): [number, number] => {
    const l = n.l && walk(n.l, d + 1, 2 * place + 1);
    const p: [number, number] = [R + 8 + DX * next++, R + 14 + DY * d];
    deep = Math.max(deep, d);
    const r = n.r && walk(n.r, d + 1, 2 * place + 2);
    for (const c of [l, r]) if (c) nodes.find((q) => q.x === c[0])!.up = p;
    nodes.push({ n, x: p[0], y: p[1], place });
    return p;
  };
  if (root) walk(root, 0, 0);
  if (!nodes.length) return null;
  const [w, h] = [2 * R + 16 + DX * (next - 1) + (note ? 14 : 0), 2 * R + 22 + DY * deep];
  return (
    <Ltr>
      <TableFrame label={label}>
        <svg
          viewBox={`0 0 ${w} ${h}`}
          width={w}
          height={h}
          style={{ direction: 'ltr' }}
          className="max-w-none"
          role="img"
          aria-label={label}
          data-testid="tree-svg"
        >
          {nodes.map((q) =>
            q.up ? (
              <line
                key={`e${q.x}`}
                x1={q.up[0]}
                y1={q.up[1]}
                x2={q.x}
                y2={q.y}
                stroke="rgb(var(--control))"
                strokeWidth={1.5}
              />
            ) : null,
          )}
          {nodes.map((q) => {
            const on = marked(q.n.v, q.place);
            return (
              <g key={q.x}>
                <circle
                  cx={q.x}
                  cy={q.y}
                  r={R}
                  fill={on ? SERIES[0] : 'rgb(var(--muted))'}
                  stroke="rgb(var(--sub))"
                  strokeWidth={on ? 3 : 1}
                />
                <text
                  x={q.x}
                  y={q.y + 4.5}
                  textAnchor="middle"
                  fontSize={13}
                  fontWeight={600}
                  fill={on ? 'rgb(var(--surface))' : 'rgb(var(--ink))'}
                >
                  {q.n.v}
                </text>
                {note && (
                  <text x={q.x + R + 1} y={q.y - R + 4} fontSize={11} fill="rgb(var(--sub))">
                    {note(q.n)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </TableFrame>
    </Ltr>
  );
}
