// E12: growth of declared structures by documented rules. Nested loops are chosen from a list of patterns, a recurrence
// has the form T(n) = a T(n/b) + n^k log^p n, and known algorithms come from a table. Programs are never analysed.
import { Rat } from '../core/rational.ts';
import type { Bi } from '../learn/types.ts';

// ---------------------------------------------------------------- nested loops
/** How the variable of a level runs; u is the variable of the loop around it. */
export type LoopKind = 'n' | 'step' | 'const' | 'double' | 'halve' | 'outer' | 'rest' | 'multiples';
export interface Level {
  k: LoopKind;
  /** step width, constant bound or factor */
  c: number;
}
export const MAX_LEVELS = 4;
/** Patterns that refer to the loop around them; not possible for the outermost loop. */
export const DEPENDENT: LoopKind[] = ['outer', 'rest', 'multiples'];
const VARS = ['i', 'j', 'k', 'l'];

export function loopCode(levels: Level[]): string[] {
  const body = (d: number): string[] => {
    const pad = '    '.repeat(d);
    if (d === levels.length) return [`${pad}count += 1`];
    const [v, u] = [VARS[d], VARS[d - 1]];
    const { k, c } = levels[d];
    const inner = body(d + 1);
    if (k === 'double') return [`${pad}${v} = 1`, `${pad}while ${v} < n:`, ...inner, `${pad}    ${v} = ${v} * ${c}`];
    if (k === 'halve') return [`${pad}${v} = n`, `${pad}while ${v} > 1:`, ...inner, `${pad}    ${v} = ${v} // ${c}`];
    const range = {
      n: '1, n + 1',
      step: `1, n + 1, ${c}`,
      const: `1, ${c + 1}`,
      outer: `1, ${u} + 1`,
      rest: `${u}, n + 1`,
      multiples: `${u}, n + 1, ${u}`,
    }[k];
    return [`${pad}for ${v} in range(${range}):`, ...inner];
  };
  return body(0);
}

/** Runs the loops and counts the innermost statement; null when more than `limit` steps would be needed. */
export function loopCount(levels: Level[], n: number, limit = 1e6): number | null {
  let count = 0;
  let steps = 0;
  const go = (d: number, u: number): boolean => {
    if (d === levels.length) {
      count++;
      return true;
    }
    const { k, c } = levels[d];
    const pass = (v: number) => ++steps <= limit && go(d + 1, v);
    if (k === 'double') {
      for (let v = 1; v < n; v *= c) if (!pass(v)) return false;
      return true;
    }
    if (k === 'halve') {
      for (let v = n; v > 1; v = Math.floor(v / c)) if (!pass(v)) return false;
      return true;
    }
    const from = k === 'rest' || k === 'multiples' ? u : 1;
    const to = k === 'const' ? c : k === 'outer' ? u : n;
    const by = k === 'step' ? c : k === 'multiples' ? u : 1;
    for (let v = from; v <= to; v += by) if (!pass(v)) return false;
    return true;
  };
  return go(0, 1) ? count : null;
}

/** Theta(n^a log^b n u^c): the work of a loop, u being the variable of the loop around it. */
export interface Growth {
  a: number;
  b: number;
  c: number;
}
export type LoopRule =
  'power' | 'harmonicSum' | 'fixed' | 'logPasses' | 'geometric' | 'shrinking' | 'upToOuter' | 'rest' | 'multiples';
