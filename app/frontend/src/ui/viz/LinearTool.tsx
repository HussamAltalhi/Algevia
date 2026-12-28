// Matrices as maps of the plane; two vectors.
import { useState } from 'react';
import { Card, MathTex, useT } from '../kit.tsx';
import { eqTex, fmt } from '../../viz/numeric.ts';
import { angleDeg, apply, cross, det2, dot, eigen2, mul2, norm, type M2, type V2 } from '../../viz/models.ts';
import { DASHES, Plot, SERIES, type Arrow, type Curve } from './Plot.tsx';
import { Cells, Note, Num } from './controls.tsx';

export default function LinearTool({ start }: { start?: { A: M2; B: M2; u: V2; v: V2 } }) {
  const t = useT();
  const [A, setA] = useState<M2>(start?.A ?? [2, 1, 1, 2]);
  const [B, setB] = useState<M2>(start?.B ?? [0, -1, 1, 0]);
  const [u, setU] = useState<V2>(start?.u ?? [-2, 1]);
  const [v, setV] = useState<V2>(start?.v ?? [1, -3]);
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
              <MathTex tex={`\\det A ${eqTex(d)} ${fmt(d).replace('−', '-')}`} /> —{' '}
              {t(d === 0 ? 'viz.lin.detZero' : d < 0 ? 'viz.lin.detNeg' : 'viz.lin.detPos', { s: fmt(Math.abs(d)) })}
            </li>
            <li>
              <MathTex tex={`\\operatorname{tr} A ${eqTex(A[0] + A[3])} ${fmt(A[0] + A[3]).replace('−', '-')}`} />
            </li>
            <li data-testid="lin-eigen">
              {t('viz.lin.eigen')}:{' '}
              {e.complex ? (
                <MathTex
                  tex={`\\lambda ${eqTex(e.complex.re) === '=' ? eqTex(e.complex.im) : '\\approx'} ${fmt(e.complex.re).replace('−', '-')} \\pm ${fmt(e.complex.im)}\\,i`}
                />
              ) : (
                <MathTex
                  tex={e.real
                    .map((r, i) => `\\lambda_{${i + 1}} ${eqTex(r.lambda)} ${fmt(r.lambda).replace('−', '-')}`)
                    .join(',\\; ')}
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
              <MathTex tex={`|u| ${eqTex(norm(u))} ${fmt(norm(u))},\\; |v| ${eqTex(norm(v))} ${fmt(norm(v))}`} />
              {ang !== null && (
                <>
                  , {t('viz.lin.angle')} <Num v={ang} mark />°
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
