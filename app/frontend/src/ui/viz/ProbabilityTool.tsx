// Dice and coins: exact fractions beside a seeded simulation.
import { useMemo, useState } from 'react';
import { Btn, Card, Field, Select, useT } from '../kit.tsx';
import { MathTex } from '../math.tsx';
import { ChartFrame } from '../parts.tsx';
import { fmt } from '../../viz/numeric.ts';
import {
  describe,
  distribution,
  exactEvent,
  exactMoments,
  fracTex,
  simulateTrials,
  type Experiment,
} from '../../viz/models.ts';
import { useDrawnWidth } from './drawn.ts';
import { Legend, SERIES } from './Plot.tsx';
import { Note, Num, NumInput } from './controls.tsx';

// ------------------------------------------------------------------ probability
const TRIALS = [10, 100, 1000, 10_000, 100_000];
export interface ProbabilityStart {
  kind: 'dice' | 'coins';
  count: number;
  sides?: number;
  /** the event: a total of at least k, on the condition that the first die or coin shows `given` */
  k: number;
  given?: number;
}
export default function ProbabilityTool({ start }: { start: ProbabilityStart }) {
  const t = useT();
  const [kind, setKind] = useState<'dice' | 'coins'>(start.kind);
  const [count, setCount] = useState(start.count);
  const [sides, setSides] = useState(start.sides ?? 6);
  const [trials, setTrials] = useState(1000);
  const [seed, setSeed] = useState('algevia');
  const [k, setK] = useState(start.k);
  const [given, setGiven] = useState<number | null>(start.given ?? null);
  const e: Experiment = kind === 'dice' ? { kind, count, sides } : { kind, count };
  const dist = useMemo(() => distribution(e), [kind, count, sides]); // eslint-disable-line react-hooks/exhaustive-deps
  const sim = useMemo(() => simulateTrials(e, trials, seed), [kind, count, sides, trials, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const stats = describe(sim.sums)!;
  const mom = exactMoments(e);
  const observed = dist.values.map((v) => sim.sums.filter((s) => s === v).length);
  const maxP = Math.max(...dist.counts.map((c) => c / dist.total), ...observed.map((o) => o / trials));
  const [over, setOver] = useState<number | null>(null);
  const hover = over !== null && over < dist.values.length ? over : null; // fewer dice may be left than a finger touched
  const firstVals = kind === 'dice' ? Array.from({ length: sides }, (_, i) => i + 1) : [0, 1];
  const inCond = sim.sums.map((_, i) => given === null || sim.firsts[i] === given);
  const nCond = inCond.filter(Boolean).length;
  const hits = sim.sums.filter((s, i) => inCond[i] && s >= k).length;
  const exactP = exactEvent(e, k, given);
  const [box, W] = useDrawnWidth();
  const H = W < 480 ? 180 : 260;
  const bw = (W - 40) / dist.values.length;
  const every = Math.ceil(20 / bw); // room for a label of two digits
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
            ref={box}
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
                <g
                  key={v}
                  onPointerEnter={() => setOver(i)}
                  onPointerLeave={(ev) => ev.pointerType !== 'touch' && setOver(null)}
                >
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
                  {i % every === 0 && (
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
                  <Num v={stats.mean} mark />
                </td>
                <td className="text-end">
                  <MathTex tex={fracTex(mom.mean)} />
                </td>
              </tr>
              <tr>
                <td>{t('viz.prob.variance')}</td>
                <td className="text-end">
                  <Num v={stats.variance} mark />
                </td>
                <td className="text-end">
                  <MathTex tex={fracTex(mom.variance)} />
                </td>
              </tr>
              <tr>
                <td>{t('viz.prob.sd')}</td>
                <td className="text-end">
                  <Num v={stats.sd} mark />
                </td>
                <td className="text-end">
                  <Num v={Math.sqrt(mom.variance.n / mom.variance.d)} mark />
                </td>
              </tr>
              <tr>
                <td>{t('viz.prob.median')}</td>
                <td className="text-end">
                  <Num v={stats.median} mark />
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
            {t('viz.prob.observedEvent', { hits, n: nCond })} {nCond > 0 && <Num v={hits / nCond} mark />}
          </p>
        </Card>
      </div>
      <Note>{t('viz.prob.method', { seed })}</Note>
    </div>
  );
}
