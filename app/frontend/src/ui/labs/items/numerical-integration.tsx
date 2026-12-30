// E11: five rules for an integral side by side, with a reference value, error bounds and the observed order.
import { useDeferredValue, useMemo, useState } from 'react';
import { constant, dec, decTex, formula, roundUp } from '../../../labs/formula.ts';
import { size } from '../../../labs/interval.ts';
import {
  compareRules,
  gapsOf,
  MAX_PARTS,
  orders,
  parabolas,
  reference,
  RULES,
  slopesOf,
} from '../../../labs/quadrature.ts';
import { compile, toTex } from '../../../viz/expr.ts';
import { fmt, ruleShapes, samplePieces, type Rule } from '../../../viz/numeric.ts';
import { useT } from '../../kit.tsx';
import { MathTex } from '../../math.tsx';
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
import { viewOf } from '../math1.tsx';

const FX = formula(['x']);
const END = constant(-1000, 1000);
/** An end as it was typed, so that pi/2 is not shown as a rounded number. */
const NUMBER = formula([]);
const endTex = (text: string) => {
  const r = NUMBER(text);
  return r.ok ? toTex(r.value) : '';
};
/** The digits that the accuracy allows, at most 12. */
const known = (v: number, tol: number) => {
  const step = 10 ** Math.ceil(Math.log10(tol));
  return Number((Math.round(v / step) * step).toPrecision(12));
};
const DRAWN = 200;
const SHOWN = 5;
interface Start {
  f: string;
  a: string;
  b: string;
  n: number;
  rule: Rule;
}
const RULE_NAMES: { id: Rule; title: ReturnType<typeof bi> }[] = [
  { id: 'left', title: bi('Left rectangles', 'المستطيلات اليسرى') },
  { id: 'right', title: bi('Right rectangles', 'المستطيلات اليمنى') },
  { id: 'mid', title: bi('Midpoint rule', 'قاعدة النقطة الوسطى') },
  { id: 'trapezoid', title: bi('Trapezoidal rule', 'قاعدة شبه المنحرف') },
  { id: 'simpson', title: bi('Simpson’s rule', 'قاعدة سمبسون') },
];
const ORDER: Record<Rule, number> = { left: 1, right: 1, mid: 2, trapezoid: 2, simpson: 4 };

