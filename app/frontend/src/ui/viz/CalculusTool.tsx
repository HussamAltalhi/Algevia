// Tangent, limit and integral of a typed function.
import { useMemo, useState } from 'react';
import { Field, MathTex, Select, useT } from '../kit.tsx';
import { compile, derivative, toTex } from '../../viz/expr.ts';
import {
  adaptiveSimpson,
  fmt,
  integrate,
  limitTable,
  ruleShapes,
  samplePieces,
  type Pt,
  type Rule,
} from '../../viz/numeric.ts';
import { DASHES, Legend, Plot, SERIES, type Curve, type Dot, type View } from './Plot.tsx';
import { ExprInput, Note, Num, NumInput, ViewControls, X_ONLY, useParsed } from './controls.tsx';

// ------------------------------------------------------------------ calculus
type CalcMode = 'tangent' | 'limit' | 'integral';
const VIEW: View = { x0: -4, x1: 6, y0: -3, y1: 5 };
export interface CalculusStart {
  /** with a start the topic is fixed: a laboratory shows each topic in its own panel */
  mode: CalcMode;
  src: string;
  x0?: number;
  h?: number;
  a?: number;
  b?: number;
  n?: number;
  rule?: Rule;
  view?: View;
}
export default function CalculusTool({ start }: { start?: CalculusStart }) {
  const t = useT();
  const [mode, setMode] = useState<CalcMode>(start?.mode ?? 'tangent');
  const [src, setSrc] = useState(start?.src ?? 'sin(x) + x/2');
  const [x0, setX0] = useState(start?.x0 ?? 1);
  const [h, setH] = useState(start?.h ?? 1);
  const [a, setA] = useState(start?.a ?? 0);
  const [b, setB] = useState(start?.b ?? 3);
  const [n, setN] = useState(start?.n ?? 6);
  const [rule, setRule] = useState<Rule>(start?.rule ?? 'mid');
  const [view, setView] = useState<View>(start?.view ?? VIEW);
  const p = useParsed(src, X_ONLY);
  const f = p.node ? compile(p.node) : null;
  const dNode = useMemo(() => (p.node ? derivative(p.node) : null), [p.node]);
  const df = dNode ? compile(dNode) : null;
  const jump = (view.y1 - view.y0) * 2;
  const curves: Curve[] = f ? [{ pieces: samplePieces(f, view.x0, view.x1, 800, jump), color: SERIES[0] }] : [];
  const dots: Dot[] = [];
  const regions: { pts: Pt[]; color: string }[] = [];
  let panel: React.ReactNode = null;
  if (f && df && mode === 'tangent') {
    const y0 = f(x0);
    const line = (k: number): Pt[] => [view.x0, view.x1].map((x) => ({ x, y: y0 + k * (x - x0) }));
    const m = df(x0);
    const ok = Number.isFinite(y0) && Number.isFinite(m);
    const sec = (f(x0 + h) - y0) / h;
    if (ok) {
      curves.push({
        pieces: [line(m)],
        color: SERIES[1],
        dash: DASHES[1],
      });
      if (Number.isFinite(sec))
        curves.push({
          pieces: [line(sec)],
          color: SERIES[2],
          dash: DASHES[2],
        });
      dots.push({ p: { x: x0, y: y0 }, color: SERIES[1] }, { p: { x: x0 + h, y: f(x0 + h) }, color: SERIES[2] });
    }
    panel = (
      <div className="flex flex-col gap-2 text-sm">
        <MathTex tex={`f'(x) = ${toTex(dNode!)}`} />
        {ok ? (
          <>
            <p data-testid="calc-slope">
              {t('viz.calc.slope')}:{' '}
              <MathTex tex={`f'(${fmt(x0).replace('−', '-')}) \\approx ${fmt(m, 8).replace('−', '-')}`} />
            </p>
            <p>
              {t('viz.calc.tangent')}:{' '}
              <MathTex
                tex={`y \\approx ${fmt(y0).replace('−', '-')} + ${fmt(m).replace('−', '-')}\\,(x - ${fmt(x0).replace('−', '-')})`}
              />
            </p>
            <p>
              {t('viz.calc.secant', { h: fmt(h) })}: {Number.isFinite(sec) && '≈ '}
              <Num v={sec} />
            </p>
          </>
        ) : (
          <p>{t('viz.calc.notDiff')}</p>
        )}
        <Legend
          items={[
            { label: 'f', color: SERIES[0] },
            { label: t('viz.calc.tangentShort'), color: SERIES[1], dash: DASHES[1] },
            { label: t('viz.calc.secantShort'), color: SERIES[2], dash: DASHES[2] },
          ]}
        />
        <Note>{t('viz.calc.tangentMethod')}</Note>
      </div>
    );
  } else if (f && mode === 'limit') {
    const tab = limitTable(f, x0, 6);
    const at = f(x0);
    curves.push({
      pieces: [
        [
          { x: x0, y: view.y0 },
          { x: x0, y: view.y1 },
        ],
      ],
      color: 'rgb(var(--sub))',
      dash: '3 3',
      width: 1,
    });
    const est = tab[tab.length - 1];
    if (Number.isFinite(est.left))
      dots.push({ p: { x: x0, y: est.left }, color: SERIES[0], hollow: !Number.isFinite(at) });
    panel = (
      <div className="flex flex-col gap-2 text-sm">
        <p>
          <MathTex tex={`f(${fmt(x0).replace('−', '-')})`} /> {Number.isFinite(at) ? '≈' : '='}{' '}
          {Number.isFinite(at) ? <Num v={at} /> : t('viz.calc.undefinedHere')}
        </p>
        <div className="relative overflow-x-auto" dir="ltr">
          <table className="w-full tabular-nums" dir="ltr" data-testid="limit-table">
            <thead className="text-sub">
              <tr>
                <th className="px-2 text-start">h</th>
                <th className="px-2 text-end">f(x₀ − h)</th>
                <th className="px-2 text-end">f(x₀ + h)</th>
              </tr>
            </thead>
            <tbody>
              {tab.map((r) => (
                <tr key={r.h}>
                  <td className="px-2">{fmt(r.h)}</td>
                  <td className="px-2 text-end">{fmt(r.left, 10)}</td>
                  <td className="px-2 text-end">{fmt(r.right, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Note>{t('viz.calc.limitMethod')}</Note>
      </div>
    );
  } else if (f && mode === 'integral') {
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const nn = rule === 'simpson' && n % 2 ? n + 1 : n;
    const approx = integrate(f, a, b, nn, rule);
    const ref = adaptiveSimpson(f, a, b);
    for (const s of ruleShapes(f, lo, hi, Math.min(nn, 400), rule === 'simpson' ? 'trapezoid' : rule))
      if (s.every((q) => Number.isFinite(q.y))) regions.push({ pts: s, color: SERIES[1] });
    panel = (
      <div className="flex flex-col gap-2 text-sm">
        <MathTex tex={`\\int_{${fmt(a).replace('−', '-')}}^{${fmt(b).replace('−', '-')}} f(x)\\,dx`} />
        <p data-testid="integral-approx">
          {t(`viz.rule.${rule}`)} (n = {nn}): {Number.isFinite(approx) && '≈ '}
          <Num v={approx} />
        </p>
        <p data-testid="integral-ref">
          {t('viz.calc.reference')}:{' '}
          {Number.isFinite(ref) ? (
            <>
              ≈ <Num v={ref} />
            </>
          ) : (
            t('viz.calc.noReference')
          )}
        </p>
        {Number.isFinite(ref) && Number.isFinite(approx) && (
          <p>
            {t('viz.calc.error')}: ≈ <Num v={approx - ref} />
          </p>
        )}
        <Note>{t(rule === 'simpson' ? 'viz.calc.simpsonNote' : 'viz.calc.integralMethod')}</Note>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-2 sm:grid-cols-3">
        {!start && (
          <Field label={t('viz.calc.mode')}>
            <Select value={mode} onChange={(e) => setMode(e.target.value as CalcMode)} data-testid="calc-mode">
              {(['tangent', 'limit', 'integral'] as const).map((m) => (
                <option key={m} value={m}>
                  {t(`viz.calc.${m}Mode`)}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <div className="sm:col-span-2">
          <ExprInput label="f(x) =" value={src} onChange={setSrc} error={p.error} testid="calc-f" />
        </div>
      </div>
      {mode !== 'integral' ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <NumInput label="x₀" value={x0} onChange={setX0} testid="calc-x0" />
          {mode === 'tangent' && (
            <Field label={`h = ${fmt(h)}`} className="col-span-1 sm:col-span-3">
              <input
                type="range"
                min={-2}
                max={0.3}
                step={0.01}
                value={Math.log10(h)}
                onChange={(e) => setH(+(10 ** Number(e.target.value)).toPrecision(3))}
              />
            </Field>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <NumInput label="a" value={a} onChange={setA} testid="int-a" />
          <NumInput label="b" value={b} onChange={setB} testid="int-b" />
          <NumInput
            label="n"
            value={n}
            step="1"
            onChange={(v) => setN(Math.max(1, Math.min(1000, Math.round(v))))}
            testid="int-n"
          />
          <Field label={t('viz.calc.rule')}>
            <Select value={rule} onChange={(e) => setRule(e.target.value as Rule)} data-testid="int-rule">
              {(['left', 'right', 'mid', 'trapezoid', 'simpson'] as const).map((r) => (
                <option key={r} value={r}>
                  {t(`viz.rule.${r}`)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}
      <ViewControls view={view} setView={setView} reset={() => setView(start?.view ?? VIEW)} />
      <Plot
        view={view}
        curves={curves}
        regions={regions}
        dots={dots}
        label={t('viz.tool.calculus')}
        hover={f ? (x) => [{ label: 'f(x)', color: SERIES[0], value: fmt(f(x), 6) }] : undefined}
      />
      {panel}
    </div>
  );
}
