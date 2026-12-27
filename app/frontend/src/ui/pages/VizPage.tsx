// Algevia 3.0 Release E (D-63, D-67): Graphing & Visualisation. Five tools — functions, calculus, linear algebra,
// probability, discrete mathematics — that draw the actual mathematics: curves are sampled from the parsed
// expression, derivatives are symbolic, integrals show exactly the rectangles they sum, probabilities are exact
// fractions beside a seeded simulation, and graph/logic/automaton results come from the algorithms themselves.
// Nothing typed is ever executed as code (src/viz/expr.ts). Everything works offline.
import { useCallback, useMemo, useState } from 'react';
import { Btn, Card, Field, MathTex, Select, useT } from '../kit.tsx';
import { ChartFrame, FieldError, PageHeader, Tabs } from '../parts.tsx';
import { ExprError, compile, derivative, parse, toTex, type Node } from '../../viz/expr.ts';
import {
  adaptiveSimpson,
  fmt,
  integrate,
  limitTable,
  roots,
  domainOver,
  ruleShapes,
  samplePieces,
  type DomainPiece,
  type Pt,
  type Rule,
} from '../../viz/numeric.ts';
import {
  BoolError,
  DFAS,
  GraphError,
  angleDeg,
  apply,
  bfs,
  cross,
  describe,
  det2,
  dfs,
  dijkstra,
  distribution,
  dot,
  eigen2,
  exactEvent,
  exactMoments,
  fracTex,
  mul2,
  norm,
  parseBool,
  parseGraph,
  runDfa,
  simulateTrials,
  truthTable,
  type Experiment,
  type M2,
  type V2,
} from '../../viz/models.ts';
import { DASHES, Legend, Plot, SERIES, type Arrow, type Curve, type Dot, type View } from '../viz/Plot.tsx';
import Circuit from '../viz/Circuit.tsx';
import Distributions from '../viz/Distributions.tsx';
import Vectors3D from '../viz/Vectors3D.tsx';
import { VIZ_TOOLS, type VizTool } from '../viz/tools.ts';
import { useHashChoice } from '../useHashParam.ts';

const PARAMS = ['a', 'b', 'c'] as const;
const X_ONLY = ['x'];

function NumInput({
  label,
  value,
  onChange,
  step = 'any',
  testid,
  className = '',
  aria,
}: {
  label: string;
  aria?: string;
  value: number;
  onChange: (v: number) => void;
  step?: string;
  testid?: string;
  className?: string;
}) {
  const [text, setText] = useState(String(value));
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setText(String(value));
  }
  return (
    <Field label={label} className={className}>
      <input
        type="number"
        inputMode="decimal"
        step={step}
        dir="ltr"
        value={text}
        data-testid={testid}
        aria-label={aria}
        onChange={(e) => {
          setText(e.target.value);
          if (e.target.value.trim() !== '' && Number.isFinite(Number(e.target.value))) {
            setLast(Number(e.target.value));
            onChange(Number(e.target.value));
          }
        }}
        className="focus-ring w-full min-w-0 rounded-md border border-control bg-surface px-2 py-1.5 text-sm tabular-nums"
      />
    </Field>
  );
}

/** Parse with the error turned into a bilingual message (code and position). */
function useParsed(src: string, vars: readonly string[]) {
  const t = useT();
  return useMemo(() => {
    if (!src.trim()) return { node: null as Node | null, error: '' };
    try {
      return { node: parse(src, vars), error: '' };
    } catch (e) {
      if (e instanceof ExprError)
        return { node: null, error: t(`viz.err.${e.code}`, { pos: e.pos + 1, name: e.detail }) };
      throw e;
    }
  }, [src, vars, t]);
}

function ExprInput({
  label,
  value,
  onChange,
  error,
  testid,
  color,
  dash,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error: string;
  testid: string;
  color?: string;
  dash?: string;
}) {
  return (
    <Field label={label}>
      <span className="flex items-center gap-2" dir="ltr">
        {color && (
          <svg width="22" height="8" aria-hidden="true" className="shrink-0">
            <line x1="1" x2="21" y1="4" y2="4" stroke={color} strokeWidth="2.5" strokeDasharray={dash || undefined} />
          </svg>
        )}
        <input
          type="text"
          dir="ltr"
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          maxLength={160}
          value={value}
          data-testid={testid}
          aria-invalid={!!error}
          onChange={(e) => onChange(e.target.value)}
          className={`focus-ring w-full min-w-0 rounded-md border bg-surface px-2 py-1.5 font-mono text-sm ${error ? 'border-danger' : 'border-control'}`}
        />
      </span>
      {error && <FieldError testId={`${testid}-error`}>{error}</FieldError>}
    </Field>
  );
}