function Integration({ start }: { start: Start }) {
  const w = useBi();
  const t = useT();
  const f = useField(start.f, FX);
  const a = useField(start.a, END);
  const b = useField(start.b, END);
  const [half, setHalf] = useState(start.n / 2);
  const [rule, setRule] = useState<Rule>(start.rule);
  const n = 2 * half; // even, so that all five rules use the same parts
  const [A, B] = [a.value, b.value];
  const wrong = A !== null && B !== null && A >= B;
  const src = useDeferredValue(f.text); // a long formula takes a moment; typing goes first
  const base = useMemo(() => {
    const r = FX(src);
    if (!r.ok || A === null || B === null || A >= B) return null;
    const g = compile(r.value);
    const F = (x: number) => g(x);
    const gaps = gapsOf(r.value, F, A, B);
    const open = gaps.points.length + gaps.intervals.length > 0;
    const view = viewOf([F], A, B);
    return {
      node: r.value,
      F,
      gaps,
      open,
      view,
      curve: { pieces: samplePieces(F, view.x0, view.x1, 800, (view.y1 - view.y0) * 2), color: SERIES[0] },
      ref: open ? null : reference(F, A, B, size(r.value)),
      slopes: open ? { d1: null, d2: null, d4: null } : slopesOf(r.value, A, B),
    };
  }, [src, A, B]);
  const integral = base ? `\\int_{${endTex(a.text)}}^{${endTex(b.text)}} \\left(${toTex(base.node)}\\right) dx` : '';

  let view = <FixInput />;
  if (wrong)
    view = (
      <p className="text-sm" role="status" data-testid="int-order">
        <Text b={bi('$a$ must be smaller than $b$.', 'يجب أن يكون $a$ أصغر من $b$.')} />
      </p>
    );
  else if (base) {
    const { F, gaps, ref, view: v, curve } = base;
    if (base.open) {
      const list = [
        ...gaps.intervals.map(([lo, hi]) => `${decTex(lo, 6)} < x < ${decTex(hi, 6)}`),
        ...gaps.points.map((x) => `x \\approx ${decTex(x, 6)}`),
      ];
      view = (
        <>
          <MathTex tex={integral} display />
          <div
            className="flex max-w-prose flex-col items-start gap-1 text-sm"
            role="status"
            data-testid="int-undefined"
          >
            <Text
              b={bi(
                'No number is given: here $f$ has no value, or one beyond $10^{308}$ that cannot be calculated:',
                'لا تُعطى نتيجة: ليس للدالة $f$ قيمة هنا، أو أن قيمتها تتجاوز $10^{308}$ فلا يمكن حسابها:',
              )}
            />
            <MathTex tex={list.slice(0, SHOWN).join(',\\quad ')} />
            {list.length > SHOWN && (
              <Text
                b={bi('These are {k} of {n} places.', 'هذه {k} من أصل {n} موضعًا.')}
                p={{ k: SHOWN, n: list.length }}
              />
            )}
            <Text
              b={bi(
                'A rule that happens to miss such a place would still return a number, and it could mean nothing. Choose an interval without it.',
                'قد تتخطى القاعدة موضعًا كهذا مصادفةً فتعطي عددًا لا معنى له. اختر فترة لا تحتوي عليه.',
              )}
            />
          </div>
          <Plot view={v} curves={[curve]} label={w(bi('Graph of f', 'منحنى f'))} />
        </>
      );
    } else {
      const floor = ref ? 10 * ref.tol : 0;
      const small = (e: number) => (Math.abs(e) <= floor ? `< ${dec(floor, 1)}` : dec(e, 4));
      const rows = compareRules(F, A!, B!, n, ref?.value ?? null, base.slopes);
      const shapes = n > DRAWN ? [] : rule === 'simpson' ? parabolas(F, A!, B!, n) : ruleShapes(F, A!, B!, n, rule);
      const order = ref ? orders(F, A!, B!, n, rule, ref.value, floor) : [];
      const name = (r: Rule) => w(RULE_NAMES.find((q) => q.id === r)!.title);
      view = (
        <>
          <MathTex tex={integral} display />
          <Result label={w(bi('Reference value', 'القيمة المرجعية'))} kind="approx" testId="int-reference">
            {ref ? (
              <span className="flex max-w-prose flex-col items-start gap-1 text-sm">
                <MathTex tex={`I \\approx ${decTex(known(ref.value, ref.tol), 12)}`} />
                <Text
                  b={bi(
                    'From a finer method (adaptive Gauss–Kronrod), which estimates its own error as at most ${e}$. The errors below are measured from this value.',
                    'من طريقة أدق (غاوس-كرونرود التكيّفية)، وهي تقدّر أن خطأها لا يتجاوز ${e}$. ومن هذه القيمة تُقاس الأخطاء أدناه.',
                  )}
                  p={{ e: decTex(roundUp(ref.tol, 1), 1) }}
                />
              </span>
            ) : (
              <span className="max-w-prose text-sm">
                <Text
                  b={bi(
                    'Not found within the limit of the calculation, so no errors are shown.',
                    'لم توجد ضمن حد الحساب، ولذلك لا تُعرض الأخطاء.',
                  )}
                />
              </span>
            )}
          </Result>
          <Plot
            view={v}
            curves={[curve]}
            regions={shapes.map((pts) => ({ pts, color: SERIES[1], opacity: 0.25 }))}
            label={w(bi('Graph of f and the areas added by the rule', 'منحنى f والمساحات التي تجمعها القاعدة'))}
            hover={(x) => [{ label: 'f(x)', color: SERIES[0], value: fmt(F(x), 6) }]}
          />
          <Legend
            items={[
              { label: 'f', color: SERIES[0] },
              { label: name(rule), color: SERIES[1] },
            ]}
          />
          {n > DRAWN && (
            <Note>
              <Text
                b={bi('The areas are drawn up to $n = {k}$.', 'تُرسم المساحات حتى $n = {k}$ فقط.')}
                p={{ k: DRAWN }}
              />
            </Note>
          )}
          <section className="flex min-w-0 flex-col gap-2">
            <h2 className="font-medium">
              <Text b={bi('All rules with $n = {n}$', 'كل القواعد عند $n = {n}$')} p={{ n }} />
            </h2>
            <DataTable
              label={w(bi('Comparison of the rules', 'مقارنة القواعد'))}
              testId="int-table"
              head={[
                w(bi('Rule', 'القاعدة')),
                { title: w(bi('Value ≈', 'القيمة ≈')), num: true },
                { title: w(bi('Error ≈', 'الخطأ ≈')), num: true },
                { title: w(bi('Certainly at most', 'لا يتجاوز بالتأكيد')), num: true },
              ]}
              rows={rows.map((r) => [
                <span key="r" dir="auto">
                  {name(r.rule)}
                </span>,
                dec(r.value, 10),
                r.error === null ? '—' : small(r.error),
                r.bound === null ? '—' : dec(roundUp(r.bound), 4),
              ])}
              mark={(i) => RULES[i] === rule}
            />
            {rows.some((r) => r.bound === null) && (
              <Note testId="int-no-bound">
                <Text
                  b={bi(
                    'A dash means: no bound. The derivative it needs is unbounded, not defined somewhere, or too long to examine.',
                    'تعني الشرطة أنه لا سقف للخطأ: المشتقة اللازمة غير محدودة أو غير معرّفة في موضع ما أو أطول من أن تُفحص.',
                  )}
                />
              </Note>
            )}
          </section>
          {order.length > 0 && (
            <section className="flex min-w-0 flex-col gap-2">
              <h2 className="font-medium">
                <Text b={bi('Doubling $n$: {r}', 'مضاعفة $n$: {r}')} p={{ r: name(rule) }} />
              </h2>
              <DataTable
                label={w(bi('Error when n doubles', 'الخطأ عند مضاعفة n'))}
                testId="int-orders"
                head={[
                  'n',
                  { title: w(bi('Error ≈', 'الخطأ ≈')), num: true },
                  { title: w(bi('Observed order ≈', 'الرتبة المشاهدة ≈')), num: true },
                ]}
                rows={order.map((r) => [r.n, small(r.error), r.order === null ? '—' : dec(r.order, 3)])}
              />
              <Note>
                <Text
                  b={bi(
                    'Order $p$ means: twice as many parts divide the error by about $2^p$. For a smooth function theory promises $p = {p}$ here, and sometimes it is better. A dash: nothing to compare, or only rounding is left.',
                    'الرتبة $p$ تعني أن مضاعفة عدد الأجزاء تقسم الخطأ على $2^p$ تقريبًا. وللدالة الملساء تعد النظرية هنا بالقيمة $p = {p}$، وقد تكون أفضل أحيانًا. والشرطة تعني أنه لا شيء للمقارنة أو لم يبقَ إلا التقريب.',
                  )}
                  p={{ p: ORDER[rule] }}
                />
              </Note>
            </section>
          )}
        </>
      );
    }
  }
  return (
    <div className="flex flex-col gap-4" lang={t.lang}>
      <div className="flex flex-wrap items-start gap-4">
        <TextField label="f(x) =" f={f} testId="int-f" className="w-64" />
        <TextField label="a" f={a} testId="int-from" className="w-24" />
        <TextField label="b" f={b} testId="int-to" className="w-24" />
        <IntField
          label={w(bi('Pairs of parts, n/2', 'أزواج الأجزاء n/2'))}
          value={half}
          onChange={setHalf}
          lo={1}
          hi={MAX_PARTS / 2}
          testId="int-half"
        />
        <Choice
          label={w(bi('Rule in the picture', 'القاعدة في الرسم'))}
          value={rule}
          onChange={setRule}
          options={RULE_NAMES}
          testId="int-shown"
          className="w-52"
        />
      </div>
      {view}
    </div>
  );
}

