// B04: experiments and named distributions, Bayes' theorem with natural frequencies, draws from an urn as a tree.
import { useId, useMemo, useState } from 'react';
import { Rat } from '../../../core/rational.ts';
import {
  bayes,
  eventProb,
  inEvent,
  leaves,
  urnTree,
  wholeParts,
  type Branch,
  type UrnEvent,
} from '../../../labs/chance.ts';
import { rat } from '../../../labs/read.ts';
import { TableFrame } from '../../parts.tsx';
import Distributions, { type DistributionStart } from '../../viz/Distributions.tsx';
import { SERIES } from '../../viz/Plot.tsx';
import ProbabilityTool, { type ProbabilityStart } from '../../viz/ProbabilityTool.tsx';
import { bi, Choice, DataTable, FixInput, IntField, Note, panel, Text, TextField, useBi, useField } from '../kit.tsx';
import { Exactly, Item } from '../math2.tsx';

const INK = 'rgb(var(--ink))';
const SUB = 'rgb(var(--sub))';

// ---------------------------------------------------------------- Bayes
interface BayesStart {
  prior: string;
  sens: string;
  fpr: string;
}
const share = rat(0, 1);
const GROUPS = [
  bi('has it, test positive', 'مصاب والفحص إيجابي'),
  bi('has it, test negative', 'مصاب والفحص سلبي'),
  bi('does not have it, test positive', 'غير مصاب والفحص إيجابي'),
  bi('does not have it, test negative', 'غير مصاب والفحص سلبي'),
];
function Bayes({ start }: { start: BayesStart }) {
  const w = useBi();
  const prior = useField(start.prior, share);
  const sens = useField(start.sens, share);
  const fpr = useField(start.fpr, share);
  const [total, setTotal] = useState('1000');
  const all = prior.value && sens.value && fpr.value;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label={w(bi('Base rate P(D): share that has it', 'المعدل الأساسي \u2066P(D)\u2069: نسبة المصابين'))}
          f={prior}
          testId="bayes-prior"
        />
        <TextField
          label={w(
            bi(
              'Sensitivity P(+|D): found among those who have it',
              'الحساسية \u2066P(+|D)\u2069: نسبة من يكشفهم الفحص من المصابين',
            ),
          )}
          f={sens}
          testId="bayes-sens"
        />
        <TextField
          label={w(bi('False-positive rate P(+|not D)', 'معدل الإيجابي الكاذب بين غير المصابين'))}
          f={fpr}
          testId="bayes-fpr"
        />
        <Choice
          label={w(bi('People in the picture', 'عدد الأشخاص في الرسم'))}
          value={total}
          onChange={setTotal}
          testId="bayes-total"
          options={['1000', '10000'].map((id) => ({ id, title: bi(id, id) }))}
        />
      </div>
      {all ? (
        <Posterior prior={prior.value!} sens={sens.value!} fpr={fpr.value!} total={Number(total)} />
      ) : (
        <FixInput />
      )}
    </div>
  );
}
function Posterior({ prior, sens, fpr, total }: { prior: Rat; sens: Rat; fpr: Rat; total: number }) {
  const w = useBi();
  const b = bayes(prior, sens, fpr);
  const shares = [b.joint.tp, b.joint.fn, b.joint.fp, b.joint.tn];
  const people = wholeParts(shares, total);
  const rounded = shares.some((s) => !s.mul(total).isInt());
  return (
    <>
      <div className="grid gap-3 md:grid-cols-2">
        <Item title={bi('Probability of a positive test', 'احتمال أن يكون الفحص إيجابيًا')} testId="bayes-positive">
          <Exactly lhs="P(+) = P(+ \mid D)P(D) + P(+ \mid \overline{D})P(\overline{D})" r={b.positive} />
        </Item>
        <Item
          title={bi('Has it, given a positive test', 'احتمال الإصابة إذا كان الفحص إيجابيًا')}
          testId="bayes-posterior"
        >
          {b.ppv ? (
            <Exactly lhs="P(D \mid +) = \frac{P(+ \mid D)P(D)}{P(+)}" r={b.ppv} />
          ) : (
            <Text
              b={bi('Not defined: no test can be positive here.', 'غير معرَّف: لا يمكن أن يكون أي فحص إيجابيًا هنا.')}
            />
          )}
        </Item>
        <Item title={bi('Has it, given a negative test', 'احتمال الإصابة إذا كان الفحص سلبيًا')} testId="bayes-missed">
          {b.missed ? (
            <Exactly lhs="P(D \mid -) = \frac{P(- \mid D)P(D)}{P(-)}" r={b.missed} />
          ) : (
            <Text b={bi('Not defined: no test can be negative here.', 'غير معرَّف: لا يمكن أن يكون أي فحص سلبيًا هنا.')} />
          )}
        </Item>
      </div>
      <People people={people} total={total} />
      <DataTable
        label={w(bi('Natural frequencies', 'التكرارات الطبيعية'))}
        testId="bayes-table"
        ltr={false}
        head={[
          w(bi('Sign', 'العلامة')),
          w(bi('Group', 'المجموعة')),
          { title: w(bi('People', 'الأشخاص')), num: true },
          w(bi('Exact share', 'النسبة التامة')),
        ]}
        rows={GROUPS.map((g, i) => [
          <Swatch key="s" i={i} />,
          w(g),
          <bdi key="n" dir="ltr">
            {`${shares[i].mul(total).isInt() ? '' : '≈ '}${people[i]}`}
          </bdi>,
          <bdi key="x" dir="ltr">
            {shares[i].toString()}
          </bdi>,
        ])}
      />
      <Note testId="bayes-words">
        <Text
          b={bi(
            'Of {p} people with a positive test, {t} have it.',
            'عدد من كان فحصهم إيجابيًا {p}، ومنهم {t} من المصابين.',
          )}
          p={{ p: people[0] + people[2], t: people[0] }}
        />{' '}
        {rounded && (
          <Text
            b={bi(
              'Numbers with ≈ are rounded to whole people so that all groups add up to the total.',
              'الأعداد المسبوقة بالعلامة ≈ مقرّبة إلى أعداد صحيحة بحيث يبقى مجموع الفئات هو العدد الكلي.',
            )}
          />
        )}
      </Note>
    </>
  );
}
/** The four groups: full colour, dots, stripes, empty. */
const FILL = (id: string) => [SERIES[0], `url(#${id}-dots)`, `url(#${id}-lines)`, 'rgb(var(--surface))'];
const Patterns = ({ id }: { id: string }) => (
  <defs>
    <pattern id={`${id}-dots`} width="6" height="6" patternUnits="userSpaceOnUse">
      <rect width="6" height="6" fill="rgb(var(--surface))" />
      <circle cx="3" cy="3" r="1.8" fill={SERIES[0]} />
    </pattern>
    <pattern id={`${id}-lines`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="6" height="6" fill="rgb(var(--surface))" />
      <rect width="3" height="6" fill={SERIES[1]} />
    </pattern>
  </defs>
);
const useSvgId = () => useId().replace(/\W/g, '');
function Swatch({ i }: { i: number }) {
  const id = useSvgId();
  return (
    <svg width="20" height="14" aria-hidden="true">
      <Patterns id={id} />
      <rect x="0.5" y="0.5" width="19" height="13" fill={FILL(id)[i]} stroke={SUB} />
    </svg>
  );
}
function People({ people, total }: { people: number[]; total: number }) {
  const w = useBi();
  const id = useSvgId();
  const cols = total === 1000 ? 40 : 100;
  const u = 480 / cols;
  const rows = total / cols;
  // a run of cells fills a part of a row, whole rows and a part of a row
  const run = (from: number, to: number): string => {
    let d = '';
    for (let a = from; a < to;) {
      const [r, c] = [Math.floor(a / cols), a % cols];
      const whole = c === 0 && to - a >= cols;
      const n = whole ? Math.floor((to - a) / cols) * cols : Math.min(cols - c, to - a);
      d += `M${c * u},${r * u}h${(whole ? cols : n) * u}v${(whole ? n / cols : 1) * u}h${-(whole ? cols : n) * u}z`;
      a += n;
    }
    return d;
  };
  const from = people.map((_, i) => people.slice(0, i).reduce((a, b) => a + b, 0));
  return (
    <div dir="ltr">
      <svg
        viewBox={`0 0 480 ${rows * u}`}
        className="h-auto w-full max-w-xl border border-line"
        role="img"
        data-testid="bayes-people"
        aria-label={w(bi('{n} people, one square each: {l}', '{n} شخص، ولكل شخص مربع: {l}'), {
          n: total,
          l: people.map((p, i) => `${w(GROUPS[i])} ${p}`).join('; '),
        })}
      >
        <Patterns id={id} />
        {people.map((p, i) => p > 0 && <path key={i} d={run(from[i], from[i] + p)} fill={FILL(id)[i]} />)}
        <path
          d={
            Array.from({ length: cols - 1 }, (_, i) => `M${(i + 1) * u},0V${rows * u}`).join('') +
            Array.from({ length: rows - 1 }, (_, i) => `M0,${(i + 1) * u}H480`).join('')
          }
          stroke="rgb(var(--line))"
          strokeWidth={0.6}
        />
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------- the urn
interface UrnStart {
  counts: number[];
  stages: string;
  replace: string;
}
const COLOURS = [
  { sign: 'R', name: bi('red', 'حمراء') },
  { sign: 'G', name: bi('green', 'خضراء') },
  { sign: 'B', name: bi('blue', 'زرقاء') },
];
type EventKind = UrnEvent['k'];
function Urn({ start }: { start: UrnStart }) {
  const w = useBi();
  const [counts, setCounts] = useState(start.counts);
  const [stages, setStages] = useState(start.stages);
  const [replace, setReplace] = useState(start.replace);
  const [kind, setKind] = useState<EventKind>('exactly');
  const [colour, setColour] = useState('0');
  const [m, setM] = useState('1');
  const balls = counts.reduce((a, b) => a + b, 0);
  const n = Number(stages);
  const enough = balls > 0 && (replace === 'yes' || balls >= n);
  const counted = kind === 'exactly' || kind === 'atLeast';
  const event: UrnEvent = counted ? { k: kind, colour: Number(colour), m: Math.min(Number(m), n) } : { k: kind };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-4">
        {COLOURS.map((c, i) => (
          <IntField
            key={c.sign}
            label={w(bi('{s}: {c} balls', '{s}: كرات {c}'), { s: c.sign, c: w(c.name) })}
            value={counts[i]}
            onChange={(v) => setCounts(counts.map((x, k) => (k === i ? v : x)))}
            lo={0}
            hi={20}
            testId={`urn-${c.sign}`}
          />
        ))}
        <Choice
          label={w(bi('Draws', 'عدد السحبات'))}
          value={stages}
          onChange={setStages}
          testId="urn-stages"
          options={['2', '3'].map((id) => ({ id, title: bi(id, id) }))}
        />
        <Choice
          label={w(bi('After each draw', 'بعد كل سحبة'))}
          value={replace}
          onChange={setReplace}
          testId="urn-replace"
          options={[
            { id: 'no', title: bi('the ball stays out (without replacement)', 'لا تُعاد الكرة (دون إرجاع)') },
            { id: 'yes', title: bi('the ball goes back (with replacement)', 'تُعاد الكرة (مع الإرجاع)') },
          ]}
        />
      </div>
      <div className="flex flex-wrap gap-4">
        <Choice
          label={w(bi('Event', 'الحدث'))}
          value={kind}
          onChange={setKind}
          testId="urn-event"
          options={[
            { id: 'exactly', title: bi('exactly this many of a colour', 'هذا العدد تمامًا من لون واحد') },
            { id: 'atLeast', title: bi('at least this many of a colour', 'هذا العدد على الأقل من لون واحد') },
            { id: 'same', title: bi('all drawn balls have the same colour', 'كل الكرات المسحوبة من لون واحد') },
            { id: 'different', title: bi('all drawn balls differ in colour', 'ألوان الكرات المسحوبة كلها مختلفة') },
          ]}
        />
        {counted && (
          <>
            <Choice
              label={w(bi('Colour', 'اللون'))}
              value={colour}
              onChange={setColour}
              testId="urn-colour"
              options={COLOURS.map((c, i) => ({ id: String(i), title: c.name }))}
            />
            <Choice
              label={w(bi('Number', 'العدد'))}
              value={String(event.k === 'exactly' || event.k === 'atLeast' ? event.m : 0)}
              onChange={setM}
              testId="urn-m"
              options={Array.from({ length: n + 1 }, (_, i) => ({ id: String(i), title: bi(String(i), String(i)) }))}
            />
          </>
        )}
      </div>
      {enough ? (
        <Tree counts={counts} n={n} replace={replace === 'yes'} event={event} />
      ) : (
        <p role="status" className="text-sm text-sub" data-testid="urn-empty">
          <Text
            b={bi(
              'The urn holds too few balls for these draws. Put in more balls. If it is not empty, you can also draw with replacement.',
              'لا تكفي كرات الوعاء لهذه السحبات. أضف كرات، أو اسحب مع الإرجاع إن لم يكن الوعاء فارغًا.',
            )}
          />
        </p>
      )}
    </div>
  );
}
const ROW = 30;
function Tree({ counts, n, replace, event }: { counts: number[]; n: number; replace: boolean; event: UrnEvent }) {
  const w = useBi();
  const tree = useMemo(() => urnTree(counts, n, replace), [counts, n, replace]);
  const paths = leaves(tree);
  const good = paths.filter((p) => inEvent(p.drawn, event));
  const name = (b: Branch) => b.drawn.map((c) => COLOURS[c].sign).join('');
  const H = paths.length * ROW + 8;
  const COL = n === 3 ? 84 : 118; // three stages still fit a phone
  const parts: { b: Branch; x: number; y: number; px: number; py: number; on: boolean }[] = [];
  let row = 0;
  const place = (b: Branch, depth: number): number => {
    const x = 16 + depth * COL;
    const at = parts.length;
    parts.push({ b, x, y: 0, px: x - COL, py: 0, on: leaves([b]).some((l) => inEvent(l.drawn, event)) });
    const ys = b.next.map((c) => ({ i: parts.length, y: place(c, depth + 1) }));
    const y = ys.length ? (ys[0].y + ys[ys.length - 1].y) / 2 : row++ * ROW + ROW / 2 + 4;
    for (const c of ys) parts[c.i].py = y;
    parts[at].y = y;
    return y;
  };
  const roots = tree.map((b) => ({ i: parts.length, y: place(b, 1) }));
  const rootY = (roots[0].y + roots[roots.length - 1].y) / 2;
  for (const r of roots) parts[r.i].py = rootY;
  const p = eventProb(tree, event);
  const sum = good.map((b) => b.path.tex()).join(' + ');
  const label = w(
    bi(
      'Probability tree with {n} paths; the table lists every path.',
      'شجرة احتمالات فيها {n} مسارًا، والجدول يعرض كل مسار.',
    ),
    {
      n: paths.length,
    },
  );
  return (
    <>
      <Item title={bi('Probability of the event', 'احتمال الحدث')} testId="urn-prob">
        <Exactly lhs={good.length > 1 && good.length < 5 && sum.length < 90 ? `P = ${sum}` : 'P'} r={p} />
      </Item>
      <TableFrame label={label}>
        <svg
          width={16 + n * COL + 60}
          height={H}
          viewBox={`0 0 ${16 + n * COL + 60} ${H}`}
          direction="ltr"
          role="img"
          aria-label={label}
          data-testid="urn-tree"
        >
          {parts.map((q, i) => (
            <line
              key={i}
              x1={q.px}
              y1={q.py}
              x2={q.x}
              y2={q.y}
              stroke={q.on ? SERIES[0] : SUB}
              strokeWidth={q.on ? 2.5 : 1}
              strokeDasharray={q.on ? '' : '3 3'}
            />
          ))}
          {parts.map((q, i) => {
            // the fraction stands on its branch, near the end where the branches are apart
            const [x, y] = [q.px + (q.x - q.px) * 0.66, q.py + (q.y - q.py) * 0.66];
            const s = q.b.p.toString();
            return (
              <g key={i} fontSize={12} textAnchor="middle" fill={INK}>
                <rect
                  x={x - s.length * 3.7 - 2}
                  y={y - 8}
                  width={s.length * 7.4 + 4}
                  height={16}
                  fill="rgb(var(--surface))"
                />
                <text x={x} y={y + 4}>
                  {s}
                </text>
                <circle
                  cx={q.x}
                  cy={q.y}
                  r={10}
                  fill="rgb(var(--surface))"
                  stroke={q.on ? SERIES[0] : SUB}
                  strokeWidth={q.on ? 2.5 : 1}
                />
                <text x={q.x} y={q.y + 4} fontWeight={600}>
                  {COLOURS[q.b.colour].sign}
                </text>
                {!q.b.next.length && inEvent(q.b.drawn, event) && (
                  <text x={q.x + 24} y={q.y + 5} fontSize={15}>
                    ✓
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </TableFrame>
      <DataTable
        label={w(bi('All paths', 'كل المسارات'))}
        testId="urn-paths"
        mark={(i) => good.includes(paths[i])}
        head={[
          w(bi('Path', 'المسار')),
          w(bi('Product of the branches', 'حاصل ضرب الفروع')),
          { title: w(bi('Probability', 'الاحتمال')), num: true },
          w(bi('In the event', 'ضمن الحدث')),
        ]}
        rows={paths.map((b) => [
          name(b),
          factors(tree, b).join(' · '),
          b.path.toString(),
          good.includes(b) ? '✓' : '–',
        ])}
      />
      <Note>
        <Text
          b={bi(
            'Multiply along a path, add over the paths of the event (✓). All paths together give $1$.',
            'اضرب على طول المسار، ثم اجمع مسارات الحدث (✓). ومجموع كل المسارات $1$.',
          )}
        />
      </Note>
    </>
  );
}
function factors(tree: Branch[], leaf: Branch): string[] {
  let level = tree;
  return leaf.drawn.map((c) => {
    const b = level.find((x) => x.colour === c)!;
    level = b.next;
    return b.p.toString();
  });
}

export default [
  panel<ProbabilityStart>({
    id: 'dice',
    title: bi('Dice and coins', 'النرد والنقود'),
    how: [
      bi(
        'Choose an experiment. Bars show the simulation, lines the exact probabilities.',
        'اختر تجربة. تبيّن الأعمدة نتائج المحاكاة، والخطوط الاحتمالات التامة.',
      ),
      bi(
        'Raise the number of trials and watch the bars approach the lines.',
        'زد عدد المحاولات وراقب اقتراب الأعمدة من الخطوط.',
      ),
    ],
    exact: bi(
      'Probabilities, mean and variance of the theory are exact fractions. Bars and observed values are simulated with a seed.',
      'الاحتمالات والمتوسط والتباين النظرية كسور تامة. أما الأعمدة والقيم المشاهدة فمن محاكاة ببذرة محددة.',
    ),
    presets: [
      { title: bi('Two dice', 'حجرا نرد'), start: { kind: 'dice', count: 2, k: 9 } },
      { title: bi('First die known', 'الحجر الأول معلوم'), start: { kind: 'dice', count: 2, k: 9, given: 5 } },
      { title: bi('Ten coins', 'عشر قطع نقود'), start: { kind: 'coins', count: 10, k: 6 } },
    ],
    View: ProbabilityTool,
  }),
  panel<DistributionStart>({
    id: 'distributions',
    title: bi('Distributions', 'التوزيعات'),
    how: [
      bi(
        'Choose a distribution and an interval; its probability is the shaded part.',
        'اختر توزيعًا وفترة، واحتمالها هو الجزء المظلل.',
      ),
    ],
    exact: bi(
      'Binomial, geometric and uniform probabilities are exact fractions; Poisson and normal values are rounded.',
      'احتمالات التوزيع ذي الحدين والهندسي والمنتظم كسور تامة، أما قيم توزيع بواسون والتوزيع الطبيعي فمقرّبة.',
    ),
    presets: [
      { title: bi('Binomial', 'ذو الحدين'), start: { kind: 'binomial', n: 12, p: [1, 6], range: [0, 2] } },
      { title: bi('Geometric', 'هندسي'), start: { kind: 'geometric', p: [1, 4], range: [1, 4] } },
      { title: bi('Poisson', 'بواسون'), start: { kind: 'poisson', lambda: 4, range: [0, 3] } },
      { title: bi('Normal', 'طبيعي'), start: { kind: 'normal', mu: 100, sigma: 15, range: [85, 115] } },
    ],
    View: Distributions,
  }),
  panel<BayesStart>({
    id: 'bayes',
    title: bi('Bayes', 'مبرهنة بايز'),
    how: [
      bi(
        'Give the three shares as fractions or decimals. $D$ means that a person has the illness, + that the test is positive.',
        'اكتب النسب الثلاث كسورًا أو أعدادًا عشرية. يعني $D$ أن الشخص مصاب بالمرض، وتعني + أن الفحص إيجابي.',
      ),
      bi(
        'Make the illness rarer and leave the test as it is: what does a positive test still say?',
        'اجعل المرض أندر واترك الفحص كما هو: ماذا يبقى من دلالة الفحص الإيجابي؟',
      ),
    ],
    exact: bi(
      'All probabilities are exact fractions. The numbers of people are expected values, rounded to whole people where necessary.',
      'كل الاحتمالات كسور تامة. أما أعداد الأشخاص فقيم متوقعة تُقرَّب إلى أعداد صحيحة عند الحاجة.',
    ),
    presets: [
      { title: bi('Rare illness', 'مرض نادر'), start: { prior: '1/100', sens: '9/10', fpr: '5/100' } },
      { title: bi('Common illness', 'مرض شائع'), start: { prior: '3/10', sens: '9/10', fpr: '5/100' } },
      { title: bi('No false alarm', 'بلا إنذار كاذب'), start: { prior: '1/50', sens: '4/5', fpr: '0' } },
      { title: bi('Useless test', 'فحص بلا فائدة'), start: { prior: '1/5', sens: '1/2', fpr: '1/2' } },
    ],
    View: Bayes,
  }),
  panel<UrnStart>({
    id: 'tree',
    title: bi('Tree', 'شجرة الاحتمالات'),
    how: [
      bi(
        'Balls are drawn one after another from an urn. Each branch carries its probability after the draws before it.',
        'تُسحب الكرات من وعاء واحدة بعد أخرى. وعلى كل فرع احتماله بعد السحبات السابقة.',
      ),
      bi('Compare drawing with and without replacement.', 'قارن السحب مع الإرجاع بالسحب دون إرجاع.'),
    ],
    exact: bi('All probabilities are exact fractions.', 'كل الاحتمالات كسور تامة.'),
    presets: [
      { title: bi('Two draws', 'سحبتان'), start: { counts: [3, 2, 0], stages: '2', replace: 'no' } },
      { title: bi('With replacement', 'مع الإرجاع'), start: { counts: [3, 2, 0], stages: '2', replace: 'yes' } },
      { title: bi('Three colours', 'ثلاثة ألوان'), start: { counts: [4, 3, 2], stages: '2', replace: 'no' } },
      { title: bi('Three draws', 'ثلاث سحبات'), start: { counts: [2, 4, 0], stages: '3', replace: 'no' } },
    ],
    View: Urn,
  }),
];
