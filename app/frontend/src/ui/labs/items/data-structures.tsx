// B06: seven data structures, operation by operation, with the rule each one keeps and the check of that rule.
import { useMemo, useState, type ReactNode } from 'react';
import {
  balance,
  hashKeys,
  hashRun,
  heapRun,
  heapTree,
  height,
  inorder,
  listOrder,
  listRun,
  OPS,
  opsReader,
  opText,
  preorder,
  queueList,
  queueRun,
  stackRun,
  treeRun,
  treeText,
  type HashView,
  type HeapView,
  type ListView,
  type Op,
  type OpStep,
  type QueueView,
  type StackView,
  type StructId,
  type TreeView,
} from '../../../labs/structures.ts';
import { int } from '../../../labs/read.ts';
import type { Bi } from '../../../learn/types.ts';
import { Btn } from '../../kit.tsx';
import { TableFrame } from '../../parts.tsx';
import { Ltr, TreeDrawing, Verdict } from '../cs1.tsx';
import {
  bi,
  Cells,
  Choice,
  DataTable,
  FixInput,
  IntField,
  Note,
  panel,
  StepPlayer,
  Text,
  TextField,
  useBi,
  useField,
  type Panel,
  type Preset,
} from '../kit.tsx';

const readKey = int(-999, 999);
const READ = Object.fromEntries(Object.keys(OPS).map((k) => [k, opsReader(k as StructId)])) as Record<
  StructId,
  ReturnType<typeof opsReader>
>;

/** The list of operations as text, buttons that add one, and a player over the states. */
function Operations<V>({
  id,
  start,
  extra,
  settings = '',
  run,
  rule,
  children,
}: {
  id: StructId;
  start: string;
  /** further settings, e.g. the size of the table, and their value as a key */
  extra?: ReactNode;
  settings?: string;
  run: (ops: Op[]) => OpStep<V>[];
  rule: Bi;
  children: (s: OpStep<V>) => ReactNode;
}) {
  const w = useBi();
  const f = useField(start, READ[id]);
  const v = useField('5', readKey);
  const steps = f.value && run(f.value);
  const add = (name: string) => {
    const op = OPS[id][name] ? `${name} ${v.value}` : name;
    f.setText(f.text.trim() ? `${f.text.trim().replace(/[,;،؛]$/, '')}, ${op}` : op);
  };
  return (
    <div className="flex flex-col gap-4">
      {extra && <div className="flex flex-wrap items-start gap-3">{extra}</div>}
      <TextField label={w(bi('Operations, in order', 'العمليات بالترتيب'))} f={f} testId="ops-input" multiline />
      <div className="flex flex-wrap items-end gap-2">
        <TextField label={w(bi('Number', 'العدد'))} f={v} testId="op-value" className="w-24" />
        {Object.entries(OPS[id]).map(([name, needs]) => (
          <Btn
            key={name}
            onClick={() => add(name)}
            disabled={!f.value || (needs && v.value === null)}
            data-testid={`op-${name}`}
            aria-label={w(bi('Add the operation {n}', 'أضف العملية {n}'), { n: name })}
          >
            <span dir="ltr" className="font-mono">
              {name}
            </span>
          </Btn>
        ))}
      </div>
      {steps ? (
        <StepPlayer key={`${f.value!.map(opText).join()}|${settings}`} count={steps.length} start={steps.length - 1}>
          {(i) => {
            const s = steps[i];
            return (
              <>
                <div className="flex flex-col gap-1 text-sm" data-testid="op-said" data-done={s.done}>
                  {s.op && (
                    <span dir="ltr" className="w-fit rounded bg-muted px-1.5 font-mono font-medium">
                      {opText(s.op)}
                    </span>
                  )}
                  {s.said.map((x, k) => (
                    <p key={k}>
                      <Text b={x.b} p={x.p} />
                    </p>
                  ))}
                </div>
                {children(s)}
                <Verdict good={s.holds} testId="invariant">
                  <Text b={rule} />{' '}
                  {w(
                    s.holds ? bi('Checked: holds.', 'تم الفحص: تتحقق.') : bi('Checked: broken.', 'تم الفحص: لا تتحقق.'),
                  )}
                </Verdict>
              </>
            );
          }}
        </StepPlayer>
      ) : (
        <FixInput />
      )}
    </div>
  );
}
const Line = ({ b, children, testId }: { b: Bi; children: ReactNode; testId?: string }) => (
  <p className="text-sm">
    <span className="text-sub">
      <Text b={b} />:
    </span>{' '}
    <span dir="ltr" className="inline-block max-w-full break-words font-mono" data-testid={testId}>
      {children}
    </span>
  </p>
);
const listText = (xs: readonly (number | null)[]) => (xs.length ? xs.join(', ') : '–');

