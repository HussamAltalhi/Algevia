// E04: the measures of typed data as exact fractions, each with its formula.
import { useMemo } from 'react';
import { Rat } from '../../../core/rational.ts';
import { rootOf } from '../../../labs/numbers.ts';
import { dataList, MAX_TOTAL, MAX_VALUES, measures, type Measures } from '../../../labs/stats.ts';
import { MathTex } from '../../math.tsx';
import { FieldError } from '../../parts.tsx';
import { bi, CopyBtn, DataTable, FixInput, Note, panel, Text, TextField, useBi, useField } from '../kit.tsx';
import { Exactly, Item, RootOf } from '../math2.tsx';

const read = dataList(1, MAX_VALUES);
const T = {
  data: bi('Data', 'البيانات'),
  n: bi('Count', 'عدد القيم'),
  sum: bi('Sum', 'المجموع'),
  mean: bi('Mean', 'المتوسط الحسابي'),
  median: bi('Median', 'الوسيط'),
  mode: bi('Mode', 'المنوال'),
  range: bi('Range', 'المدى'),
  q1: bi('First quartile', 'الربيع الأول'),
  q3: bi('Third quartile', 'الربيع الثالث'),
  iqr: bi('Interquartile range', 'المدى الربيعي'),
  pvar: bi('Variance of a population', 'تباين المجتمع'),
  svar: bi('Variance of a sample', 'تباين العينة'),
  psd: bi('Standard deviation of a population', 'الانحراف المعياري للمجتمع'),
  ssd: bi('Standard deviation of a sample', 'الانحراف المعياري للعينة'),
  outliers: bi('Outliers', 'القيم المتطرفة'),
  sorted: bi('Sorted data', 'البيانات مرتبة'),
};
/** The median of the n sorted values that follow the first `skip`. */
const at = (n: number, skip = 0) =>
  n % 2 ? `x_{(${skip + (n + 1) / 2})}` : `\\frac{x_{(${skip + n / 2})} + x_{(${skip + n / 2 + 1})}}{2}`;

