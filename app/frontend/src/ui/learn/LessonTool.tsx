// The small interactive examples inside lessons (src/learn/tools.ts). They reuse the plane, the expression parser and the
// Boolean parser of the laboratories; the full laboratories stay on their own page.
import { useMemo, useState } from 'react';
import { readTool, type PlotPreset, type ToolPreset } from '../../learn/tools.ts';
import { compile, toTex } from '../../viz/expr.ts';
import { det2, evalBool, type BExpr, type M2 } from '../../viz/models.ts';
import { fmt, samplePieces } from '../../viz/numeric.ts';
import { boolVars } from '../../viz/models.ts';
import { Btn, Field, NumInput, useT } from '../kit.tsx';
import { MathTex } from '../math.tsx';
import { TableFrame } from '../parts.tsx';
import { Plot, SERIES } from '../viz/Plot.tsx';

const neg = (v: number) => fmt(v).replace('−', '-');

function Matrix2({ m }: { m: M2 }) {
  const t = useT();
  const [v, setV] = useState<M2>(m);
  const [a, b, c, d] = v;
  const det = det2(v);
  const lim = Math.max(3, ...[a, c, a + c, b, d, b + d].map(Math.abs)) + 1;
  return (
    <div className="grid items-start gap-4 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
      <div className="flex flex-col gap-3">
        <div className="grid w-fit grid-cols-2 gap-2" dir="ltr" role="group" aria-label={t('learn.tool.matrix')}>
          {v.map((x, i) => (
            <NumInput
              key={i}
              min={-9}
              max={9}
              value={x}
              onValue={(n) => setV(v.map((y, j) => (j === i ? n : y)) as M2)}
              aria-label={'abcd'[i]}
              data-testid={`m2-${'abcd'[i]}`}
              className="w-16 px-2 py-1.5 text-center tabular-nums"
            />
          ))}
        </div>
        <div data-testid="m2-det" data-det={det} aria-live="polite">
          <MathTex tex={`\\det = (${a})(${d}) - (${b})(${c}) = ${det}`} />
        </div>
        <p className="text-sm text-sub">
          {t(det === 0 ? 'learn.tool.flat' : det > 0 ? 'learn.tool.area' : 'learn.tool.areaTurned', {
            n: Math.abs(det),
          })}
        </p>
        <Btn variant="ghost" onClick={() => setV(m)} className="w-fit">
          {t('learn.tool.reset')}
        </Btn>
      </div>
      <Plot
        view={{ x0: -lim, x1: lim, y0: -lim, y1: lim }}
        equal
        regions={[
          {
            pts: [
              { x: 0, y: 0 },
              { x: a, y: b },
              { x: a + c, y: b + d },
              { x: c, y: d },
            ],
            color: det < 0 ? SERIES[1] : SERIES[0],
            opacity: 0.22,
          },
        ]}
        arrows={[
          { from: { x: 0, y: 0 }, to: { x: a, y: b }, color: SERIES[0], label: '(a, b)' },
          { from: { x: 0, y: 0 }, to: { x: c, y: d }, color: SERIES[1], label: '(c, d)' },
        ]}
        label={t('learn.tool.parallelogram')}
      />
    </div>
  );
}

function PlotTool({ p }: { p: PlotPreset }) {
  const t = useT();
  const start = () => Object.fromEntries(p.params.map((q) => [q.name, q.value]));
  const [env, setEnv] = useState(start);
  const f = useMemo(() => compile(p.node), [p.node]);
  const at = (x: number) => f(x, env);
  const pieces = samplePieces((x) => at(x), p.x[0], p.x[1], 400, p.y[1] - p.y[0]);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-4">
        <MathTex tex={`y = ${toTex(p.node)}`} />
        {p.params.map((q) => (
          <Field key={q.name} label={`${q.name} = ${neg(env[q.name])}`} className="w-36">
            <input
              type="range"
              dir="ltr"
              min={q.min}
              max={q.max}
              step={(q.max - q.min) / 40}
              value={env[q.name]}
              data-testid={`plot-${q.name}`}
              onChange={(e) => setEnv({ ...env, [q.name]: Number(e.target.value) })}
            />
          </Field>
        ))}
        {p.params.length > 0 && (
          <Btn variant="ghost" onClick={() => setEnv(start())} data-testid="plot-reset">
            {t('learn.tool.reset')}
          </Btn>
        )}
      </div>
      <Plot
        view={{ x0: p.x[0], x1: p.x[1], y0: p.y[0], y1: p.y[1] }}
        curves={[{ pieces, color: SERIES[0], width: 2 }]}
        hover={(x) => [{ label: 'y', color: SERIES[0], value: fmt(at(x)) }]}
        label={t('learn.tool.curve', { f: `y = ${p.src}` })}
      />
    </div>
  );
}

function Truth({ exprs }: { exprs: { src: string; e: BExpr }[] }) {
  const t = useT();
  const vars = [...new Set(exprs.flatMap((x) => boolVars(x.e)))].sort();
  const [on, setOn] = useState<Record<string, number>>(() => Object.fromEntries(vars.map((v) => [v, 0])));
  const rows = Array.from({ length: 2 ** vars.length }, (_, i) =>
    Object.fromEntries(vars.map((v, j) => [v, (i >> (vars.length - 1 - j)) & 1])),
  );
  const cell = 'border border-line px-3 py-1 text-center';
  return (
    <div className="flex flex-col gap-3" dir="ltr">
      <div className="flex flex-wrap gap-2">
        {vars.map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={on[v] === 1}
            onClick={() => setOn({ ...on, [v]: 1 - on[v] })}
            data-testid={`truth-${v}`}
            className={`focus-ring code rounded-md border px-3 py-1.5 ${on[v] ? 'border-accent bg-accent text-accent-ink' : 'border-control bg-surface'}`}
          >
            {`${v} = ${on[v]}`}
          </button>
        ))}
      </div>
      <TableFrame label={t('learn.tool.truth')}>
        <table className="text-sm tabular-nums">
          <thead className="bg-muted">
            <tr>
              {[...vars, ...exprs.map((x) => x.src)].map((h) => (
                <th key={h} scope="col" className={`${cell} code`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const now = vars.every((v) => r[v] === on[v]);
              return (
                <tr key={i} aria-current={now ? 'true' : undefined} className={now ? 'bg-accent/15 font-semibold' : ''}>
                  {vars.map((v) => (
                    <td key={v} className={cell}>
                      {r[v]}
                    </td>
                  ))}
                  {exprs.map((x) => (
                    <td key={x.src} className={cell}>
                      {evalBool(x.e, r)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableFrame>
    </div>
  );
}

export default function LessonTool({ tool, preset }: { tool: string; preset: string }) {
  const p: ToolPreset | null = useMemo(() => readTool(tool, preset), [tool, preset]);
  if (p?.tool === 'matrix2') return <Matrix2 m={p.m} />;
  if (p?.tool === 'plot') return <PlotTool p={p} />;
  if (p?.tool === 'truth') return <Truth exprs={p.exprs} />;
  return null;
}
