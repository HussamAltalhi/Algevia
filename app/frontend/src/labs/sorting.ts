// B05: sorting and searching step by step. Every comparison and every change of the array is one step, with the line of
// the pseudocode that caused it. Bubble, selection and insertion sort, the partition and the binary search follow the
// rules of the exercises (CS04): positions from 0, Lomuto's partition with the last element as pivot.
export type SortId = 'bubble' | 'insertion' | 'selection' | 'merge' | 'quick' | 'heap';

export type SortKind =
  | 'start'
  | 'compare'
  | 'compareKey'
  | 'comparePivot'
  | 'compareMerge'
  | 'swap'
  | 'shift'
  | 'write'
  | 'take'
  | 'place'
  | 'min'
  | 'inPlace'
  | 'split'
  | 'pivot'
  | 'pivotPlaced'
  | 'child'
  | 'sift'
  | 'heapReady'
  | 'takeMax'
  | 'noSwap'
  | 'done';
export interface SortStep {
  k: SortKind;
  /** the array after the step */
  a: number[];
  /** line of the pseudocode, from 0 */
  line: number;
  /** the positions compared or changed */
  at: number[];
  /** names shown under positions, e.g. { 3: 'min' } */
  mark: Record<number, string>;
  /** the part of the array being worked on, both ends included */
  range: [number, number];
  /** positions that hold their final value */
  done: number[];
  p: Record<string, number | string>;
  comparisons: number;
  /** exchanges of two elements */
  swaps: number;
  /** single writes into the array (shifts, insertions, merging) */
  writes: number;
  /** merge sort: the two halves that are being merged, and how much of each is used */
  halves?: { l: number[]; r: number[]; i: number; j: number };
  /** insertion sort: the element taken out */
  held?: number;
}

export const PSEUDO: Record<SortId, string[]> = {
  bubble: [
    'for end = n - 1 down to 1',
    '    swapped = false',
    '    for j = 0 to end - 1',
    '        if a[j] > a[j + 1]',
    '            swap a[j], a[j + 1]',
    '            swapped = true',
    '    if not swapped: stop',
  ],
  insertion: [
    'for i = 1 to n - 1',
    '    key = a[i];  j = i - 1',
    '    while j >= 0 and a[j] > key',
    '        a[j + 1] = a[j];  j = j - 1',
    '    a[j + 1] = key',
  ],
  selection: [
    'for i = 0 to n - 2',
    '    min = i',
    '    for j = i + 1 to n - 1',
    '        if a[j] < a[min]:  min = j',
    '    if min != i: swap a[i], a[min]',
  ],
  merge: [
    'sort(lo, hi):',
    '    if lo >= hi: return',
    '    mid = (lo + hi) div 2',
    '    sort(lo, mid);  sort(mid + 1, hi)',
    '    L = copy of a[lo..mid];  R = copy of a[mid+1..hi]',
    '    for k = lo to hi',
    '        if R is used up, or L is not and L[i] <= R[j]',
    '            a[k] = L[i];  i = i + 1',
    '        else',
    '            a[k] = R[j];  j = j + 1',
  ],
  quick: [
    'sort(lo, hi):',
    '    if lo >= hi: return',
    '    pivot = a[hi];  i = lo - 1',
    '    for j = lo to hi - 1',
    '        if a[j] < pivot',
    '            i = i + 1;  if i != j: swap a[i], a[j]',
    '    swap a[i + 1], a[hi]   (the pivot)',
    '    sort(lo, i);  sort(i + 2, hi)',
  ],
  heap: [
    'for i = n div 2 - 1 down to 0: sift(i, n)',
    'for end = n - 1 down to 1',
    '    swap a[0], a[end]',
    '    sift(0, end)',
    'sift(i, size):',
    '    while i has a child:  c = the larger child',
    '        if a[i] >= a[c]: stop',
    '        swap a[i], a[c];  i = c',
  ],
};
/** The longest array that is accepted: every trace then has fewer than 250 steps. */
export const MAX_SORT = 12;

const upTo = (n: number, from = 0) => Array.from({ length: Math.max(0, n - from) }, (_, i) => from + i);

