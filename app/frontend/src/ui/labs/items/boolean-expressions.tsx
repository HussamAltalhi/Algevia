// E06: a Boolean expression as short as possible, its normal forms, and the comparison of two expressions.
import { useMemo, useState } from 'react';
import {
  bitOf,
  boolReader,
  cubePattern,
  differences,
  literalCount,
  product,
  productOfSums,
  rowCube,
  simplify,
  sumOfProducts,
  sumTerm,
  vector,
  where,
  writeBool,
  type Minimal,
} from '../../../labs/boolean.ts';
import { boolVars, type BExpr } from '../../../viz/models.ts';
import { MathTex } from '../../math.tsx';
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
import { BoolTex, Tall } from '../cs2.tsx';

const read = boolReader();
const SYNTAX = bi(
  "Variables `A` to `F`. NOT: `A'` or `!A`; AND: `AB` or `A & B`; OR: `A + B`; XOR: `A ^ B`; if … then: `A -> B`; if and only if: `A <-> B`; also `0`, `1` and brackets.",
  "المتغيرات من `A` إلى `F`. النفي: `A'` أو `!A`؛ و: `AB` أو `A & B`؛ أو: `A + B`؛ أو الحصرية: `A ^ B`؛ إذا … فإن: `A -> B`؛ إذا وفقط إذا: `A <-> B`؛ وكذلك `0` و`1` والأقواس.",
);
const Syntax = () => (
  <Note>
    <Text b={SYNTAX} />
  </Note>
);
const list = (xs: number[]) => xs.join(', ');