// ---------------------------------------------------------------- stack, queue, list
function Stack({ start }: { start: string }) {
  const w = useBi();
  return (
    <Operations<StackView>
      id="stack"
      start={start}
      run={stackRun}
      rule={bi(
        'Rule: the content is what was put in and not yet taken out, in the order of putting in.',
        'القاعدة: المحتوى هو ما أُدخل ولم يُخرج بعد، بترتيب إدخاله.',
      )}
    >
      {(s) => (
        <>
          {s.view.cells.length > 0 && (
            <Cells
              label={w(bi('The stack from bottom to top', 'المكدس من الأسفل إلى الأعلى'))}
              testId="stack-cells"
              values={s.view.cells}
              tone={(i) => (s.touched.includes(i) ? 'active' : 'plain')}
              mark={(i) => (i === s.view.cells.length - 1 ? 'top' : '')}
            />
          )}
          <Line b={bi('Content, bottom to top', 'المحتوى من الأسفل إلى الأعلى')} testId="struct-text">
            {listText(s.view.cells)}
          </Line>
        </>
      )}
    </Operations>
  );
}
interface QueueStart {
  ops: string;
  c: number;
}
function Queue({ start }: { start: QueueStart }) {
  const w = useBi();
  const [c, setC] = useState(start.c);
  return (
    <Operations<QueueView>
      id="queue"
      start={start.ops}
      settings={String(c)}
      extra={
        <IntField
          label={w(bi('Places in the array', 'عدد أماكن المصفوفة'))}
          value={c}
          onChange={setC}
          lo={2}
          hi={10}
          testId="queue-size"
        />
      }
      run={(ops) => queueRun(ops, c)}
      rule={bi(
        'Rule: exactly the places from the front on, counted round the end of the array, are in use.',
        'القاعدة: الأماكن المشغولة هي التي تبدأ من المقدمة وتتوالى، مع العودة إلى بداية المصفوفة بعد نهايتها، ولا شيء غيرها.',
      )}
    >
      {(s) => {
        const q = s.view;
        // a full queue has no place for the next number
        const back = q.size < q.cells.length ? (q.head + q.size) % q.cells.length : -1;
        return (
          <>
            <Cells
              label={w(bi('The array of the queue', 'مصفوفة الطابور'))}
              testId="queue-cells"
              values={q.cells.map((x) => x ?? '')}
              tone={(i) => (s.touched.includes(i) ? 'active' : q.cells[i] !== null ? 'done' : 'plain')}
              mark={(i) => [i === q.head && 'front', i === back && 'next'].filter(Boolean).join(' ')}
            />
            <Line b={bi('Content, front to back', 'المحتوى من المقدمة إلى المؤخرة')} testId="struct-text">
              {listText(queueList(q))}
            </Line>
            <Note>
              <Text
                b={bi(
                  '`front` marks the place that is taken out next, `next` the place for the next number. A full queue has no `next`.',
                  'تشير `front` إلى المكان الذي يخرج منه العنصر التالي، و`next` إلى مكان العدد القادم. ولا يوجد `next` في طابور ممتلئ.',
                )}
              />
            </Note>
          </>
        );
      }}
    </Operations>
  );
}
function LinkedList({ start }: { start: string }) {
  const w = useBi();
  return (
    <Operations<ListView>
      id="list"
      start={start}
      run={listRun}
      rule={bi(
        'Rule: following the pointers from the head visits every node once and then ends.',
        'القاعدة: اتباع المؤشرات من الرأس يمر بكل عقدة مرة واحدة ثم ينتهي.',
      )}
    >
      {(s) => {
        const nodes = listOrder(s.view);
        const text = ['head', ...nodes.map((n) => String(n.v)), 'null'].join(' → ');
        return (
          <>
            <Ltr>
              <TableFrame label={w(bi('The linked list', 'القائمة المترابطة'))}>
                <ol dir="ltr" className="flex w-fit items-center gap-1 p-0.5 text-sm" aria-label={text}>
                  <li className="font-mono text-sub">head</li>
                  {nodes.map((n) => (
                    <li key={n.id} className="flex items-center gap-1">
                      <span aria-hidden>→</span>
                      <span
                        className={`flex h-9 min-w-10 items-center justify-center rounded border px-2 font-medium tabular-nums ${s.touched.includes(n.id) ? 'border-accent bg-accent text-accent-ink' : 'border-control bg-muted'}`}
                      >
                        {n.v}
                      </span>
                    </li>
                  ))}
                  <li className="flex items-center gap-1 font-mono text-sub">
                    <span aria-hidden>→</span>null
                  </li>
                </ol>
              </TableFrame>
            </Ltr>
            <Line b={bi('Content from the head', 'المحتوى ابتداءً من الرأس')} testId="struct-text">
              {listText(nodes.map((n) => n.v))}
            </Line>
            {s.view.nodes.length > 0 && (
              <DataTable
                label={w(bi('The nodes as stored', 'العقد كما خُزّنت'))}
                testId="list-nodes"
                head={[
                  w(bi('Node', 'العقدة')),
                  { title: w(bi('Value', 'القيمة')), num: true },
                  w(bi('Points to node', 'تشير إلى العقدة')),
                ]}
                rows={s.view.nodes.map((n) => [`#${n.id}`, n.v, n.next === null ? 'null' : `#${n.next}`])}
                mark={(i) => s.touched.includes(s.view.nodes[i].id)}
              />
            )}
          </>
        );
      }}
    </Operations>
  );
}