function ViewControls({ view, setView, reset }: { view: View; setView: (v: View) => void; reset: () => void }) {
  const t = useT();
  const set = (k: keyof View) => (v: number) => {
    const next = { ...view, [k]: v };
    if (next.x1 > next.x0 && next.y1 > next.y0 && next.x1 - next.x0 <= 1e6 && next.y1 - next.y0 <= 1e6) setView(next);
  };
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      <NumInput label={t('viz.xmin')} value={view.x0} onChange={set('x0')} />
      <NumInput label={t('viz.xmax')} value={view.x1} onChange={set('x1')} />
      <NumInput label={t('viz.ymin')} value={view.y0} onChange={set('y0')} />
      <NumInput label={t('viz.ymax')} value={view.y1} onChange={set('y1')} />
      <div className="flex items-end">
        <Btn onClick={reset}>{t('viz.resetView')}</Btn>
      </div>
    </div>
  );
}

const Note = ({ children }: { children: React.ReactNode }) => (
  <p className="text-xs text-sub" data-testid="viz-note">
    {children}
  </p>
);
const Num = ({ v }: { v: number }) => (
  <span dir="ltr" className="tabular-nums">
    {fmt(v)}
  </span>
);

// ------------------------------------------------------------------ functions and equations
const DEFAULT_VIEW: View = { x0: -6, x1: 6, y0: -4, y1: 4 };
/** Interval notation for one piece of a domain; an end cut by the edge of the view is followed by ⋯ (Release Q). */
const intervalText = (p: DomainPiece) =>
  `${p.closedLo ? '[' : '('}${p.edgeLo ? '⋯' : ''}${fmt(p.lo)}, ${fmt(p.hi)}${p.edgeHi ? '⋯' : ''}${p.closedHi ? ']' : ')'}`;

