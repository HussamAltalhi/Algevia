// B02: derivative, limit and integral with the tool of the graphing page, and Taylor polynomials with exact coefficients.
import { useMemo, useState } from 'react';
import { rat } from '../../../labs/read.ts';
import { dec, decTex, ratNumber, roundUp } from '../../../labs/formula.ts';
import { MAX_DEGREE, SERIES_OF, taylor, taylorBound, taylorError, type Series } from '../../../labs/taylor.ts';
import { texNum } from '../../../core/tex.ts';
import { peval, polyTex } from '../../../engines/math/m32/poly.ts';
import { fmt, samplePieces } from '../../../viz/numeric.ts';
import { MathTex } from '../../math.tsx';
import CalculusTool, { type CalculusStart } from '../../viz/CalculusTool.tsx';
import { DASHES, Legend, Plot, SERIES } from '../../viz/Plot.tsx';
import { bi, Choice, DataTable, FixInput, IntField, panel, Result, Text, TextField, useBi, useField } from '../kit.tsx';
import { Tall } from '../math1.tsx';

const NAMES: { id: Series; title: ReturnType<typeof bi> }[] = [
  { id: 'sin', title: bi('sin x', 'sin x') },
  { id: 'cos', title: bi('cos x', 'cos x') },
  { id: 'exp', title: bi('exp x', 'exp x') },
  { id: 'ln', title: bi('ln(1 + x)', 'ln(1 + x)') },
  { id: 'geo', title: bi('1/(1 − x)', '1/(1 − x)') },
];
const POINT = rat(-10, 10);
interface TaylorStart {
  s: Series;
  degree: number;
  x: string;
}

const RADIUS = {
  all: bi(
    'The radius of convergence is infinite: at every $x$ the error goes to $0$ as the degree grows.',
    'نصف قطر التقارب لا نهائي: عند كل $x$ يقترب الخطأ من $0$ كلما زادت الدرجة.',
  ),
  inside: bi(
    'The radius of convergence is $1$, and $|x| < 1$ here: the error goes to $0$ as the degree grows.',
    'نصف قطر التقارب $1$، وهنا $|x| < 1$: يقترب الخطأ من $0$ كلما زادت الدرجة.',
  ),
  outside: bi(
    'The radius of convergence is $1$, and $|x| > 1$ here: the polynomials do not approach the function, however high the degree.',
    'نصف قطر التقارب $1$، وهنا $|x| > 1$: لا تقترب كثيرات الحدود من الدالة مهما زادت الدرجة.',
  ),
  edgeYes: bi(
    'The radius of convergence is $1$, and $x = 1$ lies on its border. For this function the error still goes to $0$, but slowly.',
    'نصف قطر التقارب $1$، والنقطة $x = 1$ على حدّه. ومع ذلك يقترب الخطأ لهذه الدالة من $0$، لكن ببطء.',
  ),
  edgeNo: bi(
    'The radius of convergence is $1$, and $x = -1$ lies on its border. The values jump between $0$ and $1$ and approach nothing.',
    'نصف قطر التقارب $1$، والنقطة $x = -1$ على حدّه. تتناوب القيم بين $0$ و$1$ ولا تقترب من شيء.',
  ),
};

