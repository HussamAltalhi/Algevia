// Algevia 3.5 Release Q1: named probability distributions (binomial, geometric, discrete uniform, Poisson, normal).
// The chart draws the pmf (bars) or the density (curve), shades P(a ≤ X ≤ b) and prints it — exact fractions for
// binomial, geometric and uniform, decimals marked "≈" for Poisson and normal. Model: src/viz/distributions.ts.
import { FieldError } from '../parts.tsx';
import { useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Btn, Card, Field, Select, useT } from '../kit.tsx';
import { MathTex } from '../math.tsx';
import { FINGERS, useDrawnWidth } from './drawn.ts';
import { SERIES } from './Plot.tsx';
import { fmt } from '../../viz/numeric.ts';
import type { Rat } from '../../core/rational.ts';
import {
  DIST_KINDS,
  FORMULAS,
  checkParams,
  discreteModel,
  fixed,
  moments,
  normalCdf,
  normalPdf,
  parseP,
  rangeOk,
  rangeProb,
  ratDigits,
  ratTex,
  surdTex,
  surdToNumber,
  ratToNumber,
  type DistKind,
  type DistParams,
} from '../../viz/distributions.ts';

const L = 46; // left margin (y labels)
const R = 10;
const TOP = 12;
const NORMAL_STEPS = 80; // keyboard / table points: μ − 4σ … μ + 4σ in steps of σ/10

/** Defaults of the interval [a, b] for each kind (with the default parameters). */
const DEFAULT_RANGE: Record<DistKind, [number, number]> = {
  binomial: [3, 7],
  geometric: [1, 3],
  uniform: [2, 4],
  poisson: [2, 4],
  normal: [-1, 1],
};

function NumField({
  label,
  value,
  onChange,
  testid,
  step = 'any',
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  testid: string;
  step?: string;
}) {
  const [text, setText] = useState(String(value));
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setText(String(value));
  }
  return (
    <Field label={label}>
      <input
        type="number"
        inputMode="decimal"
        step={step}
        dir="ltr"
        value={text}
        data-testid={testid}
        onChange={(e) => {
          setText(e.target.value);
          const v = e.target.value.trim();
          if (v !== '' && Number.isFinite(Number(v))) {
            setLast(Number(v));
            onChange(Number(v));
          }
        }}
        className="focus-ring w-full min-w-0 rounded-md border border-control bg-surface px-2 py-1.5 text-sm tabular-nums"
      />
    </Field>
  );
}

/** An exact fraction: KaTeX when it fits on a line, otherwise numerator/denominator as wrapping text. */
function Exact({ r }: { r: Rat }) {
  if (ratDigits(r) <= 28) return <MathTex tex={ratTex(r)} />;
  return (
    <span dir="ltr" className="break-all font-mono text-xs tabular-nums">
      {r.toString()}
    </span>
  );
}

const Dec = ({ v, places }: { v: number; places?: number }) => (
  <span dir="ltr" className="tabular-nums">
    {places === undefined ? fmt(v) : fixed(v, places)}
  </span>
);

