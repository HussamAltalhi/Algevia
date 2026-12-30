// E12: growth of nested loops, recurrences and known algorithms, by documented rules only.
import { useMemo, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import {
  costTex,
  DEPENDENT,
  growthAt,
  growthTex,
  KNOWN,
  loopCode,
  loopPolynomial,
  loopRules,
  loopTable,
  master,
  MAX_LEVELS,
  recurrenceValues,
  recursionTree,
  type Group,
  type Level,
  type LoopKind,
  type LoopRule,
  type Recurrence,
} from '../../../labs/complexity.ts';
import { bad, int, ok, rat, say, type Reader } from '../../../labs/read.ts';
import type { Rat } from '../../../core/rational.ts';
import type { Bi } from '../../../learn/types.ts';
import { Btn } from '../../kit.tsx';
import { MathTex } from '../../math.tsx';
import { Alert } from '../../parts.tsx';
import { Heading, Pseudo } from '../cs1.tsx';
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

/** A rounded number with 4 significant digits, large ones as a power of ten. */
const approxTex = (x: number): string => {
  if (!Number.isFinite(x)) return '\\text{–}';
  if (x !== 0 && (Math.abs(x) >= 1e6 || Math.abs(x) < 1e-3)) {
    const [m, e] = x.toExponential(3).split('e');
    return `${m} \\cdot 10^{${Number(e)}}`;
  }
  return String(Number(x.toPrecision(4)));
};
/** Rounded to 4 digits, or to as many as it takes to tell it from y. */
const besideTex = (x: number, y: number): string => {
  let d = 4;
  while (d < 12 && Number(x.toPrecision(d)) === Number(y.toPrecision(d))) d++;
  return String(Number(x.toPrecision(d)));
};

// ---------------------------------------------------------------- loops
const KINDS: { id: LoopKind; title: Bi; c?: { label: Bi; lo: number; hi: number } }[] = [
  { id: 'n', title: bi('from 1 to n', 'من 1 إلى n') },
  {
    id: 'step',
    title: bi('from 1 to n in steps', 'من 1 إلى n بخطوات'),
    c: { label: bi('Step', 'الخطوة'), lo: 2, hi: 20 },
  },
  {
    id: 'const',
    title: bi('a fixed number of times', 'عدد ثابت من المرات'),
    c: { label: bi('Times', 'العدد'), lo: 1, hi: 20 },
  },
  {
    id: 'double',
    title: bi('from 1, multiplied each time', 'من 1 مع الضرب كل مرة'),
    c: { label: bi('Factor', 'العامل'), lo: 2, hi: 20 },
  },
  {
    id: 'halve',
    title: bi('from n, divided each time', 'من n مع القسمة كل مرة'),
    c: { label: bi('Divisor', 'المقسوم عليه'), lo: 2, hi: 20 },
  },
  { id: 'outer', title: bi('from 1 to the outer variable', 'من 1 إلى متغير الحلقة الخارجية') },
  { id: 'rest', title: bi('from the outer variable to n', 'من متغير الحلقة الخارجية إلى n') },
  { id: 'multiples', title: bi('multiples of the outer variable up to n', 'مضاعفات متغير الحلقة الخارجية حتى n') },
];
const RULE: Record<LoopRule, Bi> = {
  power: bi('About $n$ passes: a sum over all values up to $n$.', 'نحو $n$ من المرورات: مجموع على كل القيم حتى $n$.'),
  harmonicSum: bi(
    'The work shrinks like $1/v$ for the value $v$, and $1 + \\frac{1}{2} + \\cdots + \\frac{1}{n}$ grows like $\\log n$.',
    'يتناقص العمل مثل $1/v$ عند القيمة $v$، وينمو المجموع $1 + \\frac{1}{2} + \\cdots + \\frac{1}{n}$ مثل $\\log n$.',
  ),
  fixed: bi('A fixed number of passes changes nothing.', 'العدد الثابت من المرورات لا يغيّر النمو.'),
  logPasses: bi(
    'The value is multiplied or divided, so there are about $\\log n$ passes, all equally long.',
    'القيمة تُضرب أو تُقسم، فعدد المرورات نحو $\\log n$، وكلها متساوية الطول.',
  ),
  geometric: bi(
    'The passes grow by a fixed factor. In such a sum the largest term decides, so no $\\log n$ appears.',
    'تكبر المرورات بعامل ثابت. وفي مجموع كهذا يحسم أكبر حد، فلا يظهر $\\log n$.',
  ),
  shrinking: bi(
    'The work shrinks by a fixed factor, so the largest pass decides.',
    'يتناقص العمل بعامل ثابت، فيحسم أكبر مرور.',
  ),
  upToOuter: bi('As many passes as the outer variable says.', 'عدد المرورات بقدر متغير الحلقة الخارجية.'),
  rest: bi(
    'On average a fixed part of all values from 1 to $n$ is left.',
    'يبقى في المتوسط جزء ثابت من كل القيم من 1 إلى $n$.',
  ),
  multiples: bi(
    'Up to $n$ there are about $n/v$ multiples of the outer value $v$.',
    'حتى $n$ يوجد نحو $n/v$ من مضاعفات القيمة الخارجية $v$.',
  ),
};
const VARS = ['i', 'j', 'k', 'l'];
/** a polynomial with the highest power first */
function polyTex(coef: Rat[]): string {
  const out: string[] = [];
  for (let e = coef.length - 1; e >= 0; e--) {
    const c = coef[e];
    if (c.isZero()) continue;
    const neg = c.n < 0n;
    const size = neg ? c.neg() : c;
    const v = e === 0 ? '' : e === 1 ? 'n' : `n^{${e}}`;
    out.push(`${neg ? '-' : out.length ? '+' : ''} ${size.eq(1) && v ? '' : size.tex()}${v}`);
  }
  return out.join(' ').trim() || '0';
}
function Loops({ start }: { start: Level[] }) {
  const w = useBi();
  const [levels, setLevels] = useState(start);
  const set = (i: number, l: Partial<Level>) => setLevels(levels.map((x, j) => (i === j ? { ...x, ...l } : x)));
  const { rules, poly, table } = useMemo(
    () => ({ rules: loopRules(levels), poly: loopPolynomial(levels), table: loopTable(levels) }),
    [levels],
  );
  const total = rules[0]?.g ?? null;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        {levels.map((l, i) => {
          const c = KINDS.find((k) => k.id === l.k)!.c;
          return (
            <div key={i} className="flex flex-wrap items-start gap-3">
              <Choice
                label={w(bi('Loop {i}: {v} runs', 'الحلقة {i}: يتحرك {v}'), { i: i + 1, v: VARS[i] })}
                value={l.k}
                onChange={(k) => {
                  const q = KINDS.find((x) => x.id === k)!.c;
                  set(i, { k, c: q ? Math.min(q.hi, Math.max(q.lo, l.c)) : l.c });
                }}
                options={KINDS.filter((k) => i > 0 || !DEPENDENT.includes(k.id))}
                testId={`loop-${i}`}
              />
              {c && (
                <IntField
                  label={w(c.label)}
                  value={l.c}
                  onChange={(v) => set(i, { c: v })}
                  lo={c.lo}
                  hi={c.hi}
                  testId={`loop-${i}-c`}
                />
              )}
            </div>
          );
        })}
        <div className="flex flex-wrap gap-2">
          <Btn
            onClick={() => setLevels([...levels, { k: 'n', c: 2 }])}
            disabled={levels.length >= MAX_LEVELS}
            data-testid="loop-add"
          >
            <Plus size={14} aria-hidden /> {w(bi('Inner loop', 'حلقة داخلية'))}
          </Btn>
          <Btn onClick={() => setLevels(levels.slice(0, -1))} disabled={levels.length < 2} data-testid="loop-remove">
            <Minus size={14} aria-hidden /> {w(bi('Remove the innermost', 'احذف الحلقة الأعمق'))}
          </Btn>
        </div>
      </div>
      <Pseudo lines={loopCode(levels)} testId="loop-code" />
      {total ? (
        <Result
          label={w(bi('Growth of the count', 'نمو العدد'))}
          kind="exact"
          tex={`T(n) \\in \\Theta(${growthTex(total)})`}
          testId="loop-growth"
        />
      ) : (
        <Alert tone="warning">
          <span data-testid="loop-uncovered">
            <Text
              b={bi(
                'Not covered: the rules here do not sum the work $1/v$ over a range that depends on another loop. The real counts below still hold.',
                'غير مدعوم: لا تجمع القواعد هنا العمل $1/v$ على مجال يتوقف على حلقة أخرى. وتبقى الأعداد الفعلية أدناه صحيحة.',
              )}
            />
          </span>
        </Alert>
      )}
      {poly && (
        <Result
          label={w(bi('Exact count for n ≥ {k}', 'العدد الدقيق عندما \u2066n ≥ {k}\u2069'), { k: poly.from })}
          kind="exact"
          tex={`T(n) = ${polyTex(poly.coef)}`}
          testId="loop-count"
        />
      )}
      <div className="flex flex-col gap-2">
        <Heading b={bi('From the innermost loop outwards', 'من الحلقة الأعمق إلى الخارج')} />
        <ol className="flex flex-col gap-2 text-sm" data-testid="loop-rules">
          {levels
            .map((_, i) => i)
            .reverse()
            .map((i) => (
              <li key={i} className="flex min-w-0 flex-col gap-0.5 border-s-2 border-line ps-3">
                <span>
                  <Text b={bi('Loop `{v}`:', 'الحلقة `{v}`:')} p={{ v: VARS[i] }} />{' '}
                  {rules[i] ? <Text b={RULE[rules[i].rule]} /> : <Text b={bi('not covered.', 'غير مدعومة.')} />}
                </span>
                {rules[i] && (
                  <span className="self-start">
                    <MathTex tex={`\\Theta\\left(${growthTex(rules[i].g, VARS[i - 1])}\\right)`} />
                  </span>
                )}
              </li>
            ))}
        </ol>
      </div>
      <div className="flex flex-col gap-2">
        <Heading b={bi('The loops really run', 'تنفيذ الحلقات فعلًا')} />
        <DataTable
          label={w(bi('Counts for growing n', 'الأعداد عندما يكبر n'))}
          testId="loop-table"
          head={[
            { title: <MathTex tex="n" />, num: true },
            { title: w(bi('Count', 'العدد')), num: true },
            ...(total
              ? [
                  {
                    title: (
                      <MathTex
                        tex={`\\text{count} / ${growthTex(total).includes('\\,') ? `(${growthTex(total)})` : growthTex(total)}`}
                      />
                    ),
                    num: true,
                  },
                ]
              : []),
          ]}
          rows={table.map((r) => [
            r.n,
            r.count,
            ...(total ? [<MathTex key="q" tex={`\\approx ${approxTex(r.count / growthAt(total, r.n))}`} />] : []),
          ])}
        />
        <Note>
          <Text
            b={bi(
              'If the rule is right, the last column stays between two positive numbers: it neither goes to $0$ nor grows without limit. Logarithms to the base $2$.',
              'إذا كانت القاعدة صحيحة بقي العمود الأخير بين عددين موجبين: لا يقترب من $0$ ولا يكبر بلا حد. اللوغاريتمات للأساس $2$.',
            )}
          />
        </Note>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- recurrences
const readA = int(0, 64);
const small =
  (lo: number, hi: number): Reader<Rat> =>
  (text) => {
    const r = rat(lo, hi)(text);
    if (!r.ok) return r;
    if (r.value.isZero() && lo > 0) return bad('labs.err.range', { lo, hi });
    return r.value.d <= 12n
      ? ok(r.value)
      : say('Use a fraction with a denominator of at most 12.', 'استعمل كسرًا لا يزيد مقامه على 12.');
  };
const readB = small(0.5, 16);
const readK = small(-3, 6);
const readP = int(-3, 3);
interface RecStart {
  a: string;
  b: string;
  k: string;
  p: string;
}
const CASE: Record<1 | 2 | 3, Bi> = {
  1: bi(
    'Case 1: $a > b^{k}$. The number of subproblems grows faster than their work shrinks, so the leaves of the tree decide.',
    'الحالة 1: $a > b^{k}$. ينمو عدد المسائل الجزئية أسرع مما يتناقص عملها، فتحسم أوراق الشجرة.',
  ),
  2: bi(
    'Case 2: $a = b^{k}$. Apart from the logarithm all levels of the tree cost the same.',
    'الحالة 2: $a = b^{k}$. تتساوى تكلفة مستويات الشجرة إذا تركنا اللوغاريتم جانبًا.',
  ),
  3: bi(
    'Case 3: $a < b^{k}$. The levels get cheaper by about a fixed factor, so the root decides. The theorem also asks for $a\\,f(n/b) \\le c\\,f(n)$ with some $c < 1$ for all large $n$ (regularity); for $f(n) = n^{k} \\log^{p} n$ this holds, because $a/b^{k} < 1$.',
    'الحالة 3: $a < b^{k}$. تنقص تكلفة المستويات بعامل ثابت تقريبًا، فيحسم الجذر. وتشترط المبرهنة أيضًا $a\\,f(n/b) \\le c\\,f(n)$ مع $c < 1$ لكل $n$ كبيرة (شرط الانتظام)، وهو متحقق للدالة $f(n) = n^{k} \\log^{p} n$ لأن $a/b^{k} < 1$.',
  ),
};
/** Case 2: what the logarithms of the about log n levels add up to. */
const LEVELS = (p: number): Bi =>
  p >= 0
    ? bi(
        'There are about $\\log n$ levels, so one factor $\\log n$ is added.',
        'وعدد المستويات نحو $\\log n$، فيُضاف عامل $\\log n$ واحد.',
      )
    : p === -1
      ? bi(
          'The logarithms of the levels add up to $1 + \\frac{1}{2} + \\frac{1}{3} + \\cdots$ with about $\\log n$ terms, which grows like $\\log\\log n$.',
          'ومجموع لوغاريتمات المستويات $1 + \\frac{1}{2} + \\frac{1}{3} + \\cdots$ وعدد حدوده نحو $\\log n$، فينمو مثل $\\log\\log n$.',
        )
      : bi(
          'The logarithms of the levels add up to a sum that stays bounded, however many levels there are, so only $n^{k}$ is left.',
          'ومجموع لوغاريتمات المستويات يبقى محدودًا مهما كثرت المستويات، فلا يبقى إلا $n^{k}$.',
        );
function Recurrences({ start }: { start: RecStart }) {
  const w = useBi();
  const [a, b, k, p] = [
    useField(start.a, readA),
    useField(start.b, readB),
    useField(start.k, readK),
    useField(start.p, readP),
  ];
  const r: Recurrence | null =
    a.value !== null && b.value && k.value && p.value !== null
      ? { a: a.value, b: b.value, k: k.value, p: p.value }
      : null;
  return (
    <div className="flex flex-col gap-4">
      <MathTex tex="T(n) = a \cdot T\left(\tfrac{n}{b}\right) + n^{k} \log^{p} n" display />
      <div className="grid grid-cols-2 items-start gap-3 sm:grid-cols-4">
        <TextField label={w(bi('Subproblems a', 'عدد المسائل الجزئية a'))} f={a} testId="rec-a" />
        <TextField label={w(bi('Divisor b', 'المقسوم عليه b'))} f={b} testId="rec-b" />
        <TextField label={w(bi('Exponent k', 'الأس k'))} f={k} testId="rec-k" />
        <TextField label={w(bi('Log exponent p', 'أس اللوغاريتم p'))} f={p} testId="rec-p" />
      </div>
      {r ? <Solved r={r} /> : <FixInput />}
    </div>
  );
}
function Solved({ r }: { r: Recurrence }) {
  const w = useBi();
  const m = master(r);
  const cost = costTex(r.k, r.p);
  const eq = `T(n) = ${r.a === 1 ? '' : r.a}\\,T\\left(${r.b.eq(1) ? 'n' : r.b.isInt() ? `\\tfrac{n}{${r.b.tex()}}` : `\\tfrac{${r.b.d === 1n ? '' : r.b.d}n}{${r.b.n}}`}\\right) + ${cost}`;
  if (!m.ok)
    return (
      <Alert tone="warning">
        <span data-testid="rec-uncovered">
          <Text
            b={
              m.why === 'a'
                ? bi(
                    'Not covered: without subproblems ($a < 1$) this is no recurrence.',
                    'غير مدعوم: دون مسائل جزئية ($a < 1$) لا توجد علاقة تكرارية.',
                  )
                : bi(
                    'Not covered: with $b \\le 1$ the subproblems do not get smaller by a factor. The Master theorem says nothing about it, nor about forms such as $T(n) = T(n - 1) + n$.',
                    'غير مدعوم: عندما $b \\le 1$ لا تصغر المسائل الجزئية بعامل. ولا تقول المبرهنة الرئيسية شيئًا عن ذلك، ولا عن صيغ مثل $T(n) = T(n - 1) + n$.',
                  )
            }
          />
        </span>
      </Alert>
    );
  const tree = recursionTree(r);
  const values = r.b.isInt() ? recurrenceValues(r, 10) : [];
  const num = (x: number, exact: boolean) => (exact ? String(x) : <MathTex tex={`\\approx ${approxTex(x)}`} />);
  const whole = (tree?.exact ?? false) as boolean;
  return (
    <>
      <MathTex tex={eq} display />
      <Result label={w(bi('Solution', 'الحل'))} kind="exact" tex={`T(n) \\in \\Theta(${m.tex})`} testId="rec-result" />
      <p className="max-w-prose text-sm" data-testid="rec-case" data-case={m.case}>
        <Text b={CASE[m.case]} /> {m.case === 2 && <Text b={LEVELS(r.p)} />}
      </p>
      <Result
        label={w(bi('Comparison with the exponent k', 'المقارنة بالأس k'))}
        kind={m.exact ? 'exact' : 'approx'}
        tex={
          m.exact
            ? `\\log_{b} a = \\log_{${r.b.tex()}} ${r.a} = ${m.exact.tex()} ${m.case === 2 ? '' : `${m.case === 1 ? '>' : '<'} ${r.k.tex()}`} = k`
            : `\\log_{b} a = \\log_{${r.b.tex()}} ${r.a} \\approx ${besideTex(m.approx, r.k.toNumber())} ${m.case === 1 ? '>' : '<'} ${r.k.tex()} = k`
        }
        testId="rec-log"
      />
      {tree ? (
        <div className="flex flex-col gap-2">
          <Heading b={bi('Recursion tree for one n', 'شجرة التعاود لقيمة واحدة من n')} />
          <DataTable
            label={w(bi('Levels of the recursion tree', 'مستويات شجرة التعاود'))}
            testId="rec-tree"
            head={[
              { title: w(bi('Level', 'المستوى')), num: true },
              { title: w(bi('Subproblems', 'المسائل')), num: true },
              { title: w(bi('Size', 'الحجم')), num: true },
              { title: w(bi('Work of each', 'عمل كل منها')), num: true },
              { title: w(bi('Work of the level', 'عمل المستوى')), num: true },
            ]}
            rows={tree.levels.map((l) => [
              l.j,
              l.nodes,
              l.size,
              num(l.each, whole || l.j === tree.m),
              num(l.total, whole || l.j === tree.m),
            ])}
          />
          <Result
            label={w(bi('Sum of all levels for n = {n}', 'مجموع كل المستويات عندما \u2066n = {n}\u2069'), {
              n: tree.levels[0].size,
            })}
            kind={whole ? 'exact' : 'approx'}
            testId="rec-sum"
          >
            <span className="tabular-nums">{num(tree.total, whole)}</span>
          </Result>
          <DataTable
            label={w(bi('Values of T and of the bound', 'قيم T وقيم الحد'))}
            testId="rec-values"
            head={[
              { title: <MathTex tex="n" />, num: true },
              { title: <MathTex tex="T(n)" />, num: true },
              { title: <MathTex tex={`T(n) / (${m.tex})`} />, num: true },
            ]}
            rows={values.map((v) => [
              <MathTex key="n" tex={v.n < 1e6 ? String(v.n) : `\\approx ${approxTex(v.n)}`} />,
              num(v.t, whole && v.t < 1e9),
              <MathTex
                key="q"
                tex={Number.isFinite(v.t / m.at(v.n)) ? `\\approx ${approxTex(v.t / m.at(v.n))}` : '\\text{–}'}
              />,
            ])}
          />
          <Note>
            <Text
              b={bi(
                'With $T(1) = 1$ and logarithms to the base $b$. The last column approaches a number other than 0; with a logarithm this can be slow.',
                'مع $T(1) = 1$ ولوغاريتمات للأساس $b$. ويقترب العمود الأخير من عدد غير 0، وقد يكون ذلك بطيئًا مع وجود لوغاريتم.',
              )}
            />
          </Note>
        </div>
      ) : (
        <Note testId="rec-notree">
          <Text
            b={bi(
              'The tree is shown for whole numbers $b \\ge 2$ only.',
              'لا تُعرض الشجرة إلا للأعداد الصحيحة $b \\ge 2$.',
            )}
          />
        </Note>
      )}
    </>
  );
}

// ---------------------------------------------------------------- known algorithms
const GROUPS: { id: Group; title: Bi }[] = [
  { id: 'sort', title: bi('Sorting', 'الفرز') },
  { id: 'search', title: bi('Searching', 'البحث') },
  { id: 'graph', title: bi('Graphs', 'المخططات') },
  { id: 'structure', title: bi('Data structures', 'هياكل البيانات') },
];
function KnownTable({ start }: { start: Group }) {
  const w = useBi();
  const [group, setGroup] = useState(start);
  const list = KNOWN.filter((k) => k.group === group);
  const cell = (x: string | null, key: string) => (x === null ? '–' : <MathTex key={key} tex={`\\Theta(${x})`} />);
  return (
    <div className="flex flex-col gap-4">
      <Choice
        label={w(bi('Group', 'المجموعة'))}
        value={group}
        onChange={setGroup}
        options={GROUPS}
        testId="known-group"
      />
      <DataTable
        label={w(bi('Cost of known algorithms', 'تكلفة خوارزميات معروفة'))}
        testId="known-table"
        ltr={false}
        head={[
          w(bi('Algorithm', 'الخوارزمية')),
          ...(group === 'graph' ? [] : [w(bi('Best case', 'أفضل حالة')), w(bi('Average', 'المتوسط'))]),
          w(bi('Worst case', 'أسوأ حالة')),
          w(bi('Extra space', 'الذاكرة الإضافية')),
          ...(group === 'sort' ? [w(bi('Stable', 'مستقر'))] : []),
        ]}
        rows={list.map((k) => [
          w(k.name),
          ...(group === 'graph' ? [] : [cell(k.best, 'b'), cell(k.average, 'a')]),
          cell(k.worst, 'w'),
          cell(k.space, 's'),
          ...(group === 'sort' ? [w(k.stable ? bi('yes', 'نعم') : bi('no', 'لا'))] : []),
        ])}
      />
      {group === 'sort' && (
        <Note>
          <Text
            b={bi(
              'Stable: equal elements keep their order. Bubble and insertion sort move an element only past a larger one, and merging takes the left one of two equal elements first. The others swap over a distance and can jump over an equal element.',
              'مستقر (stable): تحتفظ العناصر المتساوية بترتيبها. ففرز الفقاعات وفرز الإدراج لا يتخطيان بعنصر إلا عنصرًا أكبر منه، ويأخذ الدمج العنصر الأيسر أولًا عند التساوي. أما البقية فتبدّل عناصر متباعدة، وقد يقفز عنصر فوق عنصر يساويه.',
            )}
          />
        </Note>
      )}
      {group === 'graph' && (
        <Note>
          <Text
            b={bi(
              '$n$ vertices and $m$ edges, stored as lists of neighbours.',
              '$n$ من الرؤوس و$m$ من الحواف، مخزّنة في قوائم الجيران.',
            )}
          />
        </Note>
      )}
      <dl className="flex flex-col gap-3 text-sm" data-testid="known-why">
        {list.map((k) => (
          <div key={k.id}>
            <dt className="font-medium">{w(k.name)}</dt>
            <dd className="max-w-prose text-sub">
              <Text b={k.why} />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const L = (k: LoopKind, c = 2): Level => ({ k, c });
const NOT = bi(
  'It covers the patterns offered here and never analyses a program of your own.',
  'يشمل الأنماط المعروضة هنا فقط، ولا يحلل أبدًا برنامجًا تكتبه بنفسك.',
);
const with_ = (en: string, ar: string) => bi(`${en} ${NOT.en}`, `${ar} ${NOT.ar}`);
export default [
  panel<Level[]>({
    id: 'loops',
    title: bi('Nested loops', 'الحلقات المتداخلة'),
    how: [
      bi('Choose for every loop how its variable moves.', 'اختر لكل حلقة كيف يتحرك متغيرها.'),
      bi(
        'Read the growth from the innermost loop outwards, and compare it with the real counts.',
        'اقرأ النمو من الحلقة الأعمق إلى الخارج، وقارنه بالأعداد الفعلية.',
      ),
    ],
    exact: with_(
      '$\\Theta$ follows from the rules; the counts come from running the loops (at most 200,000 steps per row). The quotient is rounded.',
      'تنتج $\\Theta$ من القواعد، وتأتي الأعداد من تنفيذ الحلقات (200,000 خطوة على الأكثر لكل صف). وناتج القسمة مقرّب.',
    ),
    presets: [
      { title: bi('Every pair', 'كل زوج'), start: [L('n'), L('outer')] },
      { title: bi('n log n', 'n log n'), start: [L('n'), L('double')] },
      { title: bi('Two loops, still n', 'حلقتان والنمو n'), start: [L('double'), L('outer')] },
      { title: bi('Multiples', 'المضاعفات'), start: [L('n'), L('multiples')] },
      { title: bi('Three loops', 'ثلاث حلقات'), start: [L('n'), L('n'), L('outer')] },
    ],
    View: Loops,
  }),
  panel<RecStart>({
    id: 'recurrence',
    title: bi('Recurrences', 'العلاقات التكرارية'),
    how: [
      bi(
        'A problem of size $n$ is split into $a$ problems of size $n/b$; splitting and joining cost $n^{k} \\log^{p} n$.',
        'تُقسم مسألة حجمها $n$ إلى $a$ من المسائل حجم كل منها $n/b$، وتكلف القسمة والجمع $n^{k} \\log^{p} n$.',
      ),
      bi(
        'Change $a$ or $k$ by one and see which level of the tree decides.',
        'غيّر $a$ أو $k$ بمقدار واحد وانظر أي مستوى من الشجرة يحسم.',
      ),
    ],
    exact: with_(
      'The case is found by comparing $a$ with $b^{k}$ exactly. Case 2 includes the known extension for $p < 0$. If $n/b$ is rounded up or down to a whole number, the bound stays the same.',
      'تُحدَّد الحالة بمقارنة تامة بين $a$ و$b^{k}$. وتشمل الحالة 2 التوسعة المعروفة عندما $p < 0$. وإذا قُرّب $n/b$ إلى عدد صحيح، إلى الأعلى أو إلى الأسفل، بقي الحد نفسه.',
    ),
    presets: [
      { title: bi('Merge sort', 'الفرز بالدمج'), start: { a: '2', b: '2', k: '1', p: '0' } },
      { title: bi('Binary search', 'البحث الثنائي'), start: { a: '1', b: '2', k: '0', p: '0' } },
      { title: bi('Leaves decide', 'الأوراق تحسم'), start: { a: '7', b: '2', k: '2', p: '0' } },
      { title: bi('Root decides', 'الجذر يحسم'), start: { a: '3', b: '4', k: '1', p: '1' } },
      { title: bi('Not covered', 'غير مدعوم'), start: { a: '1', b: '1', k: '1', p: '0' } },
    ],
    View: Recurrences,
  }),
  panel<Group>({
    id: 'known',
    title: bi('Known algorithms', 'خوارزميات معروفة'),
    how: [
      bi('Choose a group and compare the columns.', 'اختر مجموعة وقارن الأعمدة.'),
      bi('The reason for each row stands below the table.', 'سبب كل صف مكتوب تحت الجدول.'),
    ],
    exact: with_(
      'These are known results for the versions named, not measurements. The average needs an assumption about the input, usually that every order is equally likely.',
      'هذه نتائج معروفة للصيغ المذكورة وليست قياسات. ويحتاج المتوسط إلى فرض عن المدخلات، وهو عادة أن كل ترتيب متساوي الاحتمال.',
    ),
    presets: GROUPS.map((g) => ({ title: g.title, start: g.id })),
    View: KnownTable,
  }),
];
