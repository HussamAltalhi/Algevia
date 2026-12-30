// B14: four methods for a zero side by side, the polynomial through given points, and the iteration of Gauss–Seidel.
import { useMemo, useState } from 'react';
import { Rat } from '../../../core/rational.ts';
import { texNum } from '../../../core/tex.ts';
import { seidelRun, strictlyDiagonallyDominant } from '../../../engines/math/matrices.ts';
import { pn, polyTex, shiftTex } from '../../../engines/math/m32/poly.ts';
import { constant, dec, decTex, exactFunction, formula, ratFrom, ratNumber, roundUp } from '../../../labs/formula.ts';
import {
  equalNodes,
  interpolate,
  MAX_POINTS,
  nearValue,
  shortList,
  shortText,
  valueAt,
  type Interpolation,
} from '../../../labs/interpolation.ts';
import { awayFromZero } from '../../../labs/interval.ts';
import { ok, rat, type Reader } from '../../../labs/read.ts';
import {
  bisection,
  fixedPoint,
  halvingBounds,
  MAX_ITERATIONS,
  newton,
  referenceZero,
  secant,
  zeroAccuracy,
  type End,
  type Track,
} from '../../../labs/root-finding.ts';
import { compile, derivative, toTex, type Node } from '../../../viz/expr.ts';
import { fmt, samplePieces } from '../../../viz/numeric.ts';
import { Btn } from '../../kit.tsx';
import { MathTex } from '../../math.tsx';
import { DASHES, Legend, Plot, SERIES, type Curve } from '../../viz/Plot.tsx';
import {
  bi,
  DataTable,
  FixInput,
  IntField,
  MatrixField,
  Note,
  panel,
  Result,
  Text,
  TextField,
  useBi,
  useField,
  useMatrix,
} from '../kit.tsx';
import { Tall, viewOf } from '../math1.tsx';

const FX = formula(['x']);
const VALUE = constant(-1e6, 1e6);
function useFormula(text: string, read: Reader<Node> = FX): Node | null {
  return useMemo(() => {
    const r = read(text);
    return r.ok ? r.value : null;
  }, [text, read]);
}

// ---------------------------------------------------------------- zeros
interface RootStart {
  f: string;
  g: string;
  a: string;
  b: string;
  x0: string;
  steps: number;
}
const METHODS = [
  { id: 'bisection', title: bi('Bisection', 'التنصيف') },
  { id: 'newton', title: bi('Newton', 'نيوتن') },
  { id: 'secant', title: bi('Secant', 'القاطع') },
  { id: 'fixed', title: bi('Fixed point', 'النقطة الثابتة') },
] as const;
const INK = 'rgb(var(--ink))';
const LINES = [
  { color: SERIES[0], dash: DASHES[0] },
  { color: SERIES[1], dash: DASHES[1] },
  { color: SERIES[2], dash: DASHES[2] },
  { color: INK, dash: '10 3 2 3' },
];
const ENDED: Record<End, ReturnType<typeof bi>> = {
  steps: bi('All steps done; the last value is ${x}$.', 'اكتملت الخطوات، والقيمة الأخيرة ${x}$.'),
  zero: bi('Arrived at ${x}$ (steps: {n}).', 'وصلت إلى ${x}$ (عدد الخطوات: {n}).'),
  stuck: bi(
    'Stops at ${x}$ (steps: {n}): the next step is too small to change the value, but $f$ is not $0$ there.',
    'تتوقف عند ${x}$ (عدد الخطوات: {n}): الخطوة التالية أصغر من أن تغيّر القيمة، لكن $f$ لا تساوي $0$ هناك.',
  ),
  noChange: bi(
    'Cannot start: $f(a)$ and $f(b)$ have the same sign.',
    'لا يمكن البدء: إشارتا $f(a)$ و$f(b)$ متساويتان.',
  ),
  flat: bi(
    'Stops at ${x}$: the tangent or chord is horizontal there, so it has no zero and there is no next value.',
    'تتوقف عند ${x}$: المماس أو القاطع أفقي هناك، فلا صفر له ولا قيمة تالية.',
  ),
  cycle: bi(
    'Goes in a circle: every {p} steps the same values come again, for ever.',
    'تدور في حلقة مغلقة: تعود القيم نفسها كل {p} من الخطوات إلى ما لا نهاية.',
  ),
  far: bi(
    'Not followed any further: the value has passed $10^8$ (steps: {n}).',
    'لا تُتابَع بعد ذلك: تجاوزت القيمة $10^8$ (عدد الخطوات: {n}).',
  ),
  gap: bi('Stops after ${x}$: the next value is not defined.', 'تتوقف بعد ${x}$: القيمة التالية غير معرّفة.'),
  jump: bi(
    'The halves close in on ${x}$, but $f$ jumps, has a pole or is not defined there. So this is not a zero, and there is no bound.',
    'تضيق الأنصاف حول ${x}$، لكن الدالة $f$ تقفز هناك أو لها قطب أو ليست معرّفة. فهو ليس صفرًا، ولا سقف للخطأ.',
  ),
};

