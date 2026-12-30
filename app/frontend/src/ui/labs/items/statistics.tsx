// B03: which measures follow one moving value; the least-squares line; how the means of samples spread.
import { useMemo, useState } from 'react';
import { Rat } from '../../../core/rational.ts';
import { intList } from '../../../labs/read.ts';
import { rootOf } from '../../../labs/numbers.ts';
import {
  binSums,
  drawSamples,
  LEVELS,
  MAX_POINTS,
  measures,
  pointList,
  regression,
  type Level,
  type Measures,
} from '../../../labs/stats.ts';
import { normalCdf, ratToNumber, surdToNumber } from '../../../viz/distributions.ts';
import { fmt, ticks } from '../../../viz/numeric.ts';
import { Btn, Field, Select } from '../../kit.tsx';
import { MathTex } from '../../math.tsx';
import { ChartFrame } from '../../parts.tsx';
import { useDrawnWidth } from '../../viz/drawn.ts';
import { Legend, Plot, SERIES } from '../../viz/Plot.tsx';
import {
  bi,
  Choice,
  DataTable,
  FixInput,
  IntField,
  Note,
  panel,
  Result,
  Text,
  TextField,
  useBi,
  useField,
} from '../kit.tsx';
import { Exactly, Item, RootOf } from '../math2.tsx';

const INK = 'rgb(var(--ink))';
const SUB = 'rgb(var(--sub))';

