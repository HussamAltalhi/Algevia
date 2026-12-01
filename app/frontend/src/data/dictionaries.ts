import type { DictEntry, Lang } from '../engines/puzzles/crossword.ts';
import { dataUrl } from './corpus.ts';

const cache = new Map<Lang, Promise<DictEntry[]>>();
export function loadDictionary(lang: Lang): Promise<DictEntry[]> {
  if (!cache.has(lang))
    cache.set(
      lang,
      fetch(dataUrl(`dictionaries/${lang}.json`))
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then((d: { entries: DictEntry[] }) =>
          d.entries.filter((e) => typeof e.normalized === 'string' && typeof e.clue === 'string'),
        ),
    );
  return cache.get(lang)!;
}
export async function dictionaryThemes(lang: Lang) {
  const entries = await loadDictionary(lang);
  const m = new Map<string, { id: string; label: string; n: number }>();
  for (const e of entries) {
    const label =
      (e as DictEntry & { categoryAr?: string; categoryEn?: string })[lang === 'ar' ? 'categoryAr' : 'categoryEn'] ??
      e.category;
    const cur = m.get(e.category) ?? { id: e.category, label, n: 0 };
    cur.n++;
    m.set(e.category, cur);
  }
  return [...m.values()].sort((a, b) => b.n - a.n);
}