// ------------------------------------------------------------------ simplify
type Form = 'sop' | 'pos';
function Steps({ m, vars, form }: { m: Minimal; vars: string[]; form: Form }) {
  const w = useBi();
  const n = vars.length;
  // in a list the sums stand in brackets
  const term = (k: number, within = 0) =>
    writeBool((form === 'sop' ? product : sumTerm)(m.primes[k], vars), false, within);
  const listed = (ks: number[]) => ks.map((k) => term(k, 2)).join(',\\; ');
  const chart = m.rounds.length;
  const sure = m.cover.filter((k) => m.essential.some((e) => e.prime === k));
  const rest = m.cover.filter((k) => !sure.includes(k));
  const on = [...new Set(m.primes.flatMap((p) => p.rows))].sort((a, b) => a - b);
  return (
    <StepPlayer key={JSON.stringify(m.primes) + form} count={chart + 2}>
      {(i) => {
        if (i < chart) {
          const label = w(bi('Terms of round {i}', 'حدود الجولة {i}'), { i: i + 1 });
          return (
            <>
              <p className="max-w-prose text-sm" data-testid="qm-step">
                {i === 0 ? (
                  <Text
                    b={
                      form === 'sop'
                        ? bi(
                            'Round 1: one line for every row with $F = 1$, sorted by the number of ones.',
                            'الجولة 1: سطر لكل صف فيه $F = 1$، والأسطر مرتبة بعدد الآحاد.',
                          )
                        : bi(
                            'Round 1: one line for every row with $F = 0$, sorted by the number of ones.',
                            'الجولة 1: سطر لكل صف فيه $F = 0$، والأسطر مرتبة بعدد الآحاد.',
                          )
                    }
                  />
                ) : (
                  <Text
                    b={bi(
                      'Round {i}: two terms that differ in one digit were combined; the dash stands for the variable that drops out.',
                      'الجولة {i}: دُمج كل حدين يختلفان في رقم واحد، وتدل الشرطة على المتغير الذي سقط.',
                    )}
                    p={{ i: i + 1 }}
                  />
                )}
              </p>
              <Tall label={label}>
                <DataTable
                  label={label}
                  testId="qm-round"
                  head={[vars.join(''), w(bi('Rows', 'الصفوف')), w(bi('Combined?', 'هل دُمج؟'))]}
                  rows={m.rounds[i].map((c) => [
                    <code key="p">{cubePattern(c, n)}</code>,
                    list(c.rows),
                    c.merged ? w(bi('yes', 'نعم')) : w(bi('no: prime implicant', 'لا: متضمن أولي (prime implicant)')),
                  ])}
                  mark={(k) => !m.rounds[i][k].merged}
                />
              </Tall>
            </>
          );
        }
        if (i === chart) {
          const label = w(bi('Which prime implicant covers which row', 'أي متضمن أولي يغطي أي صف'));
          return (
            <>
              <p className="max-w-prose text-sm" data-testid="qm-step">
                <Text
                  b={bi(
                    'The prime implicants against the rows to cover. A row number with a single × makes its prime implicant essential.',
                    'المتضمنات الأولية مقابل الصفوف المطلوب تغطيتها. ورقم الصف الذي تحته علامة × واحدة يجعل متضمنه الأولي أساسيًا.',
                  )}
                />
                {form === 'pos' && (
                  <>
                    {' '}
                    <Text
                      b={bi(
                        'The term is a sum that is 0 exactly in these rows, so the digit 1 gives a negated variable and 0 a plain one.',
                        'والحد مجموع قيمته 0 في هذه الصفوف فقط، ولذلك يقابل الرقم 1 متغيرًا منفيًا والرقم 0 متغيرًا دون نفي.',
                      )}
                    />
                  </>
                )}
              </p>
              <Tall label={label}>
                <DataTable
                  label={label}
                  testId="qm-chart"
                  head={[vars.join(''), w(bi('Term', 'الحد')), ...on.map(String), w(bi('Essential for', 'أساسي للصف'))]}
                  rows={m.primes.map((p, k) => [
                    <code key="p">{cubePattern(p, n)}</code>,
                    <MathTex key="t" tex={term(k)} />,
                    ...on.map((r) => (p.rows.includes(r) ? '×' : '')),
                    m.essential.find((e) => e.prime === k)?.row ?? '',
                  ])}
                  mark={(k) => m.essential.some((e) => e.prime === k)}
                />
              </Tall>
            </>
          );
        }
        return (
          <div className="flex max-w-prose flex-col gap-1 text-sm" data-testid="qm-step">
            <p>
              <Text
                b={bi('Essential prime implicants: {n}.', 'عدد المتضمنات الأولية الأساسية: {n}.')}
                p={{ n: m.essential.length }}
              />{' '}
              {m.essential.length > 0 && <MathTex tex={listed(sure)} />}
            </p>
            <p>
              {rest.length ? (
                <>
                  <Text
                    b={bi(
                      'Some rows are still uncovered. The shortest choice for them adds:',
                      'تبقى صفوف غير مغطاة. وأقصر اختيار لها يضيف:',
                    )}
                  />{' '}
                  <MathTex tex={listed(rest)} />
                </>
              ) : (
                <Text b={bi('Together they cover every row.', 'وهي تغطي معًا كل الصفوف.')} />
              )}
            </p>
            {!m.proven && (
              <p className="text-warning">
                <Text
                  b={bi(
                    'The search for the shortest choice stopped at its limit: the form is correct but may not be the shortest.',
                    'توقف البحث عن أقصر اختيار عند حده: الصيغة صحيحة لكنها قد لا تكون الأقصر.',
                  )}
                />
              </p>
            )}
          </div>
        );
      }}
    </StepPlayer>
  );
}

