// B06: data structures operation by operation. Each run gives the state after every operation, what was done in words and
// the result of checking the rule of the structure (its invariant) on that state. The binary search tree is filled by
// the insertion of the exercises (CS05); the heap follows the same sift rule.
import { bstInsert, pre, type Node } from '../engines/cs/algorithms.ts';
import type { Bi } from '../learn/types.ts';
import { latinDigits, ok, say, type Reader } from './read.ts';

export const MAX_OPS = 40;
export type StructId = 'stack' | 'queue' | 'list' | 'bst' | 'avl' | 'heap' | 'hash';
export interface Op {
  name: string;
  v: number | null;
}
/** The operations of each structure; true: the operation takes a number. */
export const OPS: Record<StructId, Record<string, boolean>> = {
  stack: { push: true, pop: false, peek: false },
  queue: { enqueue: true, dequeue: false, front: false },
  list: { prepend: true, append: true, delete: true, find: true, reverse: false },
  bst: { insert: true, delete: true, find: true },
  avl: { insert: true, delete: true, find: true },
  heap: { insert: true, removeMin: false, peek: false },
  hash: { insert: true, delete: true, find: true },
};
export const opText = (o: Op) => (o.v === null ? o.name : `${o.name} ${o.v}`);

/** "push 3, push 5, pop": separated by commas, semicolons or lines; numbers from -999 to 999. */
export const opsReader = (id: StructId): Reader<Op[]> => {
  const names = Object.keys(OPS[id]);
  return (text) => {
    if (text.length > 1000)
      return say('The input is too long (at most 1000 characters).', 'المدخل أطول من المسموح (الحد 1000 حرف).');
    const items = latinDigits(text)
      .split(/[,;\n،؛]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (items.length > MAX_OPS)
      return say(
        `At most ${MAX_OPS} operations are allowed; there are ${items.length}.`,
        `المسموح ${MAX_OPS} عملية على الأكثر، والموجود ${items.length}.`,
      );
    const out: Op[] = [];
    for (const [i, it] of items.entries()) {
      const m = /^([a-z]{1,12})(?:\s+(-?\d{1,3}))?$/i.exec(it);
      const name = names.find((x) => x.toLowerCase() === m?.[1].toLowerCase());
      if (!m || !name)
        return say(
          `Operation ${i + 1} is not known here. Use: ${names.join(', ')}.`,
          `العملية رقم ${i + 1} غير معروفة هنا. استعمل: ${names.join('، ')}.`,
        );
      if (OPS[id][name] !== (m[2] !== undefined))
        return OPS[id][name]
          ? say(
              `Operation ${i + 1} needs a whole number from -999 to 999.`,
              `تحتاج العملية رقم ${i + 1} إلى عدد صحيح بين \u2066-999\u2069 و999.`,
            )
          : say(`Operation ${i + 1} takes no number.`, `لا تأخذ العملية رقم ${i + 1} عددًا.`);
      out.push({ name, v: m[2] === undefined ? null : Number(m[2]) + 0 });
    }
    return ok(out);
  };
};

export interface Said {
  b: Bi;
  p?: Record<string, string | number>;
}
const s = (en: string, ar: string, p?: Said['p']): Said => ({ b: { en, ar }, p });
export interface OpStep<V> {
  /** null for the empty structure at the start */
  op: Op | null;
  /** false: the operation could not be carried out (empty, full, not there) */
  done: boolean;
  said: Said[];
  view: V;
  /** keys touched, for the drawing */
  touched: number[];
  /** whether the rule of the structure holds after the operation */
  holds: boolean;
}
const START = s('Empty at the start.', 'فارغ في البداية.');

function run<V>(
  ops: Op[],
  apply: (o: Op, said: Said[]) => { done: boolean; touched?: number[] },
  view: () => V,
  holds: (v: V) => boolean,
): OpStep<V>[] {
  const first = view();
  const steps: OpStep<V>[] = [{ op: null, done: true, said: [START], view: first, touched: [], holds: holds(first) }];
  for (const op of ops.slice(0, MAX_OPS)) {
    const said: Said[] = [];
    const r = apply(op, said);
    const v = view();
    steps.push({ op, done: r.done, said, view: v, touched: r.touched ?? [], holds: holds(v) });
  }
  return steps;
}

// ---------------------------------------------------------------- stack
export interface StackView {
  cells: number[];
}
export function stackRun(ops: Op[]): OpStep<StackView>[] {
  const a: number[] = [];
  let expected: number[] = []; // what must be there by the rule "last in, first out", kept separately
  return run(
    ops,
    (o, said) => {
      if (o.name === 'push') {
        a.push(o.v!);
        expected = expected.concat(o.v!);
        said.push(
          s('Put ${v}$ on top. The top is now at position ${i}$.', 'ضع ${v}$ في الأعلى. القمة الآن في الموضع ${i}$.', {
            v: o.v!,
            i: a.length - 1,
          }),
        );
        return { done: true, touched: [a.length - 1] };
      }
      if (!a.length) {
        said.push(s('The stack is empty: there is nothing on top.', 'المكدس فارغ: لا شيء في القمة.'));
        return { done: false };
      }
      if (o.name === 'peek') {
        said.push(s('The top is ${v}$. Nothing changes.', 'في القمة ${v}$. ولا يتغير شيء.', { v: a[a.length - 1] }));
        return { done: true, touched: [a.length - 1] };
      }
      const v = a.pop()!;
      expected = expected.slice(0, -1);
      said.push(s('Take ${v}$ from the top. It came in last.', 'أخرج ${v}$ من القمة. وهو آخر ما دخل.', { v }));
      return { done: true };
    },
    () => ({ cells: [...a] }),
    (v) => v.cells.length === expected.length && v.cells.every((x, i) => x === expected[i]),
  );
}

// ---------------------------------------------------------------- queue in a ring buffer
export interface QueueView {
  cells: (number | null)[];
  head: number;
  size: number;
}
export const queueList = (q: QueueView): (number | null)[] =>
  Array.from({ length: q.size }, (_, i) => q.cells[(q.head + i) % q.cells.length]);
export function queueRun(ops: Op[], capacity: number): OpStep<QueueView>[] {
  const cells: (number | null)[] = Array.from({ length: capacity }, () => null);
  let [head, size] = [0, 0];
  return run(
    ops,
    (o, said) => {
      if (o.name === 'enqueue') {
        if (size === capacity) {
          said.push(
            s(
              'The queue is full: all ${c}$ places are taken. ${v}$ is not stored.',
              'الطابور ممتلئ: كل الأماكن وعددها ${c}$ مشغولة. لم يُخزَّن ${v}$.',
              { c: capacity, v: o.v! },
            ),
          );
          return { done: false };
        }
        const at = (head + size) % capacity;
        cells[at] = o.v!;
        size++;
        said.push(
          s(
            'Put ${v}$ at the back, in place $({h} + {n}) \\bmod {c} = {at}$.',
            'ضع ${v}$ في المؤخرة، في الموضع $({h} + {n}) \\bmod {c} = {at}$.',
            { v: o.v!, h: head, n: size - 1, c: capacity, at },
          ),
        );
        if (at === 0 && size > 1)
          said.push(
            s(
              'The end of the array was reached, so the queue goes on at the beginning.',
              'بلغنا نهاية المصفوفة، فيستمر الطابور من بدايتها.',
            ),
          );
        return { done: true, touched: [at] };
      }
      if (!size) {
        said.push(s('The queue is empty: nothing is at the front.', 'الطابور فارغ: لا شيء في المقدمة.'));
        return { done: false };
      }
      const v = cells[head]!;
      if (o.name === 'front') {
        said.push(s('At the front is ${v}$. Nothing changes.', 'في المقدمة ${v}$. ولا يتغير شيء.', { v }));
        return { done: true, touched: [head] };
      }
      cells[head] = null;
      const old = head;
      head = (head + 1) % capacity;
      size--;
      said.push(
        s(
          'Take ${v}$ from the front. The front moves from place ${a}$ to place ${b}$; nothing is shifted.',
          'أخرج ${v}$ من المقدمة. تنتقل المقدمة من الموضع ${a}$ إلى الموضع ${b}$ ولا يُزاح شيء.',
          { v, a: old, b: head },
        ),
      );
      return { done: true };
    },
    () => ({ cells: [...cells], head, size }),
    (q) =>
      q.size >= 0 &&
      q.size <= capacity &&
      q.cells.every((x, i) => (x !== null) === (i - q.head + capacity) % capacity < q.size),
  );
}

// ---------------------------------------------------------------- singly linked list
export interface ListNode {
  id: number;
  v: number;
  next: number | null;
}
export interface ListView {
  head: number | null;
  nodes: ListNode[];
}
/** The nodes in the order of the pointers; stops after as many steps as there are nodes. */
export function listOrder(l: ListView): ListNode[] {
  const by = new Map(l.nodes.map((n) => [n.id, n]));
  const out: ListNode[] = [];
  for (let c = l.head; c !== null && out.length <= l.nodes.length;) {
    const n = by.get(c);
    if (!n) break;
    out.push(n);
    c = n.next;
  }
  return out;
}
export function listRun(ops: Op[]): OpStep<ListView>[] {
  const nodes = new Map<number, ListNode>();
  let head: number | null = null;
  let ids = 0;
  const make = (v: number, next: number | null) => {
    const n = { id: ++ids, v, next };
    nodes.set(n.id, n);
    return n;
  };
  return run(
    ops,
    (o, said) => {
      if (o.name === 'prepend') {
        const n = make(o.v!, head);
        head = n.id;
        said.push(
          s(
            'Make a node for ${v}$. It points to the old first node, and the head points to it.',
            'أنشئ عقدة للقيمة ${v}$. تشير إلى العقدة الأولى السابقة، ويشير الرأس إليها.',
            { v: o.v! },
          ),
        );
        return { done: true, touched: [n.id] };
      }
      if (o.name === 'append') {
        const n = make(o.v!, null);
        if (head === null) {
          head = n.id;
          said.push(
            s('The list was empty: the head points to ${v}$.', 'كانت القائمة فارغة: يشير الرأس إلى ${v}$.', {
              v: o.v!,
            }),
          );
        } else {
          let c = nodes.get(head)!;
          let k = 1;
          for (; c.next !== null; k++) c = nodes.get(c.next)!;
          c.next = n.id;
          said.push(
            s(
              'Walk to the last node (${k}$ visited) and let it point to a new node with ${v}$.',
              'سر حتى آخر عقدة (زرنا ${k}$) واجعلها تشير إلى عقدة جديدة فيها ${v}$.',
              { k, v: o.v! },
            ),
          );
        }
        return { done: true, touched: [n.id] };
      }
      if (o.name === 'reverse') {
        let prev: number | null = null;
        for (let c = head; c !== null;) {
          const n: ListNode = nodes.get(c)!;
          const next = n.next;
          n.next = prev;
          prev = c;
          c = next;
        }
        head = prev;
        said.push(
          s(
            'Turn every pointer round, one node after the other. The values stay where they are.',
            'اعكس كل مؤشر، عقدة بعد عقدة. وتبقى القيم في أماكنها.',
          ),
        );
        return { done: true };
      }
      let before: ListNode | null = null;
      let looks = 0;
      for (let c = head; c !== null;) {
        const n: ListNode = nodes.get(c)!;
        looks++;
        if (n.v === o.v) {
          if (o.name === 'find') {
            said.push(
              s('Found ${v}$ at the node number ${k}$ from the head.', 'وُجد ${v}$ في العقدة رقم ${k}$ من الرأس.', {
                v: o.v!,
                k: looks,
              }),
            );
            return { done: true, touched: [n.id] };
          }
          if (before) before.next = n.next;
          else head = n.next;
          nodes.delete(n.id);
          said.push(
            before
              ? s(
                  'Found ${v}$ after ${k}$ nodes. The node before it, ${b}$, now points past it.',
                  'وُجد ${v}$ بعد زيارة ${k}$ من العقد. والعقدة التي قبله، ${b}$، تشير الآن إلى ما بعده.',
                  { v: o.v!, k: looks, b: before.v },
                )
              : s(
                  '${v}$ is the first node: the head moves on to the next one.',
                  '${v}$ في العقدة الأولى: ينتقل الرأس إلى التي بعدها.',
                  {
                    v: o.v!,
                  },
                ),
          );
          return { done: true, touched: before ? [before.id] : [] };
        }
        before = n;
        c = n.next;
      }
      said.push(
        s(
          '${v}$ is not in the list; all ${k}$ nodes were visited.',
          'لا يوجد ${v}$ في القائمة، وقد زرنا كل العقد وعددها ${k}$.',
          {
            v: o.v!,
            k: looks,
          },
        ),
      );
      return { done: false };
    },
    () => ({ head, nodes: [...nodes.values()].map((n) => ({ ...n })) }),
    (l) => {
      const order = listOrder(l);
      return order.length === l.nodes.length && new Set(order.map((n) => n.id)).size === order.length;
    },
  );
}

// ---------------------------------------------------------------- binary search tree and AVL tree
export type Tree = Node;
export const inorder = (n?: Tree): number[] => (n ? [...inorder(n.l), n.v, ...inorder(n.r)] : []);
export const height = (n?: Tree): number => (n ? 1 + Math.max(height(n.l), height(n.r)) : 0);
export const balance = (n: Tree) => height(n.l) - height(n.r);
const copy = (n?: Tree): Tree | undefined => n && { v: n.v, l: copy(n.l), r: copy(n.r) };
/** Every key of the left subtree is smaller and every key of the right one larger, by bounds passed down. */
export const isBst = (n: Tree | undefined, lo = -Infinity, hi = Infinity): boolean =>
  !n || (n.v > lo && n.v < hi && isBst(n.l, lo, n.v) && isBst(n.r, n.v, hi));
export const isAvl = (n?: Tree): boolean => !n || (Math.abs(balance(n)) <= 1 && isAvl(n.l) && isAvl(n.r));
/** "40 (22, 57 (–, 66))": a node with its children in brackets. */
export const treeText = (n?: Tree): string =>
  !n ? '–' : n.l || n.r ? `${n.v} (${treeText(n.l)}, ${treeText(n.r)})` : String(n.v);

const pathOf = (root: Tree | undefined, v: number): number[] => {
  const out: number[] = [];
  for (let n = root; n; n = v < n.v ? n.l : n.r) {
    out.push(n.v);
    if (n.v === v) break;
  }
  return out;
};
const arrows = (xs: number[]) => xs.join(' \\to ');

const rotateRight = (n: Tree): Tree => {
  const l = n.l!;
  return { v: l.v, l: l.l, r: { v: n.v, l: l.r, r: n.r } };
};
const rotateLeft = (n: Tree): Tree => {
  const r = n.r!;
  return { v: r.v, l: { v: n.v, l: n.l, r: r.l }, r: r.r };
};
function rebalance(n: Tree, said: Said[]): Tree {
  const b = balance(n);
  if (Math.abs(b) <= 1) return n;
  const left = b > 1;
  const child = (left ? n.l : n.r)!;
  const inner = left ? balance(child) < 0 : balance(child) > 0;
  said.push(
    s(
      'At ${v}$ the heights differ by $2$: left ${l}$, right ${r}$.',
      'عند ${v}$ يختلف الارتفاعان بمقدار $2$: اليسار ${l}$ واليمين ${r}$.',
      { v: n.v, l: height(n.l), r: height(n.r) },
    ),
  );
  if (inner) {
    said.push(
      left
        ? s(
            'The inner side is the higher one: first rotate ${c}$ to the left.',
            'الجانب الداخلي هو الأعلى: دوّر ${c}$ إلى اليسار أولًا.',
            {
              c: child.v,
            },
          )
        : s(
            'The inner side is the higher one: first rotate ${c}$ to the right.',
            'الجانب الداخلي هو الأعلى: دوّر ${c}$ إلى اليمين أولًا.',
            {
              c: child.v,
            },
          ),
    );
    n = left ? { ...n, l: rotateLeft(child) } : { ...n, r: rotateRight(child) };
  }
  const out = left ? rotateRight(n) : rotateLeft(n);
  said.push(
    left
      ? s('Rotate ${v}$ to the right: ${t}$ moves up.', 'دوّر ${v}$ إلى اليمين: يصعد ${t}$.', { v: n.v, t: out.v })
      : s('Rotate ${v}$ to the left: ${t}$ moves up.', 'دوّر ${v}$ إلى اليسار: يصعد ${t}$.', { v: n.v, t: out.v }),
  );
  return out;
}

export interface TreeView {
  root: Tree | undefined;
}
export function treeRun(ops: Op[], kind: 'bst' | 'avl'): OpStep<TreeView>[] {
  let root: Tree | undefined;
  const avl = kind === 'avl';
  const fix = (n: Tree, said: Said[]) => (avl ? rebalance(n, said) : n);
  /** rebalances every node on the way back from the place of the change */
  const fixPath = (n: Tree | undefined, v: number, said: Said[]): Tree | undefined => {
    if (!n) return n;
    if (v < n.v) n = { ...n, l: fixPath(n.l, v, said) };
    else if (v > n.v) n = { ...n, r: fixPath(n.r, v, said) };
    return fix(n, said);
  };
  const removeMin = (n: Tree, said: Said[]): Tree | undefined =>
    n.l ? fix({ ...n, l: removeMin(n.l, said) }, said) : n.r;
  const remove = (n: Tree, v: number, said: Said[]): Tree | undefined => {
    if (v < n.v) return fix({ ...n, l: remove(n.l!, v, said) }, said);
    if (v > n.v) return fix({ ...n, r: remove(n.r!, v, said) }, said);
    if (!n.l || !n.r) {
      const c = n.l ?? n.r;
      said.push(
        c
          ? s('It has one child, ${c}$, which takes its place.', 'له ابن واحد هو ${c}$، فيحل محله.', { c: c.v })
          : s('It is a leaf and simply disappears.', 'هو ورقة، فيُحذف مباشرة.'),
      );
      return c;
    }
    let m = n.r;
    while (m.l) m = m.l;
    said.push(
      s(
        'It has two children. The smallest key of its right subtree, ${m}$, takes its place.',
        'له ابنان. فيحل محله أصغر مفتاح في شجرته الفرعية اليمنى، وهو ${m}$.',
        { m: m.v },
      ),
    );
    return fix({ v: m.v, l: n.l, r: removeMin(n.r, said) }, said);
  };
  return run(
    ops,
    (o, said) => {
      const v = o.v!;
      const path = pathOf(root, v);
      const there = path[path.length - 1] === v;
      if (path.length) said.push(s('Way from the root: ${p}$.', 'الطريق من الجذر: ${p}$.', { p: arrows(path) }));
      if (o.name === 'find') {
        said.push(
          there
            ? s('${v}$ is found after ${k}$ comparisons of keys.', 'وُجد ${v}$ بعد مقارنته مع ${k}$ من المفاتيح.', {
                v,
                k: path.length,
              })
            : s(
                'The next place is empty, so ${v}$ is not in the tree.',
                'المكان التالي خالٍ، إذن لا يوجد ${v}$ في الشجرة.',
                { v },
              ),
        );
        return { done: there, touched: path };
      }
      if (o.name === 'insert') {
        if (there) {
          said.push(
            s('${v}$ is already there. Every key occurs once.', '${v}$ موجود من قبل. ولا يتكرر أي مفتاح.', { v }),
          );
          return { done: false, touched: [v] };
        }
        root = bstInsert(copy(root), v, []);
        const p = path[path.length - 1];
        said.push(
          p === undefined
            ? s('${v}$ becomes the root.', 'يصبح ${v}$ الجذر.', { v })
            : v < p
              ? s('${v}$ becomes the left child of ${p}$.', 'يصبح ${v}$ الابن الأيسر للعقدة ${p}$.', { v, p })
              : s('${v}$ becomes the right child of ${p}$.', 'يصبح ${v}$ الابن الأيمن للعقدة ${p}$.', { v, p }),
        );
        if (avl) root = fixPath(root, v, said);
        return { done: true, touched: [v] };
      }
      if (!there) {
        said.push(s('${v}$ is not in the tree. Nothing changes.', 'لا يوجد ${v}$ في الشجرة. ولا يتغير شيء.', { v }));
        return { done: false };
      }
      root = remove(root!, v, said);
      return { done: true, touched: path.slice(0, -1) };
    },
    () => ({ root: copy(root) }),
    (t) => isBst(t.root) && (!avl || isAvl(t.root)),
  );
}
export const preorder = pre;

// ---------------------------------------------------------------- min-heap in an array
export interface HeapView {
  h: number[];
}
export const isHeap = (h: number[]) => h.every((v, i) => i === 0 || h[(i - 1) >> 1] <= v);
/** The heap as a tree, for the drawing. */
export const heapTree = (h: number[], i = 0): Tree | undefined =>
  i < h.length ? { v: h[i], l: heapTree(h, 2 * i + 1), r: heapTree(h, 2 * i + 2) } : undefined;
export function heapRun(ops: Op[]): OpStep<HeapView>[] {
  const h: number[] = [];
  return run(
    ops,
    (o, said) => {
      if (o.name === 'insert') {
        h.push(o.v!);
        let i = h.length - 1;
        said.push(s('Put ${v}$ at the end, position ${i}$.', 'ضع ${v}$ في النهاية، في الموضع ${i}$.', { v: o.v!, i }));
        while (i > 0) {
          const p = (i - 1) >> 1;
          if (h[p] <= h[i]) {
            said.push(s('Its parent ${p}$ is not larger: stop.', 'أبوه ${p}$ ليس أكبر منه: توقف.', { p: h[p] }));
            break;
          }
          said.push(
            s(
              'Its parent ${p}$ at position ${j}$ is larger: swap them.',
              'أبوه ${p}$ في الموضع ${j}$ أكبر منه: بدّلهما.',
              { p: h[p], j: p },
            ),
          );
          [h[p], h[i]] = [h[i], h[p]];
          i = p;
        }
        return { done: true, touched: [i] };
      }
      if (!h.length) {
        said.push(s('The heap is empty.', 'الكومة فارغة.'));
        return { done: false };
      }
      if (o.name === 'peek') {
        said.push(s('The smallest key is at the root: ${v}$.', 'أصغر مفتاح في الجذر: ${v}$.', { v: h[0] }));
        return { done: true, touched: [0] };
      }
      const min = h[0];
      const last = h.pop()!;
      if (!h.length) {
        said.push(s('Take out ${v}$, the only key.', 'أخرج ${v}$، وهو المفتاح الوحيد.', { v: min }));
        return { done: true };
      }
      h[0] = last;
      said.push(
        s(
          'Take out the root ${v}$. The last key, ${l}$, moves to the root.',
          'أخرج الجذر ${v}$. وينتقل آخر مفتاح، ${l}$، إلى الجذر.',
          { v: min, l: last },
        ),
      );
      let i = 0;
      while (2 * i + 1 < h.length) {
        let c = 2 * i + 1;
        if (c + 1 < h.length && h[c + 1] < h[c]) c++;
        if (h[i] <= h[c]) {
          said.push(s('No child is smaller than ${v}$: stop.', 'لا ابن أصغر من ${v}$: توقف.', { v: h[i] }));
          break;
        }
        said.push(
          s('Swap ${v}$ with its smallest child ${c}$.', 'بدّل ${v}$ مع أصغر أبنائه ${c}$.', { v: h[i], c: h[c] }),
        );
        [h[i], h[c]] = [h[c], h[i]];
        i = c;
      }
      return { done: true, touched: [i] };
    },
    () => ({ h: [...h] }),
    (v) => isHeap(v.h),
  );
}

// ---------------------------------------------------------------- hash table
export type Slot = number | null | 'deleted';
export interface HashView {
  m: number;
  /** chaining: the chain of every slot */
  chains?: number[][];
  /** linear probing: one key per slot; a deleted key leaves a mark */
  slots?: Slot[];
  size: number;
}
/** v mod m, never negative. */
export const hashOf = (v: number, m: number) => ((v % m) + m) % m;
export const hashKeys = (t: HashView): number[] =>
  t.chains ? t.chains.flat() : t.slots!.filter((x): x is number => typeof x === 'number');
/** The rule of each method: a key can be found from its own slot. */
export function hashHolds(t: HashView): boolean {
  const keys = hashKeys(t);
  if (new Set(keys).size !== keys.length || keys.length !== t.size) return false;
  if (t.chains) return t.chains.every((c, i) => c.every((v) => hashOf(v, t.m) === i));
  return t.slots!.every((v, i) => {
    if (typeof v !== 'number') return true;
    for (let j = hashOf(v, t.m); j !== i; j = (j + 1) % t.m) if (t.slots![j] === null) return false;
    return true;
  });
}
export function hashRun(ops: Op[], m: number, method: 'chaining' | 'probing'): OpStep<HashView>[] {
  const chains: number[][] = Array.from({ length: m }, () => []);
  const slots: Slot[] = Array.from({ length: m }, () => null);
  let size = 0;
  const chained = (o: Op, said: Said[]) => {
    const v = o.v!;
    const i = hashOf(v, m);
    const c = chains[i];
    const at = c.indexOf(v);
    if (o.name === 'insert') {
      if (at >= 0) {
        said.push(s('${v}$ is already there.', '${v}$ موجود من قبل.', { v }));
        return { done: false, touched: [i] };
      }
      said.push(
        c.length
          ? s(
              'Slot ${i}$ is in use (collision): add ${v}$ at the end of its chain.',
              'الخانة ${i}$ مشغولة (تصادم): أضف ${v}$ في نهاية سلسلتها.',
              { i, v },
            )
          : s('Slot ${i}$ is empty: ${v}$ starts its chain.', 'الخانة ${i}$ خالية: يبدأ ${v}$ سلسلتها.', { i, v }),
      );
      c.push(v);
      size++;
      return { done: true, touched: [i] };
    }
    if (at < 0) {
      said.push(
        s(
          'The chain of slot ${i}$ does not hold ${v}$; ${k}$ keys were compared.',
          'لا تحوي سلسلة الخانة ${i}$ المفتاح ${v}$، وقد قورن بعدد ${k}$ من المفاتيح.',
          { i, v, k: c.length },
        ),
      );
      return { done: false, touched: [i] };
    }
    if (o.name === 'delete') {
      c.splice(at, 1);
      size--;
      said.push(s('Take ${v}$ out of the chain of slot ${i}$.', 'أخرج ${v}$ من سلسلة الخانة ${i}$.', { v, i }));
    } else
      said.push(
        s(
          'Found ${v}$ at place ${k}$ of the chain of slot ${i}$.',
          'وُجد ${v}$ في المكان ${k}$ من سلسلة الخانة ${i}$.',
          { v, k: at + 1, i },
        ),
      );
    return { done: true, touched: [i] };
  };
  const probed = (o: Op, said: Said[]) => {
    const v = o.v!;
    const seen: number[] = [];
    let free = -1;
    let at = -1;
    for (let k = 0, i = hashOf(v, m); k < m; k++, i = (i + 1) % m) {
      seen.push(i);
      if (slots[i] === v) {
        at = i;
        break;
      }
      if (slots[i] !== null && slots[i] !== 'deleted') continue;
      if (free < 0) free = i;
      if (slots[i] === null) break;
    }
    said.push(s('Slots looked at: ${p}$.', 'الخانات التي نُظر فيها: ${p}$.', { p: arrows(seen) }));
    if (o.name === 'insert') {
      if (at >= 0) said.push(s('${v}$ is already there.', '${v}$ موجود من قبل.', { v }));
      else if (free < 0)
        said.push(s('Every slot is taken: ${v}$ is not stored.', 'كل الخانات مشغولة: لم يُخزَّن ${v}$.', { v }));
      else {
        slots[free] = v;
        size++;
        said.push(
          s('Put ${v}$ into the first free slot, ${i}$.', 'ضع ${v}$ في أول خانة متاحة، وهي ${i}$.', { v, i: free }),
        );
        return { done: true, touched: [free] };
      }
      return { done: false, touched: at >= 0 ? [at] : [] };
    }
    if (at < 0) {
      said.push(s('${v}$ is not in the table.', 'لا يوجد ${v}$ في الجدول.', { v }));
      return { done: false };
    }
    if (o.name === 'delete') {
      slots[at] = 'deleted';
      size--;
      said.push(
        s(
          'Mark slot ${i}$ as deleted. An empty slot would end the search for keys that stand behind it.',
          'علّم الخانة ${i}$ محذوفة. فلو صارت خالية لتوقف عندها البحث عن المفاتيح الواقعة بعدها.',
          { i: at },
        ),
      );
    } else said.push(s('Found ${v}$ in slot ${i}$.', 'وُجد ${v}$ في الخانة ${i}$.', { v, i: at }));
    return { done: true, touched: [at] };
  };
  return run(
    ops,
    (o, said) => {
      said.push(
        s(
          'Slot by the hash function: $h({v}) = {v} \\bmod {m} = {i}$.',
          'الخانة من دالة التجزئة: $ h({v}) = {v} \\bmod {m} = {i}$.',
          { v: o.v!, m, i: hashOf(o.v!, m) },
        ),
      );
      return method === 'chaining' ? chained(o, said) : probed(o, said);
    },
    () => (method === 'chaining' ? { m, chains: chains.map((c) => [...c]), size } : { m, slots: [...slots], size }),
    hashHolds,
  );
}