function All({ m }: { m: Measures }) {
  const w = useBi();
  const half = Math.floor(m.n / 2);
  const sorted = m.sorted.map(String).join(', ');
  const single = <Text b={bi('Not defined for a single value.', 'غير معرَّف لقيمة واحدة.')} />;
  return (
    <>
      <div className="grid gap-3 md:grid-cols-2" data-testid="measures">
        <Item title={T.n} testId="m-n">
          <MathTex tex={`n = ${m.n}`} />
        </Item>
        <Item title={T.sum} testId="m-sum">
          <Exactly lhs="\sum x_i" r={m.sum} />
        </Item>
        <Item title={T.mean} testId="m-mean">
          <Exactly lhs="\bar{x} = \frac{\sum x_i}{n}" r={m.mean} />
        </Item>
        <Item title={T.median} testId="m-median">
          <Exactly lhs={`\\tilde{x} = ${at(m.n)}`} r={m.median} />
        </Item>
        <Item title={T.mode} testId="m-mode">
          {m.modes.length ? (
            <>
              <span dir="ltr" className="break-words tabular-nums">
                {m.modes.map(String).join(', ')}
              </span>{' '}
              <Text className="text-sm text-sub" b={bi('(occurs {k}×)', '(التكرار: {k})')} p={{ k: m.top }} />
            </>
          ) : (
            <Text b={bi('None: all values occur equally often.', 'لا يوجد: كل القيم متساوية التكرار.')} />
          )}
        </Item>
        <Item title={T.range} testId="m-range">
          <Exactly lhs="x_{\max} - x_{\min}" r={m.range} />
        </Item>
        <Item title={T.q1} testId="m-q1">
          {m.q1 ? <Exactly lhs={`Q_1 = ${at(half)}`} r={m.q1} /> : single}
        </Item>
        <Item title={T.q3} testId="m-q3">
          {m.q3 ? <Exactly lhs={`Q_3 = ${at(half, m.n - half)}`} r={m.q3} /> : single}
        </Item>
        <Item title={T.iqr} testId="m-iqr">
          {m.iqr ? <Exactly lhs="Q_3 - Q_1" r={m.iqr} /> : single}
        </Item>
        <Item title={T.pvar} testId="m-pvar">
          <Exactly lhs="\sigma^2 = \frac{\sum (x_i - \bar{x})^2}{n}" r={m.pvar} />
        </Item>
        <Item title={T.svar} testId="m-svar">
          {m.svar ? <Exactly lhs="s^2 = \frac{\sum (x_i - \bar{x})^2}{n - 1}" r={m.svar} /> : single}
        </Item>
        <Item title={T.psd} testId="m-psd">
          <RootOf lhs="\sigma = \sqrt{\sigma^2}" s={rootOf(m.pvar)} />
        </Item>
        <Item title={T.ssd} testId="m-ssd">
          {m.svar ? <RootOf lhs="s = \sqrt{s^2}" s={rootOf(m.svar)} /> : single}
        </Item>
        <Item title={T.outliers} testId="m-outliers">
          {!m.iqr ? (
            single
          ) : m.outliers.length ? (
            <span dir="ltr" className="break-words tabular-nums">
              {m.outliers.map(String).join(', ')}
            </span>
          ) : (
            <Text b={bi('None by this rule.', 'لا توجد بحسب هذه القاعدة.')} />
          )}
        </Item>
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-sm text-sub">{w(T.sorted)}</span>
        <span dir="ltr" className="break-words text-sm tabular-nums" data-testid="m-sorted">
          {sorted}
        </span>
        <CopyBtn text={sorted} testId="copy-sorted" />
      </div>
      <Note>
        <Text
          b={bi(
            'Quartiles by the method of the lesson: $Q_1$ is the median of the lower half and $Q_3$ of the upper half; with an odd count the middle value belongs to neither. Other programs may interpolate and give slightly different numbers.',
            'الربيعات بطريقة الدرس: $Q_1$ وسيط النصف الأدنى و$Q_3$ وسيط النصف الأعلى، وإذا كان عدد القيم فرديًا فالقيمة الوسطى لا تنتمي إلى أي منهما. وقد تستعمل برامج أخرى الاستيفاء فتعطي أعدادًا مختلفة قليلًا.',
          )}
        />
      </Note>
      <Note>
        <Text
          b={bi(
            'Outliers here are values more than $1.5 \\cdot (Q_3 - Q_1)$ below $Q_1$ or above $Q_3$. The factor is a convention: such a value deserves a look, it is not necessarily wrong.',
            'القيم المتطرفة هنا هي التي تقل عن $Q_1$ أو تزيد على $Q_3$ بأكثر من $1.5 \\cdot (Q_3 - Q_1)$. والعامل مجرد اصطلاح: تستحق هذه القيم النظر، وليست خاطئة بالضرورة.',
          )}
        />
      </Note>
    </>
  );
}

function Data({ start }: { start: string }) {
  const w = useBi();
  const f = useField(start, read);
  const m = useMemo(() => {
    const r = read(f.text);
    return r.ok ? measures(r.value) : null;
  }, [f.text]);
  return (
    <div className="flex flex-col gap-4">
      <TextField label={w(T.data)} f={f} testId="data" multiline />
      {m ? <All m={m} /> : <FixInput />}
    </div>
  );
}