function FunctionsTool() {
  const t = useT();
  const vars = useMemo(() => ['x', ...PARAMS], []);
  const [srcs, setSrcs] = useState(['x^2 - 2', 'sin(x)', '']);
  const [params, setParams] = useState<Record<string, number>>({ a: 1, b: 0, c: 0 });
  const [view, setView] = useState(DEFAULT_VIEW);
  const p0 = useParsed(srcs[0], vars);
  const p1 = useParsed(srcs[1], vars);
  const p2 = useParsed(srcs[2], vars);
  const parsed = [p0, p1, p2];
  const names = ['f', 'g', 'h'];
  const usedParams = PARAMS.filter((p) => srcs.some((s) => new RegExp(`(^|[^A-Za-z])${p}([^A-Za-z]|$)`).test(s)));
  const fns = parsed.map((p) => (p.node ? (x: number) => compile(p.node!)(x, params) : null));
  const jump = (view.y1 - view.y0) * 2;
  const curves: Curve[] = fns.flatMap((f, i) =>
    f ? [{ pieces: samplePieces(f, view.x0, view.x1, 800, jump), color: SERIES[i], dash: DASHES[i] }] : [],
  );
  const facts = useMemo(() => {
    const out: { key: string; label: string; pts: Pt[] }[] = [];
    fns.forEach((f, i) => {
      if (!f) return;
      out.push({
        key: `r${i}`,
        label: t('viz.fn.roots', { f: names[i] }),
        pts: roots(f, view.x0, view.x1).map((x) => ({ x, y: 0 })),
      });
      const y = f(0);
      if (Number.isFinite(y) && view.x0 <= 0 && view.x1 >= 0)
        out.push({ key: `y${i}`, label: t('viz.fn.yint', { f: names[i] }), pts: [{ x: 0, y }] });
    });
    for (let i = 0; i < 3; i++)
      for (let j = i + 1; j < 3; j++) {
        const f = fns[i];
        const g = fns[j];
        if (!f || !g) continue;
        out.push({
          key: `i${i}${j}`,
          label: t('viz.fn.meet', { f: names[i], g: names[j] }),
          pts: roots((x) => f(x) - g(x), view.x0, view.x1).map((x) => ({ x, y: f(x) })),
        });
      }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [srcs, params, view, t]);
  const range = fns.map((f) => {
    if (!f) return null;
    let lo = Infinity;
    let hi = -Infinity;
    let undef = 0;
    for (let i = 0; i <= 800; i++) {
      const y = f(view.x0 + ((view.x1 - view.x0) * i) / 800);
      if (!Number.isFinite(y)) undef++;
      else {
        lo = Math.min(lo, y);
        hi = Math.max(hi, y);
      }
    }
    return { lo, hi, undef };
  });
  const domains = fns.map((f) => (f ? domainOver(f, view.x0, view.x1, 800, jump) : null));
  const dots: Dot[] = facts.flatMap((f) =>
    f.pts.map((p) => ({ p, color: 'rgb(var(--ink))', hollow: f.key.startsWith('y') })),
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <ExprInput
            key={i}
            label={`${names[i]}(x) =`}
            value={srcs[i]}
            onChange={(v) => setSrcs((s) => s.map((x, k) => (k === i ? v : x)))}
            error={parsed[i].error}
            testid={`fn-${names[i]}`}
            color={SERIES[i]}
            dash={DASHES[i]}
          />
        ))}
      </div>
      <Note>{t('viz.fn.syntax')}</Note>
      {usedParams.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-3">
          {usedParams.map((p) => (
            <Field key={p} label={`${p} = ${fmt(params[p])}`}>
              <input
                type="range"
                min={-5}
                max={5}
                step={0.1}
                value={params[p]}
                onChange={(e) => setParams((x) => ({ ...x, [p]: Number(e.target.value) }))}
                data-testid={`param-${p}`}
              />
            </Field>
          ))}
        </div>
      )}
      <ViewControls view={view} setView={setView} reset={() => setView(DEFAULT_VIEW)} />
      <Plot
        view={view}
        curves={curves}
        dots={dots}
        label={t('viz.tool.functions')}
        hover={(x) =>
          fns.flatMap((f, i) => (f ? [{ label: `${names[i]}(x)`, color: SERIES[i], value: fmt(f(x), 5) }] : []))
        }
      />
      <Legend
        items={parsed.flatMap((p, i) =>
          p.node
            ? [{ label: <MathTex tex={`${names[i]}(x) = ${toTex(p.node)}`} />, color: SERIES[i], dash: DASHES[i] }]
            : [],
        )}
      />
      <div className="grid gap-3 md:grid-cols-2">
        <Card title={t('viz.fn.points')}>
          <ul className="flex flex-col gap-1 text-sm" data-testid="fn-facts">
            {facts.map((f) => (
              <li key={f.key}>
                <span className="text-sub">{f.label}: </span>
                {f.pts.length ? (
                  <span dir="ltr" className="tabular-nums">
                    {f.pts.map((p) => (f.key.startsWith('r') ? fmt(p.x) : `(${fmt(p.x)}, ${fmt(p.y)})`)).join(';  ')}
                  </span>
                ) : (
                  t('viz.none')
                )}
              </li>
            ))}
          </ul>
        </Card>
        <Card title={t('viz.fn.rangeTitle')}>
          <ul className="flex flex-col gap-2 text-sm" data-testid="fn-domain">
            {range.map((r, i) => {
              const d = domains[i];
              if (!r || !d) return null;
              return (
                <li key={i} data-testid={`fn-domain-${names[i]}`}>
                  <div>
                    <span className="text-sub">
                      {t('viz.fn.domain')} {names[i]}:{' '}
                    </span>
                    {d.pieces.length ? (
                      <span dir="ltr" className="tabular-nums" data-testid={`fn-domain-${names[i]}-set`}>
                        {d.pieces.map(intervalText).join(' ∪ ')}
                      </span>
                    ) : (
                      t('viz.none')
                    )}
                  </div>
                  <div>
                    <span className="text-sub">
                      {t('viz.fn.range')} {names[i]}:{' '}
                    </span>
                    {Number.isFinite(r.lo) ? (
                      <span dir="ltr" className="tabular-nums">
                        [{fmt(r.lo)}, {fmt(r.hi)}]
                      </span>
                    ) : (
                      t('viz.none')
                    )}
                    {r.undef > 0 && <span className="text-sub"> · {t('viz.fn.undefinedPart')}</span>}
                  </div>
                  {d.poles.length > 0 && (
                    <div>
                      <span className="text-sub">{t('viz.fn.asymptotes')}: </span>
                      <span dir="ltr" className="tabular-nums" data-testid={`fn-poles-${names[i]}`}>
                        {d.poles.map((x) => `x ≈ ${fmt(x)}`).join(';  ')}
                      </span>
                    </div>
                  )}
                  {d.jumps.length > 0 && (
                    <div>
                      <span className="text-sub">{t('viz.fn.jumps')}: </span>
                      <span dir="ltr" className="tabular-nums">
                        {d.jumps.map((x) => `x ≈ ${fmt(x)}`).join(';  ')}
                      </span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <Note>{t('viz.fn.domainNote')}</Note>
        </Card>
      </div>
      <Note>{t('viz.fn.method')}</Note>
    </div>
  );
}

// ------------------------------------------------------------------ calculus
type CalcMode = 'tangent' | 'limit' | 'integral';
function CalculusTool() {
  const t = useT();
  const [mode, setMode] = useState<CalcMode>('tangent');
  const [src, setSrc] = useState('sin(x) + x/2');
  const [x0, setX0] = useState(1);
  const [h, setH] = useState(1);
  const [a, setA] = useState(0);
  const [b, setB] = useState(3);
  const [n, setN] = useState(6);
  const [rule, setRule] = useState<Rule>('mid');
  const [view, setView] = useState<View>({ x0: -4, x1: 6, y0: -3, y1: 5 });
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
    const m = df(x0);
    const ok = Number.isFinite(y0) && Number.isFinite(m);
    const sec = (f(x0 + h) - y0) / h;
    if (ok) {
      curves.push({
        pieces: [
          [
            { x: view.x0, y: y0 + m * (view.x0 - x0) },
            { x: view.x1, y: y0 + m * (view.x1 - x0) },
          ],
        ],
        color: SERIES[1],
        dash: DASHES[1],
      });
      if (Number.isFinite(sec))
        curves.push({
          pieces: [
            [
              { x: view.x0, y: y0 + sec * (view.x0 - x0) },
              { x: view.x1, y: y0 + sec * (view.x1 - x0) },
            ],
          ],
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
              {t('viz.calc.slope')}: <MathTex tex={`f'(${fmt(x0)}) = ${fmt(m, 8).replace('−', '-')}`} />
            </p>
            <p>
              {t('viz.calc.tangent')}:{' '}
              <MathTex
                tex={`y = ${fmt(y0).replace('−', '-')} + ${fmt(m).replace('−', '-')}\\,(x - ${fmt(x0).replace('−', '-')})`}
              />
            </p>
            <p>
              {t('viz.calc.secant', { h: fmt(h) })}: <Num v={sec} />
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
          <MathTex tex={`f(${fmt(x0).replace('−', '-')})`} /> ={' '}
          {Number.isFinite(at) ? <Num v={at} /> : t('viz.calc.undefinedHere')}
        </p>
        <table className="tabular-nums" dir="ltr" data-testid="limit-table">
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
          {t(`viz.rule.${rule}`)} (n = {nn}): <Num v={approx} />
        </p>
        <p data-testid="integral-ref">
          {t('viz.calc.reference')}: {Number.isFinite(ref) ? <Num v={ref} /> : t('viz.calc.noReference')}
        </p>
        {Number.isFinite(ref) && Number.isFinite(approx) && (
          <p>
            {t('viz.calc.error')}: <Num v={approx - ref} />
          </p>
        )}
        <Note>{t(rule === 'simpson' ? 'viz.calc.simpsonNote' : 'viz.calc.integralMethod')}</Note>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-2 sm:grid-cols-3">
        <Field label={t('viz.calc.mode')}>
          <Select value={mode} onChange={(e) => setMode(e.target.value as CalcMode)} data-testid="calc-mode">
            {(['tangent', 'limit', 'integral'] as const).map((m) => (
              <option key={m} value={m}>
                {t(`viz.calc.${m}Mode`)}
              </option>
            ))}
          </Select>
        </Field>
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
      <ViewControls view={view} setView={setView} reset={() => setView({ x0: -4, x1: 6, y0: -3, y1: 5 })} />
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

// ------------------------------------------------------------------ linear algebra
/** A 2×2 matrix (4 values, row by row) or a 2-vector (2 values) as a small grid of number fields. */
function Cells({ values, set, name }: { values: readonly number[]; set: (v: number[]) => void; name: string }) {
  const t = useT();
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="text-sm text-sub">{name}</legend>
      <div className="grid w-40 grid-cols-2 gap-1" dir="ltr">
        {values.map((x, i) => (
          <NumInput
            key={i}
            label=""
            aria={t('viz.lin.entry', { name, i: i + 1 })}
            value={x}
            onChange={(val) => set(values.map((y, k) => (k === i ? val : y)))}
            testid={`${name}-${i}`}
          />
        ))}
      </div>
    </fieldset>
  );
}
function LinearTool() {
  const t = useT();
  const [A, setA] = useState<M2>([2, 1, 1, 2]);
  const [B, setB] = useState<M2>([0, -1, 1, 0]);
  const [u, setU] = useState<V2>([1, 2]);
  const [v, setV] = useState<V2>([3, -1]);
  const e = eigen2(A);
  const AB = mul2(A, B);
  const grid: Curve[] = [];
  for (let k = -4; k <= 4; k++) {
    grid.push({
      pieces: [
        [-6, 6].map((s) => {
          const [x, y] = apply(A, [k, s]);
          return { x, y };
        }),
      ],
      color: 'rgb(var(--control))',
      width: k === 0 ? 1.5 : 0.75,
    });
    grid.push({
      pieces: [
        [-6, 6].map((s) => {
          const [x, y] = apply(A, [s, k]);
          return { x, y };
        }),
      ],
      color: 'rgb(var(--control))',
      width: k === 0 ? 1.5 : 0.75,
    });
  }
  const sq = (
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ] as V2[]
  ).map((p) => {
    const [x, y] = apply(A, p);
    return { x, y };
  });
  const o = { x: 0, y: 0 };
  const P = ([x, y]: V2) => ({ x, y });
  const arrows: Arrow[] = [
    { from: o, to: P(apply(A, [1, 0])), color: SERIES[0], label: 'Ae₁' },
    { from: o, to: P(apply(A, [0, 1])), color: SERIES[0], label: 'Ae₂', dash: '6 3' },
    { from: o, to: P(u), color: SERIES[1], label: 'u' },
    { from: o, to: P(v), color: SERIES[2], label: 'v' },
    { from: P(u), to: P([u[0] + v[0], u[1] + v[1]]), color: SERIES[2], dash: '2 3' },
    { from: o, to: P([u[0] + v[0], u[1] + v[1]]), color: 'rgb(var(--ink))', label: 'u+v', dash: '6 3' },
  ];
  const eigLines: Curve[] = e.real.flatMap(({ vector }) =>
    vector
      ? [
          {
            pieces: [
              [
                { x: -20 * vector[0], y: -20 * vector[1] },
                { x: 20 * vector[0], y: 20 * vector[1] },
              ],
            ],
            color: SERIES[1],
            dash: DASHES[2],
            width: 1.25,
          },
        ]
      : [],
  );
  const tex = (m: M2) =>
    `\\begin{pmatrix}${fmt(m[0])}&${fmt(m[1])}\\\\${fmt(m[2])}&${fmt(m[3])}\\end{pmatrix}`.replace(/−/g, '-');
  const d = det2(A);
  const ang = angleDeg(u, v);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-4">
        <Cells values={A} set={(x) => setA(x as M2)} name="A" />
        <Cells values={B} set={(x) => setB(x as M2)} name="B" />
        <Cells values={u} set={(x) => setU(x as V2)} name="u" />
        <Cells values={v} set={(x) => setV(x as V2)} name="v" />
      </div>
      <Plot
        view={{ x0: -6, x1: 6, y0: -6, y1: 6 }}
        equal
        curves={[...grid, ...eigLines]}
        regions={[{ pts: sq, color: d < 0 ? SERIES[1] : SERIES[0], opacity: 0.22 }]}
        arrows={arrows}
        label={t('viz.tool.linear')}
      />
      <Note>{t('viz.lin.picture')}</Note>
      <div className="grid gap-3 md:grid-cols-2">
        <Card title={t('viz.lin.matrix')}>
          <ul className="flex flex-col gap-1 text-sm" data-testid="lin-facts">
            <li>
              <MathTex tex={`\\det A = ${fmt(d).replace('−', '-')}`} /> —{' '}
              {t(d === 0 ? 'viz.lin.detZero' : d < 0 ? 'viz.lin.detNeg' : 'viz.lin.detPos', { s: fmt(Math.abs(d)) })}
            </li>
            <li>
              <MathTex tex={`\\operatorname{tr} A = ${fmt(A[0] + A[3]).replace('−', '-')}`} />
            </li>
            <li data-testid="lin-eigen">
              {t('viz.lin.eigen')}:{' '}
              {e.complex ? (
                <MathTex tex={`\\lambda = ${fmt(e.complex.re).replace('−', '-')} \\pm ${fmt(e.complex.im)}\\,i`} />
              ) : (
                <MathTex
                  tex={e.real.map((r, i) => `\\lambda_{${i + 1}} = ${fmt(r.lambda).replace('−', '-')}`).join(',\\; ')}
                />
              )}
              {e.complex && <span className="text-sub"> · {t('viz.lin.noRealEigen')}</span>}
            </li>
            <li>
              <MathTex
                tex={`AB = ${tex(AB)},\\; \\det(AB) = ${fmt(det2(AB)).replace('−', '-')} = \\det A \\cdot \\det B`}
              />
            </li>
          </ul>
        </Card>
        <Card title={t('viz.lin.vectors')}>
          <ul className="flex flex-col gap-1 text-sm">
            <li>
              <MathTex tex={`u + v = (${fmt(u[0] + v[0])},\\ ${fmt(u[1] + v[1])})`.replace(/−/g, '-')} />
            </li>
            <li data-testid="lin-dot">
              <MathTex tex={`u \\cdot v = ${fmt(dot(u, v)).replace('−', '-')}`} />
            </li>
            <li>
              <MathTex tex={`|u| = ${fmt(norm(u))},\\; |v| = ${fmt(norm(v))}`} />
              {ang !== null && (
                <>
                  , {t('viz.lin.angle')} <Num v={ang} />°
                </>
              )}
            </li>
            <li>
              <MathTex tex={`(u \\times v)_z = ${fmt(cross(u, v)).replace('−', '-')}`} /> — {t('viz.lin.cross')}
            </li>
            <li>
              <MathTex tex={`Au = (${fmt(apply(A, u)[0])},\\ ${fmt(apply(A, u)[1])})`.replace(/−/g, '-')} />
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ probability
const TRIALS = [10, 100, 1000, 10_000, 100_000];
function ProbabilityTool() {
  const t = useT();
  const [kind, setKind] = useState<'dice' | 'coins'>('dice');
  const [count, setCount] = useState(2);
  const [sides, setSides] = useState(6);
  const [trials, setTrials] = useState(1000);
  const [seed, setSeed] = useState('algevia');
  const [k, setK] = useState(9);
  const [given, setGiven] = useState<number | null>(null);
  const e: Experiment = kind === 'dice' ? { kind, count, sides } : { kind, count };
  const dist = useMemo(() => distribution(e), [kind, count, sides]); // eslint-disable-line react-hooks/exhaustive-deps
  const sim = useMemo(() => simulateTrials(e, trials, seed), [kind, count, sides, trials, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const stats = describe(sim.sums)!;
  const mom = exactMoments(e);
  const observed = dist.values.map((v) => sim.sums.filter((s) => s === v).length);
  const maxP = Math.max(...dist.counts.map((c) => c / dist.total), ...observed.map((o) => o / trials));
  const [hover, setHover] = useState<number | null>(null);
  const firstVals = kind === 'dice' ? Array.from({ length: sides }, (_, i) => i + 1) : [0, 1];
  const inCond = sim.sums.map((_, i) => given === null || sim.firsts[i] === given);
  const nCond = inCond.filter(Boolean).length;
  const hits = sim.sums.filter((s, i) => inCond[i] && s >= k).length;
  const exactP = exactEvent(e, k, given);
  const W = 640;
  const H = 260;
  const bw = (W - 40) / dist.values.length;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Field label={t('viz.prob.experiment')}>
          <Select
            value={kind}
            data-testid="prob-kind"
            onChange={(ev) => {
              const kk = ev.target.value as 'dice' | 'coins';
              setKind(kk);
              setCount(kk === 'dice' ? 2 : 10);
              setK(kk === 'dice' ? 9 : 6);
              setGiven(null);
            }}
          >
            <option value="dice">{t('viz.prob.dice')}</option>
            <option value="coins">{t('viz.prob.coins')}</option>
          </Select>
        </Field>
        <Field label={t('viz.prob.count')}>
          <Select value={count} onChange={(ev) => setCount(Number(ev.target.value))} data-testid="prob-count">
            {Array.from({ length: kind === 'dice' ? 4 : 20 }, (_, i) => i + 1).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </Field>
        {kind === 'dice' && (
          <Field label={t('viz.prob.sides')}>
            <Select value={sides} onChange={(ev) => setSides(Number(ev.target.value))}>
              {[4, 6, 8, 12, 20].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label={t('viz.prob.trials')}>
          <Select value={trials} onChange={(ev) => setTrials(Number(ev.target.value))} data-testid="prob-trials">
            {TRIALS.map((c) => (
              <option key={c} value={c}>
                {c.toLocaleString('en')}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex items-end gap-2">
          <Btn onClick={() => setSeed(Math.random().toString(36).slice(2, 10))} data-testid="prob-rerun">
            {t('viz.prob.rerun')}
          </Btn>
        </div>
      </div>
      <ChartFrame
        label={t('viz.prob.histogram')}
        table={() => ({
          head: [t('viz.prob.value'), t('viz.prob.observedShort'), '%', t('viz.prob.exactShort'), '%'],
          rows: dist.values.map((v, i) => [
            v,
            observed[i],
            fmt((observed[i] / trials) * 100, 4),
            `${dist.counts[i]}/${dist.total}`,
            fmt((dist.counts[i] / dist.total) * 100, 4),
          ]),
        })}
      >
        <div dir="ltr" className="relative">
          <svg
            viewBox={`0 0 ${W} ${H + 24}`}
            className="h-auto w-full rounded-md border border-line bg-surface"
            role="img"
            aria-label={t('viz.prob.histogram')}
            data-testid="histogram"
          >
            <line x1={30} x2={W - 10} y1={H} y2={H} stroke="rgb(var(--sub))" />
            {dist.values.map((v, i) => {
              const x = 30 + i * bw;
              const ph = (observed[i] / trials / maxP) * (H - 20);
              const ex = (dist.counts[i] / dist.total / maxP) * (H - 20);
              return (
                <g key={v} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
                  <rect x={x} y={0} width={bw} height={H} fill="transparent" />
                  <rect
                    x={x + 1}
                    y={H - ph}
                    width={Math.max(1, bw - 2)}
                    height={ph}
                    rx={Math.min(4, bw / 4)}
                    fill={SERIES[0]}
                    opacity={hover === null || hover === i ? 0.85 : 0.45}
                  />
                  <line x1={x + 2} x2={x + bw - 2} y1={H - ex} y2={H - ex} stroke={SERIES[1]} strokeWidth={2.5} />
                  {(dist.values.length <= 25 || i % Math.ceil(dist.values.length / 20) === 0) && (
                    <text x={x + bw / 2} y={H + 16} textAnchor="middle" fontSize={11} fill="rgb(var(--sub))">
                      {v}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          {hover !== null && (
            <div className="pointer-events-none absolute end-2 top-2 rounded-md border border-line bg-surface/95 px-2 py-1 text-xs tabular-nums shadow-sm">
              <div>
                {t('viz.prob.value')} = {dist.values[hover]}
              </div>
              <div>
                {t('viz.prob.observedShort')}: {observed[hover]} ({fmt((observed[hover] / trials) * 100, 4)}%)
              </div>
              <div>
                {t('viz.prob.exactShort')}: {dist.counts[hover]}/{dist.total} (
                {fmt((dist.counts[hover] / dist.total) * 100, 4)}%)
              </div>
            </div>
          )}
        </div>
      </ChartFrame>
      <Legend
        items={[
          { label: t('viz.prob.observed', { n: trials.toLocaleString('en') }), color: SERIES[0] },
          { label: t('viz.prob.exact'), color: SERIES[1] },
        ]}
      />
      <div className="grid gap-3 md:grid-cols-2">
        <Card title={t('viz.prob.stats')}>
          <table className="w-full text-sm tabular-nums" data-testid="prob-stats">
            <thead className="text-sub">
              <tr>
                <th className="text-start"></th>
                <th className="text-end">{t('viz.prob.sample')}</th>
                <th className="text-end">{t('viz.prob.theory')}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{t('viz.prob.mean')}</td>
                <td className="text-end">
                  <Num v={stats.mean} />
                </td>
                <td className="text-end">
                  <MathTex tex={fracTex(mom.mean)} />
                </td>
              </tr>
              <tr>
                <td>{t('viz.prob.variance')}</td>
                <td className="text-end">
                  <Num v={stats.variance} />
                </td>
                <td className="text-end">
                  <MathTex tex={fracTex(mom.variance)} />
                </td>
              </tr>
              <tr>
                <td>{t('viz.prob.sd')}</td>
                <td className="text-end">
                  <Num v={stats.sd} />
                </td>
                <td className="text-end">
                  <Num v={Math.sqrt(mom.variance.n / mom.variance.d)} />
                </td>
              </tr>
              <tr>
                <td>{t('viz.prob.median')}</td>
                <td className="text-end">
                  <Num v={stats.median} />
                </td>
                <td />
              </tr>
              <tr>
                <td>{t('viz.prob.mode')}</td>
                <td className="text-end" dir="ltr">
                  {stats.modes.join(', ')}
                </td>
                <td />
              </tr>
            </tbody>
          </table>
        </Card>
        <Card title={t('viz.prob.event')}>
          <div className="grid grid-cols-2 gap-2">
            <NumInput
              label={t('viz.prob.atLeast')}
              value={k}
              step="1"
              onChange={(x) => setK(Math.round(x))}
              testid="prob-k"
            />
            <Field label={t('viz.prob.given')}>
              <Select
                value={given ?? ''}
                onChange={(ev) => setGiven(ev.target.value === '' ? null : Number(ev.target.value))}
                data-testid="prob-given"
              >
                <option value="">{t('viz.prob.noCondition')}</option>
                {firstVals.map((x) => (
                  <option key={x} value={x}>
                    {kind === 'dice'
                      ? t('viz.prob.firstDie', { v: x })
                      : t(x ? 'viz.prob.firstHeads' : 'viz.prob.firstTails')}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <p className="mt-2 text-sm" data-testid="prob-event">
            <MathTex
              tex={`P(X \\ge ${k}${given === null ? '' : ' \\mid \\text{first} = ' + given}) = ${fracTex(exactP)} \\approx ${fmt(exactP.n / exactP.d, 5)}`}
            />
          </p>
          <p className="text-sm">
            {t('viz.prob.observedEvent', { hits, n: nCond })} {nCond > 0 && <Num v={hits / nCond} />}
          </p>
        </Card>
      </div>
      <Note>{t('viz.prob.method', { seed })}</Note>
    </div>
  );
}

// ------------------------------------------------------------------ discrete mathematics
type DiscMode = 'truth' | 'graph' | 'automaton';
const DEFAULT_GRAPH = 'A-B 4, A-C 2, B-C 1, B-D 5, C-D 8, C-E 10, D-E 2, D-F 6, E-F 2';
function DiscreteTool() {
  const t = useT();
  const [mode, setMode] = useState<DiscMode>('truth');
  return (
    <div className="flex flex-col gap-3">
      <Field label={t('viz.disc.mode')} className="max-w-xs">
        <Select value={mode} onChange={(e) => setMode(e.target.value as DiscMode)} data-testid="disc-mode">
          {(['truth', 'graph', 'automaton'] as const).map((m) => (
            <option key={m} value={m}>
              {t(`viz.disc.${m}`)}
            </option>
          ))}
        </Select>
      </Field>
      {mode === 'truth' ? <TruthTool /> : mode === 'graph' ? <GraphTool /> : <AutomatonTool />}
    </div>
  );
}
function TruthTool() {
  const t = useT();
  const [src, setSrc] = useState("A'B + AB'");
  const res = useMemo(() => {
    try {
      const expr = parseBool(src);
      return { table: truthTable(expr), expr, error: '' };
    } catch (e) {
      if (e instanceof BoolError)
        return { table: null, expr: null, error: t('viz.disc.boolError', { pos: e.pos + 1 }) };
      throw e;
    }
  }, [src, t]);
  return (
    <div className="flex flex-col gap-2">
      <ExprInput label="F =" value={src} onChange={setSrc} error={res.error} testid="bool-f" />
      <Note>{t('viz.disc.boolSyntax')}</Note>
      {res.table && (
        <>
          <div className="overflow-x-auto" dir="ltr">
            <table className="text-sm tabular-nums" data-testid="truth-table">
              <thead>
                <tr className="border-b border-line">
                  <th className="px-2 text-sub">#</th>
                  {res.table.vars.map((v) => (
                    <th key={v} className="px-3">
                      {v}
                    </th>
                  ))}
                  <th className="px-3">F</th>
                </tr>
              </thead>
              <tbody>
                {res.table.rows.map((r) => (
                  <tr key={r.r} className={r.f ? 'bg-accent/10' : ''}>
                    <td className="px-2 text-sub">{r.r}</td>
                    {r.bits.map((b, i) => (
                      <td key={i} className="px-3 text-center">
                        {b}
                      </td>
                    ))}
                    <td className="px-3 text-center font-semibold">{r.f}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm" data-testid="minterms">
            {t('viz.disc.minterms', { n: res.table.minterms.length, total: res.table.rows.length })}{' '}
            <MathTex
              tex={res.table.minterms.length ? `F = \\textstyle\\sum m(${res.table.minterms.join(',')})` : 'F = 0'}
            />
          </p>
          {res.expr && <Circuit expr={res.expr} />}
        </>
      )}
    </div>
  );
}
function GraphTool() {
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
  const R = 120;
  const pos = new Map(
    g?.nodes.map((n, i) => [
      n,
      {
        x: 160 + R * Math.cos((2 * Math.PI * i) / g.nodes.length - Math.PI / 2),
        y: 150 + R * Math.sin((2 * Math.PI * i) / g.nodes.length - Math.PI / 2),
      },
    ]) ?? [],
  );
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
            <svg
              viewBox="0 0 320 300"
              className="h-auto w-full max-w-md rounded-md border border-line bg-surface"
              style={{ direction: 'ltr' }}
              role="img"
              aria-label={t('viz.disc.graph')}
              data-testid="graph-svg"
            >
              <defs>
                <marker
                  id="g-arrow"
                  viewBox="0 0 10 10"
                  refX="22"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto"
                >
                  <path d="M0,0 L10,5 L0,10 z" fill="context-stroke" />
                </marker>
              </defs>
              {g.edges.map((e, i) => {
                const a = pos.get(e.u)!;
                const b = pos.get(e.v)!;
                const hot = onPath(e.u, e.v);
                return (
                  <g key={i}>
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={hot ? SERIES[1] : 'rgb(var(--control))'}
                      strokeWidth={hot ? 3.5 : 1.5}
                      markerEnd={g.directed ? 'url(#g-arrow)' : undefined}
                    />
                    <text
                      x={(a.x + b.x) / 2}
                      y={(a.y + b.y) / 2 - 4}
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
                      fill={n === s ? SERIES[0] : 'rgb(var(--muted))'}
                      stroke="rgb(var(--sub))"
                    />
                    <text
                      x={p.x}
                      y={p.y + 5}
                      textAnchor="middle"
                      fontSize={14}
                      fontWeight={600}
                      fill={n === s ? 'rgb(var(--surface))' : 'rgb(var(--ink))'}
                    >
                      {n}
                    </text>
                    {rank.has(n) && (
                      <text x={p.x + 18} y={p.y - 14} fontSize={11} fill="rgb(var(--sub))">
                        {rank.get(n)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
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
function AutomatonTool() {
  const t = useT();
  const [id, setId] = useState(DFAS[0].id);
  const [w, setW] = useState('abab');
  const [step, setStep] = useState<number | null>(null);
  const d = DFAS.find((x) => x.id === id)!;
  const run = runDfa(d, w);
  const k = step === null || !run ? (run ? run.length - 1 : 0) : Math.min(step, run.length - 1);
  const cur = run ? run[k] : 0;
  const pos = Array.from({ length: d.states }, (_, i) => ({ x: 70 + (i * 360) / Math.max(1, d.states - 1), y: 110 }));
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
        viewBox="0 0 500 220"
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
        <line x1={20} y1={110} x2={70 - 24} y2={110} stroke="rgb(var(--sub))" markerEnd="url(#d-arrow)" />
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
                <text x={a.x} y={a.y - 66} textAnchor="middle" fontSize={13}>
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

export default function VizPage() {
  const t = useT();
  const [tool, setTool] = useState<VizTool>('functions');
  useHashChoice(
    't',
    useCallback((x) => {
      if ((VIZ_TOOLS as readonly string[]).includes(x)) setTool(x as VizTool);
    }, []),
  );
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="viz" title={t('nav.viz')} />
      <Tabs
        label={t('nav.viz')}
        testId="viz-tabs"
        value={tool}
        onChange={setTool}
        items={VIZ_TOOLS.map((id) => ({ id, label: t(`viz.tool.${id}`) }))}
      />
      <Card>
        {tool === 'functions' && <FunctionsTool />}
        {tool === 'calculus' && <CalculusTool />}
        {tool === 'linear' && <LinearTool />}
        {tool === 'vectors' && <Vectors3D />}
        {tool === 'probability' && (
          <div className="flex flex-col gap-4">
            <ProbabilityTool />
            <Distributions />
          </div>
        )}
        {tool === 'discrete' && <DiscreteTool />}
      </Card>
      <p className="text-xs text-sub">{t('viz.offlineNote')}</p>
    </div>
  );
}
