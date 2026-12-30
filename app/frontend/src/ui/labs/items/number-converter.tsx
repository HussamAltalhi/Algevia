// E03: numbers in the bases 2 to 36 with repeating digits, two's complement and the IEEE 754 formats, all in exact arithmetic.
import { useMemo, useState, type ReactNode } from 'react';
import {
  addSigned,
  decimalText,
  digitChar,
  digitValue,
  expand,
  expansionText,
  floatBits,
  FORMATS,
  invert,
  MAX_OUT,
  numeralReader,
  pattern,
  readDecimal,
  scientificTex,
  signedReader,
  signedValue,
  toFloat,
  type Expansion,
  type Numeral,
} from '../../../labs/bases.ts';
import { bitReader } from '../../../labs/checks.ts';
import type { Bi } from '../../../learn/types.ts';
import { MathTex } from '../../math.tsx';
import { Alert, TableFrame } from '../../parts.tsx';
import { BitParts, ltr, Mono } from '../cs3.tsx';
import {
  bi,
  Choice,
  CopyBtn,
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

// ---------------------------------------------------------------- bases
const ROWS = 40;
const Base = ({ children, b }: { children: ReactNode; b: number }) => (
  <bdi dir="ltr" className="break-all font-mono text-sm">
    {children}
    <sub>{b}</sub>
  </bdi>
);
/** "1·2^3 + 0·2^2 + …" for short numerals; long ones would only fill the page. */
function placesTex(x: Numeral, b: number): string | null {
  const digits = [...(x.int + x.frac)];
  if (x.rep || digits.length > 10) return null;
  const top = x.int.length - 1;
  const terms = digits.map((c, i) => `${digitValue(c)} \\cdot ${b}^{${top - i}}`).join(' + ');
  return x.neg ? `-(${terms})` : terms;
}
const More = ({ n }: { n: number }) => {
  const w = useBi();
  return n > ROWS ? (
    <Note>{w(bi('The first {k} of {n} steps are shown.', 'تظهر أول {k} خطوة من أصل {n}.'), { k: ROWS, n })}</Note>
  ) : null;
};
function Steps({ e, base }: { e: Expansion; base: number }) {
  const w = useBi();
  return (
    <>
      {e.divisions.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">{w(bi('Whole part: divide', 'الجزء الصحيح: اقسم'))}</h2>
          <Note>
            <Text
              b={bi(
                'Divide by ${b}$ until the quotient is 0. The remainders, read from the last to the first, are the digits.',
                'اقسم على ${b}$ حتى يصبح خارج القسمة 0. والبواقي مقروءةً من الأخير إلى الأول هي الأرقام.',
              )}
              p={{ b: base }}
            />
          </Note>
          <DataTable
            label={w(bi('Divisions', 'عمليات القسمة'))}
            testId="base-divisions"
            head={[
              { title: w(bi('Number', 'العدد')), num: true },
              { title: w(bi('Quotient', 'خارج القسمة')), num: true },
              { title: w(bi('Remainder', 'الباقي')), num: true },
              w(bi('Digit', 'الرقم')),
            ]}
            rows={e.divisions
              .slice(0, ROWS)
              .map((d) => [String(d.value), String(d.quotient), d.digit, <Mono key="d">{digitChar(d.digit)}</Mono>])}
          />
          <More n={e.divisions.length} />
        </section>
      )}
      {e.products.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">{w(bi('Fraction: multiply', 'الجزء الكسري: اضرب'))}</h2>
          <Note>
            <Text
              b={bi(
                'Multiply by ${b}$. The whole part of the product is the next digit, and the rest goes on.',
                'اضرب في ${b}$. الجزء الصحيح من الناتج هو الرقم التالي، ويستمر العمل بالجزء المتبقي.',
              )}
              p={{ b: base }}
            />
          </Note>
          <DataTable
            label={w(bi('Multiplications', 'عمليات الضرب'))}
            testId="base-products"
            head={[
              '#',
              { title: w(bi('Rest before', 'المتبقي قبلها')), num: true },
              { title: w(bi('Product', 'الناتج')), num: true },
              w(bi('Digit', 'الرقم')),
              { title: w(bi('Rest', 'المتبقي')), num: true },
            ]}
            rows={e.products
              .slice(0, ROWS)
              .map((p, i) => [
                i + 1,
                p.part.toString(),
                p.rest.isZero() ? String(p.digit) : `${p.digit} + ${p.rest.toString()}`,
                <Mono key="d">{digitChar(p.digit)}</Mono>,
                p.rest.toString(),
              ])}
          />
          <More n={e.products.length} />
          <p className="text-sm" data-testid="base-end">
            <Text
              b={
                e.cut
                  ? bi(
                      'The digits stop here after {m} places: no rest has come back yet, so the repeating group is longer.',
                      'تتوقف الأرقام هنا بعد {m} منزلة: لم يتكرر أي متبقٍّ بعد، فالمجموعة المتكررة أطول من ذلك.',
                    )
                  : e.rep
                    ? bi(
                        'The rest ${r}$ comes back, so the last {k} digits repeat for ever.',
                        'يعود المتبقي ${r}$، فتتكرر آخر {k} من الأرقام بلا نهاية.',
                      )
                    : bi('The rest is 0: the digits end.', 'أصبح المتبقي 0، فتنتهي الأرقام.')
              }
              p={{ m: MAX_OUT, k: e.rep.length, r: e.rep ? e.products[e.pre.length].part.tex() : '' }}
            />
          </p>
        </section>
      )}
    </>
  );
}
interface ConvertStart {
  text: string;
  from: number;
  to: number;
}
function Convert({ start }: { start: ConvertStart }) {
  const w = useBi();
  const [from, setFrom] = useState(start.from);
  const [to, setTo] = useState(start.to);
  const f = useField(start.text, numeralReader(from));
  const x = f.value;
  const key = x ? `${x.value.n}/${x.value.d}` : '';
  // the reader gives a new object on every call: the value as text says when it changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const e = useMemo(() => (x ? expand(x.value, to) : null), [key, to]);
  const places = x && placesTex(x, from);
  return (
    <div className="flex flex-col gap-4">
      <TextField label={w(bi('Number', 'العدد'))} f={f} testId="base-in" className="w-full sm:w-96" />
      <div className="flex flex-wrap items-start gap-4">
        <IntField
          label={w(bi('From base', 'من الأساس'))}
          value={from}
          onChange={setFrom}
          lo={2}
          hi={36}
          testId="base-from"
        />
        <IntField label={w(bi('To base', 'إلى الأساس'))} value={to} onChange={setTo} lo={2} hi={36} testId="base-to" />
      </div>
      {x && e ? (
        <>
          <Result
            label={w(bi('In base {b}', 'في الأساس {b}'), { b: to })}
            kind={e.cut ? 'approx' : 'exact'}
            testId="base-out"
          >
            <span className="flex flex-wrap items-center gap-3">
              <Base b={to}>{expansionText(e)}</Base>
              <CopyBtn text={expansionText(e)} testId="base-copy" />
            </span>
          </Result>
          <Result label={w(bi('Its value', 'قيمته'))} kind="exact" testId="base-value">
            {key.length < 40 ? (
              <MathTex tex={`${places ? `${places} = ` : ''}${x.value.tex()}`} />
            ) : (
              <Mono>{x.value.toString()}</Mono>
            )}
          </Result>
          {(e.rep || x.rep) && (
            <Note>
              <Text b={bi('Digits in brackets repeat for ever.', 'الأرقام بين القوسين تتكرر بلا نهاية.')} />
            </Note>
          )}
          <Steps e={e} base={to} />
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- two's complement
type Job = 'encode' | 'decode' | 'add';
const JOBS: { id: Job; title: Bi }[] = [
  { id: 'encode', title: bi('Number to bits', 'من العدد إلى البتات') },
  { id: 'decode', title: bi('Bits to number', 'من البتات إلى العدد') },
  { id: 'add', title: bi('Add two numbers', 'جمع عددين') },
];
const Li = ({ b, p, children }: { b: Bi; p?: Record<string, string | number>; children?: ReactNode }) => (
  <li>
    <Text b={b} p={p} /> {children}
  </li>
);
function Encode({ v, bits }: { v: bigint; bits: number }) {
  const w = useBi();
  const out = pattern(v, bits);
  const size = pattern(v < 0n ? -v : v, bits);
  return (
    <>
      <ol className="flex list-decimal flex-col gap-2 ps-5 text-sm">
        <Li b={bi('The size of the number in {w} bits:', 'مقدار العدد في {w} من البتات:')} p={{ w: bits }}>
          <Mono>{size}</Mono>
        </Li>
        {v < 0n ? (
          <>
            <Li b={bi('Negative: invert every bit:', 'العدد سالب: اقلب كل بت:')}>
              <Mono>{invert(size)}</Mono>
            </Li>
            <Li b={bi('Add 1:', 'أضف 1:')}>
              <Mono>{out}</Mono>
            </Li>
          </>
        ) : (
          <Li b={bi('Not negative: this is already the pattern.', 'العدد غير سالب: هذه هي الصورة المطلوبة.')} />
        )}
      </ol>
      <Result label={w(bi('Stored bits', 'البتات المخزّنة'))} kind="exact" testId="two-bits">
        <BitParts bits={out} cut={1} group={4} />
      </Result>
      {v < 0n && (
        <Result label={w(bi('The same as an unsigned number', 'الصورة نفسها عددًا دون إشارة'))} kind="exact">
          <MathTex tex={`2^{${bits}} - ${-v} = ${(1n << BigInt(bits)) + v}`} />
        </Result>
      )}
    </>
  );
}
function Decode({ text }: { text: string }) {
  const w = useBi();
  const n = text.length;
  const rest = BigInt(`0b0${text.slice(1)}`);
  return (
    <>
      <p className="text-sm">
        <Text
          b={bi(
            'The first bit (underlined) counts $-2^{{e}}$, all others count as usual.',
            'البت الأول (المسطّر) قيمته $-2^{{e}}$، وقيم البقية كالمعتاد.',
          )}
          p={{ e: n - 1 }}
        />
      </p>
      <BitParts bits={text} cut={1} group={4} />
      <Result label={w(bi('Number', 'العدد'))} kind="exact" testId="two-number">
        <MathTex tex={`-${text[0]} \\cdot 2^{${n - 1}} + ${rest} = ${signedValue(text)}`} />
      </Result>
    </>
  );
}
function Addition({ x, y, bits }: { x: bigint; y: bigint; bits: number }) {
  const w = useBi();
  const s = addSigned(x, y, bits);
  const label = w(bi('Written addition with carries', 'الجمع المكتوب مع الحمل'));
  const line = (name: Bi, value: string, cls = '') => (
    <tr className={cls}>
      <th scope="row" className="py-0.5 pe-3 text-start text-xs font-medium text-sub" dir="auto">
        {w(name)}
      </th>
      <td className="whitespace-pre font-mono">{value}</td>
    </tr>
  );
  return (
    <>
      <div dir="ltr" className="w-fit max-w-full">
        <TableFrame label={label}>
          <table className="text-sm" data-testid="two-sum">
            <tbody>
              {line(bi('Carry', 'الحمل'), s.carries.slice(0, -1) + ' ', 'text-sub')}
              {line(bi('First', 'الأول'), ` ${s.a}`)}
              {line(bi('Second', 'الثاني'), ` ${s.b}`)}
              {line(bi('Sum', 'المجموع'), ` ${s.bits}`, 'border-t border-control font-semibold')}
            </tbody>
          </table>
        </TableFrame>
      </div>
      <Result label={w(bi('Stored result', 'الناتج المخزّن'))} kind="exact" testId="two-stored">
        <MathTex tex={String(s.stored)} />
      </Result>
      <Alert tone={s.overflow ? 'warning' : 'success'} testId="two-overflow">
        <Text
          b={
            s.overflow
              ? bi(
                  'Overflow: the true sum is ${t}$, but {w} bits cannot hold it. Both numbers have the same sign and the result has the other one.',
                  'حدث فيض: المجموع الحقيقي هو ${t}$ ولا تتسع له {w} من البتات. فللعددين الإشارة نفسها وللناتج الإشارة الأخرى.',
                )
              : bi('No overflow: the stored result is the true sum.', 'لا يوجد فيض: الناتج المخزّن هو المجموع الحقيقي.')
          }
          p={{ t: String(s.true), w: bits }}
        />
      </Alert>
      {s.carryOut && (
        <Note>
          {w(
            bi(
              'The carry out of the first place is thrown away. Alone it does not mean overflow.',
              'يُهمل الحمل الخارج من المنزلة الأولى، وهو وحده لا يعني حدوث فيض.',
            ),
          )}
        </Note>
      )}
    </>
  );
}
interface TwoStart {
  job: Job;
  bits: number;
  a: string;
  b: string;
  text: string;
}
function TwosComplement({ start }: { start: TwoStart }) {
  const w = useBi();
  const [job, setJob] = useState(start.job);
  const [bits, setBits] = useState(start.bits);
  const a = useField(start.a, signedReader(bits));
  const b = useField(start.b, signedReader(bits));
  const text = useField(start.text, bitReader(bits, bits));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        <Choice label={w(bi('Task', 'المهمة'))} value={job} onChange={setJob} options={JOBS} testId="two-job" />
        <IntField
          label={w(bi('Number of bits', 'عدد البتات'))}
          value={bits}
          onChange={setBits}
          lo={4}
          hi={32}
          testId="two-width"
        />
      </div>
      <Note>
        <Text
          b={bi(
            '{w} bits hold the numbers from $-2^{{e}} = {lo}$ to $2^{{e}} - 1 = {hi}$.',
            'تتسع {w} من البتات للأعداد من $-2^{{e}} = {lo}$ إلى $2^{{e}} - 1 = {hi}$.',
          )}
          p={{ w: bits, e: bits - 1, lo: -(2 ** (bits - 1)), hi: 2 ** (bits - 1) - 1 }}
        />
      </Note>
      {job === 'decode' ? (
        <TextField label={w(bi('Bits', 'البتات'))} f={text} testId="two-text" className="w-full sm:w-96" />
      ) : (
        <div className="flex flex-wrap items-start gap-4">
          <TextField
            label={w(job === 'add' ? bi('First number', 'العدد الأول') : bi('Number', 'العدد'))}
            f={a}
            testId="two-a"
            className="w-48"
          />
          {job === 'add' && (
            <TextField label={w(bi('Second number', 'العدد الثاني'))} f={b} testId="two-b" className="w-48" />
          )}
        </div>
      )}
      {job === 'encode' && a.value !== null ? (
        <Encode v={a.value} bits={bits} />
      ) : job === 'decode' && text.value ? (
        <Decode text={text.value.join('')} />
      ) : job === 'add' && a.value !== null && b.value !== null ? (
        <Addition x={a.value} y={b.value} bits={bits} />
      ) : (
        <FixInput />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- floating point
type FormatId = keyof typeof FORMATS;
const FORMAT_NAMES: { id: FormatId; title: Bi }[] = [
  { id: 'single', title: bi('Single: 32 bits', 'مفردة الدقة: 32 بتًا') },
  { id: 'double', title: bi('Double: 64 bits', 'مزدوجة الدقة: 64 بتًا') },
];
const KIND = {
  zero: bi('zero: all bits after the sign are 0', 'صفر: كل البتات بعد الإشارة 0'),
  subnormal: bi(
    'subnormal: the exponent field is 0, and the leading 1 is missing',
    'عدد دون العادي (subnormal): حقل الأس 0 ولا يوجد 1 ضمني في البداية',
  ),
  normal: bi('normal: a leading 1 is understood and not stored', 'عدد عادي: يُفترض 1 في البداية ولا يُخزَّن'),
  tiny: bi(
    'closer to 0 than to any other number of this format: 0 is stored',
    'أقرب إلى الصفر منه إلى أي عدد آخر في هذه الصيغة: يُخزَّن 0',
  ),
  infinity: bi('too large for this format: infinity is stored', 'أكبر مما تتسع له الصيغة: تُخزَّن اللانهاية'),
};
function Floating({ start }: { start: { text: string; format: FormatId } }) {
  const w = useBi();
  const [id, setId] = useState(start.format);
  const x = useField(start.text, readDecimal);
  const f = FORMATS[id];
  const r = useMemo(() => {
    if (!x.value) return null;
    const v = toFloat(x.value, f);
    const [s, e, m] = floatBits(v, f);
    return {
      v,
      s,
      e,
      m,
      hex: BigInt(`0b${s}${e}${m}`)
        .toString(16)
        .toUpperCase()
        .padStart((1 + f.e + f.m) / 4, '0'),
      error: v.stored?.sub(x.value.value) ?? null,
      text: v.stored && decimalText(v.stored),
    };
    // the reader gives a new object on every call: the text says when it changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [x.text, f]);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        <TextField label={w(bi('Decimal number', 'عدد عشري'))} f={x} testId="float-in" className="w-56" />
        <Choice
          label={w(bi('Format', 'الصيغة'))}
          value={id}
          onChange={setId}
          options={FORMAT_NAMES}
          testId="float-format"
        />
      </div>
      {r ? (
        <>
          <DataTable
            label={w(bi('The three fields', 'الحقول الثلاثة'))}
            testId="float-fields"
            head={[w(bi('Field', 'الحقل')), w(bi('Bits', 'البتات')), w(bi('Meaning', 'المعنى'))]}
            rows={[
              [w(bi('Sign', 'الإشارة')), <Mono key="s">{r.s}</Mono>, r.v.sign ? '−' : '+'],
              [
                w(bi('Exponent', 'الأس')),
                <Mono key="e" whole>
                  {r.e}
                </Mono>,
                r.v.kind === 'infinity' ? (
                  w(bi('all ones', 'كلها آحاد'))
                ) : r.v.kind === 'normal' ? (
                  <MathTex key="x" tex={`${r.v.field} - ${f.bias} = ${r.v.exponent}`} />
                ) : (
                  <MathTex key="x" tex={`0 \\;\\Rightarrow\\; 1 - ${f.bias} = ${1 - f.bias}`} />
                ),
              ],
              [
                w(bi('Fraction', 'الكسر')),
                <Mono key="m">{r.m}</Mono>,
                <MathTex key="y" tex={`\\frac{${r.v.fraction}}{2^{${f.m}}}`} />,
              ],
            ]}
          />
          <p className="text-sm" data-testid="float-kind">
            {w(KIND[r.v.kind === 'zero' && !r.error?.isZero() ? 'tiny' : r.v.kind])}
          </p>
          <Result
            label={w(bi('All bits in hexadecimal', 'كل البتات بالنظام الست عشري'))}
            kind="exact"
            testId="float-hex"
          >
            <Mono>{r.hex}</Mono>
          </Result>
          {r.v.stored && r.text && r.error && x.value && (
            <>
              {(r.v.kind === 'normal' || r.v.kind === 'subnormal') && (
                <Result label={w(bi('Formula', 'الصيغة الحسابية'))} kind="exact" testId="float-formula">
                  <MathTex
                    tex={`${r.v.sign ? '-' : ''}\\left(${r.v.kind === 'normal' ? 1 : 0} + \\frac{${r.v.fraction}}{2^{${f.m}}}\\right) \\cdot 2^{${r.v.exponent}}`}
                  />
                </Result>
              )}
              <Result label={w(bi('Value stored', 'القيمة المخزّنة'))} kind="exact" testId="float-stored">
                <Mono>{r.v.sign && r.v.stored.isZero() ? '-0' : r.text}</Mono>
              </Result>
              {r.error.isZero() ? (
                <Alert tone="success" testId="float-error">
                  {w(bi('The number is stored exactly; nothing was rounded.', 'خُزّن العدد كما هو تمامًا دون تقريب.'))}
                </Alert>
              ) : (
                <Result
                  label={w(bi('Rounding error: stored − typed', 'خطأ التقريب: المخزّن − المكتوب'))}
                  kind="approx"
                  testId="float-error"
                >
                  <MathTex tex={`\\approx ${scientificTex(r.error)}`} />
                </Result>
              )}
            </>
          )}
          <Note>
            <Text
              b={bi(
                'A finite number of bits can hold only fractions whose denominator is a power of 2. `0.1` is $\\frac{1}{10}$, so it is never stored exactly.',
                'لا يتسع عدد محدود من البتات إلا لكسور مقامها من قوى 2. والعدد `0.1` هو $\\frac{1}{10}$، فلا يُخزَّن تمامًا أبدًا.',
              )}
            />
          </Note>
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- the panels
export default [
  panel<ConvertStart>({
    id: 'convert',
    title: bi('Convert', 'التحويل'),
    how: [
      bi(
        'Enter a number and the two bases. Digits above 9 are the letters A to Z.',
        'أدخل عددًا والأساسين. والأرقام بعد 9 هي الحروف من A إلى Z.',
      ),
      bi('Write repeating digits in brackets: `0.1(6)`.', 'اكتب الأرقام المتكررة بين قوسين: `0.1(6)`.'),
      bi('Follow the divisions and multiplications below.', 'تتبّع عمليات القسمة والضرب في الأسفل.'),
    ],
    exact: bi(
      'Fractions are kept as fractions and repeating digits are found, so nothing is rounded. After 400 digits without a repetition the output stops and says so.',
      'النتيجة تامة: تبقى الكسور كسورًا وتُكتشف الأرقام المتكررة. وبعد 400 رقم دون تكرار يتوقف الناتج مع ذكر ذلك.',
    ),
    presets: [
      { title: bi('A tenth in binary', 'العُشر بالنظام الثنائي'), start: { text: '0.1', from: 10, to: 2 } },
      { title: bi('Binary to decimal', 'من الثنائي إلى العشري'), start: { text: '101101.011', from: 2, to: 10 } },
      { title: bi('Decimal to hexadecimal', 'من العشري إلى الست عشري'), start: { text: '48879', from: 10, to: 16 } },
      { title: bi('Repeating digits', 'أرقام متكررة'), start: { text: '0.1(6)', from: 10, to: 3 } },
      { title: bi('Very long group', 'مجموعة طويلة جدًا'), start: { text: '0.0010001', from: 10, to: 7 } },
    ],
    View: Convert,
  }),
  panel<TwoStart>({
    id: 'twos-complement',
    title: bi("Two's complement", 'المتمم الثنائي'),
    how: [
      bi('Choose a task and the number of bits.', 'اختر مهمة وعدد البتات.'),
      bi(
        'Try the smallest and the largest number, then go one step further.',
        'جرّب أصغر عدد وأكبر عدد ثم تجاوزه بواحد.',
      ),
    ],
    exact: bi(
      'Exact for every width from 4 to 32 bits. A number that does not fit is refused, not cut.',
      'النتيجة تامة لكل عرض من 4 إلى 32 بتًا. والعدد الذي لا تتسع له البتات يُرفض ولا يُقطع.',
    ),
    presets: [
      {
        title: bi('Encode −20', `ترميز ${ltr('−20')}`),
        start: { job: 'encode', bits: 8, a: '-20', b: '7', text: '11101100' },
      },
      { title: bi('Decode bits', 'فك البتات'), start: { job: 'decode', bits: 8, a: '-20', b: '7', text: '10010110' } },
      { title: bi('Overflow', 'فيض'), start: { job: 'add', bits: 8, a: '100', b: '50', text: '01100100' } },
      {
        title: bi('Carry without overflow', 'حمل دون فيض'),
        start: { job: 'add', bits: 8, a: '-5', b: '12', text: '11111011' },
      },
    ],
    View: TwosComplement,
  }),
  panel<{ text: string; format: FormatId }>({
    id: 'floating-point',
    title: bi('Floating point', 'الفاصلة العائمة'),
    how: [
      bi('Enter a decimal number and choose a format.', 'أدخل عددًا عشريًا واختر صيغة.'),
      bi('Compare the number typed with the number stored.', 'قارن العدد المكتوب بالعدد المخزّن.'),
    ],
    exact: bi(
      'The bits and the stored value are exact (IEEE 754, nearest value, ties to even). Only the size of the error is rounded, marked with ≈.',
      'البتات والقيمة المخزّنة تامة (IEEE 754، أقرب قيمة، وعند التساوي الزوجية). ويُقرَّب مقدار الخطأ وحده مع العلامة ≈.',
    ),
    presets: [
      { title: bi('A tenth', 'العُشر'), start: { text: '0.1', format: 'single' } },
      { title: bi('Stored exactly', 'يُخزَّن تمامًا'), start: { text: '-13.625', format: 'single' } },
      { title: bi('A whole number is lost', 'ضياع عدد صحيح'), start: { text: '16777217', format: 'single' } },
      { title: bi('A tenth, double', 'العُشر بدقة مزدوجة'), start: { text: '0.1', format: 'double' } },
      { title: bi('Close to zero', 'قريب من الصفر'), start: { text: '1e-45', format: 'single' } },
    ],
    View: Floating,
  }),
];