const values = dataList(1, 50);
function Frequencies({ start }: { start: { x: string; f: string } }) {
  const w = useBi();
  const x = useField(start.x, values);
  const f = useField(start.f, values);
  const r = useMemo(() => {
    const [a, b] = [values(x.text), values(f.text)];
    if (!a.ok || !b.ok) return null;
    if (a.value.length !== b.value.length)
      return bi(
        `There are ${a.value.length} values but ${b.value.length} frequencies.`,
        `عدد القيم ${a.value.length} وعدد التكرارات ${b.value.length}، ويجب أن يتساويا.`,
      );
    const total = b.value.reduce((s, y) => s.add(y), Rat.ZERO);
    if (b.value.some((y) => !y.isInt() || y.sign() < 0) || total.isZero() || total.cmp(MAX_TOTAL) > 0)
      return bi(
        `Frequencies are whole numbers from 0; their sum is between 1 and ${MAX_TOTAL}.`,
        `التكرارات أعداد صحيحة غير سالبة، ومجموعها بين 1 و${MAX_TOTAL}.`,
      );
    return {
      rows: a.value.map((v, i) => [v, b.value[i], v.mul(b.value[i])].map(String)),
      m: measures(a.value.flatMap((v, i) => Array.from({ length: b.value[i].toInt() }, () => v))),
    };
  }, [x.text, f.text]);
  return (
    <div className="flex flex-col gap-4">
      <TextField label={w(bi('Values', 'القيم'))} f={x} testId="freq-x" />
      <TextField label={w(bi('Frequencies, in the same order', 'التكرارات بالترتيب نفسه'))} f={f} testId="freq-f" />
      {r && 'en' in r && <FieldError testId="freq-error">{w(r)}</FieldError>}
      {r && 'm' in r ? (
        <>
          <DataTable
            label={w(bi('Frequency table', 'جدول التكرارات'))}
            head={['x', 'f', 'f · x'].map((title) => ({ title, num: true }))}
            rows={r.rows}
          />
          <All m={r.m} />
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}

const EXACT = bi(
  'All measures are exact fractions, and standard deviations are exact roots. Decimals after ≈ are rounded to 12 digits.',
  'كل المقاييس كسور تامة، والانحرافات المعيارية جذور تامة. والأعداد العشرية بعد ≈ مقرّبة إلى 12 رقمًا.',
);
export default [
  panel<string>({
    id: 'data',
    title: bi('Data', 'البيانات'),
    how: [
      bi(
        'Type up to 200 numbers, separated by spaces, commas or line breaks. Fractions such as `3/4` are allowed.',
        'اكتب حتى 200 عدد، وافصل بينها بمسافات أو فواصل أو أسطر جديدة. ويمكنك كتابة كسور مثل `3/4`.',
      ),
      bi(
        'Divide by $n$ when the data are the whole population, and by $n - 1$ when they are a sample.',
        'اقسم على $n$ إذا كانت البيانات هي المجتمع كله، وعلى $n - 1$ إذا كانت عينة منه.',
      ),
    ],
    exact: EXACT,
    presets: [
      { title: bi('Delivery days', 'أيام التوصيل'), start: '8, 3, 30, 5, 11, 6, 15, 9, 14' },
      { title: bi('Two modes', 'منوالان'), start: '4 7 7 5 9 5 10 2' },
      { title: bi('Fractions', 'كسور'), start: '1/2, 3/4, 0.2, 5/6, -1/3' },
      { title: bi('No spread', 'بلا تشتت'), start: '6 6 6 6' },
    ],
    View: Data,
  }),
  panel<{ x: string; f: string }>({
    id: 'frequencies',
    title: bi('Frequency table', 'جدول التكرارات'),
    how: [
      bi(
        'Give every value once and below it how often it occurs.',
        'اكتب كل قيمة مرة واحدة، واكتب في الحقل الثاني عدد مرات ظهورها.',
      ),
    ],
    exact: EXACT,
    presets: [
      { title: bi('Marks', 'درجات'), start: { x: '1 2 3 4 5', f: '3 7 9 4 2' } },
      { title: bi('Goals per match', 'أهداف المباريات'), start: { x: '0 1 2 3 6', f: '4 6 5 2 1' } },
    ],
    View: Frequencies,
  }),
];