function Taylor({ start }: { start: TaylorStart }) {
  const w = useBi();
  const [s, setS] = useState<Series>(start.s);
  const [degree, setDegree] = useState(start.degree);
  const x = useField(start.x, POINT);
  const known = SERIES_OF[s];
  const p = useMemo(() => taylor(s, degree), [s, degree]);
  const polyAt = useMemo(() => {
    const c = p.map((q) => q.toNumber());
    return (v: number) => c.reduceRight((acc, q) => acc * v + q, 0);
  }, [p]);
  const X = x.value;
  const at = X ? X.toNumber() : NaN;
  const y = known.f(at);
  const undefinedHere = X !== null && !Number.isFinite(y);
  const wide = known.radius === Infinity;
  const reach = wide ? Math.max(6.5, Math.abs(at || 0) + 0.5) : Math.max(2, Math.abs(at || 0) + 0.3);
  const view = { x0: -reach, x1: reach, y0: s === 'exp' ? -2 : -4, y1: s === 'exp' ? 10 : 4 };
  const rows =
    !X || undefinedHere
      ? []
      : Array.from({ length: MAX_DEGREE + 1 }, (_, n) => {
          const bound = taylorBound(s, n, at);
          return [
            n,
            dec(ratNumber(peval(taylor(s, n), X)), 10),
            dec(taylorError(s, n, at), 4),
            bound === null ? '—' : dec(roundUp(bound), 4),
          ];
        });
  const size = Math.abs(at);
  const radius = wide
    ? RADIUS.all
    : size < 1
      ? RADIUS.inside
      : size > 1
        ? RADIUS.outside
        : at > 0
          ? RADIUS.edgeYes
          : RADIUS.edgeNo;
  const value = X ? peval(p, X) : null;
  const short = value !== null && value.toString().length <= 40;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        <Choice label="f(x)" value={s} onChange={setS} options={NAMES} testId="taylor-f" className="w-40" />
        <IntField
          label={w(bi('Degree n', 'الدرجة n'))}
          value={degree}
          onChange={setDegree}
          lo={0}
          hi={MAX_DEGREE}
          testId="taylor-degree"
        />
        <TextField label={w(bi('Compare at x =', 'قارن عند x ='))} f={x} testId="taylor-x" className="w-36" />
      </div>
      <Result label={w(bi('Taylor polynomial at 0', 'كثيرة حدود تايلور عند 0'))} kind="exact" testId="taylor-poly">
        <MathTex tex={`P_{${degree}}(x) = ${polyTex(p)}`} />
      </Result>
      <Plot
        view={view}
        curves={[
          { pieces: samplePieces(known.f, view.x0, view.x1, 600, 16), color: SERIES[0] },
          { pieces: samplePieces(polyAt, view.x0, view.x1, 600), color: SERIES[1], dash: DASHES[1] },
        ]}
        dots={
          X && !undefinedHere
            ? [
                { p: { x: at, y }, color: SERIES[0] },
                { p: { x: at, y: polyAt(at) }, color: SERIES[1], hollow: true },
              ]
            : []
        }
        label={w(bi('The function and its Taylor polynomial', 'الدالة وكثيرة حدود تايلور لها'))}
        hover={(v) => [
          { label: 'f(x)', color: SERIES[0], value: fmt(known.f(v), 6) },
          { label: `P${degree}(x)`, color: SERIES[1], value: fmt(polyAt(v), 6) },
        ]}
      />
      <Legend
        items={[
          { label: <MathTex tex={`f(x) = ${known.tex}`} />, color: SERIES[0] },
          { label: <MathTex tex={`P_{${degree}}`} />, color: SERIES[1], dash: DASHES[1] },
        ]}
      />
      {!X ? (
        <FixInput />
      ) : undefinedHere ? (
        <p className="text-sm" role="status" data-testid="taylor-undefined">
          <Text
            b={bi(
              '$f$ is not defined at $x = {x}$. Choose another point to compare.',
              'الدالة $f$ غير معرّفة عند $x = {x}$. اختر نقطة أخرى للمقارنة.',
            )}
            p={{ x: texNum(X) }}
          />
        </p>
      ) : (
        <>
          {short && (
            <Result label={w(bi('Value of the polynomial', 'قيمة كثيرة الحدود'))} kind="exact">
              <MathTex tex={`P_{${degree}}\\left(${texNum(X)}\\right) = ${texNum(value!)}`} />
            </Result>
          )}
          <Result label={w(bi('Error', 'الخطأ'))} kind="approx" testId="taylor-error">
            <MathTex
              tex={`P_{${degree}}(x) - f(x) \\approx ${decTex(taylorError(s, degree, at), 4)},\\quad f(x) \\approx ${decTex(y, 10)}`}
            />
          </Result>
          <p className="max-w-prose text-sm" data-testid="taylor-radius">
            <Text b={radius} />
          </p>
          <Tall at={degree}>
            <DataTable
              label={w(bi('Error for every degree', 'الخطأ عند كل درجة'))}
              testId="taylor-table"
              head={[
                'n',
                { title: 'Pₙ(x) ≈', num: true },
                { title: w(bi('error ≈', 'الخطأ ≈')), num: true },
                { title: w(bi('certainly at most', 'لا يتجاوز بالتأكيد')), num: true },
              ]}
              rows={rows}
              mark={(i) => i === degree}
            />
          </Tall>
        </>
      )}
    </div>
  );
}

