// E07: the truth table of an expression with a column for every part, to be copied as text, Markdown or CSV.
import { useMemo } from 'react';
import { tableParts } from '../../../learn/tutor.ts';
import { evalBool, truthTable } from '../../../viz/models.ts';
import { boolReader, tableText, writeBool } from '../../../labs/boolean.ts';
import { latinDigits } from '../../../labs/read.ts';
import { useT } from '../../kit.tsx';
import { MathTex } from '../../math.tsx';
import { bi, CopyBtn, DataTable, FixInput, Note, panel, Result, Text, TextField, useBi, useField } from '../kit.tsx';

const read = boolReader('ABCD');
/** More columns are neither readable nor quick to draw. */
const MAX_PARTS = 24;
function Table({ start }: { start: string }) {
  const t = useT();
  const w = useBi();
  const f = useField(start, read);
  const r = useMemo(() => {
    if (!f.value) return null;
    const table = truthTable(f.value);
    const { parts, rows } = tableParts(latinDigits(f.text));
    // the last part is the whole expression, which has the column F
    const own = parts.slice(0, -1);
    const inner = own.length > MAX_PARTS ? [] : own;
    const head = ['#', ...table.vars, ...inner.map((p) => writeBool(p, true)), 'F'];
    const cols = inner.map((p) => rows.map((x) => evalBool(p, x)));
    return {
      table,
      head,
      inner,
      parts: own.length,
      rows: table.rows.map((x, i) => [x.r, ...x.bits, ...cols.map((c) => c[i]), x.f]),
    };
  }, [f.value, f.text]);
  return (
    <div className="flex flex-col gap-4">
      <TextField label="F =" f={f} testId="table-f" />
      <Note>{t('viz.disc.boolSyntax')}</Note>
      {r ? (
        <>
          <p className="text-sm">
            <MathTex tex={`F = ${writeBool(f.value!)}`} />
          </p>
          <DataTable
            label={w(bi('Truth table of F', 'جدول الصواب للتعبير F'))}
            testId="table"
            head={['#', ...r.table.vars, ...r.inner.map((p) => writeBool(p)), 'F'].map((h) => ({
              title: h === '#' ? h : <MathTex tex={h} />,
            }))}
            rows={r.rows.map((x) =>
              x.map((v, j) => (
                <span key={j} className={j === x.length - 1 ? 'font-semibold' : j ? '' : 'text-sub'}>
                  {v}
                </span>
              )),
            )}
            mark={(i) => r.table.rows[i].f === 1}
          />
          {r.parts > MAX_PARTS && (
            <p className="text-sm text-warning" data-testid="table-parts">
              <Text
                b={bi(
                  'This expression has {n} inner parts. Columns for parts are shown for at most {m}, so only F has one here.',
                  'في هذا التعبير {n} من الأجزاء الداخلية. وتظهر أعمدة الأجزاء إذا لم يزد عددها على {m}، فلا يظهر هنا إلا عمود F.',
                )}
                p={{ n: r.parts, m: MAX_PARTS }}
              />
            </p>
          )}
          <Result
            kind="exact"
            testId="table-minterms"
            label={w(bi('Rows with F = 1: {n} of {total}', 'الصفوف التي فيها \u2066F = 1\u2069: {n} من {total}'), {
              n: r.table.minterms.length,
              total: r.table.rows.length,
            })}
            tex={r.table.minterms.length ? `F = \\textstyle\\sum m(${r.table.minterms.join(', ')})` : 'F = 0'}
          />
          <div className="no-print flex flex-wrap gap-2">
            <CopyBtn
              testId="copy-text"
              text={tableText(r.head, r.rows, 'text')}
              label={w(bi('Copy as text', 'نسخ نصًا'))}
            />
            <CopyBtn
              testId="copy-markdown"
              text={tableText(r.head, r.rows, 'markdown')}
              label={w(bi('Copy as Markdown', 'نسخ بصيغة Markdown'))}
            />
            <CopyBtn
              testId="copy-csv"
              text={tableText(r.head, r.rows, 'csv')}
              label={w(bi('Copy as CSV', 'نسخ بصيغة CSV'))}
            />
          </div>
          <Note>
            <Text
              b={bi(
                'Highlighted rows have $F = 1$. The number # is the row read as a binary number, first variable on the left.',
                'الصفوف المظللة هي التي فيها $F = 1$. والرقم # هو الصف مقروءًا عددًا ثنائيًا، والمتغير الأول في أقصى اليسار.',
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

export default [
  panel<string>({
    id: 'table',
    title: bi('Truth table', 'جدول الصواب'),
    how: [
      bi(
        'Type an expression with the variables `A` to `D`. Every part gets a column of its own, inner parts first.',
        'اكتب تعبيرًا بالمتغيرات من `A` إلى `D`. لكل جزء عمود خاص به، والأجزاء الداخلية أولًا.',
      ),
      bi(
        'Read a row from left to right: each column follows from the ones before it.',
        'اقرأ الصف من اليسار إلى اليمين: كل عمود ينتج من الأعمدة التي قبله.',
      ),
      bi(
        'Copy the table for your notes, a document or a spreadsheet.',
        'انسخ الجدول إلى ملاحظاتك أو مستند أو جدول بيانات.',
      ),
    ],
    exact: bi(
      'The table holds every combination of the variables, at most 16 rows.',
      'يحوي الجدول كل تركيبات المتغيرات، وهي 16 صفًا على الأكثر.',
    ),
    presets: [
      { title: bi('Exactly one of two', 'واحد فقط من اثنين'), start: "A'B + AB'" },
      { title: bi('If … then', 'إذا … فإن'), start: 'A → B' },
      { title: bi('De Morgan', 'دي مورغان'), start: "(A + B)' ⊕ A'B'" },
      { title: bi('Majority of three', 'أغلبية من ثلاثة'), start: 'AB + BC + AC' },
      { title: bi('Four variables', 'أربعة متغيرات'), start: "(A ⊕ B)(C + D')" },
    ],
    View: Table,
  }),
];
