// E09: text as bytes. UTF-8 with its bit patterns, Base64, hexadecimal and percent-encoding in both directions.
import { useState, type ReactNode } from 'react';
import {
  base64,
  base64Groups,
  codeName,
  fromUtf8,
  hex2,
  hexText,
  percentText,
  readBase64,
  readHex,
  readPercent,
  readText,
  textOf,
  utf8,
  utf8Of,
  UTF8_FAULT,
  visibleCount,
} from '../../../labs/bytes.ts';
import type { Bi } from '../../../learn/types.ts';
import { Toggle } from '../../kit.tsx';
import { Alert } from '../../parts.tsx';
import { BitParts, Mono } from '../cs3.tsx';
import {
  bi,
  Choice,
  CopyBtn,
  DataTable,
  FixInput,
  Note,
  panel,
  Result,
  StepPlayer,
  Text,
  TextField,
  useBi,
  useField,
} from '../kit.tsx';

const ROWS = 40;
const PROTECTS_NOTHING = bi(
  'Encoding is not encryption: anyone can reverse it without a key, so it protects nothing.',
  'الترميز ليس تشفيرًا: يستطيع أي شخص عكسه دون مفتاح، فهو لا يحمي شيئًا.',
);
/** A sign that can be seen: a mark that joins to the character before it stands on a circle. */
const visible = (cp: number) => {
  const c = String.fromCodePoint(cp);
  if (/\p{M}/u.test(c)) return `◌${c}`;
  if (cp === 32) return '␠';
  return /[\p{C}\p{Z}]/u.test(c) ? '·' : c;
};
const Shown = ({ n }: { n: number }) => {
  const w = useBi();
  return n > ROWS ? (
    <Note>{w(bi('The first {k} of {n} are shown.', 'يظهر أول {k} من أصل {n}.'), { k: ROWS, n })}</Note>
  ) : null;
};
const Output = ({ label, text, testId }: { label: string; text: string; testId: string }) => (
  <Result label={label} kind="exact" testId={testId}>
    <span className="flex flex-wrap items-center gap-3">
      <Mono>{text}</Mono>
      <CopyBtn text={text} testId={`${testId}-copy`} />
    </span>
  </Result>
);

/** Bytes that were decoded, and the text they stand for if they are valid UTF-8. */
function Meaning({ bytes }: { bytes: number[] }) {
  const w = useBi();
  const r = fromUtf8(bytes);
  return (
    <>
      <Output
        label={w(bi('Bytes ({n})', 'البايتات ({n})'), { n: bytes.length })}
        text={hexText(bytes)}
        testId="enc-bytes"
      />
      {r.ok ? (
        <Result label={w(bi('As UTF-8 text', 'نصًا بترميز UTF-8'))} kind="exact" testId="enc-text">
          <bdi className="whitespace-pre-wrap break-words">{textOf(r.cps)}</bdi>
        </Result>
      ) : (
        <Alert tone="warning" testId="enc-text">
          <p>
            {w(
              bi(
                'These bytes are not UTF-8 text. Byte {i} ({h}):',
                'هذه البايتات ليست نصًا بترميز UTF-8. البايت {i} ({h}):',
              ),
              {
                i: r.at + 1,
                h: hex2(bytes[r.at]),
              },
            )}{' '}
            {w(UTF8_FAULT[r.why])}.
          </p>
        </Alert>
      )}
    </>
  );
}

