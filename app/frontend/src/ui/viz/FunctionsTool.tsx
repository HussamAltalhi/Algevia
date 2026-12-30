// Functions and equations: curves, zeros and domains from the parsed expression.
import { useMemo, useState } from 'react';
import { Card, Field, useT } from '../kit.tsx';
import { MathTex } from '../math.tsx';
import { compile, toTex } from '../../viz/expr.ts';
import { eqTex, fmt, roots, domainOver, samplePieces, type DomainPiece, type Pt } from '../../viz/numeric.ts';
import { DASHES, Legend, Plot, SERIES, type Curve, type Dot, type View } from './Plot.tsx';
import { DEFAULT_VIEW, ExprInput, Note, PARAMS, ViewControls, useParsed } from './controls.tsx';

// ------------------------------------------------------------------ functions and equations
/** Interval notation for one piece of a domain; an end cut by the edge of the view is followed by ⋯ (Release Q). */
const intervalText = (p: DomainPiece) =>
  `${p.closedLo ? '[' : '('}${p.edgeLo ? '⋯' : ''}${fmt(p.lo)}, ${fmt(p.hi)}${p.edgeHi ? '⋯' : ''}${p.closedHi ? ']' : ')'}`;

/** A point as text; ≈ unless the shown digits are the whole value (`sure`: they were put in and fit). */
const pointText = (p: Pt, onAxis: boolean, sure: boolean) => {
  const shown = onAxis ? fmt(p.x) : `(${fmt(p.x)}, ${fmt(p.y)})`;
  return sure && eqTex(p.x) === '=' && eqTex(p.y) === '=' ? shown : `≈ ${shown}`;
};
/** A zero of `f` as it is shown: the rounded x when that is exactly a zero (`sure`). The search may end just beside 0. */
const zeroAt = (f: (x: number) => number, x: number) => {
  const shown = Math.abs(x) < 1e-9 ? 0 : +x.toPrecision(6);
  return f(shown) === 0 ? { x: shown, sure: true } : { x, sure: false };
};

export interface FunctionsStart {
  /** one to three expressions */
  src: string[];
  params?: { a: number; b: number; c: number };
  view?: View;
}
export default function FunctionsTool({ start }: { start: FunctionsStart }) {
  const t = useT();
  const vars = useMemo(() => ['x', ...PARAMS], []);
  const window = start.view ?? DEFAULT_VIEW;
  const [srcs, setSrcs] = useState([0, 1, 2].map((i) => start.src[i] ?? ''));
  const [params, setParams] = useState<Record<string, number>>(start.params ?? { a: 1, b: 0, c: 0 });
  const [view, setView] = useState(window);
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
    const out: { key: string; label: string; pts: (Pt & { sure: boolean })[] }[] = [];
    fns.forEach((f, i) => {
      if (!f) return;
      out.push({
        key: `r${i}`,
        label: t('viz.fn.roots', { f: names[i] }),
        pts: roots(f, view.x0, view.x1).map((x) => ({ ...zeroAt(f, x), y: 0 })),
      });
      const y = f(0);
      if (Number.isFinite(y) && view.x0 <= 0 && view.x1 >= 0)
        out.push({ key: `y${i}`, label: t('viz.fn.yint', { f: names[i] }), pts: [{ x: 0, y, sure: true }] });
    });
    for (let i = 0; i < 3; i++)
      for (let j = i + 1; j < 3; j++) {
        const f = fns[i];
        const g = fns[j];
        if (!f || !g) continue;
        out.push({
          key: `i${i}${j}`,
          label: t('viz.fn.meet', { f: names[i], g: names[j] }),
          pts: roots((x) => f(x) - g(x), view.x0, view.x1).map((x) => {
            const at = zeroAt((v) => f(v) - g(v), x);
            return { ...at, y: f(at.x) };
          }),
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
      <ViewControls view={view} setView={setView} reset={() => setView(window)} />
      <Plot
        view={view}
        curves={curves}
        dots={dots}
        label={t('viz.fn.graph', {
          list: srcs.flatMap((s, i) => (fns[i] ? [`${names[i]}(x) = ${s}`] : [])).join('; '),
        })}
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
                    {f.pts.map((p) => pointText(p, f.key.startsWith('r'), p.sure)).join(';  ')}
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
                        ≈ [{fmt(r.lo)}, {fmt(r.hi)}]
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
