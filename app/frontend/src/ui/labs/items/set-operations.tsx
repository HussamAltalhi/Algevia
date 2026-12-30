// E08: set expressions step by step, their region in the Venn diagram, and the equality of two expressions.
import { useId } from 'react';
import {
  differ,
  elementList,
  exprTex,
  MAX_ELEMENTS,
  NAMES,
  names,
  optional,
  outsideU,
  regionOfElement,
  regionsOf,
  regionText,
  setExpr,
  solveSets,
  universeOf,
  usesUniverse,
  type Given,
  type Name,
  type SetExpr,
} from '../../../labs/sets.ts';
import type { Bi } from '../../../learn/types.ts';
import { MathTex } from '../../math.tsx';
import { Alert } from '../../parts.tsx';
import { SERIES } from '../../viz/Plot.tsx';
import {
  bi,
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
  type FieldState,
} from '../kit.tsx';
import { Item, Key, useInsert } from '../math2.tsx';

const INK = 'rgb(var(--ink))';
const SUB = 'rgb(var(--sub))';
const universe = optional(elementList);

// ---------------------------------------------------------------- shared parts
const KEYS: { put: string; name?: Bi }[] = [
  { put: 'A' },
  { put: 'B' },
  { put: 'C' },
  { put: 'U', name: bi('Universal set', 'المجموعة الشاملة') },
  { put: '∅', name: bi('Empty set', 'المجموعة الخالية') },
  { put: '∪', name: bi('Union', 'الاتحاد') },
  { put: '∩', name: bi('Intersection', 'التقاطع') },
  { put: '∖', name: bi('Difference', 'الفرق') },
  { put: '△', name: bi('Symmetric difference', 'الفرق التماثلي') },
  { put: '′', name: bi('Complement', 'المتممة') },
  { put: '(', name: bi('Opening bracket', 'قوس فتح') },
  { put: ')', name: bi('Closing bracket', 'قوس إغلاق') },
];
function ExprField({ label, f, testId }: { label: Bi; f: FieldState<SetExpr>; testId: string }) {
  const w = useBi();
  const { box, insert } = useInsert(f);
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div ref={box}>
        <TextField label={w(label)} f={f} testId={testId} />
      </div>
      <div
        className="flex flex-wrap gap-1"
        dir="ltr"
        role="group"
        aria-label={w(bi('Insert into the expression', 'أدرج في التعبير'))}
      >
        {KEYS.map((k) => (
          <Key key={k.put} label={k.name && w(k.name)} onClick={() => insert(k.put)} testId={`${testId}-${k.put}`}>
            {k.put}
          </Key>
        ))}
      </div>
    </div>
  );
}
function SetText({ xs }: { xs: string[] }) {
  return (
    <span dir="ltr" className="break-words font-mono text-sm">
      {xs.length ? (
        <>
          {'{'}
          {xs.map((x, i) => (
            <span key={x}>
              {i > 0 && ', '}
              <bdi>{x}</bdi>
            </span>
          ))}
          {'}'}
        </>
      ) : (
        '∅'
      )}
    </span>
  );
}
const shownIn = (...es: SetExpr[]): Name[] => NAMES.filter((n) => es.some((e) => names(e).has(n)));
/** The regions of the drawing: only the drawn sets decide. */
const regionsFor = (shown: Name[]) =>
  Array.from({ length: 8 }, (_, r) => r).filter((r) => NAMES.every((n, i) => shown.includes(n) || !(r & (1 << i))));
const words = (r: number, shown: Name[]): Bi => (shown.length ? regionText(r, shown) : bi('all of U', 'كل المجموعة U'));