export interface LevelRule {
  rule: LoopRule;
  /** the work of one complete run of this loop */
  g: Growth;
}
/** The rules from the innermost loop outwards; null at the first level that they do not cover. */
export function loopRules(levels: Level[]): (LevelRule | null)[] {
  const out: (LevelRule | null)[] = levels.map(() => null);
  let g: Growth = { a: 0, b: 0, c: 0 };
  for (let d = levels.length - 1; d >= 0; d--) {
    const r = rule(levels[d].k, g);
    if (!r) return out;
    out[d] = r;
    g = r.g;
  }
  return out;
}
/** `g` is the work of the body as a function of n and of the variable v of this loop (exponent c). */
function rule(k: LoopKind, { a, b, c }: Growth): LevelRule | null {
  switch (k) {
    case 'n':
    case 'step':
      return c < 0
        ? { rule: 'harmonicSum', g: { a, b: b + 1, c: 0 } }
        : { rule: 'power', g: { a: a + c + 1, b, c: 0 } };
    case 'const':
      return { rule: 'fixed', g: { a, b, c: 0 } };
    case 'double':
    case 'halve':
      if (c < 0) return { rule: 'shrinking', g: { a, b, c: 0 } };
      return c > 0 ? { rule: 'geometric', g: { a: a + c, b, c: 0 } } : { rule: 'logPasses', g: { a, b: b + 1, c: 0 } };
    case 'outer':
      return c < 0 ? null : { rule: 'upToOuter', g: { a, b, c: c + 1 } };
    case 'rest':
      return c < 0 ? null : { rule: 'rest', g: { a: a + c + 1, b, c: 0 } };
    case 'multiples':
      return c < 0 ? null : { rule: 'multiples', g: { a: a + c + 1, b, c: -1 } };
  }
}
const power = (v: string, e: number) => (e === 0 ? '' : e === 1 ? v : `${v}^{${e}}`);
export function growthTex({ a, b, c }: Growth, u = 'u'): string {
  const log = b === 0 ? '' : b === 1 ? '\\log n' : `\\log^{${b}} n`;
  if (c < 0) return `\\frac{${[power('n', a), log].filter(Boolean).join('\\,') || '1'}}{${u}}`;
  return [power('n', a), log, power(u, c)].filter(Boolean).join('\\,') || '1';
}
export const growthAt = ({ a, b }: Pick<Growth, 'a' | 'b'>, n: number) => n ** a * Math.log2(n) ** b;

/** Without steps, factors or multiples the count is a polynomial in n: its coefficients from the constant term up, and
 *  the first n for which it holds. The degree is at most the number of
 *  levels, so the counts at one point more than that determine it. */
export function loopPolynomial(levels: Level[]): { coef: Rat[]; from: number } | null {
  if (!levels.every((l) => ['n', 'const', 'outer', 'rest'].includes(l.k))) return null;
  let from = Math.max(1, ...levels.filter((l) => l.k === 'const').map((l) => l.c));
  const xs = Array.from({ length: levels.length + 1 }, (_, i) => from + i);
  let coef: Rat[] = xs.map(() => Rat.ZERO);
  for (const x of xs) {
    const y = loopCount(levels, x, 5e6);
    if (y === null) return null;
    let term: Rat[] = [Rat.of(y)];
    for (const z of xs) {
      if (z === x) continue;
      // times (n - z) / (x - z)
      const next = [...term, Rat.ZERO].map((_, i) =>
        (i > 0 ? term[i - 1] : Rat.ZERO).sub((term[i] ?? Rat.ZERO).mul(z)).div(x - z),
      );
      term = next;
    }
    coef = coef.map((q, i) => q.add(term[i] ?? Rat.ZERO));
  }
  const at = (n: number) => coef.reduceRight((sum, q) => sum.mul(n).add(q), Rat.ZERO);
  while (from > 1 && at(from - 1).eq(loopCount(levels, from - 1, 5e6)!)) from--;
  return { coef, from };
}

/** Real counts for growing n: doubling from 4 while a run stays below the limit. At most the last 8 are returned. */
export function loopTable(levels: Level[], limit = 2e5): { n: number; count: number }[] {
  const rows: { n: number; count: number }[] = [];
  for (let n = 4; n <= 2 ** 20; n *= 2) {
    const count = loopCount(levels, n, limit);
    if (count === null) break;
    rows.push({ n, count });
  }
  return rows.slice(-8);
}

// ---------------------------------------------------------------- recurrences
export interface Recurrence {
  a: number;
  b: Rat;
  k: Rat;
  p: number;
}
export type Master =
  | { ok: false; why: 'a' | 'b' }
  | {
      ok: true;
      /** 1: the leaves decide, 2: all levels alike, 3: the root decides */
      case: 1 | 2 | 3;
      /** the logarithm of a to the base b when it is a fraction */
      exact: Rat | null;
      approx: number;
      tex: string;
      /** the value of the bound at n, with logarithms to the base b; NaN where it is not defined */
      at: (n: number) => number;
    };
