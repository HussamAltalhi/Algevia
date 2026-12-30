// B05: sorting, searching and graph algorithms step by step, with the line of the pseudocode that causes each step.
import { useMemo, useState } from 'react';
import {
  isSorted,
  MAX_SORT,
  PSEUDO,
  SEARCH_PSEUDO,
  searchTrace,
  sortTrace,
  type SearchId,
  type SortId,
  type SortKind,
  type SortStep,
} from '../../../labs/sorting.ts';
import { graphTrace, GRAPH_PSEUDO, type GraphAlgo, type GraphStep } from '../../../labs/graphs.ts';
import { int, intList, latinDigits, ok, say, type Reader } from '../../../labs/read.ts';
import type { Bi } from '../../../learn/types.ts';
import { GraphError, parseGraph, type Graph } from '../../../viz/models.ts';
import { Btn, Field, Select } from '../../kit.tsx';
import { MathTex } from '../../math.tsx';
import { Alert } from '../../parts.tsx';
import { GraphDrawing } from '../../viz/GraphDrawing.tsx';
import { Pseudo, Verdict } from '../cs1.tsx';
import {
  bi,
  Cells,
  Choice,
  DataTable,
  FixInput,
  Note,
  panel,
  StepPlayer,
  Text,
  TextField,
  useBi,
  useField,
} from '../kit.tsx';

// ---------------------------------------------------------------- sorting
const SORTS: { id: SortId; title: Bi }[] = [
  { id: 'bubble', title: bi('Bubble sort', 'فرز الفقاعات') },
  { id: 'insertion', title: bi('Insertion sort', 'فرز الإدراج') },
  { id: 'selection', title: bi('Selection sort', 'فرز الاختيار') },
  { id: 'merge', title: bi('Merge sort', 'الفرز بالدمج') },
  { id: 'quick', title: bi('Quicksort', 'الفرز السريع') },
  { id: 'heap', title: bi('Heapsort', 'فرز الكومة') },
];
const SAY: Record<SortKind, Bi> = {
  start: bi('The numbers as entered.', 'الأعداد كما أُدخلت.'),
  compare: bi('Compare positions ${i}$ and ${j}$: ${x} {r} {y}$.', 'قارن الموضعين ${i}$ و${j}$: ${x} {r} {y}$.'),
  compareKey: bi(
    'Compare position ${i}$ with the element taken out: ${x} {r} {y}$.',
    'قارن الموضع ${i}$ بالعنصر المأخوذ: ${x} {r} {y}$.',
  ),
  comparePivot: bi(
    'Compare position ${i}$ with the pivot: ${x} {r} {y}$.',
    'قارن الموضع ${i}$ بالمحور: ${x} {r} {y}$.',
  ),
  compareMerge: bi(
    'Compare the next elements of the two halves: ${x} {r} {y}$.',
    'قارن العنصرين التاليين من النصفين: ${x} {r} {y}$.',
  ),
  swap: bi('Swap positions ${i}$ and ${j}$.', 'بدّل الموضعين ${i}$ و${j}$.'),
  shift: bi(
    '${x}$ is larger: shift it from position ${i}$ to ${j}$.',
    'العدد ${x}$ أكبر: أزحه من الموضع ${i}$ إلى ${j}$.',
  ),
  write: bi('Write ${x}$ from half `{from}` to position ${k}$.', 'اكتب ${x}$ من النصف `{from}` في الموضع ${k}$.'),
  take: bi('Take out ${x}$ from position ${i}$.', 'خذ ${x}$ من الموضع ${i}$.'),
  place: bi('Put ${x}$ into position ${i}$. Shifts needed: ${s}$.', 'ضع ${x}$ في الموضع ${i}$. عدد الإزاحات: ${s}$.'),
  min: bi('Position ${i}$ holds the smallest element so far, ${x}$.', 'في الموضع ${i}$ أصغر عنصر حتى الآن، وهو ${x}$.'),
  inPlace: bi(
    'The smallest element of the rest, ${x}$, already stands at position ${i}$: no swap.',
    'أصغر عنصر في الباقي، ${x}$، موجود أصلًا في الموضع ${i}$: لا تبديل.',
  ),
  split: bi(
    'Split positions ${lo}$ to ${hi}$ into ${lo}$ to ${mid}$ and ${next}$ to ${hi}$. Each half is sorted first.',
    'اقسم المواضع من ${lo}$ إلى ${hi}$ إلى ${lo}$ حتى ${mid}$ و${next}$ حتى ${hi}$. يُفرز كل نصف أولًا.',
  ),
  pivot: bi(
    'Positions ${lo}$ to ${hi}$: the last element, ${x}$, is the pivot.',
    'المواضع من ${lo}$ إلى ${hi}$: العنصر الأخير ${x}$ هو المحور.',
  ),
  pivotPlaced: bi(
    'The pivot ${x}$ goes to position ${i}$, its final place. No element to its left is larger, none to its right is smaller.',
    'ينتقل المحور ${x}$ إلى الموضع ${i}$، وهو مكانه الأخير. لا عنصر على يساره أكبر منه، ولا عنصر على يمينه أصغر منه.',
  ),
  child: bi(
    'Position ${p}$ has two children. Which is larger? Positions ${i}$ and ${j}$: ${x} {r} {y}$.',
    'للموضع ${p}$ ابنان، فأيهما أكبر؟ الموضعان ${i}$ و${j}$: ${x} {r} {y}$.',
  ),
  sift: bi(
    'The child ${x}$ is larger than its parent: swap positions ${i}$ and ${j}$.',
    'الابن ${x}$ أكبر من أبيه: بدّل الموضعين ${i}$ و${j}$.',
  ),
  heapReady: bi(
    'Now no child is larger than its parent: a max-heap. The largest element, ${x}$, stands at position $0$.',
    'الآن لا ابن أكبر من أبيه: هذه كومة عظمى. أكبر عنصر، ${x}$، في الموضع $0$.',
  ),
  takeMax: bi(
    'Swap the largest element, ${x}$, to position ${j}$, its final place. Then repair the heap before it.',
    'انقل أكبر عنصر، ${x}$، إلى الموضع ${j}$، وهو مكانه الأخير. ثم أصلح الكومة التي قبله.',
  ),
  noSwap: bi(
    'The whole pass swapped nothing: every neighbour is in order, so stop.',
    'لم يبدّل المرور كله شيئًا: كل جارين مرتبان، فتوقف.',
  ),
  done: bi('Sorted.', 'اكتمل الفرز.'),
};
const COUNTS = {
  comparisons: bi('Comparisons', 'المقارنات'),
  swaps: bi('Swaps', 'عمليات التبديل'),
  writes: bi('Writes', 'عمليات الكتابة'),
};
const readSort = intList(2, MAX_SORT, -999, 999);

