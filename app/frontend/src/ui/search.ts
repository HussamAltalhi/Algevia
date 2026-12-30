// The search of the application (Algevia 4.0 Release S H08, Release Z G01): matching and ranking, without any content. What is
// searched is collected in searchIndex.ts; everything happens in this tab, and a query is never sent or stored.
import type { NoteLink } from '../learning/notes.ts';

export interface SearchItem {
  id: string;
  title: string;
  /** what it is, shown beside it */
  group: string;
  href: string;
  /** other names it is found by: the other language, the identifier */
  also: string[];
  /** a second line: the name in the other language, or where it belongs */
  note?: string;
  /** words it is found by last, e.g. the text of a note */
  text?: string;
  /** how a note refers to it (absent: it cannot) */
  link?: NoteLink;
}

/** Letter case, Arabic vowel marks, digits of either script and letters often typed for one another do not matter. */
export const normalizeText = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}|\u0640/gu, '') // accents, vowel marks and the lengthening stroke
    .replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 15))
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/(?<=\d)(?:x| x )(?=\d)/g, ' ') // 2x2 and 2×2
    .trim();
const words = (s: string) => normalizeText(s).split(' ').filter(Boolean);
/** An Arabic word without the article and what is joined to it: والمصفوفة, بالمصفوفة and المصفوفة are found like مصفوفة. */
const bare = (w: string) => w.replace(/^(?:[وفبك]?ال|لل)(?=\p{L}{2})/u, '');
/** The usual plural of a word in ة (مصفوفات, مصفوفة), and a plural without its ending (احتمالات, احتمال). */
const single = (w: string) => w.replace(/(?<=\p{L}{3})ات$/u, 'ه');
const stem = (w: string) => w.replace(/(?<=\p{L}{3})ات$/u, '');
/** Long enough to forgive a typing error in it. */
const long = (w: string) => bare(w).length >= 4;

/** Words of a question that name nothing ("determinant of a 2×2 matrix"): what is found without them comes last. */
const FILLERS = new Set(
  'a an the of for and or in on to with is are what how why ما هو هي كيف لماذا في من الي علي عن مع و او'.split(' '),
);

interface Name {
  /** its words without articles, to compare whole names */
  plain: string;
  forms: string[];
}
interface Prepared {
  item: SearchItem;
  names: Name[];
  /** the words of everything it is found by */
  all: string[];
}
const forms = (w: string[]) => [...new Set(w.flatMap((x) => [x, bare(x), single(bare(x))]))];
const nameOf = (s: string): Name => {
  const w = words(s);
  return { plain: w.map(bare).join(' '), forms: forms(w) };
};
const prepare = (item: SearchItem): Prepared => {
  const names = [item.title, ...item.also].map(nameOf);
  const rest = forms(words([item.group, item.note ?? '', item.text ?? ''].join(' ')));
  return { item, names, all: [...names.flatMap((n) => n.forms), ...rest] };
};
const cache = new WeakMap<readonly SearchItem[], Prepared[]>();
function prepared(items: readonly SearchItem[]): Prepared[] {
  let p = cache.get(items);
  if (!p) cache.set(items, (p = items.map(prepare)));
  return p;
}

/** Whether `x` begins with `w`, but for one letter that is wrong, missing, too many or swapped with its neighbour. */
function nearly(w: string, x: string): boolean {
  let i = 0;
  while (i < w.length && w[i] === x[i]) i++;
  const go = (from: number, at: number) => x.startsWith(w.slice(from), at);
  return (
    i === w.length ||
    go(i + 1, i + 1) ||
    go(i, i + 1) ||
    go(i + 1, i) ||
    (w[i] === x[i + 1] && w[i + 1] === x[i] && go(i + 2, i + 2))
  );
}
const begins = (w: string, x: string) => x.startsWith(w);

/** Every word of the query must begin a word of the item. A whole name comes first, then names that begin with the query,
 *  then names with all its words, then the rest; what is alike keeps the order of the list. After them comes what matches
 *  without words like "of", and what matches a plural without its ending. When nothing does, words of four letters or
 *  more may have one typing error (`near`). */
export function search(items: readonly SearchItem[], query: string): { hits: SearchItem[]; near: boolean } {
  const all = words(query);
  if (!all.length) return { hits: [], near: false };
  const run = (q: string[], fits: (w: string, x: string) => boolean) => {
    const plain = q.map(bare).join(' ');
    const asked = q.map((w) => forms([w]));
    const has = (list: string[], w: string[]) => list.some((x) => w.some((y) => fits(y, x)));
    return prepared(items)
      .flatMap((p, order) => {
        if (!asked.every((w) => has(p.all, w))) return [];
        const score = p.names.some((n) => n.plain === plain)
          ? 0
          : p.names.some((n) => n.plain.startsWith(plain))
            ? 1
            : p.names.some((n) => asked.every((w) => has(n.forms, w)))
              ? 2
              : 3;
        return [{ item: p.item, score, order }];
      })
      .sort((a, b) => a.score - b.score || a.order - b.order)
      .map((x) => x.item);
  };
  const told = all.filter((w) => !FILLERS.has(w));
  const q = told.length ? told : all;
  const plurals = q.some((w) => stem(w) !== w);
  const hits = [
    ...new Set([
      ...run(all, begins),
      ...(q.length < all.length ? run(q, begins) : []),
      ...(plurals ? run(q.map(stem), begins) : []),
    ]),
  ];
  if (hits.length || !q.some(long)) return { hits, near: false };
  const close = run(q, (w, x) => (long(w) ? nearly(w, x) : begins(w, x)));
  return { hits: close, near: close.length > 0 };
}
export const searchItems = (items: readonly SearchItem[], query: string, max = 12): SearchItem[] =>
  search(items, query).hits.slice(0, max);