// ---------------------------------------------------------------- one value moves
const DATA = intList(3, 40, -100, 100);
const ROWS: { title: ReturnType<typeof bi>; of: (m: Measures) => string }[] = [
  { title: bi('Mean', 'المتوسط الحسابي'), of: (m) => m.mean.tex() },
  { title: bi('Median', 'الوسيط'), of: (m) => m.median.tex() },
  { title: bi('Mode', 'المنوال'), of: (m) => m.modes.map((x) => x.tex()).join(',\\,') || '-' },
  { title: bi('Range', 'المدى'), of: (m) => m.range.tex() },
  { title: bi('First quartile', 'الربيع الأول'), of: (m) => m.q1!.tex() },
  { title: bi('Third quartile', 'الربيع الثالث'), of: (m) => m.q3!.tex() },
  { title: bi('Interquartile range', 'المدى الربيعي'), of: (m) => m.iqr!.tex() },
  { title: bi('Variance of a population', 'تباين المجتمع'), of: (m) => m.pvar.tex() },
  { title: bi('Outliers', 'القيم المتطرفة'), of: (m) => m.outliers.map((x) => x.tex()).join(',\\,') || '-' },
];
function DotBox({ a, b, xs, moved }: { a: Measures; b: Measures; xs: number[]; moved: number }) {
  const w = useBi();
  const [box, W] = useDrawnWidth();
  const lo = Math.min(ratToNumber(a.min), ratToNumber(b.min));
  const hi = Math.max(ratToNumber(a.max), ratToNumber(b.max));
  const pad = Math.max(1, (hi - lo) * 0.05);
  const X = (v: number) => 16 + ((v - lo + pad) / (hi - lo + 2 * pad)) * (W - 32);
  const of = (r: Rat | null) => X(ratToNumber(r!));
  const seen = new Map<number, number>();
  const pile = Math.max(...xs.map((x) => xs.filter((y) => y === x).length));
  const gap = Math.min(13, 110 / pile);
  const base = 20 + (pile - 1) * gap;
  const dots = xs.map((x, i) => {
    const k = seen.get(x) ?? 0;
    seen.set(x, k + 1);
    return { x: X(x), y: base - 8 - k * gap, on: i === moved };
  });
  const plotOf = (m: Measures, y: number, dash?: string) => (
    <g stroke={dash ? SUB : INK} strokeWidth={1.75} fill="none" strokeDasharray={dash}>
      <line x1={of(m.min)} x2={of(m.q1)} y1={y} y2={y} />
      <line x1={of(m.q3)} x2={of(m.max)} y1={y} y2={y} />
      <rect x={of(m.q1)} y={y - 11} width={Math.max(1, of(m.q3) - of(m.q1))} height={22} />
      <line x1={of(m.median)} x2={of(m.median)} y1={y - 11} y2={y + 11} strokeWidth={3} strokeDasharray="" />
      <line x1={of(m.min)} x2={of(m.min)} y1={y - 6} y2={y + 6} />
      <line x1={of(m.max)} x2={of(m.max)} y1={y - 6} y2={y + 6} />
    </g>
  );
  const label = w(
    bi(
      'Dot plot of the data with the mean {m} and the median {d}; box plots after and before the change below it.',
      'مخطط نقاط للبيانات فيه المتوسط {m} والوسيط {d}، وتحته مخططا الصندوق بعد التغيير وقبله.',
    ),
    { m: fmt(ratToNumber(b.mean)), d: fmt(ratToNumber(b.median)) },
  );
  return (
    <div dir="ltr">
      <svg
        ref={box}
        viewBox={`0 0 ${W} ${base + 126}`}
        className="h-auto w-full max-w-2xl"
        role="img"
        aria-label={label}
        data-testid="dot-box"
      >
        <line x1={8} x2={W - 8} y1={base} y2={base} stroke={SUB} />
        {ticks(lo - pad, hi + pad, Math.max(4, Math.round(W / 90))).map((v) => (
          <g key={v}>
            <line x1={X(v)} x2={X(v)} y1={base} y2={base + 5} stroke={SUB} />
            <text x={X(v)} y={base + 30} fontSize={12} textAnchor="middle" fill={SUB}>
              {fmt(v)}
            </text>
          </g>
        ))}
        {dots.map((d, i) => (
          <circle
            key={i}
            cx={d.x}
            cy={d.y}
            r={d.on ? 7 : 5}
            fill={d.on ? SERIES[1] : SERIES[0]}
            stroke={d.on ? INK : 'none'}
            strokeWidth={2}
          />
        ))}
        <path d={`M${of(b.mean)},${base + 2} l-7,12 h14 z`} fill={INK} />
        {plotOf(b, base + 60)}
        {plotOf(a, base + 104, '4 3')}
      </svg>
    </div>
  );
}
function OneValue({ start }: { start: { text: string; i: number; v: number } }) {
  const w = useBi();
  const f = useField(start.text, DATA);
  const [i, setI] = useState(start.i);
  const [v, setV] = useState(start.v);
  const base = f.value;
  const at = base ? Math.min(i, base.length - 1) : 0;
  return (
    <div className="flex flex-col gap-4">
      <TextField label={w(bi('Data (whole numbers)', 'البيانات (أعداد صحيحة)'))} f={f} testId="one-data" />
      {base ? (
        <>
          <div className="flex flex-wrap gap-4">
            <Field label={w(bi('Value to move', 'القيمة التي تتحرك'))}>
              <Select
                value={at}
                data-testid="one-pick"
                onChange={(e) => {
                  setI(Number(e.target.value));
                  setV(base[Number(e.target.value)]);
                }}
              >
                {base.map((x, k) => (
                  <option key={k} value={k}>
                    {w(bi('No. {k}: {x}', 'رقم {k}: {x}'), { k: k + 1, x: `\u2066${x}\u2069` })}
                  </option>
                ))}
              </Select>
            </Field>
            <IntField
              label={w(bi('New value', 'القيمة الجديدة'))}
              value={v}
              onChange={setV}
              lo={-100}
              hi={100}
              testId="one-value"
            />
          </div>
          <Compare base={base} at={at} v={v} />
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}
function Compare({ base, at, v }: { base: number[]; at: number; v: number }) {
  const w = useBi();
  const xs = base.map((x, k) => (k === at ? v : x));
  const [a, b] = [base, xs].map((l) => measures(l.map((x) => Rat.of(x))));
  const rows = ROWS.map((r) => ({ title: w(r.title), a: r.of(a), b: r.of(b) }));
  return (
    <>
      <DotBox a={a} b={b} xs={xs} moved={at} />
      <Note>
        <Text
          b={bi(
            'The large framed dot is the moving value and the triangle marks the mean. Upper box plot: now. Dashed box plot: before the change.',
            'النقطة الكبيرة المؤطرة هي القيمة المتحركة، والمثلث يبيّن المتوسط الحسابي. مخطط الصندوق العلوي للبيانات الآن، والمتقطع لها قبل التغيير.',
          )}
        />
      </Note>
      <DataTable
        label={w(bi('Measures before and after', 'المقاييس قبل التغيير وبعده'))}
        testId="one-table"
        ltr={false}
        mark={(k) => rows[k].a !== rows[k].b}
        head={[w(bi('Measure', 'المقياس')), w(bi('Before', 'قبل')), w(bi('Now', 'الآن')), w(bi('Effect', 'الأثر'))]}
        rows={rows.map((r) => [
          r.title,
          <MathTex key="a" tex={r.a} />,
          <MathTex key="b" tex={r.b} />,
          w(r.a === r.b ? bi('stays', 'ثابت') : bi('moves', 'يتحرك')),
        ])}
      />
    </>
  );
}

// ---------------------------------------------------------------- regression
const POINTS = pointList(2, MAX_POINTS);
function Line({ start }: { start: string }) {
  const w = useBi();
  const f = useField(start, POINTS);
  const g = useMemo(() => {
    const r = POINTS(f.text);
    return r.ok ? { ps: r.value, r: regression(r.value) } : null;
  }, [f.text]);
  return (
    <div className="flex flex-col gap-4">
      <TextField label={w(bi('Points: x, y on each line', 'النقاط: x, y في كل سطر'))} f={f} testId="points" multiline />
      {g ? <Fit {...g} /> : <FixInput />}
    </div>
  );
}
function Fit({ ps, r }: { ps: { x: Rat; y: Rat }[]; r: ReturnType<typeof regression> }) {
  const w = useBi();
  const xy = ps.map((p) => ({ x: ratToNumber(p.x), y: ratToNumber(p.y) }));
  const at = r.slope && ((x: number) => ratToNumber(r.slope!) * x + ratToNumber(r.intercept!));
  const span = (vs: number[]) => {
    const [lo, hi] = [Math.min(...vs), Math.max(...vs)];
    const pad = (hi - lo) * 0.12 || Math.max(1, Math.abs(hi) * 0.1);
    return [lo - pad, hi + pad];
  };
  const [x0, x1] = span(xy.map((p) => p.x));
  const [y0, y1] = span([...xy.map((p) => p.y), ...(at ? xy.map((p) => at(p.x)) : [])]);
  const root = r.r2 && rootOf(r.r2);
  const signed = root && (r.sxy.sign() < 0 ? { ...root, coef: root.coef.neg() } : root);
  const line =
    r.slope && `\\hat{y} = ${r.slope.tex()}\\,x ${r.intercept!.sign() < 0 ? '-' : '+'} ${r.intercept!.abs().tex()}`;
  return (
    <>
      <Plot
        view={{ x0, x1, y0, y1 }}
        label={w(
          bi(
            'Scatter plot of {n} points with the least-squares line; dashed segments are the residuals listed in the table.',
            'مخطط انتشار فيه {n} من النقاط وخط المربعات الصغرى، والقطع المتقطعة هي البواقي المذكورة في الجدول.',
          ),
          { n: r.n },
        )}
        curves={
          at
            ? [
                { pieces: [[x0, x1].map((x) => ({ x, y: at(x) }))], color: SERIES[1] },
                { pieces: xy.map((p) => [p, { x: p.x, y: at(p.x) }]), color: SUB, dash: '4 3', width: 1.5 },
              ]
            : []
        }
        dots={xy.map((p) => ({ p, color: SERIES[0] }))}
      />
      <div className="grid gap-3 md:grid-cols-2">
        <Item title={bi('Means', 'المتوسطان')} testId="reg-means">
          <Exactly lhs="\bar{x}" r={r.mx} />
          <br />
          <Exactly lhs="\bar{y}" r={r.my} />
        </Item>
        <Item title={bi('Sums of products', 'مجاميع حواصل الضرب')} testId="reg-sums">
          <Exactly lhs="S_{xx} = \sum (x_i - \bar{x})^2" r={r.sxx} />
          <br />
          <Exactly lhs="S_{yy} = \sum (y_i - \bar{y})^2" r={r.syy} />
          <br />
          <Exactly lhs="S_{xy} = \sum (x_i - \bar{x})(y_i - \bar{y})" r={r.sxy} />
        </Item>
        {r.slope ? (
          <>
            <Item title={bi('Slope', 'الميل')} testId="reg-slope">
              <Exactly lhs="w = \frac{S_{xy}}{S_{xx}}" r={r.slope} />
            </Item>
            <Item title={bi('Intercept', 'الحد الثابت')} testId="reg-intercept">
              <Exactly lhs="b = \bar{y} - w\bar{x}" r={r.intercept!} />
            </Item>
            {line!.length < 60 && (
              <Item title={bi('Line', 'الخط')} testId="reg-line">
                <MathTex tex={line!} />
              </Item>
            )}
          </>
        ) : (
          <Note testId="reg-none">
            <Text
              b={bi(
                'All $x$ are equal, so $S_{xx} = 0$ and there is no line of the form $y = wx + b$.',
                'كل قيم $x$ متساوية، ولذلك $S_{xx} = 0$ ولا يوجد خط بالصورة $y = wx + b$.',
              )}
            />
          </Note>
        )}
        {r.r2 && signed ? (
          <>
            <Item title={bi('Share explained by the line', 'الجزء الذي يفسره الخط')} testId="reg-r2">
              <Exactly lhs="r^2 = \frac{S_{xy}^2}{S_{xx} \cdot S_{yy}}" r={r.r2} />
            </Item>
            <Item title={bi('Correlation coefficient', 'معامل الارتباط الخطي')} testId="reg-r">
              <RootOf lhs="r" s={signed} />
            </Item>
          </>
        ) : (
          <Note>
            <Text
              b={bi(
                '$r$ is not defined, because one of the two quantities does not vary.',
                'المعامل $r$ غير معرَّف لأن أحد المقدارين لا يتغير.',
              )}
            />
          </Note>
        )}
        {r.sse && (
          <Item title={bi('Sum of squared residuals', 'مجموع مربعات البواقي')} testId="reg-sse">
            <Exactly lhs="\sum (y_i - \hat{y}_i)^2" r={r.sse} />
          </Item>
        )}
      </div>
      {r.residuals && (
        <DataTable
          label={w(bi('Residuals', 'البواقي'))}
          testId="reg-residuals"
          head={['x', 'y', 'ŷ', 'y − ŷ'].map((title) => ({ title, num: true }))}
          rows={ps.map((p, i) => [p.x, p.y, p.y.sub(r.residuals![i]), r.residuals![i]].map(String))}
        />
      )}
      <Note>
        <Text
          b={bi(
            '$r$ measures only how close the points lie to a line; points on a curve can give $r = 0$. A correlation alone does not show that $x$ causes $y$.',
            'لا يقيس $r$ إلا مدى قرب النقاط من خط مستقيم، وقد تعطي نقاط على منحنى $r = 0$. ولا يثبت الارتباط وحده أن $x$ سبب $y$.',
          )}
        />
      </Note>
    </>
  );
}

// ---------------------------------------------------------------- sampling
interface SampleStart {
  pop: string;
  n: number;
  count: string;
}
const POP = intList(2, 60, -1000, 1000);
function Sampling({ start }: { start: SampleStart }) {
  const w = useBi();
  const f = useField(start.pop, POP);
  const [n, setN] = useState(start.n);
  const [count, setCount] = useState(start.count);
  const [seed, setSeed] = useState(1);
  const [level, setLevel] = useState('95');
  return (
    <div className="flex flex-col gap-4">
      <TextField label={w(bi('Population (whole numbers)', 'المجتمع (أعداد صحيحة)'))} f={f} testId="pop" />
      <div className="flex flex-wrap items-start gap-4">
        <IntField
          label={w(bi('Sample size n', 'حجم العينة n'))}
          value={n}
          onChange={setN}
          lo={1}
          hi={50}
          testId="sample-n"
        />
        <Choice
          label={w(bi('Number of samples', 'عدد العينات'))}
          value={count}
          onChange={setCount}
          testId="sample-count"
          options={['100', '1000', '5000'].map((id) => ({ id, title: bi(id, id) }))}
        />
        <Choice
          label={w(bi('Confidence level', 'مستوى الثقة'))}
          value={level}
          onChange={setLevel}
          testId="sample-level"
          options={Object.keys(LEVELS).map((id) => ({ id, title: bi(`${id} %`, `${id} %`) }))}
        />
        <IntField
          label={w(bi('Seed', 'البذرة'))}
          value={seed}
          onChange={setSeed}
          lo={1}
          hi={9999}
          testId="sample-seed"
        />
      </div>
      <Btn className="w-fit" onClick={() => setSeed((seed % 9999) + 1)} data-testid="sample-again">
        {w(bi('Draw new samples', 'اسحب عينات جديدة'))}
      </Btn>
      {f.value ? (
        <Means pop={f.value} n={n} count={Number(count)} seed={seed} level={Number(level) as Level} />
      ) : (
        <FixInput />
      )}
    </div>
  );
}
function Means({
  pop,
  n,
  count,
  seed,
  level,
}: {
  pop: number[];
  n: number;
  count: number;
  seed: number;
  level: Level;
}) {
  const w = useBi();
  const key = pop.join();
  const s = useMemo(() => drawSamples(key.split(',').map(Number), n, count, seed, level), [key, n, count, seed, level]);
  const m = measures(pop.map((x) => Rat.of(x)));
  const se = rootOf(m.pvar.div(n));
  const [mu, dev] = [ratToNumber(m.mean), surdToNumber(se)];
  const { bins, step } = binSums(s.sums, pop, n);
  const avg = s.sums.reduce((a, b) => a + b, 0) / count / n;
  const sd = Math.sqrt(s.sums.reduce((a, b) => a + (b / n - avg) ** 2, 0) / count);
  // what the normal distribution expects in a bin, from half a step before to half a step after its possible sums
  const normal = bins.map((b) =>
    dev ? count * (normalCdf((b.hi + step / 2) / n, mu, dev) - normalCdf((b.lo - step / 2) / n, mu, dev)) : 0,
  );
  const top = Math.max(...bins.map((b) => b.count), ...normal);
  const [box, W] = useDrawnWidth();
  const bw = (W - 20) / bins.length;
  const H = W < 480 ? 150 : 220;
  const name = (b: { lo: number; hi: number }) =>
    b.lo === b.hi ? fmt(b.lo / n, 4) : `${fmt(b.lo / n, 4)} … ${fmt(b.hi / n, 4)}`;
  const some = s.sums.slice(0, 20).map((x) => x / n);
  const reach = (LEVELS[level] / 1000) * dev;
  const [x0, x1] = [Math.min(mu, ...some) - reach, Math.max(mu, ...some) + reach];
  const X = (v: number) => 10 + ((v - x0) / (x1 - x0 || 1)) * (W - 20);
  const chart = w(bi('Means of {k} simulated samples', 'متوسطات {k} من العينات في المحاكاة'), { k: count });
  return (
    <>
      <div className="grid gap-3 md:grid-cols-2">
        <Item title={bi('Mean of the population', 'متوسط المجتمع')} testId="pop-mean">
          <Exactly lhs="\mu" r={m.mean} />
        </Item>
        <Item title={bi('Standard error', 'الخطأ المعياري')} testId="pop-se">
          <RootOf lhs="\mathrm{SE} = \frac{\sigma}{\sqrt{n}}" s={se} />
        </Item>
        <Result label={w(bi('Mean of the sample means', 'متوسط متوسطات العينات'))} kind="simulated" testId="sim-mean">
          <MathTex tex={`\\approx ${fmt(avg).replace('−', '-')}`} />
        </Result>
        <Result
          label={w(bi('Standard deviation of the sample means', 'الانحراف المعياري لمتوسطات العينات'))}
          kind="simulated"
          testId="sim-sd"
        >
          <MathTex tex={`\\approx ${fmt(sd)}`} />
        </Result>
      </div>
      <ChartFrame
        label={chart}
        table={() => ({
          head: [
            w(bi('Mean', 'المتوسط')),
            w(bi('Samples', 'العينات')),
            w(bi('Normal, expected ≈', 'المتوقع بالتوزيع الطبيعي ≈')),
          ],
          rows: bins.map((b, i) => [name(b), b.count, fmt(normal[i], 4)]),
        })}
      >
        <div dir="ltr">
          <svg
            ref={box}
            viewBox={`0 0 ${W} ${H + 28}`}
            className="h-auto w-full max-w-2xl"
            role="img"
            aria-label={chart}
            data-testid="means-chart"
          >
            {bins.map((b, i) => {
              const h = (b.count / top) * (H - 8);
              return (
                <rect
                  key={i}
                  x={10 + i * bw + 0.5}
                  y={H - h}
                  width={Math.max(1, bw - 1)}
                  height={h}
                  fill={SERIES[0]}
                  opacity={0.8}
                />
              );
            })}
            {dev > 0 && (
              <polyline
                points={normal.map((v, i) => `${10 + (i + 0.5) * bw},${H - (v / top) * (H - 8)}`).join(' ')}
                fill="none"
                stroke={SERIES[1]}
                strokeWidth={2.5}
                strokeDasharray="7 4"
              />
            )}
            <line x1={10} x2={W - 10} y1={H} y2={H} stroke={SUB} />
            {bins.map((b, i) =>
              i % Math.ceil(bins.length / 5) === 0 ? (
                <text key={i} x={10 + (i + 0.5) * bw} y={H + 18} fontSize={12} textAnchor="middle" fill={SUB}>
                  {fmt((b.lo + b.hi) / 2 / n, 3)}
                </text>
              ) : null,
            )}
          </svg>
        </div>
      </ChartFrame>
      <Legend
        items={[
          { label: w(bi('simulated samples', 'العينات المحاكاة')), color: SERIES[0] },
          {
            label: w(bi('normal distribution (expected)', 'التوزيع الطبيعي (المتوقع)')),
            color: SERIES[1],
            dash: '7 4',
          },
        ]}
      />
      <Result
        label={w(bi('Intervals that contain the mean of the population', 'الفترات التي تشمل متوسط المجتمع'))}
        kind="simulated"
        testId="coverage"
      >
        <MathTex tex={`\\frac{${s.hits}}{${count}} = ${fmt((100 * s.hits) / count, 4)}\\,\\%`} />
      </Result>
      <div dir="ltr">
        <svg
          viewBox={`0 0 ${W} ${some.length * 11 + 12}`}
          className="h-auto w-full max-w-2xl"
          role="img"
          data-testid="intervals"
          aria-label={w(
            bi(
              'Intervals of the first {n} samples; {k} of them miss the mean of the population.',
              'فترات أول {n} عينة، ومنها {k} لا تشمل متوسط المجتمع.',
            ),
            { n: some.length, k: s.hit.slice(0, 20).filter((x) => !x).length },
          )}
        >
          <line x1={X(mu)} x2={X(mu)} y1={0} y2={some.length * 11 + 12} stroke={INK} strokeWidth={1.5} />
          {some.map((x, i) => (
            <g key={i} stroke={s.hit[i] ? SERIES[0] : SERIES[1]} strokeWidth={s.hit[i] ? 2 : 3}>
              <line
                x1={X(x - reach)}
                x2={X(x + reach)}
                y1={i * 11 + 11}
                y2={i * 11 + 11}
                strokeDasharray={s.hit[i] ? '' : '5 3'}
              />
              <circle cx={X(x)} cy={i * 11 + 11} r={2.5} fill="currentColor" />
            </g>
          ))}
        </svg>
      </div>
      <Note>
        <Text
          b={bi(
            'Confidence intervals $\\bar{x} \\pm z \\cdot \\mathrm{SE}$ of the first 20 samples with $z = {z}$; the vertical line is $\\mu$. A dashed interval misses it.',
            'فترات الثقة $\\bar{x} \\pm z \\cdot \\mathrm{SE}$ لأول 20 عينة حيث $z = {z}$، والخط الرأسي هو $\\mu$. والفترة المتقطعة لا تشمله.',
          )}
          p={{ z: LEVELS[level] / 1000 }}
        />{' '}
        <Text
          b={bi(
            'The confidence level is the success rate of the method over all random samples. It is not a probability for one finished interval, which contains $\\mu$ or does not.',
            'مستوى الثقة هو نسبة نجاح الطريقة على كل العينات العشوائية، لا احتمال يخص فترة واحدة بعد حسابها، فهي تشمل $\\mu$ أو لا تشمله.',
          )}
        />
      </Note>
    </>
  );
}

export default [
  panel<{ text: string; i: number; v: number }>({
    id: 'one-value',
    title: bi('One value moves', 'قيمة واحدة تتحرك'),
    how: [
      bi(
        'Choose a value and move it with the slider. The table says which measures move and which stay.',
        'اختر قيمة وحرّكها بشريط التمرير. يبيّن الجدول أي المقاييس يتحرك وأيها يبقى ثابتًا.',
      ),
      bi(
        'Move the largest value far away: what happens to the mean, and what to the median?',
        'أبعد أكبر قيمة كثيرًا: ماذا يحدث للمتوسط الحسابي، وماذا يحدث للوسيط؟',
      ),
    ],
    exact: bi(
      'All measures are exact fractions. $Q_1$ and $Q_3$ are the medians of the lower and upper half; the whiskers of the box plot reach to the smallest and largest value. Outliers lie more than $1.5 \\cdot (Q_3 - Q_1)$ outside of $Q_1$ and $Q_3$.',
      'كل المقاييس كسور تامة. $Q_1$ و$Q_3$ هما وسيطا النصفين الأدنى والأعلى، ويمتد طرفا مخطط الصندوق إلى أصغر قيمة وأكبر قيمة. والقيم المتطرفة هي التي تبعد خارج $Q_1$ و$Q_3$ بأكثر من $1.5 \\cdot (Q_3 - Q_1)$.',
    ),
    presets: [
      { title: bi('An outlier appears', 'تظهر قيمة متطرفة'), start: { text: '4 5 5 6 7 8 9', i: 6, v: 40 } },
      { title: bi('Across the middle', 'عبور الوسط'), start: { text: '2 4 6 8 10 12', i: 0, v: 9 } },
      { title: bi('All equal but one', 'كلها متساوية إلا واحدة'), start: { text: '7 7 7 7 7', i: 2, v: 12 } },
    ],
    View: OneValue,
  }),
  panel<string>({
    id: 'regression',
    title: bi('Regression', 'الانحدار'),
    how: [
      bi(
        'Write one point on each line, $x$ first. The line makes the sum of the squared residuals as small as possible.',
        'اكتب نقطة واحدة في كل سطر، وابدأ بقيمة $x$. يجعل الخط مجموع مربعات البواقي أصغر ما يمكن.',
      ),
      bi('Change one point and see how far the line follows it.', 'غيّر نقطة واحدة وانظر إلى أي حد يتبعها الخط.'),
    ],
    exact: bi(
      'Slope, intercept, $r^2$ and residuals are exact fractions, $r$ is an exact root. Decimals after ≈ and the drawing are rounded.',
      'الميل والحد الثابت و$r^2$ والبواقي كسور تامة، و$r$ جذر تام. أما الأعداد العشرية بعد ≈ والرسم فمقرّبة.',
    ),
    presets: [
      { title: bi('Rising', 'اتجاه صاعد'), start: '1, 2\n2, 3\n3, 5\n4, 4\n5, 7\n6, 8' },
      { title: bi('One far point', 'نقطة بعيدة واحدة'), start: '1, 3\n2, 2\n3, 3\n2, 4\n1, 2\n12, 11' },
      { title: bi('A curve', 'منحنى'), start: '-3, 9\n-2, 4\n-1, 1\n0, 0\n1, 1\n2, 4\n3, 9' },
      { title: bi('No line', 'بلا خط'), start: '4, 1\n4, 3\n4, 8' },
    ],
    View: Line,
  }),
  panel<SampleStart>({
    id: 'sampling',
    title: bi('Samples', 'العينات'),
    how: [
      bi(
        'Samples of size $n$ are drawn with replacement. The bars show how their means are distributed.',
        'تُسحب عينات حجمها $n$ مع الإرجاع، وتبيّن الأعمدة كيف تتوزع متوسطاتها.',
      ),
      bi(
        'Take four times as many values in a sample and compare the standard error.',
        'خذ في العينة أربعة أضعاف عدد القيم وقارن الخطأ المعياري.',
      ),
    ],
    exact: bi(
      '$\\mu$ and the standard error are exact. Bars, spread and coverage come from a simulation with the shown seed. The intervals use the known $\\sigma$ and the normal distribution; they reach their confidence level only approximately, and less well for small samples from a skewed population.',
      '$\\mu$ والخطأ المعياري قيمتان تامتان. أما الأعمدة والتشتت ونسبة الشمول فمن محاكاة بالبذرة المعروضة. وتستعمل الفترات $\\sigma$ المعلوم والتوزيع الطبيعي، ولذلك لا تبلغ مستوى الثقة إلا تقريبًا، ويزداد الفرق في العينات الصغيرة من مجتمع ملتوٍ.',
    ),
    presets: [
      { title: bi('A die', 'حجر نرد'), start: { pop: '1 2 3 4 5 6', n: 10, count: '1000' } },
      { title: bi('Skewed population', 'مجتمع ملتوٍ'), start: { pop: '0 0 0 0 0 1 1 2 3 20', n: 5, count: '1000' } },
      { title: bi('Two groups', 'مجموعتان'), start: { pop: '2 2 3 3 17 17 18 18', n: 2, count: '5000' } },
    ],
    View: Sampling,
  }),
];