function Roots({ start }: { start: RootStart }) {
  const w = useBi();
  const fText = useField(start.f, FX);
  const gText = useField(start.g, FX);
  const a = useField(start.a, VALUE);
  const b = useField(start.b, VALUE);
  const x0 = useField(start.x0, VALUE);
  const [steps, setSteps] = useState(start.steps);
  const f = useFormula(fText.text);
  const g = useFormula(gText.text);
  const [A, B, X] = [a.value, b.value, x0.value];
  const order = A !== null && B !== null && A >= B;
  const r = useMemo(() => {
    if (!f || !g || A === null || B === null || X === null || A >= B) return null;
    const F = compile(f);
    const d = derivative(f);
    const D = compile(d);
    const half = bisection((x) => F(x), A, B, steps);
    const others: Track[] = [
      newton(
        (x) => F(x),
        (x) => D(x),
        X,
        steps,
      ),
      secant((x) => F(x), A, B, steps),
      fixedPoint(compile(g), X, steps),
    ];
    const tracks: Track[] = [half, ...others];
    const sure = (x: number) => awayFromZero(f, x);
    const found = referenceZero((x) => F(x), A, B, others);
    const accuracy = found === null ? null : zeroAccuracy((x) => F(x), found, sure);
    const exact = half.end === 'zero' ? exactFunction(fText.text)?.(ratFrom(half.xs[half.xs.length - 1])) : null;
    return {
      F,
      d,
      half,
      tracks,
      // without its accuracy a zero is no measure for errors
      zero: accuracy === null ? null : found,
      accuracy: accuracy ?? 0,
      bound: halvingBounds(half, sure),
      exactZero: !!exact?.isZero(),
    };
  }, [f, g, A, B, X, steps, fText.text]);

  let view = <FixInput />;
  if (order)
    view = (
      <p className="text-sm" role="status" data-testid="root-order">
        <Text b={bi('$a$ must be smaller than $b$.', 'يجب أن يكون $a$ أصغر من $b$.')} />
      </p>
    );
  else if (r) {
    const { F, half, tracks, zero, accuracy, bound, exactZero } = r;
    const rows = Math.max(...tracks.map((t) => t.xs.length), 1);
    const v = viewOf([F], Math.min(A!, X!), Math.max(B!, X!));
    const last = (t: Track) => t.xs[t.xs.length - 1];
    const err = (t: Track, k: number) => (zero === null || k >= t.xs.length ? null : Math.abs(t.xs[k] - zero));
    // errors smaller than the accuracy of the zero itself cannot be told apart
    const low = Math.ceil(Math.log10(2 * accuracy || 1));
    const floor = 10 ** low;
    const curves: Curve[] = tracks.map((t, i) => ({
      ...LINES[i],
      pieces: [t.xs.map((x, k) => ({ x: k, y: Math.log10(Math.max(floor, Math.abs(x - (zero ?? 0)))) }))],
    }));
    const best = bound[bound.length - 1] ?? null;
    const fix = tracks[3];
    const strange = fix.xs.length > 0 && fix.end !== 'gap' && fix.end !== 'far' && Math.abs(F(last(fix))) > 1e-3;
    view = (
      <>
        <MathTex tex={`f'(x) = ${toTex(r.d)}`} />
        <Plot
          view={v}
          curves={[{ pieces: samplePieces((x) => F(x), v.x0, v.x1, 600, (v.y1 - v.y0) * 2), color: SERIES[0] }]}
          dots={[
            { p: { x: A!, y: 0 }, color: SERIES[2], label: 'a' },
            { p: { x: B!, y: 0 }, color: SERIES[2], label: 'b' },
            ...(Number.isFinite(F(X!)) ? [{ p: { x: X!, y: F(X!) }, color: SERIES[1], label: 'x₀' }] : []),
            ...(zero === null ? [] : [{ p: { x: zero, y: 0 }, color: SERIES[0], hollow: true }]),
          ]}
          label={w(bi('Graph of f with a, b and the starting value', 'منحنى f مع a وb وقيمة البداية'))}
          hover={(x) => [{ label: 'f(x)', color: SERIES[0], value: fmt(F(x), 6) }]}
        />
        <Result label={w(bi('What happened', 'ما الذي حدث'))} kind="approx" testId="root-ends">
          <ul className="flex max-w-prose list-disc flex-col gap-1 ps-5 text-sm">
            {tracks.map((t, i) => (
              <li key={i} data-end={t.end}>
                <strong className="font-medium">{w(METHODS[i].title)}:</strong>{' '}
                <Text
                  b={ENDED[t.end]}
                  p={{
                    x: t.xs.length ? decTex(half.at !== undefined && i === 0 ? half.at : last(t), 12) : '',
                    n: i === 0 ? half.intervals.length : t.xs.length - 1,
                    p: t.period ?? 0,
                  }}
                />{' '}
                {i === 0 ? (
                  exactZero ? (
                    <Text b={bi('There $f$ is exactly $0$.', 'والدالة $f$ تساوي $0$ تمامًا هناك.')} />
                  ) : (
                    (t.end === 'steps' || t.end === 'zero') && (
                      <Text
                        b={
                          best === null
                            ? bi(
                                'No bound: $f$ is so close to $0$ at $a$ or $b$ that rounding hides its sign.',
                                'لا سقف للخطأ: $f$ قريبة من $0$ عند $a$ أو $b$ إلى حد أن التقريب يخفي إشارتها.',
                              )
                            : bi(
                                'If $f$ is continuous, the error is certainly at most ${e}$.',
                                'إذا كانت $f$ متصلة فالخطأ لا يتجاوز ${e}$ بالتأكيد.',
                              )
                        }
                        p={{ e: best === null ? '' : decTex(roundUp(best), 4) }}
                      />
                    )
                  )
                ) : (
                  <span className="text-sub">{w(bi('No guarantee.', 'دون ضمان.'))}</span>
                )}
              </li>
            ))}
          </ul>
        </Result>
        {strange && (
          <Note testId="not-a-zero">
            <Text
              b={bi(
                'The iteration $x = g(x)$ did not end at a zero of $f$. Check that $x = g(x)$ and $f(x) = 0$ have the same solutions, or that the iteration converges.',
                'لم ينتهِ التكرار $x = g(x)$ عند صفر للدالة $f$. تأكد أن للمعادلتين $x = g(x)$ و$f(x) = 0$ الحلول نفسها، أو أن التكرار يتقارب.',
              )}
            />
          </Note>
        )}
        {zero !== null && (
          <section className="flex min-w-0 flex-col gap-2">
            <h2 className="font-medium">
              <Text
                b={bi('Error against the zero $x^* \\approx {z}$', 'الخطأ بالنسبة إلى الصفر $x^* \\approx {z}$')}
                p={{ z: decTex(zero, 12) }}
              />
            </h2>
            <Plot
              view={{ x0: -0.5, x1: Math.max(4, rows - 0.5), y0: low - 1, y1: 3 }}
              curves={curves}
              label={w(
                bi(
                  'Logarithm of the error after each step; the numbers stand in the table below.',
                  'لوغاريتم الخطأ بعد كل خطوة، والأعداد في الجدول أدناه.',
                ),
              )}
            />
            <Legend items={METHODS.map((q, i) => ({ label: w(q.title), ...LINES[i] }))} />
            <Note>
              <Text
                b={bi(
                  'Horizontal: the step. Vertical: $\\log_{10}$ of the error, so $-6$ means an error of $10^{-6}$. The zero itself is only known to about $10^{{e}}$; smaller errors are drawn at ${e}$.',
                  'المحور الأفقي: رقم الخطوة. والمحور الرأسي: $\\log_{10}$ للخطأ، فالقيمة $-6$ تعني خطأ قدره $10^{-6}$. والصفر نفسه معروف بدقة $10^{{e}}$ تقريبًا فقط، ولذلك تُرسم الأخطاء الأصغر منها عند ${e}$.',
                )}
                p={{ e: low }}
              />
            </Note>
          </section>
        )}
        <Tall>
          <DataTable
            label={w(bi('Values of the four methods', 'قيم الطرق الأربع'))}
            testId="root-table"
            head={['k', ...METHODS.map((q) => ({ title: w(q.title), num: true }))]}
            rows={Array.from({ length: rows }, (_, k) => [
              k,
              ...tracks.map((t) => (k < t.xs.length ? dec(t.xs[k], 12) : '')),
            ])}
          />
        </Tall>
        {zero !== null && (
          <Tall>
            <DataTable
              label={w(bi('Errors of the four methods', 'أخطاء الطرق الأربع'))}
              testId="error-table"
              head={[
                'k',
                { title: w(bi('Bound of bisection', 'سقف خطأ التنصيف')), num: true },
                ...METHODS.map((q) => ({ title: w(q.title), num: true })),
              ]}
              rows={Array.from({ length: rows }, (_, k) => [
                k,
                k < bound.length && half.end !== 'jump' ? (bound[k] === null ? '—' : dec(roundUp(bound[k], 3), 3)) : '',
                ...tracks.map((t) => {
                  const e = err(t, k);
                  return e === null ? '' : e < floor ? `< ${dec(floor, 1)}` : dec(e, 3);
                }),
              ])}
            />
          </Tall>
        )}
      </>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        <TextField label="f(x) =" f={fText} testId="root-f" className="w-64" />
        <TextField
          label={w(bi('g(x) for the fixed point x = g(x)', 'g(x) للنقطة الثابتة x = g(x)'))}
          f={gText}
          testId="root-g"
          className="w-64"
        />
        <TextField label="a" f={a} testId="root-a" className="w-24" />
        <TextField label="b" f={b} testId="root-b" className="w-24" />
        <TextField label="x₀" f={x0} testId="root-x0" className="w-24" />
        <IntField
          label={w(bi('Steps', 'عدد الخطوات'))}
          value={steps}
          onChange={setSteps}
          lo={1}
          hi={MAX_ITERATIONS}
          testId="root-steps"
        />
      </div>
      {view}
    </div>
  );
}

// ---------------------------------------------------------------- interpolation
const POINTS = shortList(1, MAX_POINTS);
const EVAL = rat(-1000, 1000);
/** The function to compare with may be left out. */
const MAYBE_FX: Reader<Node | 'none'> = (text) => (text.trim() ? FX(text) : ok('none'));
interface PointsStart {
  xs: string;
  ys: string;
  at: string;
  f: string;
}

const newtonTex = (r: Interpolation, xs: Rat[]) =>
  r.c
    .map((c, k) => {
      const factors = xs.slice(0, k).map((x) => (x.isZero() ? 'x' : `(${shiftTex('x', x)})`));
      return `${k ? ' + ' : ''}${k ? pn(c) : texNum(c)}${factors.join('')}`;
    })
    .join('');

function Points({ start }: { start: PointsStart }) {
  const w = useBi();
  const xs = useField(start.xs, POINTS);
  const ys = useField(start.ys, POINTS);
  const at = useField(start.at, EVAL);
  const known = useField(start.f, MAYBE_FX);
  const r = useMemo(() => {
    const [p, q] = [POINTS(xs.text), POINTS(ys.text)];
    if (!p.ok || !q.ok) return null;
    if (p.value.length !== q.value.length) return { k: 'count' as const, n: p.value.length, m: q.value.length };
    const same = equalNodes(p.value);
    if (same) return { k: 'same' as const, x: p.value[same[0]] };
    return { k: 'ok' as const, xs: p.value, ys: q.value, r: interpolate(p.value, q.value) };
  }, [xs.text, ys.text]);
  const fNode = known.value && known.value !== 'none' ? known.text : '';
  const f = useMemo(() => {
    const n = fNode ? FX(fNode) : null;
    return n?.ok ? compile(n.value) : null;
  }, [fNode]);
  const exact = useMemo(() => (fNode ? exactFunction(fNode) : null), [fNode]);
  /** y values from the known function; null where it has none that can be written with 6 digits */
  const taken = f && xs.value ? xs.value.map((x) => shortText(exact?.(x) ?? null, f(x.toNumber()))) : null;
  const missing = taken ? taken.indexOf(null) : -1;
  const nodes = r?.k === 'ok' ? r : null;
  const c = useMemo(() => {
    if (!nodes) return null;
    const P = nearValue(nodes.r, nodes.xs);
    const sorted = [...nodes.xs].sort((x, y) => x.cmp(y));
    const [lo, hi] = [sorted[0].toNumber(), sorted[sorted.length - 1].toNumber()];
    // between the nodes the error shows; at the nodes it is 0
    const between = sorted.slice(1).map((x, i) => x.add(sorted[i]).div(2));
    let worst: { x: number; e: number } | null = null;
    if (f && hi > lo)
      for (let i = 0; i <= 400; i++) {
        const x = lo + ((hi - lo) * i) / 400;
        const e = Math.abs(P(x) - f(x));
        if (Number.isFinite(e) && (!worst || e > worst.e)) worst = { x, e };
      }
    return { P, lo, hi, between, worst };
  }, [nodes, f]);

  let view = <FixInput />;
  if (r?.k === 'count' || r?.k === 'same')
    view = (
      <p className="max-w-prose text-sm" role="status" data-testid="points-problem">
        {r.k === 'count' ? (
          <Text
            b={bi(
              'Every point needs both coordinates: there are {n} values of $x$ and {m} values of $y$.',
              'لكل نقطة إحداثيان: عدد قيم $x$ هو {n} وعدد قيم $y$ هو {m}.',
            )}
            p={{ n: r.n, m: r.m }}
          />
        ) : (
          <Text
            b={bi(
              'The value $x = {x}$ appears twice. A function has only one value there, so all nodes must differ.',
              'تتكرر القيمة $x = {x}$ مرتين. وللدالة قيمة واحدة فقط هناك، فيجب أن تختلف كل العقد.',
            )}
            p={{ x: texNum(r.x) }}
          />
        )}
      </p>
    );
  else if (nodes && c) {
    const { xs: X, ys: Y, r: poly } = nodes;
    const v = viewOf(
      [c.P, ...(f ? [f] : [])],
      c.lo,
      c.hi,
      Y.map((y) => y.toNumber()),
    );
    const X0 = at.value;
    const value = X0 ? valueAt(poly, X0) : null;
    view = (
      <>
        <Result label={w(bi('Newton form', 'صيغة نيوتن'))} kind="exact" testId="newton-form">
          <MathTex tex={`P(x) = ${newtonTex(poly, X)}`} />
        </Result>
        <Result label={w(bi('Expanded', 'بعد فك الأقواس'))} kind="exact" testId="expanded">
          <MathTex tex={`P(x) = ${polyTex(poly.p)}`} />
        </Result>
        <Plot
          view={v}
          curves={[
            { pieces: samplePieces(c.P, v.x0, v.x1, 600), color: SERIES[0] },
            ...(f
              ? [{ pieces: samplePieces(f, v.x0, v.x1, 600, (v.y1 - v.y0) * 2), color: SERIES[1], dash: DASHES[1] }]
              : []),
          ]}
          dots={X.map((x, i) => ({ p: { x: x.toNumber(), y: Y[i].toNumber() }, color: SERIES[0] }))}
          label={w(bi('Polynomial through the points', 'كثيرة الحدود المارة بالنقاط'))}
          hover={(x) => [
            { label: 'P(x)', color: SERIES[0], value: fmt(c.P(x), 6) },
            ...(f ? [{ label: 'f(x)', color: SERIES[1], value: fmt(f(x), 6) }] : []),
          ]}
        />
        <Legend
          items={[{ label: 'P', color: SERIES[0] }, ...(f ? [{ label: 'f', color: SERIES[1], dash: DASHES[1] }] : [])]}
        />
        {value && X0 ? (
          <Result label={w(bi('Value', 'القيمة'))} kind="exact" testId="value-at">
            <MathTex tex={`P\\left(${texNum(X0)}\\right) = ${texNum(value)}`} />
          </Result>
        ) : (
          <FixInput />
        )}
        <section className="flex min-w-0 flex-col gap-2">
          <h2 className="font-medium">{w(bi('Divided differences', 'الفروق المقسومة'))}</h2>
          <DataTable
            label={w(bi('Divided differences', 'الفروق المقسومة'))}
            testId="differences"
            head={['x', 'y', ...X.slice(1).map((_, k) => String(k + 1))].map((title) => ({ title, num: true }))}
            rows={X.map((x, i) => [
              <MathTex key="x" tex={texNum(x)} />,
              ...poly.t.map((col, k) =>
                i < k ? (
                  ''
                ) : (
                  <span key={k} className={i === k ? 'inline-block border-b-2 border-accent' : ''}>
                    <MathTex tex={texNum(col[i - k])} />
                  </span>
                ),
              ),
            ])}
          />
          <Note>
            <Text
              b={bi(
                'Column $k$: difference of two neighbours on the left, divided by the distance of the outer nodes. The underlined entries are the coefficients of the Newton form.',
                'العمود $k$: فرق قيمتين متجاورتين من العمود الأيسر مقسومًا على المسافة بين العقدتين الطرفيتين. والعناصر التي تحتها خط هي معاملات صيغة نيوتن.',
              )}
            />
          </Note>
        </section>
        {f && c.between.length > 0 && (
          <section className="flex min-w-0 flex-col gap-2">
            <h2 className="font-medium">
              {w(bi('Error half-way between the nodes', 'الخطأ في منتصف المسافة بين العقد'))}
            </h2>
            <DataTable
              label={w(bi('Error of the interpolation', 'خطأ الاستيفاء'))}
              testId="points-errors"
              head={['x', 'P(x) ≈', 'f(x) ≈', 'P − f ≈'].map((title) => ({ title, num: true }))}
              rows={c.between.map((x) => {
                const p = valueAt(poly, x);
                const fx = exact?.(x) ?? null;
                const y = fx ? fx.toNumber() : f(x.toNumber());
                return [
                  x.toString().replace('-', '−'),
                  dec(ratNumber(p)),
                  dec(y),
                  dec(fx ? ratNumber(p.sub(fx)) : ratNumber(p) - y, 4),
                ];
              })}
            />
            {c.worst && (
              <Result
                label={w(bi('Largest error found at 401 places', 'أكبر خطأ وُجد عند 401 موضع'))}
                kind="approx"
                testId="worst"
                tex={`|P - f| \\approx ${decTex(c.worst.e, 4)}\\quad (x \\approx ${decTex(c.worst.x, 4)})`}
              />
            )}
          </section>
        )}
      </>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <TextField label={w(bi('Values of x', 'قيم x'))} f={xs} testId="points-x" />
        <TextField label={w(bi('Values of y', 'قيم y'))} f={ys} testId="points-y" />
        <TextField label={w(bi('Evaluate at x =', 'احسب عند x ='))} f={at} testId="points-at" />
        <div className="flex flex-wrap items-end gap-2">
          <TextField
            label={w(bi('Known function to compare with (optional)', 'دالة معروفة للمقارنة (اختياري)'))}
            f={known}
            testId="points-f"
            className="grow"
          />
          {f && (
            <Btn
              onClick={() => ys.setText(taken!.join(', '))}
              disabled={!taken || missing >= 0}
              data-testid="points-fill"
            >
              {w(bi('Take y from it', 'خذ y منها'))}
            </Btn>
          )}
        </div>
      </div>
      {f && (
        <Note testId="points-fill-note">
          {missing >= 0 ? (
            <Text
              b={bi(
                'At $x = {x}$ the known function has no value, or one that is too large, so $y$ cannot be taken from it.',
                'ليس للدالة المعروفة قيمة عند $x = {x}$، أو أن قيمتها أكبر من الحد المسموح، فلا يمكن أخذ $y$ منها.',
              )}
              p={{ x: texNum(xs.value![missing]) }}
            />
          ) : (
            <Text
              b={bi(
                '“Take y from it” writes short fractions exactly and rounds every other value to 6 digits.',
                'يكتب الزر «خذ y منها» الكسور القصيرة كما هي، ويقرّب كل قيمة أخرى إلى 6 أرقام.',
              )}
            />
          )}
        </Note>
      )}
      {view}
    </div>
  );
}

// ---------------------------------------------------------------- Gauss–Seidel
const SWEEPS = 12;
function Seidel({ start }: { start: string[][] }) {
  const w = useBi();
  const m = useMatrix(start);
  const [k, setK] = useState(8);
  const r = useMemo(() => {
    const v = m.value;
    if (!v || v[0].length !== v.length + 1) return null;
    const whole = v.every((row) => row.every((x) => x.isInt() && x.abs().cmp(1000) <= 0));
    if (!whole) return { problem: 'whole' as const };
    const n = v.length;
    const A = v.map((row) => row.slice(0, n).map((x) => x.toInt()));
    if (A.some((row, i) => row[i] === 0)) return { problem: 'zero' as const };
    const b = v.map((row) => row[n].toInt());
    const run = seidelRun({ A, b, x0: b.map(() => 0), iterations: k, tolerance: '0', digits: 6 });
    return { rows: run.rows, dominant: strictlyDiagonallyDominant(A), n };
  }, [m.value, k]);
  const n = m.text.length;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        <MatrixField name="[A|b]" m={m} fixed />
        <IntField
          label={w(bi('Iterations', 'عدد التكرارات'))}
          value={k}
          onChange={setK}
          lo={1}
          hi={SWEEPS}
          testId="seidel-steps"
        />
      </div>
      {!r ? (
        <FixInput />
      ) : 'problem' in r ? (
        <p className="max-w-prose text-sm" role="status" data-testid="seidel-problem">
          <Text
            b={
              r.problem === 'whole'
                ? bi('Use whole numbers from $-1000$ to $1000$ here.', 'استعمل هنا أعدادًا صحيحة من $-1000$ إلى $1000$.')
                : bi(
                    'A diagonal entry is $0$. The method divides by it, so exchange two equations first.',
                    'أحد عناصر القطر $0$، والطريقة تقسم عليه، فبدّل معادلتين أولًا.',
                  )
            }
          />
        </p>
      ) : (
        <>
          <p className="max-w-prose text-sm" data-testid="seidel-dominant">
            <Text
              b={
                r.dominant
                  ? bi(
                      'In every row the diagonal entry outweighs all others together: the method certainly converges.',
                      'في كل صف يرجح عنصر القطر على البقية مجتمعة (هيمنة قطرية): تتقارب الطريقة بالتأكيد.',
                    )
                  : bi(
                      'The diagonal is not dominant in every row: the method may converge or not. There is no guarantee.',
                      'لا تتحقق الهيمنة القطرية في كل صف: قد تتقارب الطريقة وقد لا تتقارب، ولا ضمان.',
                    )
              }
            />
          </p>
          <Result
            label={w(bi('Values after each iteration', 'القيم بعد كل تكرار'))}
            kind="approx"
            testId="seidel-result"
          >
            <DataTable
              label={w(bi('Values after each iteration', 'القيم بعد كل تكرار'))}
              testId="seidel-table"
              head={[
                'k',
                ...Array.from({ length: n }, (_, i) => ({ title: <MathTex tex={`x_{${i + 1}}`} />, num: true })),
                { title: w(bi('largest change', 'أكبر تغيّر')), num: true },
                { title: w(bi('residual', 'الباقي')), num: true },
              ]}
              rows={r.rows.map((q) => [
                q.k,
                ...q.x.map((x) => dec(ratNumber(x))),
                dec(ratNumber(q.change), 3),
                dec(ratNumber(q.residual), 3),
              ])}
            />
          </Result>
        </>
      )}
    </div>
  );
}

const rows = (s: string) => s.split(';').map((r) => r.trim().split(/\s+/));
export default [
  panel<RootStart>({
    id: 'roots',
    title: bi('Zeros', 'أصفار الدوال'),
    how: [
      bi(
        'Bisection works on $[a, b]$, the secant method starts from $a$ and $b$, Newton and the fixed point from $x_0$.',
        'يعمل التنصيف على $[a, b]$، وتبدأ طريقة القاطع من $a$ و$b$، ونيوتن والنقطة الثابتة من $x_0$.',
      ),
      bi(
        'Compare the lines of the errors: a straight one gains the same number of digits in every step.',
        'قارن خطوط الأخطاء: الخط المستقيم يكسب العدد نفسه من المنازل في كل خطوة.',
      ),
      bi('Try the examples in which a method fails.', 'جرّب الأمثلة التي تفشل فيها إحدى الطرق.'),
    ],
    exact: bi(
      'All values are decimals with about 16 digits, shown rounded. Only bisection has a certain bound, and only for a continuous function. It allows for rounding, which can hide the sign close to a zero.',
      'كل القيم أعداد عشرية بنحو 16 رقمًا وتُعرض مقرّبة. وللتنصيف وحده سقف خطأ مؤكد، وللدوال المتصلة فقط، وهو يراعي أن التقريب قد يخفي الإشارة قرب الصفر.',
    ),
    presets: [
      {
        title: bi('All arrive', 'الكل يصل'),
        start: { f: 'x^3 + x - 4', g: '(4 - x)^(1/3)', a: '1', b: '2', x0: '1', steps: 20 },
      },
      {
        title: bi('Horizontal tangent', 'مماس أفقي'),
        start: { f: 'x^2 - 2', g: '(x + 2/x)/2', a: '0', b: '2', x0: '0', steps: 20 },
      },
      {
        title: bi('Newton in a circle', 'نيوتن في حلقة مغلقة'),
        start: { f: 'x^3 - 2x + 2', g: '-(2 - 2x)^(1/3)', a: '-2', b: '-1', x0: '0', steps: 20 },
      },
      {
        title: bi('No change of sign', 'بلا تغيّر في الإشارة'),
        start: { f: '(x - 1)^2', g: 'x - (x - 1)^2/2', a: '0', b: '3', x0: '2', steps: 25 },
      },
      {
        title: bi('A pole, not a zero', 'قطب لا صفر'),
        start: { f: '1/(x - 1)', g: 'x + 1/(x - 1)', a: '0', b: '3', x0: '2', steps: 20 },
      },
    ],
    View: Roots,
  }),
  panel<PointsStart>({
    id: 'interpolation',
    title: bi('Interpolation', 'الاستيفاء'),
    how: [
      bi(
        'Enter up to {n} points; exactly one polynomial of degree at most (number of points − 1) passes through them.'.replace(
          '{n}',
          String(MAX_POINTS),
        ),
        'أدخل نقاطًا لا يزيد عددها على {n}. تمر بها كثيرة حدود واحدة فقط لا تزيد درجتها على (عدد النقاط − 1).'.replace(
          '{n}',
          String(MAX_POINTS),
        ),
      ),
      bi('Give a known function to see the error between the points.', 'اكتب دالة معروفة لترى الخطأ بين النقاط.'),
      bi(
        'Compare the two examples of Runge: more points make the error at the border larger.',
        'قارن بين مثالي رونجه: تزيد النقاط فيكبر الخطأ قرب الطرفين.',
      ),
    ],
    exact: bi(
      'The polynomial and its values are exact fractions. Errors against a known function are rounded, and the largest error is only the largest one found.',
      'كثيرة الحدود وقيمها كسور تامة. والأخطاء بالنسبة إلى الدالة المعروفة مقرّبة، وأكبر خطأ هو أكبر ما وُجد فحسب.',
    ),
    presets: [
      { title: bi('Four points', 'أربع نقاط'), start: { xs: '0, 1, 2, 4', ys: '1, 3, 2, 5', at: '3', f: '' } },
      {
        title: bi('Square roots', 'جذور تربيعية'),
        start: { xs: '0, 1, 4, 9', ys: '0, 1, 2, 3', at: '2', f: 'sqrt(x)' },
      },
      {
        title: bi('Runge, 5 points', 'رونجه، 5 نقاط'),
        start: {
          xs: '-1, -1/2, 0, 1/2, 1',
          ys: '1/26, 4/29, 1, 4/29, 1/26',
          at: '3/4',
          f: '1/(1 + 25x^2)',
        },
      },
      {
        title: bi('Runge, 11 points', 'رونجه، 11 نقطة'),
        start: {
          xs: '-1, -4/5, -3/5, -2/5, -1/5, 0, 1/5, 2/5, 3/5, 4/5, 1',
          ys: '1/26, 1/17, 1/10, 1/5, 1/2, 1, 1/2, 1/5, 1/10, 1/17, 1/26',
          at: '9/10',
          f: '1/(1 + 25x^2)',
        },
      },
    ],
    View: Points,
  }),
  panel<string[][]>({
    id: 'gauss-seidel',
    title: bi('Gauss–Seidel', 'غاوس-سايدل'),
    how: [
      bi(
        'Each row is an equation; the last column holds the right-hand sides. The start is $0$ for every unknown.',
        'كل صف معادلة، وفي العمود الأخير الطرف الأيمن. وتبدأ كل المجاهيل من $0$.',
      ),
      bi(
        'Each equation corrects its own unknown and uses every new value at once.',
        'تصحح كل معادلة مجهولها، وتستعمل كل قيمة جديدة فور حسابها.',
      ),
      bi('Compare the two orders of the same equations.', 'قارن بين ترتيبي المعادلتين نفسيهما.'),
    ],
    exact: bi(
      'The iteration runs with exact fractions; only the shown decimals are rounded. The residual is the largest difference between the two sides.',
      'يجري التكرار بكسور تامة، والتقريب في الأعداد المعروضة فقط. والباقي هو أكبر فرق بين طرفي المعادلات.',
    ),
    presets: [
      { title: bi('Converges', 'تتقارب'), start: rows('5 1 11; 1 3 5') },
      { title: bi('Same equations, other order', 'المعادلتان بترتيب آخر'), start: rows('1 3 5; 5 1 11') },
      { title: bi('Three unknowns', 'ثلاثة مجاهيل'), start: rows('6 1 -1 9; 1 5 2 8; 2 -1 7 13') },
    ],
    View: Seidel,
  }),
];
