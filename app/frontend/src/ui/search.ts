// The search entry point (Algevia 4.0 Release S, H08): pages, exercise categories, laboratories and puzzle types, all from
// lists the application already has. Lessons and personal items join with the index of Release Z (G01).
export interface SearchItem {
  id: string;
  title: string;
  /** where it belongs, shown beside it */
  group: string;
  href: string;
  /** other words it is found by: the other language, the identifier */
  also: string[];
}

/** Letter case, Arabic vowel marks, and letters often typed for one another do not matter. */
export const normalizeText = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}|\u0640/gu, '') // accents, vowel marks and the lengthening stroke
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Every word of the query must start a word of the item; an exact name in either language comes first,
 * then matching titles, then the rest. */
export function searchItems(items: SearchItem[], query: string, max = 12): SearchItem[] {
  const words = normalizeText(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  const starts = (text: string, w: string) =>
    ` ${text}`.includes(` ${w}`) || text.includes(` ال${w}`) || text.startsWith(`ال${w}`);
  return items
    .map((item, order) => {
      const title = normalizeText(item.title);
      const all = `${title} ${normalizeText(item.also.join(' '))} ${normalizeText(item.group)}`;
      if (!words.every((w) => starts(all, w))) return null;
      const score = [item.title, ...item.also].some((n) => normalizeText(n) === words.join(' '))
        ? 0
        : title.startsWith(words[0])
          ? 1
          : words.every((w) => starts(title, w))
            ? 2
            : 3;
      return { item, score, order };
    })
    .filter((x) => x !== null)
    .sort((a, b) => a.score - b.score || a.order - b.order)
    .slice(0, max)
    .map((x) => x.item);
}
