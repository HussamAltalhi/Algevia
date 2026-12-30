// A word running through a finite automaton.
import { useState } from 'react';
import { Field, Select, useT } from '../kit.tsx';
import { DFAS, runDfa } from '../../viz/models.ts';
import { useDrawnWidth } from './drawn.ts';
import { SERIES } from './Plot.tsx';
import { ExprInput, Note } from './controls.tsx';

export default function AutomatonTool({ start }: { start: { id: string; w: string } }) {
  const t = useT();
  const [id, setId] = useState(start.id);
  const [w, setW] = useState(start.w);
  const [step, setStep] = useState<number | null>(null);
  const d = DFAS.find((x) => x.id === id)!;
  const run = runDfa(d, w);
  const k = step === null || !run ? (run ? run.length - 1 : 0) : Math.min(step, run.length - 1);
  const cur = run ? run[k] : 0;
  const [box, W] = useDrawnWidth(500);
  const left = W < 420 ? 54 : 70;
  const pos = Array.from({ length: d.states }, (_, i) => ({
    x: left + (i * (W - 2 * left)) / Math.max(1, d.states - 1),
    y: 110,
  }));
  const edges: { from: number; to: number; label: string }[] = [];
  d.delta.forEach(([na, nb], q) => {
    if (na === nb) edges.push({ from: q, to: na, label: 'a, b' });
    else {
      edges.push({ from: q, to: na, label: 'a' });
      edges.push({ from: q, to: nb, label: 'b' });
    }
  });
  return (
    <div className="flex flex-col gap-2">
      <div className="grid gap-2 sm:grid-cols-3">
        <Field label={t('viz.disc.language')}>
          <Select
            value={id}
            onChange={(e) => {
              setId(e.target.value);
              setStep(null);
            }}
            data-testid="dfa-id"
          >
            {DFAS.map((x) => (
              <option key={x.id} value={x.id}>
                {t(`viz.dfa.${x.id}`)}
              </option>
            ))}
          </Select>
        </Field>
        <ExprInput
          label="w ="
          value={w}
          onChange={(v) => {
            setW(v.slice(0, 24));
            setStep(null);
          }}
          error={run ? '' : t('viz.disc.abOnly')}
          testid="dfa-w"
        />
        {run && (
          <Field label={t('viz.disc.step', { k, n: run.length - 1 })}>
            <input
              type="range"
              min={0}
              max={run.length - 1}
              value={k}
              onChange={(e) => setStep(Number(e.target.value))}
              data-testid="dfa-step"
              dir="ltr"
            />
          </Field>
        )}
      </div>
      <svg
        ref={box}
        viewBox={`0 0 ${W} 220`}
        className="h-auto w-full max-w-2xl rounded-md border border-line bg-surface"
        style={{ direction: 'ltr' }}
        role="img"
        aria-label={t('viz.disc.automaton')}
        data-testid="dfa-svg"
      >
        <defs>
          <marker id="d-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0,0 L10,5 L0,10 z" fill="rgb(var(--sub))" />
          </marker>
        </defs>
        <line x1={left - 50} y1={110} x2={left - 24} y2={110} stroke="rgb(var(--sub))" markerEnd="url(#d-arrow)" />
        {edges.map((e, i) => {
          const a = pos[e.from];
          const b = pos[e.to];
          if (e.from === e.to)
            return (
              <g key={i}>
                <path
                  d={`M${a.x - 10},${a.y - 20} C${a.x - 30},${a.y - 70} ${a.x + 30},${a.y - 70} ${a.x + 10},${a.y - 20}`}
                  fill="none"
                  stroke="rgb(var(--sub))"
                  markerEnd="url(#d-arrow)"
                />
                <text x={a.x} y={a.y - 66} textAnchor="middle" fontSize={13} fill="rgb(var(--ink))">
                  {e.label}
                </text>
              </g>
            );
          const forward = e.to > e.from;
          const bend = forward ? -1 : 1;
          const mx = (a.x + b.x) / 2;
          const my = a.y + bend * (30 + 12 * Math.abs(e.to - e.from));
          const dx = b.x - a.x;
          const off = Math.sign(dx) * 22;
          return (
            <g key={i}>
              <path
                d={`M${a.x + off * 0.7},${a.y + bend * 14} Q${mx},${my} ${b.x - off * 0.7},${b.y + bend * 14}`}
                fill="none"
                stroke="rgb(var(--sub))"
                markerEnd="url(#d-arrow)"
              />
              <text
                x={mx}
                y={(a.y + b.y) / 4 + bend * 7 + my / 2 + bend * 12 + 4}
                textAnchor="middle"
                fontSize={13}
                fill="rgb(var(--ink))"
                paintOrder="stroke"
                stroke="rgb(var(--surface))"
                strokeWidth={4}
              >
                {e.label}
              </text>
            </g>
          );
        })}
        {pos.map((p, q) => (
          <g key={q}>
            <circle
              cx={p.x}
              cy={p.y}
              r={22}
              fill={q === cur ? SERIES[0] : 'rgb(var(--muted))'}
              stroke="rgb(var(--sub))"
              strokeWidth={1.5}
            />
            {d.accept.includes(q) && (
              <circle
                cx={p.x}
                cy={p.y}
                r={17}
                fill="none"
                stroke={q === cur ? 'rgb(var(--surface))' : 'rgb(var(--sub))'}
                strokeWidth={1.5}
              />
            )}
            <text
              x={p.x}
              y={p.y + 5}
              textAnchor="middle"
              fontSize={14}
              fontWeight={600}
              fill={q === cur ? 'rgb(var(--surface))' : 'rgb(var(--ink))'}
            >
              q{q}
            </text>
          </g>
        ))}
      </svg>
      {run && (
        <div className="text-sm" data-testid="dfa-result">
          <p dir="ltr" className="font-mono">
            {run.map((q, i) => (
              <span key={i} className={i === k ? 'font-bold underline' : ''}>
                q{q}
                {i < w.length ? ` —${w[i]}→ ` : ''}
              </span>
            ))}
          </p>
          <p className="font-semibold">
            {d.accept.includes(run[run.length - 1]) ? t('viz.disc.accepted') : t('viz.disc.rejected')}
          </p>
          <Note>{t('viz.disc.dfaNote')}</Note>
        </div>
      )}
    </div>
  );
}