export default [
  panel<Start>({
    id: 'compare',
    title: bi('Compare the rules', 'مقارنة القواعد'),
    how: [
      bi(
        'Write a function and the ends of the interval; `pi/2` or `sqrt(2)` are allowed there.',
        'اكتب دالة وطرفي الفترة، ويجوز فيهما `pi/2` أو `sqrt(2)`.',
      ),
      bi(
        'The number of parts $n$ is even, because Simpson’s rule takes the parts in pairs. It goes up to {n}.'.replace(
          '{n}',
          String(MAX_PARTS),
        ),
        'عدد الأجزاء $n$ زوجي لأن قاعدة سمبسون تأخذ الأجزاء أزواجًا، وحده الأعلى {n}.'.replace('{n}', String(MAX_PARTS)),
      ),
      bi(
        'Look at the second table: by how much does the error fall when $n$ doubles?',
        'انظر إلى الجدول الثاني: كم ينخفض الخطأ عندما يتضاعف $n$؟',
      ),
    ],
    exact: bi(
      'All values are rounded decimals. The bound uses a number that the derivative certainly does not exceed, found by interval arithmetic and not by samples; it is about the rule, not about the rounding in the 16th digit. Undefined places are searched at 801 points and at the zeros of denominators; a very narrow gap or peak can be missed.',
      'كل القيم أعداد عشرية مقرّبة. ويعتمد السقف على عدد لا تتجاوزه المشتقة بالتأكيد، يُستخرج بحساب الفترات لا بالعينات. وهو يخص القاعدة نفسها، لا التقريب في المنزلة 16. ويُبحث عن المواضع غير المعرّفة عند 801 نقطة وعند أصفار المقامات، وقد تفلت فجوة أو قمة ضيقة جدًا.',
    ),
    presets: [
      { title: bi('A quarter wave', 'ربع موجة'), start: { f: 'sin(x)', a: '0', b: 'pi/2', n: 4, rule: 'trapezoid' } },
      { title: bi('A cubic', 'دالة تكعيبية'), start: { f: 'x^3 - 3x^2 + 4', a: '0', b: '3', n: 6, rule: 'simpson' } },
      { title: bi('A vertical start', 'بداية رأسية'), start: { f: 'sqrt(x)', a: '0', b: '1', n: 8, rule: 'mid' } },
      {
        title: bi('One full period', 'دورة كاملة'),
        start: { f: '1/(2 + cos(x))', a: '0', b: '2pi', n: 8, rule: 'trapezoid' },
      },
      {
        title: bi('Not defined inside', 'غير معرّفة في الداخل'),
        start: { f: '1/(x - 1)', a: '0', b: '3', n: 8, rule: 'mid' },
      },
    ],
    View: Integration,
  }),
];
