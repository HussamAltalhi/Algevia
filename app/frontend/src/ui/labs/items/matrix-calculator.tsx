// E02: matrices of fractions — sum, difference, product, transpose; rank, determinant, inverse and powers of one matrix.
import { useMemo, useState } from 'react';
import { add, det, dims, identity, inverse, mul, scale, sub, transpose, type Mat } from '../../../core/matrix.ts';
import { texMatrix, texNum, texParen } from '../../../core/tex.ts';
import { eliminate } from '../../../labs/elimination.ts';
import { rat } from '../../../labs/read.ts';
import { MathTex } from '../../math.tsx';
import {
  bi,
  Choice,
  FixInput,
  IntField,
  MatrixField,
  Note,
  panel,
  Result,
  StepPlayer,
  Text,
  TextField,
  useBi,
  useField,
  useMatrix,
} from '../kit.tsx';
import { digits, RowSteps } from '../math1.tsx';

const m = (s: string) => s.split(';').map((r) => r.trim().split(/\s+/));
const MAX = 5;
const FACTOR = rat(-1000, 1000);
const longest = (a: Mat) => a.reduce((n, r) => r.reduce((k, x) => Math.max(k, digits(x)), n), 0);

const OPS = [
  { id: 'add', title: bi('Sum A + B', 'المجموع A + B') },
  { id: 'sub', title: bi('Difference A − B', 'الفرق A − B') },
  { id: 'mul', title: bi('Product AB', 'حاصل الضرب AB') },
  { id: 'rev', title: bi('Product BA', 'حاصل الضرب BA') },
  { id: 'scale', title: bi('Multiple kA', 'المضاعف kA') },
  { id: 'ta', title: bi('Transpose of A', 'منقول A') },
] as const;
type Op = (typeof OPS)[number]['id'];
interface TwoStart {
  op: Op;
  A: string[][];
  B: string[][];
  k: string;
}

/** Each entry of a product as row times column. */
function Entries({ a, b, c, name }: { a: Mat; b: Mat; c: Mat; name: string }) {
  const cols = c[0].length;
  return (
    <StepPlayer key={JSON.stringify([a, b])} count={c.length * cols}>
      {(s) => {
        const [i, j] = [Math.floor(s / cols), s % cols];
        const sum = a[i].map((x, k) => `${texParen(x)}\\cdot ${texParen(b[k][j])}`).join(' + ');
        return (
          <>
            <p className="text-sm">
              <Text
                b={bi(
                  'Row {i} of ${p}$ times column {j} of ${q}$:',
                  'الصف {i} من ${p}$ مضروبًا في العمود {j} من ${q}$:',
                )}
                p={{ i: i + 1, j: j + 1, p: name[0], q: name[1] }}
              />
            </p>
            <MathTex tex={`(${name})_{${i + 1}${j + 1}} = ${sum} = ${texNum(c[i][j])}`} display />
          </>
        );
      }}
    </StepPlayer>
  );
}