const ratPow = (x: Rat, e: number): Rat => {
  let r = Rat.ONE;
  for (let i = 0; i < Math.abs(e); i++) r = r.mul(x);
  return e < 0 ? Rat.ONE.div(r) : r;
};
/** a^s and b^r compared exactly: the sign of log_b a - r/s for b > 1. */
export const compareLog = (a: number, b: Rat, k: Rat): number => {
  const d = ratPow(Rat.of(a), Number(k.d)).sub(ratPow(b, Number(k.n)));
  return d.isZero() ? 0 : d.n > 0n ? 1 : -1;
};
export function exactLog(a: number, b: Rat): Rat | null {
  const x = Math.log(a) / Math.log(b.toNumber());
  for (let s = 1; s <= 12; s++) {
    const r = Math.round(x * s);
    if (Math.abs(r) <= 200 && Math.abs(r - x * s) < 1e-6 && compareLog(a, b, Rat.of(r, s)) === 0) return Rat.of(r, s);
  }
  return null;
}
const nPow = (e: Rat): string => (e.isZero() ? '' : e.eq(1) ? 'n' : `n^{${e.toString()}}`);
const logTex = (p: number) => (p === 0 ? '' : p === 1 ? '\\log n' : `\\log^{${p}} n`);
export const costTex = (k: Rat, p: number) => [nPow(k), logTex(p)].filter(Boolean).join('\\,') || '1';

/** The Master theorem with the usual extension by logarithms (p any whole number). */
export function master({ a, b, k, p }: Recurrence): Master {
  if (a < 1) return { ok: false, why: 'a' };
  if (b.toNumber() <= 1) return { ok: false, why: 'b' };
  const [B, K] = [b.toNumber(), k.toNumber()];
  const exact = exactLog(a, b);
  const approx = Math.log(a) / Math.log(B);
  const lg = (n: number) => Math.log(n) / Math.log(B);
  const base = { ok: true as const, exact, approx };
  const sign = compareLog(a, b, k);
  if (sign > 0)
    return {
      ...base,
      case: 1,
      tex: exact ? nPow(exact) || '1' : `n^{\\log_{${b.tex()}} ${a}}`,
      at: (n) => n ** approx,
    };
  if (sign < 0) return { ...base, case: 3, tex: costTex(k, p), at: (n) => n ** K * lg(n) ** p };
  if (p >= 0) return { ...base, case: 2, tex: costTex(k, p + 1), at: (n) => n ** K * lg(n) ** (p + 1) };
  if (p === -1)
    return {
      ...base,
      case: 2,
      tex: `${nPow(k)}${k.isZero() ? '' : '\\,'}\\log\\log n`,
      at: (n) => n ** K * Math.log(lg(n)),
    };
  return { ...base, case: 2, tex: costTex(k, 0), at: (n) => n ** K };
}

export interface TreeLevel {
  /** a^j subproblems of size b^(m-j) */
  j: number;
  nodes: number;
  size: number;
  each: number;
  total: number;
}
/** The recursion tree for n = b^m with T(1) = 1 and logarithms to the base b. Whole numbers when k and p are whole and not
 *  negative; every number stays below 2^53, so these are exact. Needs a whole b. */