export function sortTrace(id: SortId, input: readonly number[]): SortStep[] {
  const a = [...input];
  const n = a.length;
  const steps: SortStep[] = [];
  const done = new Set<number>();
  let [comparisons, swaps, writes] = [0, 0, 0];
  let range: [number, number] = [0, n - 1];
  const put = (
    k: SortKind,
    line: number,
    at: number[] = [],
    p: SortStep['p'] = {},
    mark: SortStep['mark'] = {},
    more: Pick<SortStep, 'halves' | 'held'> = {},
  ) =>
    steps.push({
      k,
      line,
      at,
      p,
      mark,
      a: [...a],
      range: [...range],
      done: [...done].sort((x, y) => x - y),
      comparisons,
      swaps,
      writes,
      ...more,
    });
  const swap = (i: number, j: number) => {
    [a[i], a[j]] = [a[j], a[i]];
    swaps++;
  };
  put('start', 0);
  // where it ends: at the loop that has no pass left, or at the outermost call
  let last = id === 'heap' ? 1 : 0;

  if (id === 'bubble') {
    for (let end = n - 1; end >= 1; end--) {
      range = [0, end];
      let swapped = false;
      for (let j = 0; j < end; j++) {
        comparisons++;
        put('compare', 3, [j, j + 1], { i: j, j: j + 1, x: a[j], y: a[j + 1], r: rel(a[j], a[j + 1]) }, { [j]: 'j' });
        if (a[j] > a[j + 1]) {
          swap(j, j + 1);
          swapped = true;
          put('swap', 4, [j, j + 1], { i: j, j: j + 1 }, { [j + 1]: 'j+1' });
        }
      }
      done.add(end);
      if (!swapped) {
        upTo(end).forEach((i) => done.add(i));
        put('noSwap', 6);
        last = 6;
        break;
      }
    }
  }

  if (id === 'insertion')
    for (let i = 1; i < n; i++) {
      range = [0, i];
      const key = a[i];
      put('take', 1, [i], { i, x: key }, { [i]: 'i' }, { held: key });
      let j = i - 1;
      while (j >= 0) {
        comparisons++;
        put('compareKey', 2, [j], { i: j, x: a[j], y: key, r: rel(a[j], key) }, { [j]: 'j' }, { held: key });
        if (a[j] <= key) break;
        a[j + 1] = a[j];
        writes++;
        put('shift', 3, [j, j + 1], { i: j, j: j + 1, x: a[j] }, { [j]: 'j' }, { held: key });
        j--;
      }
      a[j + 1] = key;
      writes++;
      put('place', 4, [j + 1], { i: j + 1, x: key, s: i - 1 - j });
    }

  if (id === 'selection')
    for (let i = 0; i < n - 1; i++) {
      range = [i, n - 1];
      let m = i;
      for (let j = i + 1; j < n; j++) {
        comparisons++;
        const p = { i: j, j: m, x: a[j], y: a[m], r: rel(a[j], a[m]) };
        if (a[j] < a[m]) {
          put('compare', 3, [j, m], p, { [j]: 'j', [m]: 'min' });
          m = j;
          put('min', 3, [m], { i: m, x: a[m] }, { [m]: 'min' });
        } else put('compare', 3, [j, m], p, { [j]: 'j', [m]: 'min' });
      }
      if (m !== i) swap(i, m);
      done.add(i);
      put(m === i ? 'inPlace' : 'swap', 4, m === i ? [i] : [i, m], { i, j: m, x: a[i] }, { [i]: 'i' });
    }

  if (id === 'merge') {
    const sort = (lo: number, hi: number) => {
      if (lo >= hi) return;
      const mid = Math.floor((lo + hi) / 2);
      range = [lo, hi];
      put('split', 2, [], { lo, mid, next: mid + 1, hi }, { [mid]: 'mid' });
      sort(lo, mid);
      sort(mid + 1, hi);
      range = [lo, hi];
      const [l, r] = [a.slice(lo, mid + 1), a.slice(mid + 1, hi + 1)];
      let [i, j] = [0, 0];
      for (let k = lo; k <= hi; k++) {
        if (i < l.length && j < r.length) {
          comparisons++;
          put(
            'compareMerge',
            6,
            [],
            { x: l[i], y: r[j], r: rel(l[i], r[j]) },
            { [k]: 'k' },
            { halves: { l, r, i, j } },
          );
        }
        const left = j === r.length || (i < l.length && l[i] <= r[j]);
        a[k] = left ? l[i++] : r[j++];
        writes++;
        if (lo === 0 && hi === n - 1) done.add(k);
        put(
          'write',
          left ? 7 : 9,
          [k],
          { k, x: a[k], from: left ? 'L' : 'R' },
          { [k]: 'k' },
          { halves: { l, r, i, j } },
        );
      }
    };
    sort(0, n - 1);
  }

  if (id === 'quick') {
    const sort = (lo: number, hi: number) => {
      if (lo >= hi) {
        if (lo === hi) done.add(lo);
        return;
      }
      range = [lo, hi];
      const pivot = a[hi];
      let i = lo - 1;
      const marks = (j?: number) => ({
        ...(i >= lo ? { [i]: 'i' } : {}),
        ...(j === undefined ? {} : { [j]: i === j ? 'i, j' : 'j' }),
        [hi]: 'pivot',
      });
      put('pivot', 2, [hi], { i: hi, x: pivot, lo, hi }, marks());
      for (let j = lo; j < hi; j++) {
        comparisons++;
        put('comparePivot', 4, [j, hi], { i: j, x: a[j], y: pivot, r: rel(a[j], pivot) }, marks(j));
        if (a[j] < pivot) {
          i++;
          if (i !== j) {
            swap(i, j);
            put('swap', 5, [i, j], { i, j }, marks(j));
          }
        }
      }
      const at = i + 1;
      if (at !== hi) swap(at, hi);
      done.add(at);
      put('pivotPlaced', 6, at === hi ? [at] : [at, hi], { i: at, x: pivot }, { [at]: 'pivot' });
      sort(lo, at - 1);
      sort(at + 1, hi);
    };
    sort(0, n - 1);
  }

  if (id === 'heap') {
    const sift = (from: number, size: number) => {
      let i = from;
      while (2 * i + 1 < size) {
        let c = 2 * i + 1;
        if (c + 1 < size) {
          comparisons++;
          const [x, y] = [a[c], a[c + 1]];
          put('child', 5, [c, c + 1], { i: c, j: c + 1, x, y, r: rel(x, y), p: i }, { [i]: 'i' });
          if (y > x) c++;
        }
        comparisons++;
        put('compare', 6, [i, c], { i, j: c, x: a[i], y: a[c], r: rel(a[i], a[c]) }, { [i]: 'i', [c]: 'c' });
        if (a[i] >= a[c]) break;
        swap(i, c);
        put('sift', 7, [i, c], { i, j: c, x: a[c] }, { [c]: 'i' });
        i = c;
      }
    };
    for (let i = Math.floor(n / 2) - 1; i >= 0; i--) sift(i, n);
    put('heapReady', 0, [0], { x: a[0] });
    for (let end = n - 1; end >= 1; end--) {
      swap(0, end);
      done.add(end);
      range = [0, end - 1];
      put('takeMax', 2, [0, end], { x: a[end], j: end }, { [end]: 'end' });
      sift(0, end);
    }
  }

  range = [0, n - 1];
  upTo(n).forEach((i) => done.add(i));
  put('done', last);
  return steps;
}
/** How x compares with y, as a sign. */
export const rel = (x: number, y: number) => (x < y ? '<' : x > y ? '>' : '=');