// ---------------------------------------------------------------- trees and heap
function TreeState({ s, avl }: { s: OpStep<TreeView>; avl: boolean }) {
  const w = useBi();
  const { root } = s.view;
  return (
    <>
      <TreeDrawing
        root={root}
        marked={(v) => s.touched.includes(v)}
        label={w(bi('Tree: {t}', 'الشجرة: {t}'), { t: treeText(root) })}
        note={avl ? (n) => (balance(n) > 0 ? `+${balance(n)}` : String(balance(n))) : undefined}
      />
      <Line b={bi('Node (left, right)', 'العقدة (اليسار، اليمين)')} testId="struct-text">
        {treeText(root)}
      </Line>
      <Line b={bi('Inorder', 'المرور البيني')} testId="tree-inorder">
        {listText(inorder(root))}
      </Line>
      <Line b={bi('Preorder', 'المرور القبلي')} testId="tree-preorder">
        {listText(preorder(root))}
      </Line>
      <Line b={bi('Levels', 'عدد المستويات')} testId="tree-height">
        {height(root)}
      </Line>
      {avl && (
        <Note>
          <Text
            b={bi(
              'The small number beside a node is its balance: height on the left minus height on the right.',
              'العدد الصغير بجانب العقدة هو توازنها: ارتفاع اليسار ناقص ارتفاع اليمين.',
            )}
          />
        </Note>
      )}
    </>
  );
}
function Bst({ start }: { start: string }) {
  return (
    <Operations<TreeView>
      id="bst"
      start={start}
      run={(o) => treeRun(o, 'bst')}
      rule={bi(
        'Rule: for every node, all keys on the left are smaller and all keys on the right are larger.',
        'القاعدة: عند كل عقدة تكون كل المفاتيح على اليسار أصغر وكل المفاتيح على اليمين أكبر.',
      )}
    >
      {(s) => <TreeState s={s} avl={false} />}
    </Operations>
  );
}
function Avl({ start }: { start: string }) {
  return (
    <Operations<TreeView>
      id="avl"
      start={start}
      run={(o) => treeRun(o, 'avl')}
      rule={bi(
        'Rule: smaller keys left, larger keys right, and at every node the two heights differ by at most 1.',
        'القاعدة: المفاتيح الأصغر يسارًا والأكبر يمينًا، ولا يختلف الارتفاعان عند أي عقدة بأكثر من 1.',
      )}
    >
      {(s) => <TreeState s={s} avl />}
    </Operations>
  );
}
function Heap({ start }: { start: string }) {
  const w = useBi();
  return (
    <Operations<HeapView>
      id="heap"
      start={start}
      run={heapRun}
      rule={bi(
        'Rule: no key is smaller than its parent, so the smallest is at the root.',
        'القاعدة: لا مفتاح أصغر من أبيه، فأصغر مفتاح في الجذر.',
      )}
    >
      {(s) => (
        <>
          <TreeDrawing
            root={heapTree(s.view.h)}
            marked={(_v, place) => s.touched.includes(place)}
            label={w(bi('Heap as a tree: {t}', 'الكومة شجرةً: {t}'), { t: treeText(heapTree(s.view.h)) })}
          />
          {s.view.h.length > 0 && (
            <Cells
              label={w(bi('The heap as an array', 'الكومة مصفوفةً'))}
              testId="heap-cells"
              values={s.view.h}
              tone={(i) => (s.touched.includes(i) ? 'active' : 'plain')}
            />
          )}
          <Line b={bi('Array', 'المصفوفة')} testId="struct-text">
            {listText(s.view.h)}
          </Line>
          <Note>
            <Text
              b={bi(
                'The children of position $i$ stand at $2i + 1$ and $2i + 2$, so no pointers are needed.',
                'ابنا الموضع $i$ في الموضعين $2i + 1$ و$2i + 2$، فلا حاجة إلى مؤشرات.',
              )}
            />
          </Note>
        </>
      )}
    </Operations>
  );
}