const DECIMALS = bi(
  'All values are rounded decimals; a table suggests a limit but does not prove it.',
  'كل القيم أعداد عشرية مقرّبة. والجدول يرجّح النهاية ولا يبرهنها.',
);
export default [
  panel<CalculusStart>({
    id: 'derivative',
    title: bi('Derivative and tangent', 'المشتقة والمماس'),
    how: [
      bi(
        'Move the point $x_0$. The dashed line is the tangent, the dotted line goes through two points of the curve.',
        'حرّك النقطة $x_0$. الخط المتقطع هو المماس، والخط المنقط يمر بنقطتين من المنحنى.',
      ),
      bi(
        'Make $h$ smaller and watch the second line turn into the tangent.',
        'صغّر $h$ وراقب كيف يصير الخط الثاني هو المماس.',
      ),
    ],
    exact: bi(
      'The derivative is found by the rules of differentiation; its values are rounded to 8 digits.',
      'تُحسب المشتقة بقواعد الاشتقاق، وقيمها مقرّبة إلى 8 أرقام.',
    ),
    presets: [
      {
        title: bi('A wave on a slope', 'موجة على منحدر'),
        start: { mode: 'tangent', src: 'sin(x) + x/2', x0: 1, h: 1 },
      },
      { title: bi('Horizontal tangent', 'مماس أفقي'), start: { mode: 'tangent', src: 'x^3/3 - x', x0: 1, h: 1 } },
      { title: bi('A kink', 'انكسار'), start: { mode: 'tangent', src: 'abs(x - 1)', x0: 1, h: 0.5 } },
      { title: bi('Growth', 'نمو'), start: { mode: 'tangent', src: 'exp(x/2)', x0: 2, h: 1 } },
    ],
    View: CalculusTool,
  }),
  panel<CalculusStart>({
    id: 'limit',
    title: bi('Limit', 'النهاية'),
    how: [
      bi(
        'The table comes closer to $x_0$ from both sides. Do both columns settle on the same number?',
        'يقترب الجدول من $x_0$ من الجهتين. هل يستقر العمودان على العدد نفسه؟',
      ),
      bi('Compare that number with $f(x_0)$, if it exists.', 'قارن ذلك العدد بقيمة $f(x_0)$ إن وُجدت.'),
    ],
    exact: DECIMALS,
    presets: [
      { title: bi('A gap in the curve', 'فجوة في المنحنى'), start: { mode: 'limit', src: '(x^2 - 1)/(x - 1)', x0: 1 } },
      { title: bi('sin x / x', 'sin x / x'), start: { mode: 'limit', src: 'sin(x)/x', x0: 0 } },
      { title: bi('Two different sides', 'جهتان مختلفتان'), start: { mode: 'limit', src: 'abs(x)/x', x0: 0 } },
      { title: bi('No finite limit', 'بلا نهاية منتهية'), start: { mode: 'limit', src: '1/(x - 2)^2', x0: 2 } },
    ],
    View: CalculusTool,
  }),
  panel<CalculusStart>({
    id: 'integral',
    title: bi('Definite integral', 'التكامل المحدد'),
    how: [
      bi(
        'The shaded shapes are what is added. Raise $n$ and watch the error shrink.',
        'الأشكال المظللة هي ما يُجمع. زد $n$ وراقب كيف يصغر الخطأ.',
      ),
      bi('Change the rule: which one needs the fewest parts?', 'غيّر القاعدة: أي القواعد يحتاج إلى أقل عدد من الأجزاء؟'),
    ],
    exact: bi(
      'All sums are rounded decimals. The reference value comes from a finer numerical method, not from an antiderivative.',
      'كل المجاميع أعداد عشرية مقرّبة. والقيمة المرجعية من طريقة عددية أدق، لا من دالة أصلية.',
    ),
    presets: [
      {
        title: bi('Under a parabola', 'تحت قطع مكافئ'),
        start: {
          mode: 'integral',
          src: 'x^2/2',
          a: 0,
          b: 3,
          n: 6,
          rule: 'mid',
          view: { x0: -1, x1: 4, y0: -1, y1: 6 },
        },
      },
      {
        title: bi('Areas that cancel', 'مساحات يلغي بعضها بعضًا'),
        start: {
          mode: 'integral',
          src: 'x^3 - x',
          a: -1,
          b: 1,
          n: 8,
          rule: 'left',
          view: { x0: -2, x1: 2, y0: -1, y1: 1 },
        },
      },
      {
        title: bi('Trapezia', 'أشباه منحرف'),
        start: {
          mode: 'integral',
          src: '4/(1 + x^2)',
          a: 0,
          b: 1,
          n: 4,
          rule: 'trapezoid',
          view: { x0: -0.5, x1: 2, y0: -1, y1: 5 },
        },
      },
      {
        title: bi('Not defined inside', 'غير معرّفة في الداخل'),
        start: {
          mode: 'integral',
          src: '1/x',
          a: -1,
          b: 2,
          n: 6,
          rule: 'trapezoid',
          view: { x0: -2, x1: 3, y0: -6, y1: 6 },
        },
      },
    ],
    View: CalculusTool,
  }),
  panel<TaylorStart>({
    id: 'taylor',
    title: bi('Taylor polynomial', 'كثيرة حدود تايلور'),
    how: [
      bi(
        'Raise the degree $n$ and watch how far from $0$ the polynomial follows the curve.',
        'زد الدرجة $n$ وانظر إلى أي بُعد عن $0$ تتبع كثيرة الحدود المنحنى.',
      ),
      bi(
        'For $\\ln(1 + x)$ and $\\frac{1}{1 - x}$ try a point beyond $1$, such as `3/2`.',
        'مع $\\ln(1 + x)$ و$\\frac{1}{1 - x}$ جرّب نقطة أبعد من $1$ مثل `3/2`.',
      ),
    ],
    exact: bi(
      'The coefficients are exact fractions; the values of the function and the errors are rounded. The bound follows from the remainder of the series and is given only where it holds with certainty.',
      'المعاملات كسور تامة، أما قيم الدالة والأخطاء فمقرّبة. وينتج السقف من باقي المتسلسلة، ولا يُذكر إلا حيث يصح بالتأكيد.',
    ),
    presets: [
      { title: bi('Sine', 'جيب الزاوية'), start: { s: 'sin', degree: 5, x: '2' } },
      { title: bi('Cosine, far away', 'جيب التمام بعيدًا عن 0'), start: { s: 'cos', degree: 12, x: '6' } },
      { title: bi('The number e', 'العدد e'), start: { s: 'exp', degree: 8, x: '1' } },
      { title: bi('Slow convergence', 'تقارب بطيء'), start: { s: 'ln', degree: 6, x: '1' } },
      { title: bi('Outside the radius', 'خارج نصف القطر'), start: { s: 'geo', degree: 6, x: '3/2' } },
    ],
    View: Taylor,
  }),
];