// ---------------------------------------------------------------- searching
export type SearchId = 'linear' | 'binary';
export const SEARCH_PSEUDO: Record<SearchId, string[]> = {
  linear: ['for i = 0 to n - 1', '    if a[i] = t: return i', 'return "not found"'],
  binary: [
    'lo = 0;  hi = n - 1',
    'while lo <= hi',
    '    mid = (lo + hi) div 2',
    '    if a[mid] = t: return mid',
    '    if a[mid] < t: lo = mid + 1',
    '    else: hi = mid - 1',
    'return "not found"',
  ],
};
export interface SearchStep {
  k: 'start' | 'probe' | 'found' | 'missing';
  line: number;
  /** the part that can still hold the value; empty when lo > hi */
  lo: number;
  hi: number;
  mid: number | null;
  /** how a[mid] compares with the value looked for */
  r: string;
  looks: number;
}
export function searchTrace(id: SearchId, a: readonly number[], t: number): SearchStep[] {
  let [lo, hi, looks] = [0, a.length - 1, 0];
  const steps: SearchStep[] = [{ k: 'start', line: 0, lo, hi, mid: null, r: '', looks }];
  const put = (k: SearchStep['k'], line: number, mid: number | null, r = '') =>
    steps.push({ k, line, lo, hi, mid, r, looks });
  while (lo <= hi) {
    const mid = id === 'linear' ? lo : Math.floor((lo + hi) / 2);
    looks++;
    const r = rel(a[mid], t);
    if (r === '=') {
      put('found', id === 'linear' ? 1 : 3, mid, r);
      return steps;
    }
    put('probe', id === 'linear' ? 1 : r === '<' ? 4 : 5, mid, r);
    if (id === 'linear' || r === '<') lo = mid + 1;
    else hi = mid - 1;
  }
  put('missing', id === 'linear' ? 2 : 6, null);
  return steps;
}
export const isSorted = (a: readonly number[]) => a.every((x, i) => i === 0 || a[i - 1] <= x);