/** Circles, their names and the middle of every region, by the number of drawn sets. Bit i of a key is circle i. */
const LAYOUT: { circles: [number, number, number][]; tags: [number, number][]; mid: [number, number][] }[] = [
  { circles: [], tags: [], mid: [[150, 130]] },
  {
    circles: [[150, 130, 78]],
    tags: [[68, 72]],
    mid: [
      [34, 226],
      [150, 130],
    ],
  },
  {
    circles: [
      [108, 130, 76],
      [192, 130, 76],
    ],
    tags: [
      [42, 68],
      [258, 68],
    ],
    mid: [
      [34, 230],
      [72, 130],
      [228, 130],
      [150, 130],
    ],
  },
  {
    circles: [
      [112, 98, 68],
      [188, 98, 68],
      [150, 164, 68],
    ],
    tags: [
      [42, 52],
      [258, 52],
      [226, 212],
    ],
    mid: [
      [34, 230],
      [82, 82],
      [218, 82],
      [150, 68],
      [150, 204],
      [104, 142],
      [196, 142],
      [150, 120],
    ],
  },
];
function Venn({
  shown,
  regions,
  count,
  label,
  testId,
}: {
  shown: Name[];
  regions: number[];
  count?: (r: number) => number;
  label: string;
  testId: string;
}) {
  const id = useId().replace(/\W/g, '');
  const { circles, tags, mid } = LAYOUT[shown.length];
  // region r is over A, B, C; key is the same over the drawn circles
  const keyOf = (r: number) => shown.reduce((k, n, i) => k | (r & (1 << NAMES.indexOf(n)) ? 1 << i : 0), 0);
  const area = (r: number) =>
    circles.reduce(
      (inner, _, i) => (
        <g {...(keyOf(r) & (1 << i) ? { clipPath: `url(#${id}-in${i})` } : { mask: `url(#${id}-out${i})` })}>{inner}</g>
      ),
      <rect x="4" y="4" width="292" height="252" fill={`url(#${id}-hatch)`} />,
    );
  return (
    <div dir="ltr" className="w-full max-w-sm">
      <svg
        viewBox="0 0 300 260"
        className="h-auto w-full"
        role="img"
        aria-label={label}
        data-testid={testId}
        data-regions={regions.join()}
      >
        <defs>
          <pattern id={`${id}-hatch`} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" fill={SERIES[0]} opacity="0.22" />
            <rect width="2.5" height="8" fill={SERIES[0]} />
          </pattern>
          {circles.map(([cx, cy, r], i) => (
            <g key={i}>
              <clipPath id={`${id}-in${i}`}>
                <circle cx={cx} cy={cy} r={r} />
              </clipPath>
              <mask id={`${id}-out${i}`} maskUnits="userSpaceOnUse" x="0" y="0" width="300" height="260">
                <rect width="300" height="260" fill="white" />
                <circle cx={cx} cy={cy} r={r} fill="black" />
              </mask>
            </g>
          ))}
        </defs>
        {regions.map((r) => (
          <g key={r}>{area(r)}</g>
        ))}
        <rect x="4" y="4" width="292" height="252" fill="none" stroke={SUB} strokeWidth="1.5" />
        {circles.map(([cx, cy, r], i) => (
          <circle key={i} cx={cx} cy={cy} r={r} fill="none" stroke={INK} strokeWidth="2" />
        ))}
        <g
          fill={INK}
          textAnchor="middle"
          stroke="rgb(var(--surface))"
          strokeWidth="5"
          paintOrder="stroke"
          strokeLinejoin="round"
        >
          <text x="282" y="26" fontSize="16" fill={SUB}>
            U
          </text>
          {tags.map(([x, y], i) => (
            <text key={i} x={x} y={y + 6} fontSize="19" fontWeight="700">
              {shown[i]}
            </text>
          ))}
          {count &&
            regionsFor(shown).map((r) => (
              <text key={r} x={mid[keyOf(r)][0]} y={mid[keyOf(r)][1] + 5} fontSize="16">
                {count(r)}
              </text>
            ))}
        </g>
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------- one expression
interface CalcStart {
  A: string;
  B: string;
  C: string;
  U: string;
  e: string;
}
function Calculate({ start }: { start: CalcStart }) {
  const w = useBi();
  const A = useField(start.A, elementList);
  const B = useField(start.B, elementList);
  const C = useField(start.C, elementList);
  const U = useField(start.U, universe);
  const e = useField(start.e, setExpr);
  const ready = A.value && B.value && C.value && !U.problem && e.value;
  const g: Given | null = ready ? { A: A.value!, B: B.value!, C: C.value!, U: U.value } : null;
  const lost = g ? outsideU(g) : [];
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="A" f={A} testId="set-A" />
        <TextField label="B" f={B} testId="set-B" />
        <TextField label="C" f={C} testId="set-C" />
        <TextField
          label={w(bi('Universal set U (may stay empty)', 'المجموعة الشاملة U (يمكن تركها فارغة)'))}
          f={U}
          testId="set-U"
        />
      </div>
      <ExprField label={bi('Expression', 'التعبير')} f={e} testId="set-expr" />
      {!g ? (
        <FixInput />
      ) : lost.length ? (
        <Alert tone="warning" testId="set-outside">
          <Text b={bi('These elements are missing in $U$:', 'هذه العناصر غير موجودة في $U$:')} /> <SetText xs={lost} />
        </Alert>
      ) : (
        <Solution e={e.value!} g={g} />
      )}
    </div>
  );
}
function Solution({ e, g }: { e: SetExpr; g: Given }) {
  const w = useBi();
  const { result, steps } = solveSets(e, g);
  const u = universeOf(g);
  const shown = shownIn(e);
  const all = regionsFor(shown);
  const inside = regionsOf(e);
  const mask = shown.reduce((m, n) => m | (1 << NAMES.indexOf(n)), 0);
  const of = (r: number) => u.filter((x) => (regionOfElement(g, x) & mask) === r);
  const hatched = all.filter((r) => inside.includes(r));
  const list = hatched.map((r) => w(words(r, shown))).join('; ');
  return (
    <>
      <div className="min-w-0 text-sm">
        <span className="text-sub">{w(bi('Read as', 'قُرئ التعبير هكذا'))}</span> <MathTex tex={exprTex(e)} />
      </div>
      <Item title={bi('Result', 'النتيجة')} testId="set-result">
        <SetText xs={result} /> <CopyBtn text={result.length ? `{${result.join(', ')}}` : '∅'} testId="set-copy" />
      </Item>
      <Item title={bi('Number of elements', 'عدد العناصر')} testId="set-size">
        <MathTex tex={String(result.length)} />
      </Item>
      {!g.U && usesUniverse(e) && (
        <Note testId="set-default">
          <Text
            b={bi(
              'No universal set is given, so $U$ consists of all elements of $A$, $B$ and $C$:',
              'لم تُكتب مجموعة شاملة، ولذلك تتكون $U$ من كل عناصر $A$ و$B$ و$C$:',
            )}
          />{' '}
          <SetText xs={u} />
        </Note>
      )}
      {steps.length > 0 && (
        <StepPlayer key={steps.map((s) => s.tex).join()} count={steps.length}>
          {(i) => (
            <DataTable
              label={w(bi('Steps', 'الخطوات'))}
              testId="set-steps"
              mark={(k) => k === i}
              head={[w(bi('Part', 'الجزء')), w(bi('Elements', 'العناصر'))]}
              rows={steps
                .slice(0, i + 1)
                .map((s) => [<MathTex key="e" tex={s.tex} />, <SetText key="v" xs={s.value} />])}
            />
          )}
        </StepPlayer>
      )}
      <Venn
        shown={shown}
        regions={hatched}
        count={(r) => of(r).length}
        testId="venn"
        label={w(bi('Venn diagram. Hatched: {l}.', 'مخطط فن. الجزء المخطط: {l}.'), {
          l: list || w(bi('nothing', 'لا شيء')),
        })}
      />
      <Note>
        <Text
          b={bi(
            'The hatched part belongs to the expression. The numbers count the elements in each region.',
            'الجزء المخطط هو ما يعنيه التعبير، والأعداد هي عدد العناصر في كل منطقة.',
          )}
        />
      </Note>
      <DataTable
        label={w(bi('Regions', 'المناطق'))}
        testId="set-regions"
        ltr={false}
        mark={(k) => hatched.includes(all[k])}
        head={[w(bi('Region', 'المنطقة')), w(bi('Elements', 'العناصر')), w(bi('In the result', 'ضمن النتيجة'))]}
        rows={all.map((r) => [
          w(words(r, shown)),
          <SetText key="x" xs={of(r)} />,
          w(hatched.includes(r) ? bi('yes', 'نعم') : bi('no', 'لا')),
        ])}
      />
    </>
  );
}

// ---------------------------------------------------------------- two expressions
function Equal({ start }: { start: { l: string; r: string } }) {
  const l = useField(start.l, setExpr);
  const r = useField(start.r, setExpr);
  return (
    <div className="flex flex-col gap-4">
      <ExprField label={bi('First expression', 'التعبير الأول')} f={l} testId="eq-left" />
      <ExprField label={bi('Second expression', 'التعبير الثاني')} f={r} testId="eq-right" />
      {l.value && r.value ? <Verdict l={l.value} r={r.value} /> : <FixInput />}
    </div>
  );
}
function Verdict({ l, r }: { l: SetExpr; r: SetExpr }) {
  const w = useBi();
  const shown = shownIn(l, r);
  const all = regionsFor(shown);
  const [x, y] = [regionsOf(l), regionsOf(r)];
  const apart = differ(l, r).filter((k) => all.includes(k));
  const sides = [
    { e: l, on: all.filter((k) => x.includes(k)), id: 'eq-venn-left' },
    { e: r, on: all.filter((k) => y.includes(k)), id: 'eq-venn-right' },
  ];
  // the smallest counterexample: one element, placed in the first region that tells the expressions apart
  const at = (n: Name) => (apart[0] & (1 << NAMES.indexOf(n)) ? ['1'] : []);
  const g: Given = { A: at('A'), B: at('B'), C: at('C'), U: ['1'] };
  return (
    <>
      <Result label={w(bi('Comparison', 'المقارنة'))} kind="exact" testId="eq-verdict">
        <MathTex tex={`${exprTex(l)} ${apart.length ? '\\ne' : '='} ${exprTex(r)}`} />{' '}
        <span className="text-sm">
          {w(
            apart.length
              ? bi('not equal in general', 'غير متساويتين بوجه عام')
              : bi('equal for all sets', 'متساويتان مهما كانت المجموعات'),
          )}
        </span>
      </Result>
      <div className="grid gap-4 sm:grid-cols-2">
        {sides.map((s) => (
          <figure key={s.id} className="flex min-w-0 flex-col gap-2">
            <figcaption>
              <MathTex tex={exprTex(s.e)} />
            </figcaption>
            <Venn
              shown={shown}
              regions={s.on}
              testId={s.id}
              label={w(bi('Venn diagram. Hatched: {l}.', 'مخطط فن. الجزء المخطط: {l}.'), {
                l: s.on.map((k) => w(words(k, shown))).join('; ') || w(bi('nothing', 'لا شيء')),
              })}
            />
          </figure>
        ))}
      </div>
      <DataTable
        label={w(bi('Regions of both expressions', 'مناطق التعبيرين'))}
        testId="eq-regions"
        ltr={false}
        mark={(k) => apart.includes(all[k])}
        head={[
          w(bi('Region', 'المنطقة')),
          w(bi('First', 'الأولى')),
          w(bi('Second', 'الثانية')),
          w(bi('Comparison', 'المقارنة')),
        ]}
        rows={all.map((k) => [
          w(words(k, shown)),
          ...[x, y].map((z) => w(z.includes(k) ? bi('yes', 'نعم') : bi('no', 'لا'))),
          w(apart.includes(k) ? bi('differs', 'مختلفة') : bi('same', 'متطابقة')),
        ])}
      />
      {apart.length > 0 && (
        <Note testId="eq-example">
          <Text
            b={bi(
              'An example with $U = \\{1\\}$ in which they differ:',
              'مثال يختلف فيه التعبيران، وفيه $U = \\{1\\}$:',
            )}
          />{' '}
          {shown.map((n) => (
            <span key={n} dir="ltr" className="me-3 inline-block">
              <MathTex tex={`${n} = ${g[n].length ? '\\{1\\}' : '\\varnothing'}`} />
            </span>
          ))}{' '}
          <Text b={bi('The first gives', 'تعطي الأولى')} /> <SetText xs={solveSets(l, g).result} />
          <Text b={bi(', the second', '، والثانية')} /> <SetText xs={solveSets(r, g).result} />.
        </Note>
      )}
    </>
  );
}

export default [
  panel<CalcStart>({
    id: 'calculate',
    title: bi('Calculate', 'حساب'),
    how: [
      bi(
        `Write the elements with commas or spaces: numbers or short words, at most ${MAX_ELEMENTS} in a set.`,
        `اكتب العناصر وبينها فواصل أو مسافات: أعداد أو كلمات قصيرة، وبحد أقصى ${MAX_ELEMENTS} عنصرًا في المجموعة.`,
      ),
      bi(
        "Use the buttons or type words: union, intersect, minus, xor, not. $A'$ comes first, then $\\cap$, then the others from left to right; brackets change the order. This order is the rule of this tool; the lessons always write the brackets.",
        "استعمل الأزرار أو اكتب الكلمات: اتحاد، تقاطع، فرق، متممة. وللفرق التماثلي استعمل الزر △ أو الكلمة xor. تُحسب $A'$ أولًا ثم $\\cap$ ثم بقية العمليات من اليسار إلى اليمين، وتغيّر الأقواس هذا الترتيب. وهذا الترتيب قاعدة هذه الأداة، أما الدروس فتكتب الأقواس دائمًا.",
      ),
    ],
    exact: bi(
      'Exact. Equal numbers such as 2, 4/2 and 2.0 are one element.',
      'النتيجة تامة. والأعداد المتساوية مثل 2 و4/2 و2.0 عنصر واحد.',
    ),
    presets: [
      {
        title: bi('Three sets', 'ثلاث مجموعات'),
        start: {
          A: '1, 2, 3, 4, 5',
          B: '4, 5, 6, 7',
          C: '2, 5, 7, 9',
          U: '1, 2, 3, 4, 5, 6, 7, 8, 9, 10',
          e: '(A ∪ B) ∖ C',
        },
      },
      {
        title: bi('Complement', 'المتممة'),
        start: { A: '2, 4, 6, 8', B: '3, 6, 9', C: '', U: '1, 2, 3, 4, 5, 6, 7, 8, 9, 10', e: '(A ∪ B)′' },
      },
      {
        title: bi('Words', 'كلمات'),
        start: { A: 'red, blue, green', B: 'blue, yellow', C: '', U: '', e: 'A △ B' },
      },
      {
        title: bi('Order of operations', 'ترتيب العمليات'),
        start: { A: '1, 2', B: '2, 3', C: '3, 4', U: '', e: 'A ∪ B ∩ C' },
      },
    ],
    View: Calculate,
  }),
  panel<{ l: string; r: string }>({
    id: 'equal',
    title: bi('Compare', 'مقارنة تعبيرين'),
    how: [
      bi(
        'Two expressions are equal for all sets exactly when they cover the same regions of the diagram.',
        'يتساوى تعبيران مهما كانت المجموعات إذا غطّيا المناطق نفسها من المخطط، وفي هذه الحالة فقط.',
      ),
      bi('Where they differ, a small example shows it.', 'وعند الاختلاف يبيّنه مثال صغير.'),
    ],
    exact: bi(
      'All regions are compared (up to 8), so the answer is a proof and not a sample.',
      'تُقارن كل المناطق (8 على الأكثر)، ولذلك فالجواب برهان وليس تجربة على أمثلة.',
    ),
    presets: [
      { title: bi('De Morgan', 'قانون دي مورغان'), start: { l: '(A ∪ B)′', r: 'A′ ∩ B′' } },
      { title: bi('A common mistake', 'خطأ شائع'), start: { l: '(A ∩ B)′', r: 'A′ ∩ B′' } },
      { title: bi('Distributive law', 'قانون التوزيع'), start: { l: 'A ∩ (B ∪ C)', r: '(A ∩ B) ∪ (A ∩ C)' } },
      { title: bi('Moving brackets', 'نقل الأقواس'), start: { l: '(A ∖ B) ∖ C', r: 'A ∖ (B ∖ C)' } },
    ],
    View: Equal,
  }),
];
