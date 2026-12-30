// E01: an exact calculator; a decimal is marked as rounded, an undefined result is explained.
import { useMemo, useState } from 'react';
import { calculate, copyText, MAX_CALC, REMARKS, type Outcome, type Unit } from '../../../labs/calculator.ts';
import { HOLE } from '../../../labs/insert.ts';
import { ok, type Reader } from '../../../labs/read.ts';
import { Btn } from '../../kit.tsx';
import { MathTex } from '../../math.tsx';
import { bi, Choice, CopyBtn, FixInput, Note, panel, Result, Text, TextField, useBi, useField } from '../kit.tsx';
import { Key, Long, useInsert } from '../math2.tsx';

interface Start {
  text: string;
  unit: Unit;
}
/** The calculations of this visit: in memory only, gone when the page is loaded again. */
const history: { text: string; unit: Unit; tex: string; value: string }[] = [];
const MAX_HISTORY = 20;

const fn = (name: string, en: string, ar: string) => ({ show: name, put: `${name}(${HOLE})`, name: bi(en, ar) });
const sign = (show: string, put: string, en: string, ar: string) => ({ show, put, name: bi(en, ar) });
const KEYS = [
  fn('sin', 'Sine', 'الجيب'),
  fn('cos', 'Cosine', 'جيب التمام'),
  fn('tan', 'Tangent', 'الظل'),
  sign('π', 'pi', 'Pi', 'العدد باي'),
  sign('e', 'e', 'Number e', 'العدد النيبيري e'),
  sign('i', 'i', 'Imaginary unit', 'الوحدة التخيلية'),
  fn('ln', 'Natural logarithm', 'اللوغاريتم الطبيعي'),
  sign('log', `log(${HOLE})`, 'Logarithm to base 10', 'اللوغاريتم للأساس 10'),
  fn('exp', 'Power of e', 'قوة العدد e'),
  sign('√', `sqrt(${HOLE})`, 'Square root', 'الجذر التربيعي'),
  sign('|x|', `abs(${HOLE})`, 'Absolute value', 'القيمة المطلقة'),
  sign('xʸ', '^', 'Power', 'قوة'),
  sign('n!', '!', 'Factorial', 'المضروب'),
  sign('nCr', `nCr(${HOLE},${HOLE})`, 'Combinations', 'التوافيق'),
  sign('(', '(', 'Opening bracket', 'قوس فتح'),
  sign(')', ')', 'Closing bracket', 'قوس إغلاق'),
];
const DIGITS = ['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '0', '.', ',', '+'];
const OPS: Record<string, [string, ReturnType<typeof bi>]> = {
  '/': ['÷', bi('Divide', 'قسمة')],
  '*': ['×', bi('Multiply', 'ضرب')],
  '-': ['−', bi('Minus', 'ناقص')],
  '+': ['+', bi('Plus', 'زائد')],
};

function Calculator({ start }: { start: Start }) {
  const w = useBi();
  const [unit, setUnit] = useState(start.unit);
  // an undefined result is no mistake in the field: it is explained in place of the result
  const reader = useMemo<Reader<Outcome>>(
    () => (text) => {
      const r = calculate(text, unit);
      return r.ok || r.undefined ? ok(r) : r;
    },
    [unit],
  );
  const f = useField(start.text, reader);
  const r = f.value;
  const { box, insert, erase } = useInsert(f);
  const [, redraw] = useState(0);
  const keep = () => {
    if (!r?.ok) return;
    const { tex, exact, decimal } = r.value;
    if (history[0]?.text === f.text && history[0].unit === unit) return;
    history.unshift({
      text: f.text,
      unit,
      tex,
      value: exact && exact.text.length <= 40 ? `= ${exact.tex}` : `\\approx ${decimal!.tex}`,
    });
    history.length = Math.min(history.length, MAX_HISTORY);
    redraw((k) => k + 1);
  };
  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          keep();
        }}
      >
        <div ref={box}>
          <TextField label={w(bi('Calculation', 'الحساب'))} f={f} testId="calc" />
        </div>
        <Choice
          label={w(bi('Angles of sin, cos and tan', 'زوايا الدوال المثلثية'))}
          value={unit}
          onChange={setUnit}
          testId="calc-unit"
          className="w-fit"
          options={[
            { id: 'deg', title: bi('Degrees (90 is a right angle)', 'بالدرجات (الزاوية القائمة 90)') },
            { id: 'rad', title: bi('Radians (π/2 is a right angle)', 'بالراديان (الزاوية القائمة π/2)') },
          ]}
        />
        <div className="flex flex-wrap gap-4" dir="ltr">
          <div className="grid grid-cols-4 gap-1" role="group" aria-label={w(bi('Functions', 'الدوال'))}>
            {KEYS.map((k) => (
              <Key key={k.show} label={w(k.name)} onClick={() => insert(k.put)} testId={`key-${k.show}`}>
                {k.show}
              </Key>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-1" role="group" aria-label={w(bi('Numbers', 'الأرقام'))}>
            {DIGITS.map((d) => (
              <Key key={d} label={OPS[d] && w(OPS[d][1])} onClick={() => insert(d)} testId={`key-${d}`}>
                {OPS[d]?.[0] ?? d}
              </Key>
            ))}
          </div>
          <div className="flex flex-col gap-1">
            <Btn onClick={erase} data-testid="key-erase">
              {w(bi('Erase', 'مسح حرف'))}
            </Btn>
            <Btn onClick={() => f.setText('')} data-testid="key-clear">
              {w(bi('Clear', 'مسح الكل'))}
            </Btn>
            <Btn type="submit" variant="primary" data-testid="calc-keep" disabled={!r?.ok}>
              {w(bi('= Keep', '= حفظ'))}
            </Btn>
          </div>
        </div>
      </form>
      {r?.ok ? (
        <div className="flex min-w-0 flex-col gap-3" aria-live="polite" data-testid="calc-result">
          <div className="min-w-0 text-sm">
            <span className="text-sub">{w(bi('Read as', 'قُرئ التعبير هكذا'))}</span>{' '}
            <MathTex tex={`\\displaystyle ${r.value.tex}`} />
          </div>
          {r.value.exact ? (
            <Result label={w(bi('Result', 'النتيجة'))} kind="exact" testId="calc-exact">
              {r.value.exact.text.length <= 60 ? (
                <MathTex tex={`= ${r.value.exact.tex}`} />
              ) : (
                <Long s={`= ${r.value.exact.text}`} />
              )}
            </Result>
          ) : (
            <Note testId="calc-no-exact">
              <Text
                b={bi(
                  'The calculator found no exact form for this value, so only the rounded one is shown.',
                  'لم تجد الآلة صورة تامة لهذه القيمة، ولذلك تعرض القيمة المقرّبة فقط.',
                )}
              />
            </Note>
          )}
          {r.value.decimal && (
            <Result
              label={w(bi('Decimal', 'العدد العشري'))}
              kind={r.value.decimal.rounded ? 'approx' : 'exact'}
              tex={`${r.value.decimal.rounded ? '\\approx' : '='} ${r.value.decimal.tex}`}
              testId="calc-decimal"
            />
          )}
          {r.value.remarks.map((k) => (
            <Note key={k}>
              <Text b={REMARKS[k]} />
            </Note>
          ))}
          <CopyBtn text={copyText(r.value)} testId="calc-copy" />
        </div>
      ) : r && 'say' in r.problem ? (
        <p role="status" data-testid="calc-undefined">
          <strong className="font-medium">{w(bi('No result.', 'لا توجد نتيجة.'))}</strong> {w(r.problem.say)}
        </p>
      ) : (
        <FixInput />
      )}
      {history.length > 0 && (
        <section className="flex flex-col gap-2" aria-label={w(bi('Kept calculations', 'الحسابات المحفوظة'))}>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold">{w(bi('Kept calculations', 'الحسابات المحفوظة'))}</h2>
            <Btn
              variant="ghost"
              data-testid="history-clear"
              onClick={() => {
                history.length = 0;
                redraw((k) => k + 1);
              }}
            >
              {w(bi('Empty the list', 'إفراغ القائمة'))}
            </Btn>
          </div>
          <ul className="flex flex-col gap-1" data-testid="history">
            {history.map((h, k) => (
              <li key={`${history.length - k}`} className="min-w-0">
                <button
                  type="button"
                  className="focus-ring max-w-full rounded px-1 text-start hover:bg-muted"
                  aria-label={w(bi('Use again: {x}', 'استعمل مرة أخرى: {x}'), { x: h.text })}
                  onClick={() => {
                    setUnit(h.unit);
                    f.setText(h.text);
                  }}
                >
                  <MathTex tex={`${h.tex} ${h.value}`} />
                </button>
              </li>
            ))}
          </ul>
          <Note>
            <Text
              b={bi(
                'The list holds at most 20 entries and disappears when you close or reload the page.',
                'تتسع القائمة لما لا يزيد على 20 حسابًا، وتختفي عند إغلاق الصفحة أو إعادة تحميلها.',
              )}
            />
          </Note>
        </section>
      )}
    </div>
  );
}

export default [
  panel<Start>({
    id: 'calculator',
    title: bi('Calculator', 'الآلة الحاسبة'),
    how: [
      bi(
        `Type or use the keys, at most ${MAX_CALC} characters. $\\log(8, 2)$ is the logarithm of $8$ to base $2$.`,
        `اكتب التعبير أو استعمل الأزرار، بحد أقصى ${MAX_CALC} حرف. وتعني $\\log(8, 2)$ لوغاريتم $8$ للأساس $2$.`,
      ),
      bi(
        'Check under the keys how your input was read. Choose degrees or radians before you use an angle.',
        'راجع أسفل الأزرار كيف قُرئ ما كتبته. واختر الدرجات أو الراديان قبل استعمال الزوايا.',
      ),
    ],
    exact: bi(
      'Fractions, square roots, complex numbers, multiples of $\\pi$, powers of $e$ and the angles $30^\\circ$, $45^\\circ$ and their multiples are exact. Everything after ≈ is rounded; without an exact form, floating-point arithmetic is used and at most $10$ digits are shown, fewer when rounding errors grow.',
      'الكسور والجذور التربيعية والأعداد المركبة ومضاعفات $\\pi$ وقوى $e$ والزاويتان $30^\\circ$ و$45^\\circ$ ومضاعفاتهما تامة. وكل ما بعد ≈ مقرّب. وإذا لم توجد صورة تامة استُعمل حساب الفاصلة العائمة وعُرضت $10$ أرقام على الأكثر، أو أقل منها إذا كبرت أخطاء التقريب.',
    ),
    presets: [
      { title: bi('Fractions', 'كسور'), start: { text: '1/3 + 3/4 * 2/5', unit: 'deg' } },
      { title: bi('Roots', 'جذور'), start: { text: 'sqrt(12) + sqrt(27)', unit: 'deg' } },
      { title: bi('Angle', 'زاوية'), start: { text: 'sin(60) * cos(30)', unit: 'deg' } },
      { title: bi('Complex numbers', 'أعداد مركبة'), start: { text: '(1 + 2i) / (3 - i)', unit: 'rad' } },
      { title: bi('Undefined', 'غير معرَّف'), start: { text: 'tan(pi/2)', unit: 'rad' } },
    ],
    View: Calculator,
  }),
];