// ---------------------------------------------------------------- UTF-8
function Utf8({ start }: { start: string }) {
  const w = useBi();
  const f = useField(start, readText);
  const cps = f.value;
  const seen = cps && visibleCount(f.text);
  return (
    <div className="flex flex-col gap-4">
      <TextField label={w(bi('Text', 'النص'))} f={f} testId="utf-in" multiline dir="auto" />
      {cps ? (
        <>
          <Result label={w(bi('Size', 'الحجم'))} kind="exact" testId="utf-size">
            <span className="text-sm">
              {w(
                bi(
                  'Code points: {n}. Bytes in UTF-8: {b}.',
                  'عدد نقاط الترميز {n}، وعدد البايتات بترميز UTF-8 هو {b}.',
                ),
                {
                  n: cps.length,
                  b: utf8(cps).length,
                },
              )}
            </span>
          </Result>
          {seen !== null && (
            <p className="text-sm" data-testid="utf-seen">
              {w(
                bi(
                  'Characters as a reader sees them, divided by this browser: {n}.',
                  'عدد الرموز كما يراها القارئ، بحسب تقسيم هذا المتصفح: {n}.',
                ),
                { n: seen },
              )}
            </p>
          )}
          <DataTable
            label={w(bi('Every code point with its bytes', 'كل نقطة ترميز مع بايتاتها'))}
            testId="utf-table"
            head={[
              w(bi('Character', 'الرمز')),
              w(bi('Code point', 'نقطة الترميز')),
              w(bi('Bytes', 'البايتات')),
              w(bi('Bits', 'البتات')),
            ]}
            rows={cps.slice(0, ROWS).map((c) => {
              const parts = utf8Of(c);
              return [
                <bdi key="c" className="text-lg">
                  {visible(c)}
                </bdi>,
                <Mono key="p" whole>
                  {codeName(c)}
                </Mono>,
                <Mono key="h" whole>
                  {parts.map((b) => hex2(b.byte)).join(' ')}
                </Mono>,
                <span key="b" className="flex gap-2">
                  {parts.map((b, i) => (
                    <BitParts key={i} whole bits={b.mark + b.data} cut={b.mark.length} />
                  ))}
                </span>,
              ];
            })}
          />
          <Shown n={cps.length} />
          <Note>
            <Text
              b={bi(
                'The underlined bits show the kind of byte: `0` for a single byte, `110`, `1110` or `11110` for the first of 2, 3 or 4 bytes, `10` for every byte after it. The other bits, joined together, are the code point.',
                'تدل البتات المسطّرة على نوع البايت: `0` لبايت مفرد، و`110` أو `1110` أو `11110` للأول من 2 أو 3 أو 4 بايتات، و`10` لكل بايت بعده. وبقية البتات مجتمعةً هي نقطة الترميز.',
              )}
            />
          </Note>
          <Output label={w(bi('All bytes', 'كل البايتات'))} text={hexText(utf8(cps))} testId="utf-hex" />
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Base64
type Way = 'encode' | 'decode';
const WAYS: { id: Way; title: Bi }[] = [
  { id: 'encode', title: bi('Encode text', 'ترميز نص') },
  { id: 'decode', title: bi('Decode', 'فك الترميز') },
];
const ALPHABETS: { id: 'std' | 'url'; title: Bi }[] = [
  { id: 'std', title: bi('Standard: + and /', 'القياسية: + و/') },
  { id: 'url', title: bi('URL-safe: - and _', 'الآمنة في العناوين: - و_') },
];
interface B64Start {
  way: Way;
  text: string;
  code: string;
  abc: 'std' | 'url';
}
function Groups({ bytes, url, pad }: { bytes: number[]; url: boolean; pad: boolean }) {
  const w = useBi();
  const groups = base64Groups(bytes, url, pad);
  return (
    <StepPlayer key={`${bytes.join()}|${url}|${pad}`} count={groups.length}>
      {(i) => {
        const g = groups[i];
        const cell = (k: number) => (g.values[k] === undefined ? '' : g.text[k]);
        return (
          <>
            <p className="text-sm">
              {w(
                g.bytes.length === 3
                  ? bi('Three bytes are 24 bits, or four groups of 6.', 'ثلاثة بايتات هي 24 بتًا، أي أربع مجموعات من 6.')
                  : bi(
                      'The last group has only {n} byte(s). {f} zeros fill it up to a multiple of 6 bits.',
                      'في المجموعة الأخيرة {n} من البايتات فقط، ويكمّلها {f} من الأصفار إلى مضاعف للعدد 6.',
                    ),
                { n: g.bytes.length, f: g.fill },
              )}
            </p>
            <div className="flex flex-col gap-1 text-sm">
              <span className="text-sub">{w(bi('Bytes', 'البايتات'))}</span>
              <span className="flex w-fit flex-wrap gap-3" dir="ltr">
                {g.bytes.map((b, k) => (
                  <span key={k} className="flex flex-col items-center">
                    <Mono>{b.toString(2).padStart(8, '0')}</Mono>
                    <span className="font-mono text-xs text-sub">{hex2(b)}</span>
                  </span>
                ))}
              </span>
            </div>
            <DataTable
              label={w(bi('Groups of 6 bits', 'مجموعات من 6 بتات'))}
              testId="b64-groups"
              head={[
                w(bi('6 bits', '6 بتات')),
                { title: w(bi('Value', 'القيمة')), num: true },
                w(bi('Character', 'الرمز')),
              ]}
              rows={[
                ...g.values.map((v, k): ReactNode[] => [
                  <Mono key="b">{g.bits.slice(6 * k, 6 * k + 6)}</Mono>,
                  v,
                  <Mono key="c">{cell(k)}</Mono>,
                ]),
                ...[...g.text.slice(g.values.length)].map((c): ReactNode[] => [
                  w(bi('padding', 'حشو')),
                  '–',
                  <Mono key="c">{c}</Mono>,
                ]),
              ]}
            />
          </>
        );
      }}
    </StepPlayer>
  );
}
function Base64({ start }: { start: B64Start }) {
  const w = useBi();
  const [way, setWay] = useState(start.way);
  const [abc, setAbc] = useState(start.abc);
  const [pad, setPad] = useState(true);
  const text = useField(start.text, readText);
  const code = useField(start.code, readBase64);
  const bytes = text.value && utf8(text.value);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-4">
        <Choice label={w(bi('Direction', 'الاتجاه'))} value={way} onChange={setWay} options={WAYS} testId="b64-way" />
        {way === 'encode' && (
          <>
            <Choice
              label={w(bi('Alphabet', 'الأبجدية'))}
              value={abc}
              onChange={setAbc}
              options={ALPHABETS}
              testId="b64-abc"
            />
            <span className="py-2">
              <Toggle checked={pad} onChange={setPad} label={w(bi('Padding with =', 'الحشو بالعلامة ='))} />
            </span>
          </>
        )}
      </div>
      {way === 'encode' ? (
        <TextField label={w(bi('Text', 'النص'))} f={text} testId="b64-text" multiline dir="auto" />
      ) : (
        <TextField label={w(bi('Base64 or Base64url', 'Base64 أو Base64url'))} f={code} testId="b64-code" multiline />
      )}
      {way === 'encode' && bytes ? (
        <>
          <Output
            label={w(bi('Encoded text', 'النص المرمَّز'))}
            text={base64(bytes, abc === 'url', pad)}
            testId="b64-out"
          />
          <Groups bytes={bytes} url={abc === 'url'} pad={pad} />
        </>
      ) : way === 'decode' && code.value ? (
        <Meaning bytes={code.value} />
      ) : (
        <FixInput />
      )}
      <Note>{w(PROTECTS_NOTHING)}</Note>
    </div>
  );
}

// ---------------------------------------------------------------- hexadecimal and percent-encoding
type Form = 'hex' | 'percent';
const FORMS: { id: Form; title: Bi }[] = [
  { id: 'hex', title: bi('Hexadecimal', 'ست عشري') },
  { id: 'percent', title: bi('Percent-encoding', 'ترميز النسبة المئوية') },
];
interface HexStart {
  form: Form;
  way: Way;
  text: string;
  hex: string;
  percent: string;
}
function HexPercent({ start }: { start: HexStart }) {
  const w = useBi();
  const [form, setForm] = useState(start.form);
  const [way, setWay] = useState(start.way);
  const text = useField(start.text, readText);
  const hex = useField(start.hex, readHex);
  const percent = useField(start.percent, readPercent);
  const cps = text.value;
  const code = form === 'hex' ? hex : percent;
  const make = form === 'hex' ? hexText : percentText;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        <Choice label={w(bi('Form', 'الصورة'))} value={form} onChange={setForm} options={FORMS} testId="hex-form" />
        <Choice label={w(bi('Direction', 'الاتجاه'))} value={way} onChange={setWay} options={WAYS} testId="hex-way" />
      </div>
      {way === 'encode' ? (
        <TextField label={w(bi('Text', 'النص'))} f={text} testId="hex-text" multiline dir="auto" />
      ) : (
        <TextField
          key={form}
          label={w(form === 'hex' ? bi('Hexadecimal digits', 'أرقام ست عشرية') : bi('Encoded text', 'نص مرمَّز'))}
          f={code}
          testId="hex-code"
          multiline
        />
      )}
      {way === 'encode' && cps ? (
        <>
          <Output label={w(bi('Encoded', 'بعد الترميز'))} text={make(utf8(cps))} testId="hex-out" />
          <DataTable
            label={w(bi('Every character with its code', 'كل رمز مع صورته'))}
            testId="hex-table"
            head={[w(bi('Character', 'الرمز')), w(bi('Encoded', 'بعد الترميز'))]}
            rows={cps.slice(0, ROWS).map((c) => [
              <bdi key="c" className="text-lg">
                {visible(c)}
              </bdi>,
              <Mono key="e" whole>
                {make(utf8([c]))}
              </Mono>,
            ])}
          />
          <Shown n={cps.length} />
        </>
      ) : way === 'decode' && code.value ? (
        <Meaning bytes={code.value} />
      ) : (
        <FixInput />
      )}
      {form === 'percent' && (
        <Note>
          <Text
            b={bi(
              'Letters A–Z, a–z, digits and `-._~` stay as they are (RFC 3986). Every other byte becomes `%` and two hexadecimal digits. This is right for one part of an address, such as a search word; in a whole address `/` and `?` have a meaning and must stay. A `+` is read as a plus sign here, although some web forms use it for a space.',
              'تبقى الحروف A–Z وa–z والأرقام والرموز `-._~` كما هي (RFC 3986)، ويصبح كل بايت آخر العلامة `%` ورقمين ست عشريين. وهذا صحيح لجزء واحد من العنوان مثل كلمة بحث، أما في العنوان الكامل فللرمزين `/` و`?` معنى ويجب أن يبقيا. ويُقرأ `+` هنا علامة جمع، مع أن بعض نماذج الويب تستعمله للمسافة.',
            )}
          />
        </Note>
      )}
      <Note>{w(PROTECTS_NOTHING)}</Note>
    </div>
  );
}

// ---------------------------------------------------------------- the panels
const HELLO = 'سلام';
const exact = (en: string, ar: string) => bi(`${en} ${PROTECTS_NOTHING.en}`, `${ar} ${PROTECTS_NOTHING.ar}`);
export default [
  panel<string>({
    id: 'utf-8',
    title: bi('UTF-8 bytes', 'بايتات UTF-8'),
    how: [
      bi('Enter text of up to 300 characters.', 'أدخل نصًا لا يزيد على 300 رمز.'),
      bi(
        'Compare how many bytes a Latin letter, an Arabic letter and an emoji need.',
        'قارن عدد البايتات التي يحتاجها حرف لاتيني وحرف عربي ورمز تعبيري.',
      ),
    ],
    exact: exact(
      'The bytes are exact. What looks like one character can consist of several code points.',
      'البايتات تامة. وما يبدو رمزًا واحدًا قد يتكوّن من عدة نقاط ترميز.',
    ),
    presets: [
      { title: bi('Arabic word', 'كلمة عربية'), start: HELLO },
      { title: bi('One to four bytes', 'من بايت إلى أربعة'), start: 'Aé€🙂' },
      { title: bi('Letter and mark', 'حرف وعلامة'), start: 'e\u0301 é بَ' },
      { title: bi('Emoji with skin tone', 'رمز تعبيري بلون بشرة'), start: '👍🏽' },
    ],
    View: Utf8,
  }),
  panel<B64Start>({
    id: 'base64',
    title: bi('Base64', 'Base64'),
    how: [
      bi('Choose a direction, then enter text or code.', 'اختر الاتجاه ثم أدخل نصًا أو رموزًا.'),
      bi('Go from group to group: 3 bytes become 4 characters.', 'انتقل من مجموعة إلى أخرى: تصبح 3 بايتات 4 رموز.'),
      bi(
        'Remove a letter at the end of the text: what happens to the padding?',
        'احذف حرفًا من آخر النص: ماذا يحدث للحشو؟',
      ),
    ],
    exact: exact(
      'Follows RFC 4648. Decoding skips spaces and line breaks and accepts missing padding; wrong characters, wrong padding and unused bits that are not 0 are refused.',
      'النتيجة تامة وفق RFC 4648. ويتجاوز فك الترميز المسافات وفواصل الأسطر ويقبل غياب الحشو، ويرفض الرموز غير الصحيحة والحشو الخاطئ والبتات غير المستعملة إن لم تكن أصفارًا.',
    ),
    presets: [
      { title: bi('With padding', 'مع حشو'), start: { way: 'encode', text: 'Maths', code: 'TWF0aHM=', abc: 'std' } },
      {
        title: bi('Arabic word', 'كلمة عربية'),
        start: { way: 'encode', text: HELLO, code: '2LPZhNin2YU=', abc: 'std' },
      },
      {
        title: bi('URL-safe', 'آمنة في العناوين'),
        start: { way: 'encode', text: 'a?b>c~~', code: 'YT9iPmN-fg==', abc: 'url' },
      },
      {
        title: bi('Decode', 'فك الترميز'),
        start: { way: 'decode', text: 'Algebra', code: '2KzYqNixIDJ4', abc: 'std' },
      },
      {
        title: bi('Bytes, but no text', 'بايتات وليست نصًا'),
        start: { way: 'decode', text: 'Algebra', code: '/9j/4A==', abc: 'std' },
      },
    ],
    View: Base64,
  }),
  panel<HexStart>({
    id: 'hex-percent',
    title: bi('Hex and percent', 'ست عشري ونسبة مئوية'),
    how: [
      bi('Choose the form and the direction.', 'اختر الصورة والاتجاه.'),
      bi('Look which characters stay as they are and which become codes.', 'لاحظ الرموز التي تبقى كما هي والتي تُرمَّز.'),
    ],
    exact: exact('Follows RFC 4648 and RFC 3986 exactly.', 'النتيجة تامة وفق RFC 4648 وRFC 3986.'),
    presets: [
      {
        title: bi('Search word', 'كلمة بحث'),
        start: { form: 'percent', way: 'encode', text: 'x & y = 50%', hex: '78 26 79', percent: 'x%20%26%20y' },
      },
      {
        title: bi('Arabic word', 'كلمة عربية'),
        start: { form: 'percent', way: 'encode', text: HELLO, hex: 'D8 B3', percent: '%D8%B3' },
      },
      {
        title: bi('Part of an address', 'جزء من عنوان'),
        start: { form: 'percent', way: 'decode', text: HELLO, hex: 'D8 B3', percent: '%D8%AF%D8%B1%D8%B3-1' },
      },
      {
        title: bi('Hexadecimal', 'ست عشري'),
        start: { form: 'hex', way: 'encode', text: 'Pi π', hex: '50 69 20 CF 80', percent: 'Pi%20%CF%80' },
      },
    ],
    View: HexPercent,
  }),
];
