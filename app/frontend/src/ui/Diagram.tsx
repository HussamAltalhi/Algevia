// Algevia 3.5 Release P (D-78): a question's graph or state-machine diagram (src/core/diagram.ts), drawn as SVG in
// the page's own colours (currentColor), left to right in both languages. QuestionTex shows a question's formula
// and, when its data carries one, the diagram under it.
import { useId } from 'react';
import type { Exercise } from '../core/types.ts';
import { circleLayout, readDiagram, type Diagram } from '../core/diagram.ts';
import { MathTex, useT } from './kit.tsx';

const R = 17; // vertex radius
const SIZE = 300;

/** the point on the segment from a towards b at distance d from a */
const toward = (a: [number, number], b: [number, number], d: number): [number, number] => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [a[0] + ((b[0] - a[0]) * d) / len, a[1] + ((b[1] - a[1]) * d) / len];
};

export function DiagramView({ d }: { d: Diagram }) {
  const t = useT();
  const arrow = `dg-${useId().replace(/:/g, '')}`;
  const names = d.kind === 'graph' ? d.nodes : d.states;
  const pos = circleLayout(names.length, SIZE);
  const directed = d.kind === 'fsm' || d.directed;
  const pairs = new Set(d.edges.map(([a, b]) => `${a}>${b}`));
  const label =
    d.kind === 'graph'
      ? t('diagram.graph', { n: names.length, m: d.edges.length })
      : t('diagram.fsm', { n: names.length, m: d.edges.length });
  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      className="mt-2 w-full max-w-xs text-ink"
      role="img"
      aria-label={label}
      data-testid="question-diagram"
      data-kind={d.kind}
    >
      <defs>
        <marker id={arrow} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" fill="currentColor" />
        </marker>
      </defs>
      {d.edges.map(([a, b, lab], i) => {
        if (a === b) {
          // self-loop above the vertex
          const [x, y] = pos[a];
          return (
            <g key={i}>
              <path
                d={`M${x - 8},${y - R + 2} C${x - 26},${y - R - 30} ${x + 26},${y - R - 30} ${x + 8},${y - R + 2}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                markerEnd={`url(#${arrow})`}
              />
              {lab && (
                <text x={x} y={y - R - 26} textAnchor="middle" className="fill-current text-[11px]">
                  {lab}
                </text>
              )}
            </g>
          );
        }
        // a pair with arrows both ways bends each arrow to its own side
        const bend = directed && pairs.has(`${b}>${a}`) ? 18 : 0;
        const p = toward(pos[a], pos[b], R);
        const q = toward(pos[b], pos[a], R + (directed ? 2 : 0));
        const mx = (p[0] + q[0]) / 2;
        const my = (p[1] + q[1]) / 2;
        const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        const nx = (-(q[1] - p[1]) / len) * bend;
        const ny = ((q[0] - p[0]) / len) * bend;
        const lx = mx + nx + (-(q[1] - p[1]) / len) * 9;
        const ly = my + ny + ((q[0] - p[0]) / len) * 9;
        return (
          <g key={i}>
            <path
              d={`M${p[0]},${p[1]} Q${mx + 2 * nx},${my + 2 * ny} ${q[0]},${q[1]}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              markerEnd={directed ? `url(#${arrow})` : undefined}
            />
            {lab && (
              <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" className="fill-current text-[11px]">
                {lab}
              </text>
            )}
          </g>
        );
      })}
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
    </svg>
  );
}

/** A question's formula and, when its data carries one, its diagram. */
export function QuestionTex({ ex, display = false }: { ex: Pick<Exercise, 'question' | 'data'>; display?: boolean }) {
  const d = readDiagram(ex.data);
  return (
    <>
      <MathTex tex={ex.question.latex} display={display} />
      {d && <DiagramView d={d} />}
    </>
  );
}
