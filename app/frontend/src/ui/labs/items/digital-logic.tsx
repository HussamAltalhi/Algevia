// B09: circuits, Karnaugh maps and adders. The map and the Boolean tool share labs/boolean.ts.
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { bin } from '../../../engines/cs/common.ts';
import { FULL, HALF, ripple, signed } from '../../../labs/adders.ts';
import {
  bitOf,
  boolReader,
  LETTERS,
  mapLayout,
  product,
  solveMap,
  sumTerm,
  vector,
  writeBool,
  type CellValue,
} from '../../../labs/boolean.ts';
import { boolVars } from '../../../viz/models.ts';
import { Btn, useT } from '../../kit.tsx';
import { MathTex } from '../../math.tsx';
import { TableFrame } from '../../parts.tsx';
import Circuit from '../../viz/Circuit.tsx';
import TruthTool from '../../viz/TruthTool.tsx';
import { bi, Choice, DataTable, Note, panel, Result, StepPlayer, Text, TextField, useBi, useField } from '../kit.tsx';
import { BitBtn, BoolTex } from '../cs2.tsx';

// ------------------------------------------------------------------ Karnaugh map
interface MapStart {
  n: number;
  cells: CellValue[];
}
const cellsOf = (n: number, on: number[], any: number[] = []): MapStart => ({
  n,
  cells: Array.from({ length: 2 ** n }, (_, x) => (on.includes(x) ? 1 : any.includes(x) ? 'x' : 0)),
});
const NEXT = new Map<CellValue, CellValue>([
  [0, 1],
  [1, 'x'],
  ['x', 0],
]);
const read4 = boolReader('ABCD');
function KarnaughMap({ start }: { start: MapStart }) {
  const w = useBi();
  const t = useT();
  const [cells, setCells] = useState(start.cells);
  const [form, setForm] = useState<'sop' | 'pos'>('sop');
  const from = useField('AB + CD', read4);
  const grid = useRef<HTMLTableElement>(null);
  const n = Math.log2(cells.length);
  const vars = [...LETTERS].slice(0, n);
  const lay = mapLayout(n);
  const r = useMemo(() => solveMap(cells, [...LETTERS].slice(0, Math.log2(cells.length)), form), [cells, form]);
  const name = (g: number) => String.fromCharCode(97 + g);
  const inside = (x: number) => r.groups.flatMap((g, k) => (g.rows.includes(x) ? [name(k)] : []));
  const set = (x: number, v: CellValue) => setCells(cells.map((y, k) => (k === x ? v : y)));
  const key = (e: KeyboardEvent, row: number, col: number) => {
    const x = lay.index(row, col);
    const k = e.key;
    const typed: Record<string, CellValue> = { '0': 0, '1': 1, x: 'x', X: 'x', '-': 'x', '٠': 0, '١': 1 };
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
    if (k in typed && !e.ctrlKey && !e.metaKey && !e.altKey) set(x, typed[k]);
    else if (step) {
      const [R, C] = [lay.rows.length, lay.cols.length];
      const to = lay.index((row + step[0] + R) % R, (col + step[1] + C) % C);
      grid.current?.querySelector<HTMLButtonElement>(`[data-cell="${to}"]`)?.focus();
    } else return;
    e.preventDefault();
  };
  const show = (v: CellValue) => (v === 'x' ? '–' : String(v));
  const place = (x: number) => vars.map((v, j) => `${v}=${bitOf(x, j, n)}`).join(' ');
  const want = form === 'sop' ? 1 : 0;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <Choice
          label={w(bi('Variables', 'المتغيرات'))}
          value={String(n)}
          onChange={(v) => setCells(cellsOf(Number(v), []).cells)}
          options={['2', '3', '4'].map((id) => ({
            id,
            title: bi([...LETTERS].slice(0, Number(id)).join(', '), [...LETTERS].slice(0, Number(id)).join('، ')),
          }))}
          testId="map-n"
        />
        <Choice
          label={w(bi('Group the cells with', 'اجمع الخانات ذات القيمة'))}
          value={form}
          onChange={setForm}
          options={[
            { id: 'sop', title: bi('1 (sum of products)', '1 (مجموع حواصل ضرب)') },
            { id: 'pos', title: bi('0 (product of sums)', '0 (حاصل ضرب مجاميع)') },
          ]}
          testId="map-form"
        />
      </div>
      <TableFrame label={w(bi('Karnaugh map', 'مخطط كارنوف'))}>
        <table
          ref={grid}
          dir="ltr"
          className="border-separate border-spacing-1 text-sm"
          data-testid="kmap"
          aria-label={w(
            bi(
              'Karnaugh map. Press a cell to change it, or type 0, 1 or x; arrow keys move.',
              'مخطط كارنوف. اضغط خانة لتغييرها أو اكتب 0 أو 1 أو x، وتنقّل بمفاتيح الأسهم.',
            ),
          )}
        >
          <thead>
            <tr>
              <th scope="col" className="px-1 font-mono text-xs font-normal text-sub">
                {vars.slice(0, lay.rowBits).join('')} \ {vars.slice(lay.rowBits).join('')}
              </th>
              {lay.cols.map((c) => (
                <th key={c} scope="col" className="font-mono font-medium">
                  {bin(c, lay.colBits)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lay.rows.map((rowCode, row) => (
              <tr key={rowCode}>
                <th scope="row" className="px-1 font-mono font-medium">
                  {bin(rowCode, lay.rowBits)}
                </th>
                {lay.cols.map((_, col) => {
                  const x = lay.index(row, col);
                  const v = cells[x];
                  const gs = inside(x);
                  return (
                    <td key={col} className="p-0">
                      <button
                        type="button"
                        data-cell={x}
                        data-testid={`cell-${x}`}
                        data-value={v}
                        onClick={() => set(x, NEXT.get(v)!)}
                        onKeyDown={(e) => key(e, row, col)}
                        data-keys
                        aria-label={
                          w(bi('{p}: {v}', '{p}: {v}'), {
                            p: place(x),
                            v: v === 'x' ? w(bi('does not matter', 'لا يهم')) : v,
                          }) + (gs.length ? w(bi(', group {g}', '، المجموعة {g}'), { g: gs.join(', ') }) : '')
                        }
                        className={`focus-ring relative flex h-14 w-14 flex-col items-center justify-center rounded-md border-2 sm:w-16 ${gs.length ? 'border-accent bg-accent/15' : 'border-control bg-surface'}`}
                      >
                        <span className="absolute start-1 top-0.5 text-[10px] text-sub">{x}</span>
                        <span className="text-base font-semibold">{show(v)}</span>
                        <span className="h-3.5 font-mono text-[11px] leading-none text-accent">{gs.join(' ')}</span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </TableFrame>
      <Note>
        <Text
          b={bi(
            'Each cell shows its row number, its value and the letters of its groups. A dash means: this value does not matter.',
            'تعرض كل خانة رقم صفها وقيمتها وحروف مجموعاتها. وتعني الشرطة أن القيمة لا تهم.',
          )}
        />
      </Note>
      {r.groups.length > 0 && (
        <DataTable
          label={w(bi('Groups', 'المجموعات'))}
          testId="map-groups"
          ltr={false}
          head={[
            w(bi('Group', 'المجموعة')),
            w(bi('Cells', 'الخانات')),
            w(bi('Constant in the group', 'الثابت في المجموعة')),
            w(bi('Term', 'الحد')),
          ]}
          rows={r.groups.map((g, k) => [
            <bdi key="n" dir="ltr">
              {name(k)}
            </bdi>,
            <bdi key="c" dir="ltr">
              {g.rows.join(', ')}
            </bdi>,
            vars.some((_, j) => !bitOf(g.free, j, n)) ? (
              <bdi key="s" dir="ltr">
                {vars.flatMap((v, j) => (bitOf(g.free, j, n) ? [] : [`${v} = ${bitOf(g.bits, j, n)}`])).join(', ')}
              </bdi>
            ) : (
              w(bi('nothing: the whole map', 'لا شيء: المخطط كله'))
            ),
            <MathTex key="t" tex={writeBool((form === 'sop' ? product : sumTerm)(g, vars))} />,
          ])}
        />
      )}
      {form === 'pos' && r.groups.length > 0 && (
        <Note>
          <Text
            b={bi(
              'Each term is a sum that is 0 exactly in its group: a variable that is 1 there is negated.',
              'كل حد مجموع قيمته 0 في خانات مجموعته فقط: يُنفى المتغير الذي قيمته هناك 1.',
            )}
          />
        </Note>
      )}
      <Result label={w(bi('Expression', 'التعبير'))} kind="exact" testId="map-result">
        <BoolTex e={r.e} testId="map-expr" />
        {r.checked && (
          <Text
            className="text-sm text-sub"
            b={bi(
              'Checked in all {n} cells that hold 0 or 1.',
              'جرى التحقق منها في كل الخانات التي فيها 0 أو 1، وعددها {n}.',
            )}
            p={{ n: cells.filter((v) => v !== 'x').length }}
          />
        )}
        {!r.groups.length && (
          <Text
            className="block text-sm text-sub"
            b={bi('No cell holds {v}, so there is nothing to group.', 'لا خانة فيها {v}، فلا شيء يُجمع.')}
            p={{ v: want }}
          />
        )}
      </Result>
      <details>
        <summary className="focus-ring w-fit cursor-pointer rounded text-sm font-medium" data-testid="map-circuit">
          {w(bi('Circuit of this expression', 'دائرة هذا التعبير'))}
        </summary>
        <div className="mt-2">
          <Circuit expr={r.e} />
        </div>
      </details>
      <div className="flex flex-wrap items-end gap-2">
        <TextField
          label={w(bi('Fill the map from an expression', 'املأ المخطط من تعبير'))}
          f={from}
          testId="map-from"
          className="w-64"
        />
        <Btn
          disabled={!from.value}
          data-testid="map-fill"
          onClick={() => {
            if (!from.value) return;
            const last = Math.max(0, ...boolVars(from.value).map((c) => LETTERS.indexOf(c)));
            const k = Math.max(2, last + 1);
            setCells(vector(from.value, [...LETTERS].slice(0, k)) as CellValue[]);
          }}
        >
          {w(bi('Fill', 'املأ'))}
        </Btn>
      </div>
      <Note>{t('viz.disc.boolSyntax')}</Note>
    </div>
  );
}

// ------------------------------------------------------------------ adders
function OneBit({ start }: { start: 'half' | 'full' }) {
  const w = useBi();
  const [kind, setKind] = useState(start);
  const [out, setOut] = useState<'S' | 'C'>('S');
  const e = kind === 'half' ? HALF : FULL;
  const vars = kind === 'half' ? ['A', 'B'] : ['A', 'B', 'K'];
  const [s, c] = [vector(e.S, vars), vector(e.C, vars)];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <Choice
          label={w(bi('Circuit', 'الدائرة'))}
          value={kind}
          onChange={setKind}
          testId="adder-kind"
          options={[
            { id: 'half', title: bi('Half adder: A + B', 'نصف جامع: \u2066A + B\u2069') },
            { id: 'full', title: bi('Full adder: A + B + K', 'جامع كامل: \u2066A + B + K\u2069') },
          ]}
        />
        <Choice
          label={w(bi('Output to draw', 'المخرج المرسوم'))}
          value={out}
          onChange={setOut}
          testId="adder-out"
          options={[
            { id: 'S', title: bi('S, the sum digit', 'S، رقم المجموع') },
            { id: 'C', title: bi('C, the carry', 'C، الحمل') },
          ]}
        />
      </div>
      <div>
        <BoolTex name="S" e={e.S} />
        <BoolTex name="C" e={e.C} />
      </div>
      <Note>
        <Text b={bi('In the drawing the output F is {o}.', 'المخرج F في الرسم هو {o}.')} p={{ o: out }} />
      </Note>
      <Circuit key={kind + out} expr={e[out]} />
      <DataTable
        label={w(bi('All inputs', 'كل المدخلات'))}
        testId="adder-table"
        head={[...vars, 'C', 'S', w(bi('Count of ones', 'عدد الآحاد'))]}
        rows={s.map((_, x) => {
          const bits = vars.map((_, j) => bitOf(x, j, vars.length));
          return [...bits, c[x], s[x], `${bits.join(' + ')} = ${bits.reduce((p, q) => p + q)}`];
        })}
      />
      <Note>
        <Text
          b={bi(
            'Read $CS$ as a binary number: it counts the ones among the inputs.',
            'اقرأ $CS$ عددًا ثنائيًا: إنه عدد الآحاد بين المدخلات.',
          )}
        />
      </Note>
    </div>
  );
}

interface AdderStart {
  a: number;
  b: number;
  width: number;
  op: 'add' | 'sub';
}
function Ripple({ start }: { start: AdderStart }) {
  const w = useBi();
  const [{ a, b, width, op }, set] = useState(start);
  const r = ripple(a, b, width, op === 'sub');
  const places = Array.from({ length: width }, (_, i) => width - 1 - i); // highest place first, as numbers are written
  const flip = (which: 'a' | 'b', i: number) => set((s) => ({ ...s, [which]: s[which] ^ (1 << i) }));
  const row = (which: 'a' | 'b') => {
    const v = which === 'a' ? a : b;
    const N = which.toUpperCase();
    return (
      <div dir="ltr" className="flex w-fit flex-wrap items-center gap-2" role="group" aria-label={N}>
        <span className="w-4 font-mono font-semibold">{N}</span>
        <span dir="ltr" className="flex gap-0.5">
          {places.map((i) => (
            <BitBtn
              key={i}
              v={(v >> i) & 1}
              onClick={() => flip(which, i)}
              testId={`bit-${which}-${i}`}
              label={w(bi('{N}, place {p}: {v}', '{N}، المنزلة {p}: {v}'), { N, p: 2 ** i, v: (v >> i) & 1 })}
            />
          ))}
        </span>
        <MathTex tex={`= ${v}`} />
      </div>
    );
  };
  const inv = op === 'sub';
  const shown = r.result + (inv ? 0 : r.carry * 2 ** width);
  const [x, y, z] = [signed(a, width), signed(b, width), signed(r.result, width)];
  const sign = inv ? '-' : '+';
  const neg = (v: number) => (v < 0 ? `(${v})` : String(v));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <Choice
          label={w(bi('Operation', 'العملية'))}
          value={op}
          onChange={(v) => set({ a, b, width, op: v })}
          testId="adder-op"
          options={[
            { id: 'add', title: bi('Add: A + B', 'الجمع: \u2066A + B\u2069') },
            { id: 'sub', title: bi('Subtract: A - B', 'الطرح: \u2066A - B\u2069') },
          ]}
        />
        <Choice
          label={w(bi('Bits', 'عدد البتات'))}
          value={String(width)}
          onChange={(v) => {
            const k = Number(v);
            set({ a: a % 2 ** k, b: b % 2 ** k, width: k, op });
          }}
          testId="adder-width"
          options={['4', '5', '6', '7', '8'].map((id) => ({ id, title: bi(id, id) }))}
        />
      </div>
      {row('a')}
      {row('b')}
      {inv && (
        <Note>
          <Text
            b={bi(
              'To subtract, every bit of B is inverted and the first carry is 1: this adds the two’s complement of B.',
              'للطرح يُعكس كل بت من B ويكون الحمل الأول 1، وبذلك يُضاف المتمم الثنائي للعدد B.',
            )}
          />
        </Note>
      )}
      <StepPlayer key={`${a}/${b}/${width}/${op}`} count={width} start={0}>
        {(i) => {
          const p = r.places[i];
          const done = (k: number) => k <= i;
          return (
            <>
              <p className="text-sm" data-testid="adder-step">
                <Text b={bi('Place $2^{e}$:', 'المنزلة $2^{e}$:')} p={{ e: i }} />{' '}
                <MathTex
                  tex={`${p.a} + ${p.b} + ${p.carryIn} = ${p.a + p.b + p.carryIn} = ${bin(p.a + p.b + p.carryIn, 2)}_2`}
                />
                {w(bi(', so the sum digit is {s} and the carry {c}.', '، فرقم المجموع {s} والحمل {c}.'), {
                  s: p.sum,
                  c: p.carryOut,
                })}
              </p>
              <DataTable
                label={w(bi('The chain of full adders', 'سلسلة دوائر الجامع الكامل'))}
                testId="adder-chain"
                head={['', ...places.map((k) => ({ title: k === i ? `▼ ${2 ** k}` : String(2 ** k), num: true }))]}
                rows={[
                  [w(bi('carry in', 'الحمل الداخل')), ...places.map((k) => (done(k) ? r.places[k].carryIn : ''))],
                  ['A', ...places.map((k) => r.places[k].a)],
                  [inv ? w(bi('B inverted', 'B معكوسًا')) : 'B', ...places.map((k) => r.places[k].b)],
                  [w(bi('sum', 'المجموع')), ...places.map((k) => (done(k) ? r.places[k].sum : ''))],
                  [w(bi('carry out', 'الحمل الخارج')), ...places.map((k) => (done(k) ? r.places[k].carryOut : ''))],
                ]}
                mark={(k) => k === 3}
              />
            </>
          );
        }}
      </StepPlayer>
      <Result label={w(bi('As numbers without a sign', 'أعدادًا بلا إشارة'))} kind="exact" testId="adder-result">
        {inv && a < b ? (
          <Text
            b={bi(
              'The stored pattern is `{s}` = {v}. The last carry is 0: the true difference is negative and does not fit here.',
              'النمط المخزّن هو `{s}` ويساوي {v}. والحمل الأخير 0: الفرق الحقيقي سالب ولا يُمثَّل هنا.',
            )}
            p={{ s: bin(r.result, width), v: r.result }}
          />
        ) : (
          <span className="flex flex-col gap-1">
            <MathTex tex={`${a} ${sign} ${b} = ${shown} = ${bin(shown, inv ? width : width + 1)}_2`} />
            {!inv && r.carry === 1 && (
              <Text
                b={bi(
                  'The last carry needs one more bit than the {n} available.',
                  'يحتاج الحمل الأخير إلى بت إضافي فوق البتات المتاحة، وعددها {n}.',
                )}
                p={{ n: width }}
              />
            )}
          </span>
        )}
      </Result>
      <Result label={w(bi('In two’s complement', 'بالمتمم الثنائي'))} kind="exact" testId="adder-signed">
        {r.overflow ? (
          <span className="flex flex-col gap-1">
            <Text
              b={bi(
                'Overflow: the stored pattern `{s}` means ${z}$, but the true value is ${t}$.',
                'حدث فيض: النمط المخزّن `{s}` يعني ${z}$، أما القيمة الحقيقية فهي ${t}$.',
              )}
              p={{ s: bin(r.result, width), z, t: inv ? x - y : x + y }}
            />
          </span>
        ) : (
          <MathTex tex={`${x} ${sign} ${neg(y)} = ${z}`} />
        )}
      </Result>
    </div>
  );
}

const values = (n: number, on: string, any = ''): MapStart => {
  const read = (s: string) => s.split(' ').filter(Boolean).map(Number);
  return cellsOf(n, read(on), read(any));
};
export default [
  panel<{ src: string }>({
    id: 'circuit',
    title: bi('Circuit', 'الدائرة'),
    how: [
      bi('Type an expression: its truth table and its circuit follow.', 'اكتب تعبيرًا: يتبعه جدول صوابه ودائرته.'),
      bi(
        'Switch the inputs and follow the wires that carry 1. The output must equal the row of the table.',
        'بدّل المداخل وتابع الأسلاك التي تحمل 1. يجب أن يساوي المخرج قيمة الصف في الجدول.',
      ),
    ],
    exact: bi(
      'Gates have no delay here; a real circuit needs a moment before its output is stable.',
      'لا تأخير للبوابات هنا، أما الدائرة الحقيقية فتحتاج إلى لحظة حتى يستقر مخرجها.',
    ),
    presets: [
      { title: bi('XOR from other gates', 'XOR من بوابات أخرى'), start: { src: "A'B + AB'" } },
      { title: bi('Selector: C chooses A or B', 'الاختيار: C يختار A أو B'), start: { src: "AC' + BC" } },
      { title: bi('Majority of three', 'أغلبية من ثلاثة'), start: { src: 'AB + BC + AC' } },
      { title: bi('Parity of four', 'تكافؤ أربعة بتات'), start: { src: 'A ⊕ B ⊕ C ⊕ D' } },
    ],
    View: TruthTool,
  }),
  panel<MapStart>({
    id: 'karnaugh',
    title: bi('Karnaugh map', 'مخطط كارنوف'),
    how: [
      bi(
        'Press a cell to change it from 0 to 1 to “does not matter”, or type `0`, `1` or `x`. Arrow keys move between cells.',
        'اضغط خانة لتنتقل من 0 إلى 1 ثم إلى «لا يهم»، أو اكتب `0` أو `1` أو `x`. وتنقلك مفاتيح الأسهم بين الخانات.',
      ),
      bi(
        'Neighbours differ in one variable, also across the edge. A group of 2, 4, 8 or 16 cells drops the variables that change in it.',
        'تختلف الخانتان المتجاورتان في متغير واحد، ويشمل ذلك الحافتين المتقابلتين. والمجموعة من 2 أو 4 أو 8 أو 16 خانة تُسقط المتغيرات التي تتغير داخلها.',
      ),
      bi(
        'Set one cell to “does not matter” and see whether a group grows.',
        'اجعل إحدى الخانات «لا تهم» وانظر هل تكبر مجموعة.',
      ),
    ],
    exact: bi(
      'The groups give a shortest form (fewest groups, then fewest variables). Another choice may be equally short.',
      'تعطي المجموعات صيغة من أقصر الصيغ (أقل عدد من المجموعات ثم من المتغيرات). وقد يوجد اختيار آخر بالقصر نفسه.',
    ),
    presets: [
      { title: bi('Four corners', 'الأركان الأربعة'), start: values(4, '0 2 8 10 5 13') },
      { title: bi('Three variables', 'ثلاثة متغيرات'), start: values(3, '1 3 4 5 7') },
      {
        title: bi('Digits from 5 up, 10 to 15 unused', 'الأرقام من 5 فأكثر، ومن 10 إلى 15 غير مستعملة'),
        start: values(4, '5 6 7 8 9', '10 11 12 13 14 15'),
      },
      { title: bi('Nothing to combine', 'لا شيء يُدمج'), start: values(4, '0 3 5 6 9 10 12 15') },
    ],
    View: KarnaughMap,
  }),
  panel<'half' | 'full'>({
    id: 'one-bit',
    title: bi('Half and full adder', 'نصف الجامع والجامع الكامل'),
    how: [
      bi(
        'A half adder adds two bits. A full adder also takes the carry $K$ from the place before.',
        'يجمع نصف الجامع بتين. ويأخذ الجامع الكامل أيضًا الحمل $K$ القادم من المنزلة السابقة.',
      ),
      bi('Choose which output is drawn and switch the inputs.', 'اختر المخرج المرسوم وبدّل المداخل.'),
    ],
    exact: bi('The table holds all inputs.', 'يحوي الجدول كل المدخلات.'),
    presets: [
      { title: bi('Half adder', 'نصف جامع'), start: 'half' },
      { title: bi('Full adder', 'جامع كامل'), start: 'full' },
    ],
    View: OneBit,
  }),
  panel<AdderStart>({
    id: 'adders',
    title: bi('Adding numbers', 'جمع الأعداد'),
    how: [
      bi('Press the bits of A and B to change the numbers.', 'اضغط بتات A وB لتغيير العددين.'),
      bi(
        'Go through the places from right to left and watch the carry move on.',
        'تنقّل بين المنازل من اليمين إلى اليسار وراقب انتقال الحمل.',
      ),
      bi('Choose a pair whose carry runs through all places.', 'اختر عددين يمر الحمل بينهما على كل المنازل.'),
    ],
    exact: bi(
      'Every place is calculated with the two formulas of the full adder.',
      'تُحسب كل منزلة بصيغتي الجامع الكامل.',
    ),
    presets: [
      { title: bi('Small numbers', 'عددان صغيران'), start: { a: 7, b: 6, width: 4, op: 'add' } },
      { title: bi('The carry runs through', 'الحمل يمر على كل المنازل'), start: { a: 255, b: 1, width: 8, op: 'add' } },
      { title: bi('Subtraction', 'الطرح'), start: { a: 9, b: 5, width: 5, op: 'sub' } },
      { title: bi('Overflow', 'الفيض'), start: { a: 100, b: 50, width: 8, op: 'add' } },
    ],
    View: Ripple,
  }),
];