function SortState({ s }: { s: SortStep }) {
  const w = useBi();
  const half = (name: string, xs: number[], used: number) => (
    <span dir="ltr" className="font-mono text-sm" data-testid={`half-${name}`}>
      {name} = [{xs.map((x, i) => (i < used ? `(${x})` : String(x))).join(', ')}]
    </span>
  );
  return (
    <>
      <p className="min-h-12 text-sm" data-testid="sort-say" data-kind={s.k}>
        <Text b={SAY[s.k]} p={s.p} />
      </p>
      <Cells
        label={w(bi('The array', 'المصفوفة'))}
        testId="sort-cells"
        values={s.a}
        tone={(i) => (s.at.includes(i) ? 'active' : s.done.includes(i) ? 'done' : 'plain')}
        mark={(i) => s.mark[i] ?? ''}
      />
      {s.halves && (
        <div className="flex flex-wrap gap-x-6 gap-y-1">
          {half('L', s.halves.l, s.halves.i)}
          {half('R', s.halves.r, s.halves.j)}
          <Note>
            <Text b={bi('Numbers in brackets are used up.', 'الأعداد بين قوسين استُعملت.')} />
          </Note>
        </div>
      )}
      {s.held !== undefined && (
        <Note>
          <Text b={bi('Taken out: ${x}$', 'العنصر المأخوذ: ${x}$')} p={{ x: s.held }} />
        </Note>
      )}
      <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm" data-testid="sort-counts">
        {(['comparisons', 'swaps', 'writes'] as const).map((k) => (
          <div key={k} className="flex gap-2">
            <dt className="text-sub">{w(COUNTS[k])}</dt>
            <dd className="font-medium tabular-nums" data-testid={`count-${k}`}>
              {s[k]}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}
interface SortStart {
  algo: SortId;
  a: string;
}
function Sorting({ start }: { start: SortStart }) {
  const w = useBi();
  const [algo, setAlgo] = useState(start.algo);
  const f = useField(start.a, readSort);
  const text = f.value?.join();
  const steps = useMemo(() => (text === undefined ? null : sortTrace(algo, text.split(',').map(Number))), [algo, text]);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-3">
        <Choice
          label={w(bi('Algorithm', 'الخوارزمية'))}
          value={algo}
          onChange={setAlgo}
          options={SORTS}
          testId="sort-algo"
        />
        <TextField
          label={w(bi('Numbers (2 to 12)', 'الأعداد (من 2 إلى 12)'))}
          f={f}
          testId="sort-input"
          className="grow basis-56"
        />
      </div>
      {steps ? (
        <StepPlayer key={`${algo}|${text}`} count={steps.length}>
          {(i) => (
            <div className="grid min-w-0 gap-4 lg:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-3">
                <SortState s={steps[i]} />
              </div>
              <Pseudo lines={PSEUDO[algo]} at={steps[i].line} testId="sort-code" />
            </div>
          )}
        </StepPlayer>
      ) : (
        <FixInput />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- searching
const readList = intList(1, 20, -999, 999);
const readTarget = int(-999, 999);
interface SearchStart {
  algo: SearchId;
  a: string;
  t: string;
}
function Searching({ start }: { start: SearchStart }) {
  const w = useBi();
  const [algo, setAlgo] = useState(start.algo);
  const f = useField(start.a, readList);
  const t = useField(start.t, readTarget);
  const [a, x] = [f.value, t.value];
  const steps = a && x !== null ? searchTrace(algo, a, x) : null;
  const sorted = !a || isSorted(a);
  const missed = steps && a && steps[steps.length - 1].k === 'missing' && a.includes(x!);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-3">
        <Choice
          label={w(bi('Algorithm', 'الخوارزمية'))}
          value={algo}
          onChange={setAlgo}
          options={[
            { id: 'linear', title: bi('Linear search', 'البحث الخطي') },
            { id: 'binary', title: bi('Binary search', 'البحث الثنائي') },
          ]}
          testId="search-algo"
        />
        <TextField
          label={w(bi('Numbers (1 to 20)', 'الأعداد (من 1 إلى 20)'))}
          f={f}
          testId="search-input"
          className="grow basis-56"
        />
        <TextField label={w(bi('Look for t', 'ابحث عن t'))} f={t} testId="search-target" className="w-28" />
      </div>
      {algo === 'binary' && a && !sorted && (
        <Alert tone="warning">
          <span className="flex flex-col items-start gap-2" data-testid="unsorted">
            <Text
              b={bi(
                'These numbers are not sorted. Binary search throws away half of the range because it trusts the order, so here it can miss a number that is there.',
                'هذه الأعداد غير مرتبة. يستبعد البحث الثنائي نصف المجال اعتمادًا على الترتيب، لذلك قد يفوته هنا عدد موجود.',
              )}
            />
            <Btn onClick={() => f.setText([...a].sort((p, q) => p - q).join(', '))} data-testid="search-sort">
              {w(bi('Sort the numbers', 'افرز الأعداد'))}
            </Btn>
          </span>
        </Alert>
      )}
      {steps && a ? (
        <>
          <StepPlayer key={`${algo}|${a.join()}|${x}`} count={steps.length}>
            {(i) => {
              const s = steps[i];
              const p = {
                lo: s.lo,
                hi: s.hi,
                i: s.mid ?? 0,
                x: s.mid === null ? 0 : a[s.mid],
                t: x!,
                r: s.r,
                n: s.looks,
              };
              return (
                <div className="grid min-w-0 gap-4 lg:grid-cols-2">
                  <div className="flex min-w-0 flex-col gap-3">
                    <p className="min-h-12 text-sm" data-testid="search-say" data-kind={s.k}>
                      <Text
                        p={p}
                        b={
                          {
                            start: bi(
                              'The value can stand anywhere from position ${lo}$ to ${hi}$.',
                              'قد تكون القيمة في أي موضع من ${lo}$ إلى ${hi}$.',
                            ),
                            probe:
                              algo === 'linear'
                                ? bi(
                                    'Look at position ${i}$: ${x} \\ne {t}$, so go on.',
                                    'انظر إلى الموضع ${i}$: ${x} \\ne {t}$، فتابع.',
                                  )
                                : s.r === '<'
                                  ? bi(
                                      'Look at the middle, position ${i}$: ${x} < {t}$. Continue to the right of it.',
                                      'انظر إلى الأوسط، الموضع ${i}$: ${x} < {t}$. تابع على يمينه.',
                                    )
                                  : bi(
                                      'Look at the middle, position ${i}$: ${x} > {t}$. Continue to the left of it.',
                                      'انظر إلى الأوسط، الموضع ${i}$: ${x} > {t}$. تابع على يساره.',
                                    ),
                            found: bi(
                              'Position ${i}$ holds ${t}$. Looks needed: ${n}$.',
                              'في الموضع ${i}$ القيمة ${t}$. عدد النظرات: ${n}$.',
                            ),
                            missing: bi(
                              'No position is left, so the answer is "not found". Looks needed: ${n}$.',
                              'لم يبق أي موضع، فالجواب «غير موجود». عدد النظرات: ${n}$.',
                            ),
                          }[s.k]
                        }
                      />
                    </p>
                    <Cells
                      label={w(bi('The array', 'المصفوفة'))}
                      testId="search-cells"
                      values={a}
                      tone={(k) => (k === s.mid ? 'active' : k >= s.lo && k <= s.hi ? 'other' : 'plain')}
                      mark={(k) =>
                        algo === 'linear'
                          ? k === s.mid
                            ? 'i'
                            : ''
                          : [k === s.lo && 'lo', k === s.mid && 'mid', k === s.hi && 'hi'].filter(Boolean).join(' ')
                      }
                    />
                    <Note>
                      <Text
                        b={bi(
                          'Dashed cells can still hold the value.',
                          'الخلايا ذات الحدود المتقطعة ما زال يمكن أن تحوي القيمة.',
                        )}
                      />
                    </Note>
                  </div>
                  <Pseudo lines={SEARCH_PSEUDO[algo]} at={s.line} testId="search-code" />
                </div>
              );
            }}
          </StepPlayer>
          {missed && (
            <Verdict good={false} testId="search-missed">
              <Text
                b={bi(
                  '${t}$ stands at position ${i}$, but the search misses it.',
                  'العدد ${t}$ موجود في الموضع ${i}$، لكن البحث لا يصل إليه.',
                )}
                p={{ t: x!, i: a.indexOf(x!) }}
              />
            </Verdict>
          )}
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- graphs
const ALGOS: { id: GraphAlgo; title: Bi }[] = [
  { id: 'bfs', title: bi('Breadth-first search', 'البحث بالعرض أولًا') },
  { id: 'dfs', title: bi('Depth-first search', 'البحث بالعمق أولًا') },
  { id: 'dijkstra', title: bi('Dijkstra', 'دايكسترا') },
  { id: 'prim', title: bi('Prim', 'بريم') },
  { id: 'kruskal', title: bi('Kruskal', 'كروسكال') },
  { id: 'topo', title: bi('Topological order', 'الترتيب الطوبولوجي') },
];
const readGraph: Reader<Graph> = (text) => {
  try {
    return ok(parseGraph(latinDigits(text)));
  } catch (e) {
    if (!(e instanceof GraphError)) throw e;
    const item = latinDigits(text)
      .split(/[,;\n،]/)
      .map((x) => x.trim())
      .filter(Boolean)[e.line - 1];
    if (item && /\s(-\d+|0+|\d{4,}|\d+\.\d+)$/.test(item))
      return say(
        `Edge ${e.line}: the weight must be a whole number from 1 to 999. Dijkstra's rule fails with negative weights.`,
        `الحافة رقم ${e.line}: يجب أن يكون الوزن عددًا صحيحًا من 1 إلى 999. ولا تصح قاعدة دايكسترا مع الأوزان السالبة.`,
      );
    return e.line
      ? say(
          `Edge ${e.line} cannot be read. Write A-B 4 for an edge, or A>B 4 for an arrow; do not mix them.`,
          `تعذّرت قراءة الحافة رقم ${e.line}. اكتب \u2066A-B 4\u2069 لحافة أو \u2066A>B 4\u2069 لسهم، ولا تخلط بينهما.`,
        )
      : say('Enter 1 to 40 edges between at most 12 vertices.', 'أدخل من 1 إلى 40 حافة بين 12 رأسًا على الأكثر.');
  }
};
const G_SAY: Record<GraphStep['k'], Bi> = {
  start: bi('Start.', 'البداية.'),
  dequeue: bi(
    'Take `{u}` from the front of the queue. New at the back: `{vs}`.',
    'أخرج `{u}` من مقدمة الطابور. وينضم إلى المؤخرة: `{vs}`.',
  ),
  visit: bi(
    'Visit `{u}` (time ${t}$), coming from `{from}`. It goes on the stack.',
    'زُر `{u}` (الزمن ${t}$) قادمًا من `{from}`. ويوضع على المكدس.',
  ),
  back: bi(
    'No unvisited neighbour of `{u}` is left (time ${t}$): go back to `{to}`.',
    'لم يبق للرأس `{u}` جار غير مزار (الزمن ${t}$): تراجع إلى `{to}`.',
  ),
  settle: bi(
    '`{u}` has the smallest distance of all open vertices, ${d}$. It is final now.',
    'للرأس `{u}` أصغر مسافة بين الرؤوس المفتوحة، وهي ${d}$. وقد أصبحت نهائية.',
  ),
  relax: bi(
    'Over `{u}` the way to `{v}` is ${du} + {w} = {sum} < {old}$: the distance of `{v}` becomes ${sum}$.',
    'الطريق إلى `{v}` عبر `{u}` طوله ${du} + {w} = {sum} < {old}$: تصبح مسافة `{v}` هي ${sum}$.',
  ),
  keep: bi(
    'Over `{u}` the way to `{v}` is ${du} + {w} = {sum} \\ge {old}$: nothing changes.',
    'الطريق إلى `{v}` عبر `{u}` طوله ${du} + {w} = {sum} \\ge {old}$: لا يتغير شيء.',
  ),
  grow: bi(
    'The cheapest edge that leads out goes from `{u}` to `{v}` and has weight ${w}$. Total: ${sum}$.',
    'أرخص حافة تخرج من الشجرة تصل `{u}` بالرأس `{v}` ووزنها ${w}$. المجموع: ${sum}$.',
  ),
  accept: bi(
    '`{u}` and `{v}` lie in different parts: take the edge with weight ${w}$. Total: ${sum}$.',
    'يقع `{u}` و`{v}` في جزأين مختلفين: خذ الحافة ذات الوزن ${w}$. المجموع: ${sum}$.',
  ),
  reject: bi(
    '`{u}` and `{v}` are already connected: the edge with weight ${w}$ would close a cycle.',
    'الرأسان `{u}` و`{v}` متصلان من قبل: الحافة ذات الوزن ${w}$ تُغلق دورة.',
  ),
  take: bi(
    'No arrow points to `{vs}`. Take the first, `{v}`, and remove its ${out}$ arrows.',
    'لا يشير أي سهم إلى `{vs}`. خذ الأول `{v}` واحذف أسهمه وعددها ${out}$.',
  ),
  end: bi('Finished: every vertex is included.', 'انتهى العمل، وقد شمل كل الرؤوس.'),
  unreached: bi(
    'Finished. These vertices cannot be reached from `{s}`: `{vs}`.',
    'انتهى العمل. لا يمكن بلوغ هذه الرؤوس من `{s}`: `{vs}`.',
  ),
  cycle: bi(
    'An arrow still points to each of `{vs}`. So there is a cycle, and no topological order exists.',
    'ما زال سهم يشير إلى كل رأس من `{vs}`. إذن توجد دورة، ولا وجود لترتيب طوبولوجي.',
  ),
};
const G_START: Record<GraphAlgo, Bi> = {
  bfs: bi('Mark `{s}` and put it into the queue.', 'ضع علامة على `{s}` وأدخله الطابور.'),
  dfs: bi('The search begins at `{s}`.', 'يبدأ البحث من `{s}`.'),
  dijkstra: bi(
    'The distance of `{s}` is $0$, all others are $\\infty$.',
    'مسافة `{s}` هي $0$، وكل المسافات الأخرى $\\infty$.',
  ),
  prim: bi('The tree consists of `{s}` only.', 'تتكوّن الشجرة من `{s}` فقط.'),
  kruskal: bi(
    'Every vertex is a part of its own: ${n}$ parts. The edges are sorted by weight.',
    'كل رأس جزء وحده: ${n}$ من الأجزاء. والحواف مرتبة بحسب الوزن.',
  ),
  topo: bi('Count the arrows that point to every vertex.', 'عُدّ الأسهم التي تشير إلى كل رأس.'),
};
/** Trees and forests end with their weight. */
const G_END: Partial<Record<GraphAlgo, { end: Bi; unreached: Bi }>> = {
  prim: {
    end: bi(
      'Finished: the tree holds every vertex. Total: ${sum}$.',
      'انتهى العمل: تضم الشجرة كل الرؤوس. المجموع: ${sum}$.',
    ),
    unreached: bi(
      'Finished. The graph is not connected: these vertices cannot be reached from `{s}`: `{vs}`. The tree covers only the part of `{s}`. Total: ${sum}$.',
      'انتهى العمل. المخطط غير مترابط: لا يمكن بلوغ هذه الرؤوس من `{s}`: `{vs}`. وتغطي الشجرة الجزء الذي فيه `{s}` فقط. المجموع: ${sum}$.',
    ),
  },
  kruskal: {
    end: bi(
      'Finished: one part is left, a tree with every vertex. Total: ${sum}$.',
      'انتهى العمل: بقي جزء واحد، وهو شجرة تضم كل الرؤوس. المجموع: ${sum}$.',
    ),
    unreached: bi(
      'Finished. The graph is not connected: it falls into ${parts}$ parts, each with its own tree (a forest). Total: ${sum}$.',
      'انتهى العمل. المخطط غير مترابط: عدد أجزائه ${parts}$، ولكل جزء شجرته (غابة). المجموع: ${sum}$.',
    ),
  },
};
const WAITING: Record<GraphAlgo, Bi> = {
  bfs: bi('Queue (front first)', 'الطابور (المقدمة أولًا)'),
  dfs: bi('Stack (top last)', 'المكدس (القمة أخيرًا)'),
  dijkstra: bi('Open vertices, nearest first', 'الرؤوس المفتوحة، الأقرب أولًا'),
  prim: bi('Edges that lead out, cheapest first', 'الحواف الخارجة، الأرخص أولًا'),
  kruskal: bi('Edges still to come', 'الحواف المتبقية'),
  topo: bi('Free vertices', 'الرؤوس المتاحة'),
};
const ORDER: Record<GraphAlgo, Bi> = {
  bfs: bi('Visited', 'الرؤوس المزارة'),
  dfs: bi('Visited', 'الرؤوس المزارة'),
  dijkstra: bi('Settled', 'الرؤوس المثبّتة'),
  prim: bi('In the tree', 'رؤوس الشجرة'),
  kruskal: bi('Parts', 'الأجزاء'),
  topo: bi('Order so far', 'الترتيب حتى الآن'),
};

interface GraphStart {
  algo: GraphAlgo;
  g: string;
  s: string;
}
function GraphState({ g, algo, s }: { g: Graph; algo: GraphAlgo; s: GraphStep }) {
  const w = useBi();
  const list = (xs: string[], sep = ', ') => (xs.length ? xs.join(sep) : '–');
  const order = algo === 'kruskal' ? (s.parts ?? []).map((p) => `{${p.join(', ')}}`).join('  ') : list(s.order, ' → ');
  const text =
    s.k === 'start' ? G_START[algo] : ((s.k === 'end' || s.k === 'unreached') && G_END[algo]?.[s.k]) || G_SAY[s.k];
  const chosen = s.edges.map((i) => `${g.edges[i].u}${g.directed ? '>' : '-'}${g.edges[i].v}`);
  const has = {
    value: algo === 'dijkstra' || algo === 'topo',
    parent: algo !== 'topo' && algo !== 'kruskal',
    times: algo === 'dfs',
  };
  const inf = (x: number | undefined) => (x === undefined ? '–' : x === Infinity ? '∞' : String(x));
  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-3">
        <p className="min-h-12 text-sm" data-testid="graph-say" data-kind={s.k}>
          <Text b={text} p={s.p} />
        </p>
        <GraphDrawing
          g={g}
          apart
          label={w(
            bi(
              'Graph with the vertices {n}. Thick edges: {e}. Filled vertices: {v}.',
              'مخطط رؤوسه {n}. الحواف السميكة: {e}. الرؤوس الملوّنة: {v}.',
            ),
            { n: g.nodes.join(', '), e: list(chosen), v: list(s.order) },
          )}
          testId="graph-drawing"
          filled={(n) => s.order.includes(n)}
          hot={(_u, _v, k) => s.edges.includes(k) || s.edge === k}
          note={(n) =>
            has.value
              ? inf(s.value[n])
              : s.times?.[n]
                ? s.times[n].map((x) => x || '…').join('/')
                : n === s.at
                  ? '●'
                  : ''
          }
        />
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <Pseudo lines={GRAPH_PSEUDO[algo]} at={s.line} testId="graph-code" />
        <dl className="flex flex-col gap-1 text-sm">
          <dt className="text-sub">{w(WAITING[algo])}</dt>
          <dd dir="ltr" className="w-fit break-words font-mono" data-testid="graph-waiting">
            {list(s.waiting)}
          </dd>
          <dt className="text-sub">{w(ORDER[algo])}</dt>
          <dd dir="ltr" className="w-fit break-words font-mono" data-testid="graph-order">
            {order}
          </dd>
        </dl>
        {algo !== 'kruskal' && (
          <DataTable
            label={w(bi('State of every vertex', 'حالة كل رأس'))}
            testId="graph-table"
            head={[
              w(bi('Vertex', 'الرأس')),
              ...(has.value
                ? [w(algo === 'topo' ? bi('Arrows left', 'الأسهم المتبقية') : bi('Distance', 'المسافة'))]
                : []),
              ...(has.parent ? [w(bi('Parent', 'الأب'))] : []),
              ...(has.times ? [w(bi('Found', 'الاكتشاف')), w(bi('Finished', 'الانتهاء'))] : []),
              w(bi('Done', 'منتهٍ')),
            ]}
            rows={g.nodes.map((n) => [
              n,
              ...(has.value ? [inf(s.value[n])] : []),
              ...(has.parent ? [s.parent[n] ?? '–'] : []),
              ...(has.times ? [s.times?.[n]?.[0] || '–', s.times?.[n]?.[1] || '–'] : []),
              s.order.includes(n) ? '✓' : '',
            ])}
            mark={(i) => g.nodes[i] === s.at}
          />
        )}
      </div>
    </div>
  );
}
function Graphs({ start }: { start: GraphStart }) {
  const w = useBi();
  const [algo, setAlgo] = useState(start.algo);
  const [from, setFrom] = useState(start.s);
  const f = useField(start.g, readGraph);
  const g = f.value;
  const s = g?.nodes.includes(from) ? from : (g?.nodes[0] ?? '');
  const trace = g ? graphTrace(g, algo, s) : null;
  return (
    <div className="flex flex-col gap-4">
      <TextField label={w(bi('Edges with weights', 'الحواف مع أوزانها'))} f={f} testId="graph-input" multiline />
      <div className="flex flex-wrap items-start gap-3">
        <Choice
          label={w(bi('Algorithm', 'الخوارزمية'))}
          value={algo}
          onChange={setAlgo}
          options={ALGOS}
          testId="graph-algorithm"
        />
        {g && algo !== 'kruskal' && algo !== 'topo' && (
          <Field label={w(bi('Start', 'البداية'))}>
            <Select value={s} onChange={(e) => setFrom(e.target.value)} data-testid="graph-start">
              {g.nodes.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </Select>
          </Field>
        )}
      </div>
      {!trace || !g ? (
        <FixInput />
      ) : trace.ok ? (
        <StepPlayer key={`${algo}|${s}|${f.text}`} count={trace.steps.length}>
          {(i) => <GraphState g={g} algo={algo} s={trace.steps[i]} />}
        </StepPlayer>
      ) : (
        <Alert tone="info">
          <span data-testid="graph-need">
            <Text
              b={
                trace.need === 'directed'
                  ? bi(
                      'A topological order needs arrows. Write the edges as `A>B`.',
                      'يحتاج الترتيب الطوبولوجي إلى أسهم. اكتب الحواف هكذا: `A>B`.',
                    )
                  : bi(
                      'A spanning tree is defined for graphs without arrows. Write the edges as `A-B 4`.',
                      'تُعرَّف شجرة الامتداد للمخططات غير الموجَّهة. اكتب الحواف هكذا: `A-B 4`.',
                    )
              }
            />
          </span>
        </Alert>
      )}
      {algo === 'dijkstra' && g && (
        <Note>
          <MathTex tex="d(v)" />{' '}
          <Text
            b={bi(
              'is the length of the shortest path found so far. The rule needs weights that are not negative; only such weights can be entered.',
              'هو طول أقصر مسار وُجد حتى الآن. وتحتاج القاعدة إلى أوزان غير سالبة، ولا يمكن إدخال غيرها هنا.',
            )}
          />
        </Note>
      )}
    </div>
  );
}

const NET = 'A-B 4, A-C 2, B-C 1, B-D 5, C-D 8, C-E 10, D-E 2, D-F 6, E-F 3';
const WORK = 'A>C, B>C, B>D, C>E, D>E, D>F, E>G, F>G';
export default [
  panel<SortStart>({
    id: 'sorting',
    title: bi('Sorting', 'الفرز'),
    how: [
      bi('Enter 2 to 12 whole numbers and choose an algorithm.', 'أدخل من 2 إلى 12 عددًا صحيحًا واختر خوارزمية.'),
      bi(
        'Step through it. The marked line of the pseudocode is the one that acts; its cells are filled.',
        'تنقّل بين الخطوات. السطر المعلَّم من الشيفرة هو الذي يعمل الآن، وخلاياه ملوّنة.',
      ),
      bi('Try sorted and reversed numbers and compare the counts.', 'جرّب أعدادًا مرتبة ثم معكوسة وقارن عدد العمليات.'),
    ],
    exact: bi(
      'Comparisons are those between numbers; tests of positions are not counted. Every counted step is one that is shown.',
      'المقارنات هي المقارنات بين الأعداد، ولا تُحسب اختبارات المواضع. وكل عملية محسوبة معروضة في خطوة.',
    ),
    presets: [
      { title: bi('Mixed', 'مختلطة'), start: { algo: 'bubble', a: '6, 2, 9, 4, 7, 1' } },
      { title: bi('Already sorted', 'مرتبة'), start: { algo: 'insertion', a: '1, 3, 4, 6, 8, 9' } },
      { title: bi('Reversed', 'معكوسة'), start: { algo: 'quick', a: '9, 8, 6, 4, 3, 1' } },
      { title: bi('Halves', 'أنصاف'), start: { algo: 'merge', a: '5, 2, 8, 1, 9, 3, 7, 4' } },
      { title: bi('Heap', 'كومة'), start: { algo: 'heap', a: '3, 8, 5, 9, 1, 7, 2' } },
    ],
    View: Sorting,
  }),
  panel<SearchStart>({
    id: 'searching',
    title: bi('Searching', 'البحث'),
    how: [
      bi('Enter numbers and the value `t` to look for.', 'أدخل أعدادًا والقيمة `t` التي تبحث عنها.'),
      bi(
        'Compare the number of looks of the two algorithms for the same numbers.',
        'قارن عدد النظرات في الخوارزميتين للأعداد نفسها.',
      ),
      bi(
        'Binary search needs sorted numbers. The third example shows why.',
        'يحتاج البحث الثنائي إلى أعداد مرتبة، ويبيّن المثال الثالث السبب.',
      ),
    ],
    exact: bi(
      'One look at an element counts once, even if the pseudocode compares it twice.',
      'تُحسب النظرة إلى العنصر مرة واحدة، حتى لو قارنته الشيفرة مرتين.',
    ),
    presets: [
      {
        title: bi('Found', 'موجود'),
        start: { algo: 'binary', a: '3, 8, 14, 21, 27, 33, 40, 52, 61, 70, 85', t: '61' },
      },
      { title: bi('Not there', 'غير موجود'), start: { algo: 'binary', a: '3, 8, 14, 21, 27, 33, 40, 52', t: '20' } },
      { title: bi('Not sorted', 'غير مرتبة'), start: { algo: 'binary', a: '7, 3, 12, 5, 9, 1, 8', t: '9' } },
      { title: bi('Linear', 'خطي'), start: { algo: 'linear', a: '7, 3, 12, 5, 9, 1, 8', t: '9' } },
    ],
    View: Searching,
  }),
  panel<GraphStart>({
    id: 'graph',
    title: bi('Graphs', 'المخططات'),
    how: [
      bi(
        'Write `A-B 4` for an edge with weight 4 and `A>B 4` for an arrow. Without a number the weight is 1.',
        'اكتب `A-B 4` لحافة وزنها 4، و`A>B 4` لسهم. وإذا لم تكتب عددًا فالوزن 1.',
      ),
      bi(
        'Filled vertices are done; thick edges belong to the result or are being looked at.',
        'الرؤوس الملوّنة منتهية، والحواف السميكة من النتيجة أو قيد النظر.',
      ),
      bi(
        'Run breadth-first and depth-first search on the same graph and compare queue and stack.',
        'شغّل البحث بالعرض والبحث بالعمق على المخطط نفسه وقارن الطابور بالمكدس.',
      ),
    ],
    exact: bi(
      'Neighbours are taken in alphabetical order, and so are vertices with equal distance. Edges of equal weight are taken in the order entered. Another rule can give another correct result.',
      'يؤخذ الجيران بالترتيب الأبجدي، وكذلك الرؤوس المتساوية المسافة. وتؤخذ الحواف المتساوية الوزن بترتيب إدخالها. وقد تعطي قاعدة أخرى نتيجة أخرى صحيحة.',
    ),
    presets: [
      { title: bi('Shortest paths', 'أقصر المسارات'), start: { algo: 'dijkstra', g: NET, s: 'A' } },
      { title: bi('Level by level', 'مستوى بعد مستوى'), start: { algo: 'bfs', g: NET, s: 'A' } },
      { title: bi('Minimum spanning tree', 'شجرة امتداد صغرى'), start: { algo: 'kruskal', g: NET, s: 'A' } },
      { title: bi('Order of tasks', 'ترتيب المهام'), start: { algo: 'topo', g: WORK, s: 'A' } },
      { title: bi('With a cycle', 'مع دورة'), start: { algo: 'topo', g: 'A>B, B>C, C>D, D>B, A>D', s: 'A' } },
    ],
    View: Graphs,
  }),
];