export interface DistributionStart {
  kind: DistKind;
  n?: number;
  /** success probability as numerator and denominator */
  p?: [number, number];
  lambda?: number;
  mu?: number;
  sigma?: number;
  /** the interval a ≤ X ≤ b */
  range?: [number, number];
}
export default function Distributions({ start }: { start: DistributionStart }) {
  const t = useT();
  const [kind, setKind] = useState<DistKind>(start.kind);
  const [n, setN] = useState(start.n ?? 10);
  const [pNum, setPNum] = useState(start.p?.[0] ?? 1);
  const [pDen, setPDen] = useState(start.p?.[1] ?? 2);
  const [ua, setUa] = useState(1);
  const [ub, setUb] = useState(6);
  const [lambda, setLambda] = useState(start.lambda ?? 3);
  const [mu, setMu] = useState(start.mu ?? 0);
  const [sigma, setSigma] = useState(start.sigma ?? 1);
  const [a, setA] = useState(start.range?.[0] ?? DEFAULT_RANGE[start.kind][0]);
  const [b, setB] = useState(start.range?.[1] ?? DEFAULT_RANGE[start.kind][1]);
  const [sel, setSel] = useState<number | null>(null);
  const [table, setTable] = useState(false);

  const p = parseP(pNum, pDen);
  const params: DistParams | null =
    kind === 'binomial'
      ? p && { kind, n, p }
      : kind === 'geometric'
        ? p && { kind, p }
        : kind === 'uniform'
          ? { kind, a: ua, b: ub }
          : kind === 'poisson'
            ? { kind, lambda }
            : { kind, mu, sigma };
  const err = params ? checkParams(params) : kind === 'binomial' ? 'p' : 'pGeom';
  const ok = err === null ? params : null;

  const key = ok ? JSON.stringify(ok) : ''; // Rat serialises as "n/d"
  const model = useMemo(() => (ok ? discreteModel(ok) : null), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const rangeValid = rangeOk(kind, a, b);
  const prob = ok && rangeValid ? rangeProb(ok, a, b) : null;
  const mom = ok ? moments(ok) : null;
  const errText: Record<string, string> = {
    n: t('viz.dist.err.n'),
    p: t('viz.dist.err.p'),
    pGeom: t('viz.dist.err.pGeom'),
    uniform: t('viz.dist.err.uniform'),
    lambda: t('viz.dist.err.lambda'),
    mu: t('viz.dist.err.mu'),
    sigma: t('viz.dist.err.sigma'),
  };
  const kindLabel: Record<DistKind, string> = {
    binomial: t('viz.dist.binomial'),
    geometric: t('viz.dist.geometric'),
    uniform: t('viz.dist.uniform'),
    poisson: t('viz.dist.poisson'),
    normal: t('viz.dist.normal'),
  };
  const approxKind = kind === 'poisson' || kind === 'normal';
  const places = 4;

  // ---------------------------------------------------------------- chart geometry
  const [box, W] = useDrawnWidth();
  const H = W < 480 ? 180 : 280; // height of the plot; labels below
  const plotW = W - L - R;
  const chart = (() => {
    if (!ok) return null;
    if (model) {
      const maxP = Math.max(...model.probs, 1e-12);
      const bw = plotW / model.xs.length;
      const lo = Math.ceil(a);
      const hi = Math.floor(b);
      const every = Math.ceil((model.xs.length * 29) / plotW);
      return (
        <>
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <g key={f}>
              <line x1={L} x2={W - R} y1={TOP + (1 - f) * H} y2={TOP + (1 - f) * H} stroke="rgb(var(--line))" />
              <text x={L - 4} y={TOP + (1 - f) * H + 4} textAnchor="end" fontSize={11} fill="rgb(var(--sub))">
                {fmt(f * maxP, 3)}
              </text>
            </g>
          ))}
          {model.xs.map((x, i) => {
            const h = (model.probs[i] / maxP) * H;
            const inside = x >= lo && x <= hi;
            return (
              <g key={x}>
                <rect
                  x={L + i * bw + (bw > 4 ? 1 : 0)}
                  y={TOP + H - h}
                  width={Math.max(0.8, bw - (bw > 4 ? 2 : 0.4))}
                  height={h}
                  fill={inside ? SERIES[0] : 'rgb(var(--sub))'}
                  opacity={inside ? 0.9 : 0.35}
                  data-inside={inside ? '1' : '0'}
                />
                {sel === i && (
                  <rect
                    x={L + i * bw}
                    y={TOP}
                    width={bw}
                    height={H}
                    fill="none"
                    stroke="rgb(var(--ink))"
                    strokeDasharray="3 3"
                  />
                )}
                {i % every === 0 && (
                  <text
                    x={L + (i + 0.5) * bw}
                    y={TOP + H + 16}
                    textAnchor="middle"
                    fontSize={11}
                    fill="rgb(var(--sub))"
                  >
                    {x}
                  </text>
                )}
              </g>
            );
          })}
        </>
      );
    }
    if (ok.kind !== 'normal') return null;
    const x0 = ok.mu - 4 * ok.sigma;
    const x1 = ok.mu + 4 * ok.sigma;
    const peak = normalPdf(ok.mu, ok.mu, ok.sigma);
    const sx = (x: number) => L + ((x - x0) / (x1 - x0)) * plotW;
    const sy = (y: number) => TOP + H - (y / peak) * H * 0.95;
    const N = 240;
    const pts = Array.from({ length: N + 1 }, (_, i) => x0 + ((x1 - x0) * i) / N);
    const path = pts.map(
      (x, i) => `${i ? 'L' : 'M'}${sx(x).toFixed(2)},${sy(normalPdf(x, ok.mu, ok.sigma)).toFixed(2)}`,
    );
    const sa = Math.max(x0, Math.min(a, b));
    const sb = Math.min(x1, Math.max(a, b));
    let shade = '';
    if (a <= b && sa < sb) {
      const m = 120;
      const xs = Array.from({ length: m + 1 }, (_, i) => sa + ((sb - sa) * i) / m);
      shade =
        `M${sx(sa).toFixed(2)},${sy(0).toFixed(2)} ` +
        xs.map((x) => `L${sx(x).toFixed(2)},${sy(normalPdf(x, ok.mu, ok.sigma)).toFixed(2)}`).join(' ') +
        ` L${sx(sb).toFixed(2)},${sy(0).toFixed(2)} Z`;
    }
    const selX = sel === null ? null : x0 + (sel * (x1 - x0)) / NORMAL_STEPS;
    return (
      <>
        {(W < 480 ? [-3, 0, 3] : [-3, -2, -1, 0, 1, 2, 3]).map((k) => (
          <g key={k}>
            <line
              x1={sx(ok.mu + k * ok.sigma)}
              x2={sx(ok.mu + k * ok.sigma)}
              y1={TOP}
              y2={TOP + H}
              stroke="rgb(var(--line))"
            />
            <text
              x={sx(ok.mu + k * ok.sigma)}
              y={TOP + H + 16}
              textAnchor="middle"
              fontSize={11}
              fill="rgb(var(--sub))"
            >
              {fmt(ok.mu + k * ok.sigma, 4).replace('-', '−')}
            </text>
          </g>
        ))}
        {shade && <path d={shade} fill={SERIES[0]} opacity={0.35} data-testid="dist-shade" />}
        <path d={path.join(' ')} fill="none" stroke={SERIES[0]} strokeWidth={2.5} />
        {selX !== null && (
          <>
            <line x1={sx(selX)} x2={sx(selX)} y1={TOP} y2={TOP + H} stroke="rgb(var(--ink))" strokeDasharray="3 3" />
            <circle cx={sx(selX)} cy={sy(normalPdf(selX, ok.mu, ok.sigma))} r={4} fill={SERIES[1]} />
          </>
        )}
      </>
    );
  })();

  const count = model ? model.xs.length : NORMAL_STEPS + 1;
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (!ok) return;
    const cur = sel ?? (model ? 0 : NORMAL_STEPS / 2);
    const next =
      e.key === 'ArrowRight' || e.key === 'ArrowUp'
        ? Math.min(count - 1, cur + (sel === null ? 0 : 1))
        : e.key === 'ArrowLeft' || e.key === 'ArrowDown'
          ? Math.max(0, cur - (sel === null ? 0 : 1))
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? count - 1
              : null;
    if (next === null) return;
    e.preventDefault();
    setSel(next);
  };
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!ok) return;
    const r = e.currentTarget.getBoundingClientRect();
    const xs = ((e.clientX - r.left) / r.width) * W;
    const f = (xs - L) / plotW;
    if (f < 0 || f > 1) return setSel(null);
    setSel(model ? Math.min(count - 1, Math.floor(f * count)) : Math.round(f * NORMAL_STEPS));
  };

  // ---------------------------------------------------------------- readout of the selected bar / point
  const readout = (() => {
    if (!ok || sel === null || sel >= count) return null;
    if (model) {
      const x = model.xs[sel];
      const ex = model.exact?.[sel];
      return (
        <>
          <MathTex tex={`P(X=${x})${ex ? '=' : '\\approx'}`} />{' '}
          {ex && (
            <>
              <Exact r={ex} /> <MathTex tex="\approx" />{' '}
            </>
          )}
          <Dec v={model.probs[sel]} places={ex ? undefined : places} />
        </>
      );
    }
    if (ok.kind !== 'normal') return null;
    const x = ok.mu - 4 * ok.sigma + (sel * 8 * ok.sigma) / NORMAL_STEPS;
    return (
      <>
        <MathTex tex={`f(${fmt(x, 6).replace('−', '-')})\\approx`} />{' '}
        <Dec v={normalPdf(x, ok.mu, ok.sigma)} places={6} />
      </>
    );
  })();

  // the interval as typed (a > b is the empty set)
  const probTex = `P(${fmt(a, 6).replace('−', '-')}\\le X\\le ${fmt(b, 6).replace('−', '-')})`;

  return (
    <Card title={t('viz.dist.title')}>
      <div className="flex flex-col gap-3" data-testid="dist">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Field label={t('viz.dist.kind')} className="col-span-2">
            <Select
              value={kind}
              data-testid="dist-kind"
              onChange={(ev) => {
                const k = ev.target.value as DistKind;
                setKind(k);
                setA(DEFAULT_RANGE[k][0]);
                setB(DEFAULT_RANGE[k][1]);
                setSel(null);
                if (k === 'binomial') setN(10);
                if (k === 'binomial' || k === 'geometric') {
                  setPNum(1);
                  setPDen(k === 'binomial' ? 2 : 3);
                }
                if (k === 'uniform') {
                  setUa(1);
                  setUb(6);
                }
                if (k === 'poisson') setLambda(3);
                if (k === 'normal') {
                  setMu(0);
                  setSigma(1);
                }
              }}
            >
              {DIST_KINDS.map((k) => (
                <option key={k} value={k}>
                  {kindLabel[k]}
                </option>
              ))}
            </Select>
          </Field>
          {kind === 'binomial' && (
            <NumField label={t('viz.dist.n')} value={n} onChange={(v) => setN(v)} testid="dist-n" step="1" />
          )}
          {(kind === 'binomial' || kind === 'geometric') && (
            <>
              <NumField label={t('viz.dist.pNum')} value={pNum} onChange={setPNum} testid="dist-pnum" step="1" />
              <NumField label={t('viz.dist.pDen')} value={pDen} onChange={setPDen} testid="dist-pden" step="1" />
            </>
          )}
          {kind === 'uniform' && (
            <>
              <NumField label={t('viz.dist.ua')} value={ua} onChange={setUa} testid="dist-ua" step="1" />
              <NumField label={t('viz.dist.ub')} value={ub} onChange={setUb} testid="dist-ub" step="1" />
            </>
          )}
          {kind === 'poisson' && (
            <NumField
              label={t('viz.dist.lambda')}
              value={lambda}
              onChange={setLambda}
              testid="dist-lambda"
              step="0.1"
            />
          )}
          {kind === 'normal' && (
            <>
              <NumField label={t('viz.dist.mu')} value={mu} onChange={setMu} testid="dist-mu" />
              <NumField label={t('viz.dist.sigma')} value={sigma} onChange={setSigma} testid="dist-sigma" />
            </>
          )}
          <NumField
            label={t('viz.dist.rangeA')}
            value={a}
            onChange={setA}
            testid="dist-a"
            step={kind === 'normal' ? 'any' : '1'}
          />
          <NumField
            label={t('viz.dist.rangeB')}
            value={b}
            onChange={setB}
            testid="dist-b"
            step={kind === 'normal' ? 'any' : '1'}
          />
        </div>

        <p className="overflow-x-auto text-sm">
          <span className="text-sub">{t(kind === 'normal' ? 'viz.dist.pdf' : 'viz.dist.pmf')}: </span>
          <MathTex tex={FORMULAS[kind].pmf} />
        </p>

        {err !== null && <FieldError testId="dist-error">{errText[err]}</FieldError>}

        {ok && (
          <>
            <div dir="ltr">
              <svg
                ref={box}
                viewBox={`0 0 ${W} ${TOP + H + 26}`}
                className={`focus-ring h-auto w-full rounded-md border border-line bg-surface ${FINGERS}`}
                role="img"
                tabIndex={0}
                aria-label={t(model ? 'viz.dist.chartDiscrete' : 'viz.dist.chartNormal')}
                data-testid="dist-svg"
                onKeyDown={onKey}
                data-keys
                onPointerDown={onMove}
                onPointerMove={onMove}
                onPointerLeave={(e) => e.pointerType !== 'touch' && setSel(null)}
                onBlur={() => setSel(null)}
              >
                <line x1={L} x2={W - R} y1={TOP + H} y2={TOP + H} stroke="rgb(var(--sub))" />
                {chart}
              </svg>
            </div>
            <p className="min-h-[1.75rem] text-sm" aria-live="polite" data-testid="dist-readout">
              {readout ?? <span className="text-xs text-sub">{t('viz.dist.readoutHint')}</span>}
            </p>
            {model && (kind === 'geometric' || kind === 'poisson') && (
              <p className="text-xs text-sub" data-testid="dist-tail">
                {t('viz.dist.tail', { k: model.xs[model.xs.length - 1] })}
              </p>
            )}

            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-md border border-line p-3">
                <h3 className="mb-2 text-sm font-semibold">{t('viz.dist.prob')}</h3>
                <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1 text-sm" data-testid="dist-prob">
                  {prob && prob.exact ? (
                    <>
                      <MathTex tex={`${probTex}=`} />
                      <Exact r={prob.exact} />
                      <MathTex tex="\approx" />
                      <Dec v={prob.approx} />
                      <span className="text-xs text-sub">({t('viz.dist.exact')})</span>
                    </>
                  ) : (
                    prob && (
                      <>
                        <MathTex tex={`${probTex}\\approx`} />
                        <Dec v={prob.approx} places={places} />
                        <span className="text-xs text-sub">({t('viz.dist.approx')})</span>
                      </>
                    )
                  )}
                </div>
                {!rangeValid && <FieldError testId="dist-range-error">{t('viz.dist.err.range')}</FieldError>}
                {rangeValid && a > b && <p className="mt-1 text-xs text-sub">{t('viz.dist.empty')}</p>}
              </div>

              <div className="overflow-x-auto rounded-md border border-line p-3">
                <h3 className="mb-2 text-sm font-semibold">{t('viz.dist.moments')}</h3>
                {mom && (
                  <table className="w-full text-sm tabular-nums" data-testid="dist-moments">
                    <thead className="text-sub">
                      <tr>
                        <th className="text-start font-normal"></th>
                        <th className="text-start font-normal">{t('viz.dist.formula')}</th>
                        <th className="text-end font-normal">{t('viz.dist.value')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="pe-2">{t('viz.dist.mean')}</td>
                        <td className="pe-2">
                          <MathTex tex={FORMULAS[kind].mean} />
                        </td>
                        <td className="text-end" data-testid="dist-mean">
                          {mom.exact ? <Exact r={mom.mean} /> : <Dec v={mom.mean} />}
                        </td>
                      </tr>
                      <tr>
                        <td className="pe-2">{t('viz.dist.variance')}</td>
                        <td className="pe-2">
                          <MathTex tex={FORMULAS[kind].variance} />
                        </td>
                        <td className="text-end" data-testid="dist-variance">
                          {mom.exact ? <Exact r={mom.variance} /> : <Dec v={mom.variance} />}
                        </td>
                      </tr>
                      <tr>
                        <td className="pe-2">{t('viz.dist.sd')}</td>
                        <td className="pe-2">
                          <MathTex tex={kind === 'normal' ? '\\sigma' : '\\sqrt{\\operatorname{Var}(X)}'} />
                        </td>
                        <td className="text-end" data-testid="dist-sd">
                          {mom.exact ? (
                            <span dir="ltr" className="inline-block whitespace-nowrap">
                              <MathTex tex={surdTex(mom.sd)} />
                              {mom.sd.rad !== 1n && (
                                <>
                                  {' '}
                                  <MathTex tex="\approx" /> <Dec v={surdToNumber(mom.sd)} />
                                </>
                              )}
                            </span>
                          ) : (
                            <>
                              {kind === 'poisson' && <MathTex tex="\sqrt{\lambda}\approx" />} <Dec v={mom.sd} />
                            </>
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            <div>
              <Btn onClick={() => setTable(!table)} aria-expanded={table} data-testid="dist-table-toggle">
                {t(table ? 'viz.dist.hideTable' : 'viz.dist.showTable')}
              </Btn>
            </div>
            {table && (
              <div className="max-h-80 overflow-auto rounded-md border border-line">
                <table className="w-full text-sm tabular-nums" data-testid="dist-table">
                  <caption className="sr-only">{t(model ? 'viz.dist.table' : 'viz.dist.tableNormal')}</caption>
                  <thead className="sticky top-0 bg-surface text-sub">
                    <tr>
                      <th className="px-2 py-1 text-start font-normal">
                        <MathTex tex="x" />
                      </th>
                      <th className="px-2 py-1 text-start font-normal">
                        <MathTex tex={model ? 'P(X=x)' : 'f(x)'} />
                      </th>
                      <th className="px-2 py-1 text-end font-normal">
                        <MathTex tex={model ? '\\approx' : 'P(X\\le x)\\approx'} />
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {model
                      ? model.xs.map((x, i) => (
                          <tr key={x} className="border-t border-line">
                            <td className="px-2 py-0.5" dir="ltr">
                              {x}
                            </td>
                            <td className="px-2 py-0.5">
                              {model.exact ? <Exact r={model.exact[i]} /> : <Dec v={model.probs[i]} places={places} />}
                            </td>
                            <td className="px-2 py-0.5 text-end">
                              <Dec v={model.exact ? ratToNumber(model.exact[i]) : model.probs[i]} places={places} />
                            </td>
                          </tr>
                        ))
                      : ok.kind === 'normal' &&
                        Array.from({ length: 17 }, (_, i) => ok.mu + ((i - 8) / 2) * ok.sigma).map((x) => (
                          <tr key={x} className="border-t border-line">
                            <td className="px-2 py-0.5">
                              <Dec v={x} />
                            </td>
                            <td className="px-2 py-0.5">
                              <Dec v={normalPdf(x, ok.mu, ok.sigma)} places={6} />
                            </td>
                            <td className="px-2 py-0.5 text-end">
                              <Dec v={normalCdf(x, ok.mu, ok.sigma)} places={places} />
                            </td>
                          </tr>
                        ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
        <p className="text-xs text-sub" data-testid="dist-note">
          {t(approxKind ? 'viz.dist.methodApprox' : 'viz.dist.methodExact')}
        </p>
      </div>
    </Card>
  );
}