// ---------------------------------------------------------------- hash table
interface HashStart {
  ops: string;
  m: number;
  method: 'chaining' | 'probing';
}
function Hash({ start }: { start: HashStart }) {
  const w = useBi();
  const [m, setM] = useState(start.m);
  const [method, setMethod] = useState(start.method);
  const run = useMemo(() => (ops: Op[]) => hashRun(ops, m, method), [m, method]);
  return (
    <Operations<HashView>
      id="hash"
      start={start.ops}
      settings={`${m}|${method}`}
      extra={
        <>
          <Choice
            label={w(bi('Collisions', 'معالجة التصادم'))}
            value={method}
            onChange={setMethod}
            options={[
              { id: 'chaining', title: bi('Chaining', 'السلاسل (chaining)') },
              { id: 'probing', title: bi('Linear probing', 'الفحص الخطي (linear probing)') },
            ]}
            testId="hash-method"
          />
          <IntField
            label={w(bi('Number of slots m', 'عدد الخانات m'))}
            value={m}
            onChange={setM}
            lo={2}
            hi={13}
            testId="hash-size"
          />
        </>
      }
      run={run}
      rule={
        method === 'chaining'
          ? bi(
              'Rule: every key stands once, in the chain of its own slot.',
              'القاعدة: يوجد كل مفتاح مرة واحدة، في سلسلة خانته هو.',
            )
          : bi(
              'Rule: between the own slot of a key and the place where it stands no slot is empty.',
              'القاعدة: لا توجد خانة خالية بين خانة المفتاح الأصلية والمكان الذي يقف فيه.',
            )
      }
    >
      {(s) => (
        <>
          <DataTable
            label={w(bi('The hash table', 'جدول التجزئة'))}
            testId="hash-table"
            head={[w(bi('Slot', 'الخانة')), w(bi('Content', 'المحتوى'))]}
            rows={Array.from({ length: s.view.m }, (_, i) => {
              const x = s.view.slots?.[i];
              return [
                i,
                s.view.chains ? (
                  s.view.chains[i].join(' → ') || '–'
                ) : x === 'deleted' ? (
                  <span key="d" dir="auto" className="italic text-sub">
                    {w(bi('deleted', 'محذوفة'))}
                  </span>
                ) : (
                  (x ?? '–')
                ),
              ];
            })}
            mark={(i) => s.touched.includes(i)}
          />
          <Line b={bi('Keys / slots', 'المفاتيح / الخانات')} testId="struct-text">
            <bdi dir="ltr">
              {s.view.size} / {s.view.m}
            </bdi>
          </Line>
          <span className="sr-only" data-testid="hash-keys">
            {listText(hashKeys(s.view))}
          </span>
        </>
      )}
    </Operations>
  );
}