export function recursionTree(
  { a, b, k, p }: Recurrence,
  most = 6,
): { m: number; levels: TreeLevel[]; total: number; exact: boolean } | null {
  if (!b.isInt() || b.toNumber() < 2 || a < 1) return null;
  const [B, K] = [b.toNumber(), k.toNumber()];
  const build = (m: number) => {
    const levels: TreeLevel[] = [];
    for (let j = 0; j <= m; j++) {
      const size = B ** (m - j);
      const each = j === m ? 1 : B ** ((m - j) * K) * (m - j) ** p;
      levels.push({ j, nodes: a ** j, size, each, total: a ** j * each });
    }
    return { m, levels, total: levels.reduce((x, l) => x + l.total, 0) };
  };
  let m = most;
  while (m > 2 && build(m).total > 1e12) m--;
  const t = build(m);
  const exact = k.isInt() && K >= 0 && p >= 0 && t.levels.every((l) => l.total < 2 ** 53) && t.total < 2 ** 53;
  return { ...t, exact };
}
/** T(b^m) for m = 1 … by the recurrence itself, T(1) = 1. */
export function recurrenceValues({ a, b, k, p }: Recurrence, m: number): { n: number; t: number }[] {
  const [B, K] = [b.toNumber(), k.toNumber()];
  let t = 1;
  return Array.from({ length: m }, (_, i) => {
    t = a * t + B ** ((i + 1) * K) * (i + 1) ** p;
    return { n: B ** (i + 1), t };
  });
}

