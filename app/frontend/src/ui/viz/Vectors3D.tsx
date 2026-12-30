// Algevia 3.5 Release Q: 3D vectors and the cross product. Integer vectors u, v (and optionally w) in −9…9; every
// result except the angle in degrees is exact (src/viz/vec3.ts). The drawing is a rotatable orthographic projection.
import { useState } from 'react';
import { Btn, Card, Field, useT } from '../kit.tsx';
import { MathTex } from '../math.tsx';
import { Legend, SERIES } from './Plot.tsx';
import {
  crossTex,
  cross3,
  parseComponent,
  project,
  sqrtTex,
  surdTex,
  triple,
  tripleDetTex,
  vec3Facts,
  vecTex,
  type V3,
} from '../../viz/vec3.ts';

const AZ0 = 35;
const EL0 = 25;
const SIZE = 400;
const C = SIZE / 2;
const W_COLOR = 'rgb(var(--ink))';
const SUB = ['₁', '₂', '₃'];

function IntInput({
  value,
  onChange,
  label,
  aria,
  testid,
  disabled,
}: {
  value: number;
  onChange: (v: number) => void;
  label: string;
  aria: string;
  testid: string;
  disabled?: boolean;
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
        inputMode="numeric"
        min={-9}
        max={9}
        step={1}
        dir="ltr"
        value={text}
        disabled={disabled}
        aria-label={aria}
        data-testid={testid}
        onChange={(e) => {
          setText(e.target.value);
          const n = parseComponent(e.target.value);
          if (n !== null) {
            setLast(n);
            onChange(n);
          }
        }}
        onBlur={() => setText(String(value))}
        className="focus-ring w-full min-w-0 rounded-md border border-control bg-surface px-2 py-1.5 text-sm tabular-nums disabled:opacity-50"
      />
    </Field>
  );
}

function VecInputs({
  name,
  value,
  set,
  color,
  disabled,
}: {
  name: string;
  value: V3;
  set: (v: V3) => void;
  color: string;
  disabled?: boolean;
}) {
  const t = useT();
  return (
    <fieldset className="flex min-w-0 flex-col gap-1" disabled={disabled}>
      <legend className="flex items-center gap-1.5 text-sm text-sub">
        <svg width="14" height="8" aria-hidden="true">
          <line x1="1" x2="13" y1="4" y2="4" stroke={color} strokeWidth="3" />
        </svg>
        {t('viz.vec3.vector', { name })}
      </legend>
      <div className="grid w-44 max-w-full grid-cols-3 gap-1" dir="ltr">
        {value.map((x, i) => (
          <IntInput
            key={i}
            label={`${name}${SUB[i]}`}
            aria={t('viz.vec3.entry', { name, i: i + 1 })}
            value={x}
            disabled={disabled}
            testid={`vec3-${name}-${i}`}
            onChange={(n) => set(value.map((y, k) => (k === i ? n : y)) as [number, number, number])}
          />
        ))}
      </div>
    </fieldset>
  );
}

interface Drawn {
  key: string;
  vec: V3;
  color: string;
  dash?: string;
  label: string;
  width: number;
}

function Arrow({ tip, d }: { tip: { x: number; y: number }; d: Drawn }) {
  const { color, dash, label, width } = d;
  const dx = tip.x - C;
  const dy = tip.y - C;
  const len = Math.hypot(dx, dy);
  if (len < 1.5)
    return (
      <g data-vec={d.key}>
        <circle cx={C} cy={C} r={4} fill={color} />
      </g>
    );
  const ux = dx / len;
  const uy = dy / len;
  const h = Math.min(11, 0.45 * len);
  const bx = tip.x - ux * h;
  const by = tip.y - uy * h;
  const px = -uy * h * 0.45;
  const py = ux * h * 0.45;
  return (
    <g data-vec={d.key}>
      <line x1={C} y1={C} x2={bx} y2={by} stroke={color} strokeWidth={width} strokeDasharray={dash || undefined} />
      <polygon
        points={`${tip.x},${tip.y} ${bx + px},${by + py} ${bx - px},${by - py}`}
        fill={color}
        stroke={color}
        strokeWidth={1}
      />
      <text
        x={tip.x + ux * 13}
        y={tip.y + uy * 13}
        fill={color}
        fontSize={14}
        fontStyle="italic"
        fontWeight={600}
        textAnchor="middle"
        dominantBaseline="middle"
      >
        {label}
      </text>
    </g>
  );
}