/** [the search stopped at its limit, proven to be the shortest] */
const NAMES = {
  sop: [
    bi('Sum of products, perhaps not the shortest', 'مجموع حواصل ضرب قد لا يكون الأقصر'),
    bi('Shortest sum of products', 'أقصر مجموع حواصل ضرب'),
  ],
  pos: [
    bi('Product of sums, perhaps not the shortest', 'حاصل ضرب مجاميع قد لا يكون الأقصر'),
    bi('Shortest product of sums', 'أقصر حاصل ضرب مجاميع'),
  ],
};
function Simplify({ start }: { start: string }) {
  const w = useBi();
  const f = useField(start, read);
  const [form, setForm] = useState<Form>('sop');
  const r = useMemo(() => (f.value ? simplify(f.value) : null), [f.value]);
  const count = (e: BExpr) => (
    <Text
      className="text-sm text-sub"
      b={bi('Variables written: {n}', 'عدد المتغيرات المكتوبة: {n}')}
      p={{ n: literalCount(e) }}
    />
  );
  return (
    <div className="flex flex-col gap-4">
      <TextField label="F =" f={f} testId="bool-f" />
      <Syntax />
      {f.value && r ? (
        <>
          <Result label={w(bi('As entered', 'كما أُدخلت'))} kind="exact">
            <BoolTex e={f.value} />
            {count(f.value)}
          </Result>
          <Result label={w(NAMES.sop[+r.sop.m.proven])} kind="exact" testId="min-sop">
            <BoolTex e={r.sop.e} testId="sop" />
            {count(r.sop.e)}
          </Result>
          <Result label={w(NAMES.pos[+r.pos.m.proven])} kind="exact" testId="min-pos">
            <BoolTex e={r.pos.e} testId="pos" />
            {count(r.pos.e)}
          </Result>
          <p className="text-sm" data-testid="bool-proof">
            {r.checked && (
              <Text
                b={bi(
                  'Proof by the full table: in every one of the {n} rows both forms have the value of $F$.',
                  'البرهان بالجدول الكامل: للصيغتين قيمة $F$ نفسها في كل صف، وعدد الصفوف {n}.',
                )}
                p={{ n: r.values.length }}
              />
            )}
          </p>
          <CopyBtn text={writeBool(r.sop.e, true)} label={w(bi('Copy the sum of products', 'نسخ مجموع حواصل الضرب'))} />
          <Choice<Form>
            label={w(bi('Show the steps for', 'اعرض خطوات'))}
            value={form}
            onChange={setForm}
            testId="qm-form"
            className="max-w-xs"
            options={[
              { id: 'sop', title: bi('the sum of products (rows with 1)', 'مجموع حواصل الضرب (صفوف القيمة 1)') },
              { id: 'pos', title: bi('the product of sums (rows with 0)', 'حاصل ضرب المجاميع (صفوف القيمة 0)') },
            ]}
          />
          {r[form].m.primes.length ? (
            <Steps m={r[form].m} vars={r.vars} form={form} />
          ) : (
            <Note>
              <Text
                b={
                  form === 'sop'
                    ? bi(
                        'No row has the value 1, so the empty sum 0 is the result.',
                        'لا صف قيمته 1، فالنتيجة هي المجموع الخالي 0.',
                      )
                    : bi(
                        'No row has the value 0, so the empty product 1 is the result.',
                        'لا صف قيمته 0، فالنتيجة هي حاصل الضرب الخالي 1.',
                      )
                }
              />
            </Note>
          )}
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}

// ------------------------------------------------------------------ normal forms
function NormalForms({ start }: { start: string }) {
  const w = useBi();
  const f = useField(start, read);
  const r = useMemo(() => {
    if (!f.value) return null;
    const vars = boolVars(f.value);
    const v = vector(f.value, vars);
    const [ones, zeros] = [where(v, 1), where(v, 0)];
    return { vars, v, ones, zeros, dnf: sumOfProducts(ones.map(rowCube), vars), cnf: productOfSums(zeros.map(rowCube), vars) }; // prettier-ignore
  }, [f.value]);
  const label = w(bi('A minterm or a maxterm for every row', 'حد أصغري أو حد أعظمي لكل صف'));
  return (
    <div className="flex flex-col gap-4">
      <TextField label="F =" f={f} testId="bool-f" />
      <Syntax />
      {r ? (
        <>
          <Result
            label={w(bi('Sum of minterms (rows with 1)', 'مجموع الحدود الأصغرية (صفوف القيمة 1)'))}
            kind="exact"
            testId="dnf"
          >
            <MathTex tex={r.ones.length ? `F = \\textstyle\\sum m(${list(r.ones)})` : 'F = 0'} />
            <BoolTex e={r.dnf} testId="dnf-long" />
          </Result>
          <Result
            label={w(bi('Product of maxterms (rows with 0)', 'حاصل ضرب الحدود الأعظمية (صفوف القيمة 0)'))}
            kind="exact"
            testId="cnf"
          >
            <MathTex tex={r.zeros.length ? `F = \\textstyle\\prod M(${list(r.zeros)})` : 'F = 1'} />
            <BoolTex e={r.cnf} testId="cnf-long" />
          </Result>
          <div className="no-print flex flex-wrap gap-2">
            <CopyBtn text={writeBool(r.dnf, true)} label={w(bi('Copy the sum', 'نسخ المجموع'))} />
            <CopyBtn text={writeBool(r.cnf, true)} label={w(bi('Copy the product', 'نسخ حاصل الضرب'))} />
          </div>
          <Tall label={label}>
            <DataTable
              label={label}
              testId="terms"
              head={['#', ...r.vars, 'F', w(bi('Term', 'الحد')), '']}
              rows={r.v.map((y, x) => [
                x,
                ...r.vars.map((_, j) => bitOf(x, j, r.vars.length)),
                y,
                <MathTex key="t" tex={y ? `m_{${x}}` : `M_{${x}}`} />,
                <MathTex key="e" tex={writeBool((y ? product : sumTerm)(rowCube(x), r.vars))} />,
              ])}
              mark={(x) => r.v[x] === 1}
            />
          </Tall>
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}

// ------------------------------------------------------------------ equivalence
function Equivalence({ start }: { start: { f: string; g: string } }) {
  const w = useBi();
  const f = useField(start.f, read);
  const g = useField(start.g, read);
  const r = useMemo(() => (f.value && g.value ? differences(f.value, g.value) : null), [f.value, g.value]);
  const label = w(bi('F and G in every row', 'قيمتا F وG في كل صف'));
  const first = r?.rows[0];
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="F =" f={f} testId="bool-f" />
        <TextField label="G =" f={g} testId="bool-g" />
      </div>
      <Syntax />
      {f.value && g.value && r ? (
        <>
          <div>
            <BoolTex e={f.value} />
            <BoolTex name="G" e={g.value} />
          </div>
          <Result label={w(bi('Are they equivalent?', 'هل هما متكافئتان؟'))} kind="exact" testId="equivalence">
            {first === undefined ? (
              <Text
                b={bi(
                  'Yes. Both have the same value in all {n} rows of the table.',
                  'نعم. لهما القيمة نفسها في كل صفوف الجدول، وعددها {n}.',
                )}
                p={{ n: r.f.length }}
              />
            ) : (
              <span className="flex flex-col gap-1">
                <Text
                  b={bi(
                    'No. They differ in {k} of {n} rows, for example for',
                    'لا. تختلفان في {k} من {n} صفًا، مثلًا عند',
                  )}
                  p={{ k: r.rows.length, n: r.f.length }}
                />
                <MathTex
                  tex={`${r.vars.map((v, j) => `${v} = ${bitOf(first, j, r.vars.length)}`).join(',\\; ')}:\\quad F = ${r.f[first]},\\; G = ${r.g[first]}`}
                />
              </span>
            )}
          </Result>
          <Tall label={label}>
            <DataTable
              label={label}
              testId="compare"
              head={['#', ...r.vars, 'F', 'G', '']}
              rows={r.f.map((y, x) => [
                x,
                ...r.vars.map((_, j) => bitOf(x, j, r.vars.length)),
                y,
                r.g[x],
                y === r.g[x] ? '=' : '≠',
              ])}
              mark={(x) => r.f[x] !== r.g[x]}
            />
          </Tall>
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}

const TABLE = bi(
  'Every statement is decided on the full truth table, at most 64 rows.',
  'يُحسم كل قول بجدول الصواب الكامل، وهو 64 صفًا على الأكثر.',
);
export default [
  panel<string>({
    id: 'simplify',
    title: bi('Simplify', 'التبسيط'),
    how: [
      bi('Type an expression and read its shortest forms.', 'اكتب تعبيرًا واقرأ أقصر صيغه.'),
      bi(
        'Go through the steps: rows that differ in one variable are combined until nothing more fits together.',
        'تابع الخطوات: تُدمج الصفوف التي تختلف في متغير واحد حتى لا يبقى ما يمكن دمجه.',
      ),
      bi(
        'Add a part that is already covered and see that the result does not change.',
        'أضف جزءًا مغطى من قبل وانظر كيف لا تتغير النتيجة.',
      ),
    ],
    exact: bi(
      'Shortest means: fewest terms, then fewest variables, among all sums of products or products of sums (Quine–McCluskey). A mixed form with brackets or XOR may be shorter, and there may be several equally short forms. If the search stops at its limit, the result says so.',
      'معنى الأقصر: أقل عدد من الحدود ثم أقل عدد من المتغيرات، بين مجاميع حواصل الضرب أو حواصل ضرب المجاميع (طريقة كواين–ماكلوسكي). قد تكون صيغة مختلطة بالأقواس أو بعملية أو الحصرية أقصر، وقد توجد عدة صيغ متساوية القصر. وإذا توقف البحث عند حده ذُكر ذلك مع النتيجة.',
    ),
    presets: [
      { title: bi('Combining', 'الدمج'), start: "AB + AB' + A'B" },
      { title: bi('Three variables', 'ثلاثة متغيرات'), start: "A'BC + AB'C + ABC' + ABC" },
      { title: bi('No essential term', 'لا متضمن أساسي'), start: "A'B' + B'C + AC + AB + BC' + A'C'" },
      { title: bi('Four variables', 'أربعة متغيرات'), start: "A'B'C'D' + A'B'CD' + AB'D' + BD" },
      { title: bi('Six variables', 'ستة متغيرات'), start: 'AB + CD + EF' },
    ],
    View: Simplify,
  }),
  panel<string>({
    id: 'normal-forms',
    title: bi('Normal forms', 'الصيغ القياسية'),
    how: [
      bi(
        'A minterm is 1 in one row only, a maxterm is 0 in one row only.',
        'الحد الأصغري قيمته 1 في صف واحد فقط، والحد الأعظمي قيمته 0 في صف واحد فقط.',
      ),
      bi(
        'Compare the two lists: every row number stands in exactly one of them.',
        'قارن القائمتين: يظهر رقم كل صف في واحدة منهما فقط.',
      ),
    ],
    exact: TABLE,
    presets: [
      { title: bi('Two terms', 'حدّان'), start: "AB' + C" },
      { title: bi('Exclusive or', 'أو الحصرية'), start: 'A ⊕ B' },
      { title: bi('Always true', 'صائب دائمًا'), start: "A + A'B + B'" },
    ],
    View: NormalForms,
  }),
  panel<{ f: string; g: string }>({
    id: 'equivalence',
    title: bi('Equivalence', 'التكافؤ'),
    how: [
      bi('Type two expressions. They may use different variables.', 'اكتب تعبيرين. يجوز أن تختلف متغيراتهما.'),
      bi(
        'One row with different values is enough to refute the equivalence; the table shows all of them.',
        'يكفي صف واحد تختلف فيه القيمتان لنفي التكافؤ، ويعرض الجدول كل هذه الصفوف.',
      ),
    ],
    exact: TABLE,
    presets: [
      { title: bi('A distributive law', 'قانون التوزيع'), start: { f: 'A + BC', g: '(A + B)(A + C)' } },
      { title: bi('A common mistake', 'خطأ شائع'), start: { f: "(AB)'", g: "A'B'" } },
      { title: bi('Contrapositive', 'المعاكس الإيجابي'), start: { f: 'A -> B', g: "B' -> A'" } },
      { title: bi('An extra variable', 'متغير زائد'), start: { f: 'AB', g: "ABC + ABC'" } },
      {
        title: bi('The consensus term', 'حد زائد عن الحاجة (consensus)'),
        start: { f: "AB + A'C + BC", g: "AB + A'C" },
      },
    ],
    View: Equivalence,
  }),
];