const HOW: Bi[] = [
  bi(
    'Choose a number and press an operation: it is added to the list. You can also edit the list itself.',
    'اختر عددًا واضغط عملية فتُضاف إلى القائمة. ويمكنك تعديل القائمة نفسها أيضًا.',
  ),
  bi(
    'The player shows the state after the last operation. Go back to see every state before it.',
    'يعرض المشغّل الحالة بعد آخر عملية. ارجع إلى الوراء لترى كل الحالات السابقة.',
  ),
];
const LIMIT = bi(
  'Every state is exact. At most 40 operations with whole numbers from -999 to 999.',
  'كل حالة معروضة بدقة. الحد 40 عملية بأعداد صحيحة بين $-999$ و999.',
);
const simple = (
  id: string,
  title: Bi,
  View: Panel<string>['View'],
  presets: Preset<string>[],
  how: Bi[] = [],
  exact = LIMIT,
) => panel<string>({ id, title, how: [...HOW, ...how], exact, presets, View });
const keys = (op: string, xs: string) =>
  xs
    .split(' ')
    .map((x) => `${op} ${x}`)
    .join(', ');

export default [
  simple('stack', bi('Stack', 'المكدس'), Stack, [
    { title: bi('In and out', 'إدخال وإخراج'), start: 'push 4, push 9, push 2, pop, push 7, peek' },
    { title: bi('Empty stack', 'مكدس فارغ'), start: 'push 3, pop, pop' },
  ]),
  panel<QueueStart>({
    id: 'queue',
    title: bi('Queue', 'الطابور'),
    how: [
      ...HOW,
      bi(
        'Watch how the queue goes on at the beginning of the array instead of shifting its elements.',
        'لاحظ كيف يستمر الطابور من بداية المصفوفة بدلًا من إزاحة عناصره.',
      ),
    ],
    exact: LIMIT,
    presets: [
      {
        title: bi('Round the end', 'العودة إلى البداية'),
        start: { ops: 'enqueue 4, enqueue 9, enqueue 2, dequeue, dequeue, enqueue 7, enqueue 5, enqueue 1', c: 5 },
      },
      { title: bi('Full', 'ممتلئ'), start: { ops: 'enqueue 1, enqueue 2, enqueue 3, enqueue 4', c: 3 } },
    ],
    View: Queue,
  }),
  simple('list', bi('Linked list', 'القائمة المترابطة'), LinkedList, [
    { title: bi('Build and delete', 'بناء وحذف'), start: 'append 4, append 9, prepend 2, append 7, delete 9, find 7' },
    { title: bi('Reverse', 'عكس القائمة'), start: 'append 1, append 2, append 3, reverse' },
  ]),
  simple(
    'bst',
    bi('Binary search tree', 'شجرة البحث الثنائية'),
    Bst,
    [
      { title: bi('Broad tree', 'شجرة عريضة'), start: keys('insert', '40 22 57 15 31 48 66') },
      { title: bi('Sorted keys', 'مفاتيح مرتبة'), start: keys('insert', '10 20 30 40 50') },
      {
        title: bi('Delete a node with two children', 'حذف عقدة لها ابنان'),
        start: `${keys('insert', '40 22 57 15 31 48 66 52')}, delete 40`,
      },
    ],
    [bi('Insert sorted keys and look at the number of levels.', 'أدرج مفاتيح مرتبة وانظر إلى عدد المستويات.')],
    bi(
      'A deleted node with two children is replaced by the smallest key on its right; other books take the largest on its left. At most 40 operations.',
      'العقدة المحذوفة التي لها ابنان يحل محلها أصغر مفتاح على يمينها، وتأخذ كتب أخرى أكبر مفتاح على يسارها. الحد 40 عملية.',
    ),
  ),
  simple(
    'avl',
    bi('AVL tree', 'شجرة AVL'),
    Avl,
    [
      { title: bi('Sorted keys', 'مفاتيح مرتبة'), start: keys('insert', '10 20 30 40 50 60 70') },
      { title: bi('Double rotation', 'دوران مزدوج'), start: keys('insert', '30 10 20') },
      { title: bi('Rotation after deletion', 'دوران بعد الحذف'), start: `${keys('insert', '30 20 40 10')}, delete 40` },
    ],
    [
      bi(
        'Compare the number of levels with the binary search tree for the same keys.',
        'قارن عدد المستويات بشجرة البحث الثنائية للمفاتيح نفسها.',
      ),
    ],
  ),
  simple(
    'heap',
    bi('Heap', 'الكومة'),
    Heap,
    [
      { title: bi('Insert', 'إدراج'), start: keys('insert', '9 4 7 2 8 1') },
      {
        title: bi('Remove the smallest', 'إخراج الأصغر'),
        start: `${keys('insert', '9 4 7 2 8 1')}, removeMin, removeMin`,
      },
    ],
    [bi('This is a min-heap: the smallest key is taken out first.', 'هذه كومة صغرى: يخرج أصغر مفتاح أولًا.')],
  ),
  panel<HashStart>({
    id: 'hash',
    title: bi('Hash table', 'جدول التجزئة'),
    how: [
      ...HOW,
      bi(
        'Run the same operations with both ways of treating collisions.',
        'نفّذ العمليات نفسها بطريقتي معالجة التصادم.',
      ),
    ],
    exact: bi(
      'The hash function is $h(k) = k \\bmod m$, simple enough to follow by hand. Real tables use better functions and grow when they fill up.',
      'دالة التجزئة هي $h(k) = k \\bmod m$، وهي بسيطة لتسهل متابعتها يدويًا. أما الجداول الفعلية فتستعمل دوال أفضل وتكبر عندما تمتلئ.',
    ),
    presets: [
      {
        title: bi('Chains', 'سلاسل'),
        start: { ops: `${keys('insert', '15 22 8 11 29 4')}, find 29, delete 22`, m: 7, method: 'chaining' },
      },
      {
        title: bi('Probing', 'الفحص الخطي'),
        start: { ops: `${keys('insert', '15 22 8 11 29')}, delete 22, find 29`, m: 7, method: 'probing' },
      },
      {
        title: bi('Too few slots', 'خانات غير كافية'),
        start: { ops: keys('insert', '3 6 9 12'), m: 3, method: 'probing' },
      },
    ],
    View: Hash,
  }),
];