export interface VectorsStart {
  u: V3;
  v: V3;
  /** the third vector, for the triple product */
  w?: V3;
}
export default function Vectors3D({ start }: { start: VectorsStart }) {
  const t = useT();
  const [u, setU] = useState<V3>(start.u);
  const [v, setV] = useState<V3>(start.v);
  const [w, setW] = useState<V3>(start.w ?? [1, 0, 1]);
  const [useW, setUseW] = useState(!!start.w);
  const [az, setAz] = useState(AZ0);
  const [el, setEl] = useState(EL0);

  const f = vec3Facts(u, v);
  const cx = crossTex(u, v);
  const vw = cross3(v, w);
  const tp = triple(u, v, w);

  // ---------------------------------------------------------------- drawing
  const drawn: Drawn[] = [
    { key: 'u', vec: u, color: SERIES[0], label: 'u', width: 2.5 },
    { key: 'v', vec: v, color: SERIES[1], dash: '7 4', label: 'v', width: 2.5 },
    { key: 'cross', vec: f.cross, color: SERIES[2], dash: '2 3', label: 'u×v', width: 2.5 },
    ...(useW ? [{ key: 'w', vec: w, color: W_COLOR, dash: '10 3 2 3', label: 'w', width: 2 }] : []),
  ];
  const longest = Math.max(1, ...drawn.map((d) => Math.sqrt(d.vec[0] ** 2 + d.vec[1] ** 2 + d.vec[2] ** 2)));
  const L = longest * 1.12;
  const s = (C * 0.8) / L; // labels at 1.1 L stay inside the square for every rotation (projection never lengthens)
  const scr = (p: V3) => {
    const q = project(p, az, el);
    return { x: C + s * q.x, y: C - s * q.y, depth: q.depth };
  };
  const axes = (['x', 'y', 'z'] as const).map((name, i) => {
    const e: V3 = [i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0];
    const pos = scr([e[0] * L, e[1] * L, e[2] * L]);
    const neg = scr([-e[0] * L, -e[1] * L, -e[2] * L]);
    const lab = scr([e[0] * L * 1.1, e[1] * L * 1.1, e[2] * L * 1.1]);
    return { name, pos, neg, lab };
  });
  const para = [[0, 0, 0] as V3, u, f.sum, v].map(scr);
  const order = drawn.map((d) => ({ d, tip: scr(d.vec) })).sort((a, b) => a.tip.depth - b.tip.depth);

  const par = (x: number) => (x < 0 ? `(${x})` : String(x));
  const sq = (x: number) => `${par(x)}^2`;
  const chain = (n: number) => {
    const raw = `\\sqrt{${n}}`;
    const simple = sqrtTex(n);
    return simple === raw ? raw : `${raw} = ${simple}`;
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-4">
        <VecInputs name="u" value={u} set={setU} color={SERIES[0]} />
        <VecInputs name="v" value={v} set={setV} color={SERIES[1]} />
        <div className="flex flex-col gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[rgb(var(--accent))]"
              checked={useW}
              onChange={(e) => setUseW(e.target.checked)}
              data-testid="vec3-w-toggle"
            />
            {t('viz.vec3.useW')}
          </label>
          <VecInputs name="w" value={w} set={setW} color={W_COLOR} disabled={!useW} />
        </div>
      </div>
      <p className="text-xs text-sub">{t('viz.vec3.range')}</p>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-2">
          <svg
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            width="100%"
            className="mx-auto block max-w-[440px] rounded-md border border-line bg-surface"
            role="img"
            aria-label={useW ? `${t('viz.vec3.svgLabel')} · ${t('labs.vec3.w')}` : t('viz.vec3.svgLabel')}
            data-testid="vec3-svg"
            direction="ltr"
          >
            {axes.map((a) => (
              <g key={a.name}>
                <line
                  x1={C}
                  y1={C}
                  x2={a.neg.x}
                  y2={a.neg.y}
                  stroke="rgb(var(--line))"
                  strokeWidth={1}
                  strokeDasharray="3 4"
                />
                <line x1={C} y1={C} x2={a.pos.x} y2={a.pos.y} stroke="rgb(var(--sub))" strokeWidth={1.25} />
                <text
                  x={a.lab.x}
                  y={a.lab.y}
                  fill="rgb(var(--sub))"
                  fontSize={14}
                  fontStyle="italic"
                  textAnchor="middle"
                  dominantBaseline="middle"
                >
                  {a.name}
                </text>
              </g>
            ))}
            <polygon
              points={para.map((p) => `${p.x},${p.y}`).join(' ')}
              fill={SERIES[0]}
              fillOpacity={0.14}
              stroke={SERIES[0]}
              strokeOpacity={0.35}
              strokeWidth={1}
              data-testid="vec3-parallelogram"
            />
            {order.map(({ d, tip }) => (
              <Arrow key={d.key} tip={tip} d={d} />
            ))}
            <circle cx={C} cy={C} r={2.5} fill="rgb(var(--ink))" />
          </svg>
          <Legend
            items={[
              { label: <MathTex tex={`u = ${vecTex(u)}`} />, color: SERIES[0] },
              { label: <MathTex tex={`v = ${vecTex(v)}`} />, color: SERIES[1], dash: '7 4' },
              { label: <MathTex tex={`u \\times v = ${vecTex(f.cross)}`} />, color: SERIES[2], dash: '2 3' },
              ...(useW ? [{ label: <MathTex tex={`w = ${vecTex(w)}`} />, color: W_COLOR, dash: '10 3 2 3' }] : []),
            ]}
          />
          <p className="flex items-center gap-1.5 text-sm">
            <svg width="22" height="12" aria-hidden="true" className="shrink-0">
              <rect x="1" y="1" width="20" height="10" fill={SERIES[0]} fillOpacity={0.14} stroke={SERIES[0]} />
            </svg>
            {t('viz.vec3.parallelogram')}
          </p>
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <Field label={t('viz.vec3.azimuth', { deg: az })}>
              <input
                type="range"
                min={-180}
                max={180}
                step={5}
                value={az}
                onChange={(e) => setAz(Number(e.target.value))}
                data-testid="vec3-azimuth"
              />
            </Field>
            <Field label={t('viz.vec3.elevation', { deg: el })}>
              <input
                type="range"
                min={-90}
                max={90}
                step={5}
                value={el}
                onChange={(e) => setEl(Number(e.target.value))}
                data-testid="vec3-elevation"
              />
            </Field>
            <div className="flex items-end">
              <Btn
                onClick={() => {
                  setAz(AZ0);
                  setEl(EL0);
                }}
              >
                {t('viz.vec3.resetView')}
              </Btn>
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-3" data-testid="vec3-results">
          <Card title={t('viz.vec3.basic')}>
            <ul className="flex flex-col gap-1 text-sm">
              <li>
                <MathTex tex={`u + v = ${vecTex(f.sum)}`} />
              </li>
              <li>
                <MathTex tex={`u - v = ${vecTex(f.diff)}`} />
              </li>
              <li data-testid="vec3-dot" data-value={f.dot}>
                <MathTex
                  tex={`u \\cdot v = ${u.map((x, i) => `${par(x)} \\cdot ${par(v[i])}`).join(' + ')} = ${f.dot}`}
                />
              </li>
            </ul>
          </Card>
          <Card title={t('viz.vec3.crossTitle')}>
            <div className="flex flex-col gap-1 overflow-x-auto text-sm">
              <MathTex display tex={`u \\times v = ${cx.det}`} />
              <MathTex display tex={`= ${cx.expansion}`} />
              <p dir="ltr" className="w-fit">
                <MathTex tex="u \times v = " />{' '}
                <span data-testid="vec3-cross" data-value={f.cross.join(',')}>
                  <MathTex tex={cx.result} />
                </span>
              </p>
              <p className="text-xs text-sub">{t('viz.vec3.crossNote')}</p>
            </div>
          </Card>
          <Card title={t('viz.vec3.lengths')}>
            <ul className="flex flex-col gap-1 text-sm">
              <li>
                <MathTex tex={`|u| = ${chain(f.nu2)},\\quad |v| = ${chain(f.nv2)}`} />
              </li>
              <li data-testid="vec3-cross-norm">
                <MathTex tex={`|u \\times v| = \\sqrt{${f.cross.map(sq).join(' + ')}} = ${chain(f.nc2)}`} />
              </li>
              <li data-testid="vec3-area">
                {t('viz.vec3.parArea')}: <MathTex tex={`|u \\times v| = ${surdTex(f.crossNorm)}`} />
              </li>
              <li data-testid="vec3-triangle">
                {t('viz.vec3.triArea')}: <MathTex tex={`\\tfrac{1}{2}|u \\times v| = ${surdTex(f.triangle)}`} />
              </li>
            </ul>
          </Card>
          <Card title={t('viz.vec3.angle')}>
            <ul className="flex flex-col gap-1 text-sm">
              {f.cos ? (
                <>
                  <li data-testid="vec3-cos">
                    <MathTex
                      tex={`\\cos\\theta = \\frac{u \\cdot v}{|u|\\,|v|} = \\frac{${f.dot}}{${sqrtTex(f.nu2)} \\cdot ${sqrtTex(f.nv2)}} = ${surdTex(f.cos)}`}
                    />
                  </li>
                  <li data-testid="vec3-theta">
                    <MathTex
                      tex={`\\theta ${f.angleExact ? '=' : '\\approx'} ${f.angleExact ? f.angleDeg : f.angleDeg!.toFixed(1)}^\\circ`}
                    />
                    {!f.angleExact && <span className="text-sub"> ({t('viz.vec3.approx')})</span>}
                  </li>
                </>
              ) : (
                <li data-testid="vec3-cos">{t('viz.vec3.angleUndefined')}</li>
              )}
              <li data-testid="vec3-perp" data-value={String(f.perpendicular)}>
                {t(f.perpendicular ? 'viz.vec3.perpYes' : 'viz.vec3.perpNo')}
              </li>
              <li data-testid="vec3-parallel" data-value={String(f.parallel)}>
                {t(f.parallel ? 'viz.vec3.parallelYes' : 'viz.vec3.parallelNo')}
              </li>
              {(f.nu2 === 0 || f.nv2 === 0) && <li className="text-sub">{t('viz.vec3.zeroNote')}</li>}
            </ul>
          </Card>
          {useW && (
            <Card title={t('viz.vec3.tripleTitle')}>
              <div className="flex flex-col gap-1 overflow-x-auto text-sm">
                <MathTex tex={`v \\times w = ${vecTex(vw)}`} />
                <span data-testid="vec3-triple" data-value={tp}>
                  <MathTex display tex={`u \\cdot (v \\times w) = ${tripleDetTex(u, v, w)} = ${tp}`} />
                </span>
                <p data-testid="vec3-volume">
                  {t('viz.vec3.volume')}: <MathTex tex={`V = |u \\cdot (v \\times w)| = ${Math.abs(tp)}`} />
                </p>
                <p data-testid="vec3-coplanar" data-value={String(tp === 0)}>
                  {t(tp === 0 ? 'viz.vec3.coplanar' : 'viz.vec3.notCoplanar')}
                </p>
              </div>
            </Card>
          )}
        </div>
      </div>
      <p className="text-xs text-sub">{t('viz.vec3.method')}</p>
    </div>
  );
}