// ---------------------------------------------------------------- known algorithms
export type Group = 'search' | 'sort' | 'graph' | 'structure';
export interface Known {
  id: string;
  group: Group;
  name: Bi;
  /** null: not usually stated apart */
  best: string | null;
  average: string | null;
  worst: string;
  space: string;
  why: Bi;
  /** sorting only: equal elements keep their order */
  stable?: boolean;
}
/** The sorting algorithms that keep equal elements in their order, in the versions of labs/sorting.ts. */
const STABLE = ['bubble', 'insertion', 'merge'];
const row = (
  id: string,
  group: Group,
  name: [string, string],
  cost: [best: string | null, average: string | null, worst: string, space: string],
  why: [string, string],
): Known => ({
  id,
  group,
  name: { en: name[0], ar: name[1] },
  best: cost[0],
  average: cost[1],
  worst: cost[2],
  space: cost[3],
  why: { en: why[0], ar: why[1] },
  ...(group === 'sort' ? { stable: STABLE.includes(id) } : {}),
});
const [L, NL, N2, NM] = ['\\log n', 'n \\log n', 'n^{2}', 'n + m'];
export const KNOWN: Known[] = [
  row(
    'linear-search',
    'search',
    ['Linear search', 'البحث الخطي'],
    ['1', 'n', 'n', '1'],
    [
      'It may find the value at the first place, but it looks at all $n$ places when the value is missing.',
      'قد يجد القيمة في أول موضع، لكنه ينظر في كل المواضع وعددها $n$ إذا كانت القيمة غير موجودة.',
    ],
  ),
  row(
    'binary-search',
    'search',
    ['Binary search (sorted data)', 'البحث الثنائي (بيانات مرتبة)'],
    ['1', L, L, '1'],
    [
      'Every look halves the range that is left, and $n$ can be halved about $\\log_2 n$ times.',
      'كل نظرة تنصّف المجال المتبقي، ويمكن تنصيف $n$ نحو $\\log_2 n$ مرة.',
    ],
  ),
  row(
    'bubble',
    'sort',
    ['Bubble sort', 'فرز الفقاعات'],
    ['n', N2, N2, '1'],
    [
      'Up to $n - 1$ passes over up to $n - 1$ pairs. If a pass swaps nothing, it stops: sorted data need one pass.',
      'حتى $n - 1$ من المرورات على $n - 1$ من الأزواج على الأكثر. ويتوقف إذا لم يبدّل مرور شيئًا، فتكفي البيانات المرتبة مرورًا واحدًا.',
    ],
  ),
  row(
    'insertion',
    'sort',
    ['Insertion sort', 'فرز الإدراج'],
    ['n', N2, N2, '1'],
    [
      'It shifts once for every pair that stands in the wrong order. Sorted data have none, reversed data have $\\frac{n(n-1)}{2}$.',
      'يُجري إزاحة واحدة لكل زوج ترتيبه خاطئ. لا يوجد أي زوج كهذا في البيانات المرتبة، ويوجد $\\frac{n(n-1)}{2}$ في البيانات المعكوسة.',
    ],
  ),
  row(
    'selection',
    'sort',
    ['Selection sort', 'فرز الاختيار'],
    [N2, N2, N2, '1'],
    [
      'It always searches the whole rest for the smallest element: $\\frac{n(n-1)}{2}$ comparisons for every input.',
      'يبحث دائمًا في الباقي كله عن أصغر عنصر: $\\frac{n(n-1)}{2}$ من المقارنات مهما كانت المدخلات.',
    ],
  ),
  row(
    'merge',
    'sort',
    ['Merge sort', 'الفرز بالدمج'],
    [NL, NL, NL, 'n'],
    [
      'About $\\log_2 n$ levels, and merging costs $n$ on each: $T(n) = 2T(n/2) + n$. The copies need space for $n$ elements.',
      'نحو $\\log_2 n$ من المستويات، ويكلف الدمج $n$ في كل منها: $T(n) = 2T(n/2) + n$. وتحتاج النسخ إلى مكان يتسع لعدد $n$ من العناصر.',
    ],
  ),
  row(
    'quick',
    'sort',
    ['Quicksort (last element as pivot)', 'الفرز السريع (العنصر الأخير محورًا)'],
    [NL, NL, N2, 'n'],
    [
      'Good pivots split in halves. On sorted data every pivot splits off nothing: $(n-1) + (n-2) + \\cdots$ comparisons, and the calls are nested $n$ deep (about $\\log n$ on average).',
      'المحاور الجيدة تقسّم إلى نصفين. أما في البيانات المرتبة فلا يفصل أي محور شيئًا: $(n-1) + (n-2) + \\cdots$ من المقارنات، وتتداخل الاستدعاءات بعمق $n$ (ونحو $\\log n$ في المتوسط).',
    ],
  ),
  row(
    'heapsort',
    'sort',
    ['Heapsort (different keys)', 'فرز الكومة (مفاتيح مختلفة)'],
    [NL, NL, NL, '1'],
    [
      'Building the heap costs $n$. Then the largest key is taken $n$ times, and each repair goes down at most $\\log_2 n$ levels.',
      'يكلف بناء الكومة $n$. ثم يؤخذ أكبر مفتاح $n$ مرة، وينزل كل إصلاح $\\log_2 n$ من المستويات على الأكثر.',
    ],
  ),
  row(
    'bfs',
    'graph',
    ['Breadth-first search', 'البحث بالعرض أولًا'],
    [null, null, NM, 'n'],
    [
      'Every vertex enters the queue at most once, and every edge is looked at once or twice.',
      'يدخل كل رأس الطابور مرة واحدة على الأكثر، ويُنظر إلى كل حافة مرة أو مرتين.',
    ],
  ),
  row(
    'dfs',
    'graph',
    ['Depth-first search', 'البحث بالعمق أولًا'],
    [null, null, NM, 'n'],
    [
      'Every vertex is visited at most once, and every edge is looked at once or twice. The stack can hold a path through all vertices.',
      'يُزار كل رأس مرة واحدة على الأكثر، ويُنظر إلى كل حافة مرة أو مرتين. وقد يضم المكدس مسارًا يمر بكل الرؤوس.',
    ],
  ),
  row(
    'topo',
    'graph',
    ['Topological order (Kahn)', 'الترتيب الطوبولوجي (كان)'],
    [null, null, NM, 'n'],
    [
      'Every vertex is written down once and every arrow is removed once.',
      'يُكتب كل رأس مرة واحدة ويُحذف كل سهم مرة واحدة.',
    ],
  ),
  row(
    'dijkstra',
    'graph',
    ['Dijkstra with a heap', 'دايكسترا مع كومة'],
    [null, null, '(n + m) \\log n', NM],
    [
      'Every vertex is taken from the heap and every edge may add an entry; each of these costs $\\log n$.',
      'يُؤخذ كل رأس من الكومة، وقد تضيف كل حافة مدخلًا، وتكلفة كل عملية من هذه $\\log n$.',
    ],
  ),
  row(
    'bellman-ford',
    'graph',
    ['Bellman–Ford', 'بلمان-فورد'],
    [null, null, 'n \\cdot m', 'n'],
    [
      'Up to $n - 1$ rounds, and each relaxes all $m$ edges.',
      'حتى $n - 1$ من الجولات، وترخي كل جولة كل الحواف وعددها $m$.',
    ],
  ),
  row(
    'prim',
    'graph',
    ['Prim with a heap', 'بريم مع كومة'],
    [null, null, '(n + m) \\log n', NM],
    [
      'Like Dijkstra: every edge may enter the heap, and each heap operation costs $\\log n$.',
      'مثل دايكسترا: قد تدخل كل حافة الكومة، وتكلفة كل عملية على الكومة $\\log n$.',
    ],
  ),
  row(
    'kruskal',
    'graph',
    ['Kruskal', 'كروسكال'],
    [null, null, 'n + m \\log m', NM],
    [
      'Sorting the $m$ edges decides. Joining the parts costs hardly more than one step per edge.',
      'يحسم فرز الحواف وعددها $m$. أما ضم الأجزاء فلا يكاد يكلف أكثر من خطوة لكل حافة.',
    ],
  ),
  row(
    'stack-queue',
    'structure',
    ['Stack, queue: put in or take out', 'المكدس والطابور: إدخال أو إخراج'],
    ['1', '1', '1', '1'],
    ['Only one end is touched; nothing is shifted.', 'لا يُمَس إلا طرف واحد، ولا يُزاح شيء.'],
  ),
  row(
    'list-find',
    'structure',
    ['Linked list: find', 'القائمة المترابطة: بحث'],
    ['1', 'n', 'n', '1'],
    ['There is no way to jump: the search follows the pointers.', 'لا يمكن القفز: يتبع البحث المؤشرات.'],
  ),
  row(
    'bst',
    'structure',
    ['Binary search tree: find, insert', 'شجرة البحث الثنائية: بحث، إدراج'],
    ['1', L, 'n', '1'],
    [
      'The way is as long as the tree is high. Keys in random order give about $\\log n$ levels, sorted keys give a chain of $n$.',
      'الطريق بطول ارتفاع الشجرة. المفاتيح ذات الترتيب العشوائي تعطي نحو $\\log n$ من المستويات، والمفاتيح المرتبة تعطي سلسلة طولها $n$.',
    ],
  ),
  row(
    'avl',
    'structure',
    ['AVL tree: find', 'شجرة AVL: بحث'],
    ['1', L, L, '1'],
    [
      'Heights of neighbouring subtrees differ by at most $1$, so the height is at most $1.45 \\log_2 n + 1$. Insertion always goes down to a free place, so it costs $\\log n$ in every case.',
      'لا يختلف ارتفاعا الشجرتين الفرعيتين بأكثر من $1$، فلا يزيد الارتفاع على $1.45 \\log_2 n + 1$. وينزل الإدراج دائمًا حتى مكان خالٍ، فتكلفته $\\log n$ في كل الأحوال.',
    ],
  ),
  row(
    'heap-insert',
    'structure',
    ['Heap: insert', 'الكومة: إدراج'],
    ['1', '1', L, '1'],
    [
      'The new key rises at most one level at a time. Keys in random order rise only a constant number of levels on average.',
      'يصعد المفتاح الجديد مستوى بعد مستوى. والمفاتيح ذات الترتيب العشوائي لا تصعد في المتوسط إلا عددًا ثابتًا من المستويات.',
    ],
  ),
  row(
    'heap-remove',
    'structure',
    ['Heap: remove the smallest', 'الكومة: إخراج الأصغر'],
    ['1', L, L, '1'],
    [
      'The last key moves to the root and sinks, usually almost to the bottom.',
      'ينتقل آخر مفتاح إلى الجذر ثم يهبط، ويصل عادة إلى قرب القاع.',
    ],
  ),
  row(
    'hash',
    'structure',
    ['Hash table: find, insert', 'جدول التجزئة: بحث، إدراج'],
    ['1', '1', 'n', '1'],
    [
      'With a good hash function and enough slots few keys share a slot. In the worst case all $n$ keys fall into the same one.',
      'مع دالة تجزئة جيدة وعدد كافٍ من الخانات تشترك مفاتيح قليلة في خانة واحدة. وفي أسوأ حالة تقع كل المفاتيح وعددها $n$ في الخانة نفسها.',
    ],
  ),
];
