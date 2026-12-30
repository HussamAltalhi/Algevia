// B01: elimination and determinant step by step; matrices as maps of the plane; vectors in space.
import { useMemo } from 'react';
import { det, type Mat } from '../../../core/matrix.ts';
import { texNum } from '../../../core/tex.ts';
import { detFrom, eliminate, solutionOf } from '../../../labs/elimination.ts';
import { MathTex } from '../../math.tsx';
import LinearTool from '../../viz/LinearTool.tsx';
import Vectors3D, { type VectorsStart } from '../../viz/Vectors3D.tsx';
import type { M2, V2 } from '../../../viz/models.ts';
import { bi, FixInput, MatrixField, Note, panel, Result, Text, useBi, useMatrix } from '../kit.tsx';
import { RowSteps } from '../math1.tsx';

const m = (s: string) => s.split(';').map((r) => r.trim().split(/\s+/));

const vec = (x: Mat[number]) => `\\begin{pmatrix}${x.map(texNum).join('\\\\')}\\end{pmatrix}`;
function System({ start }: { start: string[][] }) {
  const w = useBi();
  const a = useMatrix(start);
  const r = useMemo(() => {
    if (!a.value || a.value[0].length < 2) return null;
    const n = a.value[0].length - 1;
    const e = eliminate(a.value, 'reduced', n);
    return { e, n, s: solutionOf(e, n) };
  }, [a.value]);
  return (
    <div className="flex flex-col gap-4">
      <MatrixField name="[A|b]" m={a} max={5} />
      {a.value && a.value[0].length < 2 ? (
        <p className="text-sm" role="status" data-testid="system-columns">
          <Text
            b={bi(
              'Choose at least 2 columns: one unknown and the right-hand sides.',
              'اختر عمودين على الأقل: مجهول واحد والأطراف اليمنى.',
            )}
          />
        </p>
      ) : r ? (
        <>
          <RowSteps steps={r.e.steps} split={r.n} />
          <Result label={w(bi('Solutions', 'الحلول'))} kind="exact" testId="system-solution">
            {r.s.k === 'one' && <MathTex tex={`x = ${vec(r.s.x)}`} />}
            {r.s.k === 'many' && (
              <span className="flex flex-col gap-1">
                <MathTex tex={`x = ${vec(r.s.x)} ${r.s.dirs.map((d, k) => `+ ${'stuv'[k]}\\,${vec(d)}`).join(' ')}`} />
                <Text
                  b={bi(
                    'Infinitely many: every column without a pivot gives a free value.',
                    'عددها لا نهائي: كل عمود بلا محور يعطي قيمة حرة.',
                  )}
                />
              </span>
            )}
            {r.s.k === 'none' && (
              <Text
                b={bi(
                  'None: row {i} says that 0 equals a number other than 0.',
                  'لا يوجد حل: يقول الصف {i} إن 0 يساوي عددًا غير 0.',
                )}
                p={{ i: r.s.row + 1 }}
              />
            )}
          </Result>
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}

function Determinant({ start }: { start: string[][] }) {
  const w = useBi();
  const a = useMatrix(start);
  const r = useMemo(() => {
    if (!a.value) return null;
    const e = eliminate(a.value, 'echelon');
    return { e, d: detFrom(e), check: det(a.value) };
  }, [a.value]);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex">
        <MatrixField name="A" m={a} max={4} square />
      </div>
      {r ? (
        <>
          <RowSteps steps={r.e.steps} />
          <Result label={w(bi('Determinant', 'المحدد'))} kind="exact" testId="det-result">
            <MathTex
              tex={`\\det A = ${r.d.swaps % 2 ? '-' : ''}${r.d.diagonal.map((x) => `(${texNum(x)})`).join('')} = ${texNum(r.d.det)}`}
            />
          </Result>
          <Note>
            <Text
              b={bi(
                'Row swaps: {n}. Each swap changes the sign; adding a multiple of a row changes nothing.',
                'عدد مرات تبديل الصفوف: {n}. كل تبديل يعكس الإشارة، وإضافة مضاعف صف لا تغيّر شيئًا.',
              )}
              p={{ n: r.d.swaps }}
            />
          </Note>
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}

interface PlaneStart {
  A: M2;
  B: M2;
  u: V2;
  v: V2;
}
const plane = (A: M2, B: M2 = [0, -1, 1, 0], u: V2 = [-2, 1], v: V2 = [1, -3]): PlaneStart => ({ A, B, u, v });

export default [
  panel<string[][]>({
    id: 'system',
    title: bi('Systems of equations', 'أنظمة المعادلات'),
    how: [
      bi(
        'Each row is one equation; the last column holds the right-hand sides.',
        'كل صف معادلة واحدة، وفي العمود الأخير الطرف الأيمن من كل معادلة.',
      ),
      bi(
        'Move through the row operations. The framed entry is the pivot.',
        'تنقّل بين العمليات الصفية. والعنصر المؤطَّر هو المحور.',
      ),
      bi('Change one entry and watch what kind of solution is left.', 'غيّر عنصرًا واحدًا وانظر أي نوع من الحلول يبقى.'),
    ],
    exact: bi('All steps use fractions; nothing is rounded.', 'كل الخطوات بالكسور دون أي تقريب.'),
    presets: [
      { title: bi('One solution', 'حل واحد'), start: m('2 1 -1 8; -3 -1 2 -11; -2 1 2 -3') },
      { title: bi('Infinitely many', 'حلول لا نهائية'), start: m('1 2 1 4; 2 4 3 9; 3 6 4 13') },
      { title: bi('No solution', 'بلا حل'), start: m('1 1 1 3; 1 2 3 6; 2 3 4 10') },
      { title: bi('A swap is needed', 'يلزم تبديل صفين'), start: m('0 2 4; 3 -1 7') },
    ],
    View: System,
  }),
  panel<string[][]>({
    id: 'determinant',
    title: bi('Determinant', 'المحدد'),
    how: [
      bi(
        'The matrix is brought to triangular form; then the diagonal gives the determinant.',
        'تُحوَّل المصفوفة إلى صيغة مثلثية، ثم يعطي القطر قيمة المحدد.',
      ),
      bi('Make one row a multiple of another and see what happens.', 'اجعل أحد الصفوف مضاعفًا لصف آخر وانظر ما يحدث.'),
    ],
    exact: bi('All steps use fractions; nothing is rounded.', 'كل الخطوات بالكسور دون أي تقريب.'),
    presets: [
      { title: bi('3 × 3', '3 × 3'), start: m('2 1 3; 4 -1 1; -2 5 2') },
      { title: bi('Zero determinant', 'محدد يساوي صفرًا'), start: m('1 2 3; 4 5 6; 7 8 9') },
      { title: bi('With a swap', 'مع تبديل صفين'), start: m('0 3; 5 2') },
      { title: bi('4 × 4', '4 × 4'), start: m('1 0 2 1; 3 1 0 2; 0 4 1 1; 2 1 1 0') },
    ],
    View: Determinant,
  }),
  panel<PlaneStart>({
    id: 'plane',
    title: bi('A matrix moves the plane', 'المصفوفة تحرّك المستوى'),
    how: [
      bi(
        'The columns of $A$ are the images of the two unit vectors. The shaded area is the image of the unit square.',
        'عمودا $A$ هما صورتا متجهي الوحدة، والمساحة المظللة صورة مربع الوحدة.',
      ),
      bi(
        'Dashed lines are the eigen-directions: a vector on them keeps its line.',
        'الخطوط المتقطعة هي الاتجاهات الذاتية: كل متجه عليها يبقى على خطه.',
      ),
    ],
    exact: bi(
      'Values after ≈ are rounded to 6 digits; the others follow exactly from the entries.',
      'القيم التي تلي ≈ مقرّبة إلى 6 أرقام، وما عداها ينتج بدقة من العناصر.',
    ),
    presets: [
      { title: bi('Stretch', 'تمديد'), start: plane([2, 1, 1, 2]) },
      { title: bi('Rotation by 90°', 'دوران 90°'), start: plane([0, -1, 1, 0], [2, 0, 0, 1]) },
      { title: bi('Shear', 'قصّ'), start: plane([1, 1, 0, 1]) },
      { title: bi('Onto a line', 'إسقاط على مستقيم'), start: plane([1, 2, 2, 4]) },
    ],
    View: LinearTool,
  }),
  panel<VectorsStart>({
    id: 'space',
    title: bi('Vectors in space', 'المتجهات في الفضاء'),
    how: [
      bi(
        'Enter whole-number components, then turn the picture with the sliders.',
        'أدخل مركبات صحيحة ثم أدر الرسم بشريطي التمرير.',
      ),
      bi(
        'The cross product is perpendicular to both vectors; its length is the area between them.',
        'حاصل الضرب الاتجاهي عمودي على المتجهين، وطوله مساحة متوازي الأضلاع بينهما.',
      ),
      bi(
        'Add $w$: the triple product gives the volume of the box between the three, and $0$ when they lie in one plane.',
        'أضف $w$: يعطي الضرب الثلاثي حجم متوازي السطوح بين المتجهات الثلاثة، ويساوي $0$ حين تقع في مستوى واحد.',
      ),
    ],
    exact: bi('Lengths and areas are exact roots; angles are rounded.', 'الأطوال والمساحات جذور تامة، والزوايا مقرّبة.'),
    presets: [
      { title: bi('Two vectors', 'متجهان'), start: { u: [1, 2, 0], v: [0, 1, 3] } },
      { title: bi('Perpendicular', 'متعامدان'), start: { u: [1, 2, 2], v: [2, 1, -2] } },
      { title: bi('Parallel', 'متوازيان'), start: { u: [1, -2, 1], v: [-2, 4, -2] } },
      { title: bi('Three and their volume', 'ثلاثة وحجمها'), start: { u: [1, 2, 0], v: [0, 1, 3], w: [1, 0, 1] } },
      { title: bi('Three in one plane', 'ثلاثة في مستوى واحد'), start: { u: [1, 0, 1], v: [0, 1, 1], w: [1, 1, 2] } },
    ],
    View: Vectors3D,
  }),
];