function Two({ start }: { start: TwoStart }) {
  const w = useBi();
  const [op, setOp] = useState<Op>(start.op);
  const a = useMatrix(start.A);
  const b = useMatrix(start.B);
  const k = useField(start.k, FACTOR);
  const needsB = op !== 'scale' && op !== 'ta';
  const [A, B] = [a.value, b.value];
  const ready = A && (!needsB || B) && (op !== 'scale' || k.value);
  let view = <FixInput />;
  if (ready) {
    const [[ar, ac], [br, bc]] = [dims(A), needsB ? dims(B!) : [0, 0]];
    const p = { ar, ac, br, bc };
    const fits = !needsB || (op === 'mul' ? ac === br : op === 'rev' ? bc === ar : ar === br && ac === bc);
    if (!fits)
      view = (
        <p className="text-sm" role="status" data-testid="size-problem">
          {op === 'mul' || op === 'rev' ? (
            <Text
              b={bi(
                'This product does not exist: ${f}$ has {c} columns but ${s}$ has {r} rows. A row of the first matrix must be as long as a column of the second.',
                'حاصل الضرب هذا غير موجود: عدد أعمدة ${f}$ هو {c} وعدد صفوف ${s}$ هو {r}. يجب أن يكون طول الصف في المصفوفة الأولى مساويًا لطول العمود في الثانية.',
              )}
              p={op === 'mul' ? { f: 'A', s: 'B', c: ac, r: br } : { f: 'B', s: 'A', c: bc, r: ar }}
            />
          ) : (
            <Text
              b={bi(
                'Only matrices of the same size can be added or subtracted: $A$ is ${ar} \\times {ac}$ and $B$ is ${br} \\times {bc}$.',
                'لا تُجمع المصفوفتان ولا تُطرحان إلا إذا كانت لهما الأبعاد نفسها: أبعاد $A$ هي ${ar} \\times {ac}$ وأبعاد $B$ هي ${br} \\times {bc}$.',
              )}
              p={p}
            />
          )}
        </p>
      );
    else {
      const [c, tex] =
        op === 'add'
          ? [add(A, B!), 'A + B']
          : op === 'sub'
            ? [sub(A, B!), 'A - B']
            : op === 'mul'
              ? [mul(A, B!), 'AB']
              : op === 'rev'
                ? [mul(B!, A), 'BA']
                : op === 'scale'
                  ? [scale(k.value!, A), `${texParen(k.value!)}\\,A`]
                  : [transpose(A), 'A^{\\mathsf{T}}'];
      view = (
        <>
          <Result label={w(bi('Result', 'النتيجة'))} kind="exact" testId="two-result">
            <MathTex tex={`${tex} = ${texMatrix(c)}`} display />
          </Result>
          {op === 'mul' && <Entries a={A} b={B!} c={c} name="AB" />}
          {op === 'rev' && <Entries a={B!} b={A} c={c} name="BA" />}
        </>
      );
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        <Choice
          label={w(bi('Operation', 'العملية'))}
          value={op}
          onChange={setOp}
          options={[...OPS]}
          testId="matrix-op"
          className="w-48"
        />
        {op === 'scale' && <TextField label="k" f={k} testId="matrix-k" className="w-28" />}
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <MatrixField name="A" m={a} max={MAX} />
        {needsB && <MatrixField name="B" m={b} max={MAX} />}
      </div>
      {view}
    </div>
  );
}

const MAX_POWER = 10;
const MAX_DIGITS = 60;
/** Aᵏ by repeated multiplication; null once an entry has more than 60 digits. */
function powerOf(a: Mat, k: number): Mat | null {
  let p = identity(a.length);
  for (let i = 0; i < k; i++) {
    p = mul(p, a);
    if (longest(p) > MAX_DIGITS) return null;
  }
  return p;
}
interface OneStart {
  A: string[][];
  k: number;
}
function One({ start }: { start: OneStart }) {
  const w = useBi();
  const a = useMatrix(start.A);
  const [k, setK] = useState(start.k);
  const A = a.value;
  const r = useMemo(() => {
    if (!A) return null;
    const [n, c] = dims(A);
    const ranks = eliminate(A, 'echelon').pivots.length;
    if (n !== c) return { n, c, ranks, square: null };
    const steps = eliminate(
      A.map((row, i) => [...row, ...identity(n)[i]]),
      'reduced',
      n,
    ).steps;
    return { n, c, ranks, square: { det: det(A), inv: inverse(A), steps } };
  }, [A]);
  const power = useMemo(() => (A && r?.square ? powerOf(A, k) : null), [A, r, k]);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex">
        <MatrixField name="A" m={a} max={MAX} />
      </div>
      {!r && <FixInput />}
      {r && (
        <>
          <div className="flex flex-wrap gap-x-10 gap-y-3">
            {r.square && (
              <Result
                label={w(bi('Determinant', 'المحدد'))}
                kind="exact"
                tex={`\\det A = ${texNum(r.square.det)}`}
                testId="det"
              />
            )}
            <Result
              label={w(bi('Rank', 'الرتبة'))}
              kind="exact"
              tex={`\\operatorname{rank} A = ${r.ranks}`}
              testId="rank"
            />
          </div>
          {!r.square && (
            <Note testId="not-square">
              <Text
                b={bi(
                  '$A$ is ${n} \\times {c}$. Only a square matrix has a determinant, an inverse and powers.',
                  'أبعاد $A$ هي ${n} \\times {c}$. ولا محدد ولا معكوس ولا قوى إلا لمصفوفة مربعة.',
                )}
                p={{ n: r.n, c: r.c }}
              />
            </Note>
          )}
          {r.square && (
            <>
              <section className="flex min-w-0 flex-col gap-3">
                <h2 className="font-medium">
                  <Text b={bi('Inverse from $[A \\mid I]$', 'المعكوس من $[A \\mid I]$')} />
                </h2>
                <RowSteps steps={r.square.steps} split={r.n} />
                {r.square.inv ? (
                  <Result label={w(bi('Inverse', 'المعكوس'))} kind="exact" testId="inverse">
                    <MathTex tex={`A^{-1} = ${texMatrix(r.square.inv)}`} display />
                  </Result>
                ) : (
                  <p className="max-w-prose text-sm" role="status" data-testid="singular">
                    <Text
                      b={bi(
                        '$A$ has no inverse. The number of rows is {n}, but the number of pivots on the left is only {r}, so $I$ can never appear there. The determinant $0$ says the same.',
                        'لا معكوس للمصفوفة $A$. عدد الصفوف {n}، أما عدد المحاور في الجهة اليسرى فهو {r} فقط، فلا يمكن أن تظهر $I$ هناك. والمحدد $0$ يقول الشيء نفسه.',
                      )}
                      p={{ r: r.ranks, n: r.n }}
                    />
                  </p>
                )}
              </section>
              <section className="flex min-w-0 flex-col gap-3">
                <h2 className="font-medium">{w(bi('Power', 'القوة'))}</h2>
                <IntField label="k" value={k} onChange={setK} lo={0} hi={MAX_POWER} testId="power-k" />
                {power ? (
                  <Result label={w(bi('Power', 'القوة'))} kind="exact" testId="power">
                    <MathTex tex={`A^{${k}} = ${texMatrix(power)}`} display />
                  </Result>
                ) : (
                  <Note testId="power-long">
                    <Text
                      b={bi(
                        'An entry would have more than {n} digits. Choose a smaller power or shorter entries.',
                        'سيزيد أحد العناصر على {n} رقمًا. اختر قوة أصغر أو عناصر أقصر.',
                      )}
                      p={{ n: MAX_DIGITS }}
                    />
                  </Note>
                )}
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}

const EXACT = bi(
  'All results are exact fractions. Matrices have at most 5 rows and 5 columns.',
  'كل النتائج كسور تامة. ولا تزيد المصفوفة على 5 صفوف و5 أعمدة.',
);
const [A1, B1] = [m('1 2; 3 4'), m('0 1; -1 2')];
export default [
  panel<TwoStart>({
    id: 'two',
    title: bi('Two matrices', 'مصفوفتان'),
    how: [
      bi(
        'Choose an operation and the sizes, then type whole numbers, fractions or decimals.',
        'اختر العملية والأبعاد، ثم اكتب أعدادًا صحيحة أو كسورًا أو أعدادًا عشرية.',
      ),
      bi(
        'For a product, move through the entries: each one is a row times a column.',
        'في حاصل الضرب تنقّل بين العناصر: كل عنصر هو صف مضروب في عمود.',
      ),
      bi('Compare $AB$ with $BA$.', 'قارن $AB$ مع $BA$.'),
    ],
    exact: EXACT,
    presets: [
      { title: bi('Product', 'حاصل ضرب'), start: { op: 'mul', A: A1, B: B1, k: '2' } },
      {
        title: bi('Different sizes', 'أبعاد مختلفة'),
        start: { op: 'mul', A: m('2 0 1; 1 -1 3'), B: m('1 4; 0 2; 5 -1'), k: '2' },
      },
      {
        title: bi('A size that does not fit', 'أبعاد غير مناسبة'),
        start: { op: 'add', A: m('1 2 3; 4 5 6'), B: B1, k: '2' },
      },
      {
        title: bi('Fractions', 'كسور'),
        start: { op: 'sub', A: m('1/2 1/3; 0.25 2'), B: m('1/6 1; 3/4 -1/2'), k: '2' },
      },
      { title: bi('Multiple', 'مضاعف'), start: { op: 'scale', A: A1, B: B1, k: '-3/2' } },
    ],
    View: Two,
  }),
  panel<OneStart>({
    id: 'one',
    title: bi('One matrix', 'مصفوفة واحدة'),
    how: [
      bi(
        'Row operations turn the left half of $[A \\mid I]$ into $I$; the right half becomes the inverse.',
        'تحوّل العمليات الصفية النصف الأيسر من $[A \\mid I]$ إلى $I$، فيصير النصف الأيمن هو المعكوس.',
      ),
      bi(
        'Make one row a multiple of another and see where the method stops.',
        'اجعل أحد الصفوف مضاعفًا لصف آخر وانظر أين تتوقف الطريقة.',
      ),
    ],
    exact: EXACT,
    presets: [
      { title: bi('3 × 3', '3 × 3'), start: { A: m('2 1 1; 1 3 2; 1 0 0'), k: 2 } },
      { title: bi('No inverse', 'بلا معكوس'), start: { A: m('1 2 3; 4 5 6; 7 8 9'), k: 2 } },
      { title: bi('With a swap', 'مع تبديل صفين'), start: { A: m('0 2; 3 1'), k: 3 } },
      { title: bi('Powers that become zero', 'قوى تنتهي بالصفر'), start: { A: m('0 1 2; 0 0 3; 0 0 0'), k: 3 } },
      { title: bi('Not square', 'غير مربعة'), start: { A: m('1 2 0 1; 2 4 1 0; 3 6 1 1'), k: 2 } },
    ],
    View: One,
  }),
];
