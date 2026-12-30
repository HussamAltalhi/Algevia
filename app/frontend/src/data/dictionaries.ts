import type { DictEntry, Lang } from '../engines/puzzles/crossword.ts';
import { dataUrl } from './corpus.ts';

/**
 * Dictionary versions (D-69). 2.0 (`ar.json`, `en.json`) is frozen: a stored crossword or word search regenerates only
 * from the entries it was made from, so History replays use the version recorded in the puzzle (none recorded = 2.0).
 * New puzzles use DICT_VERSION.
 */
export const DICT_VERSIONS = ['2.0', '3.0'] as const;
export type DictVersion = (typeof DICT_VERSIONS)[number];
export const DICT_VERSION: DictVersion = '3.0';
/** Entries of the current dictionaries, for Home: checked by a unit test instead of loading 120 KB to count them. */
export const DICT_ENTRIES: Record<Lang, number> = { ar: 930, en: 437 };
/** The version a stored puzzle was made from: its recorded `dict` param, or 2.0 for puzzles made before D-69. */
export function dictVersionOf(v: unknown): DictVersion | null {
  if (v === undefined || v === null) return '2.0';
  return (DICT_VERSIONS as readonly unknown[]).includes(v) ? (v as DictVersion) : null;
}
/** Release Y (D-88): 3.0 is loaded from its compact copy (scripts/build-app-dictionaries.ts), which leaves out the
 *  source, licence and review status of the full file `<language>-3.json`. */
const file = (lang: Lang, v: DictVersion) => (v === '2.0' ? `${lang}.json` : `app/${lang}-3.json`);
export type AppEntry = DictEntry & { categoryAr?: string; categoryEn?: string };
interface Compact {
  language: Lang;
  categories: Record<string, [ar: string, en: string]>;
  entries: [id: string, word: string, clue: string, category: string, difficulty: number, normalized?: string][];
}
/** The entries of a dictionary file, full or compact. */
export function dictionaryEntries(d: { entries: DictEntry[] } | Compact): AppEntry[] {
  if (!('categories' in d)) return d.entries;
  return d.entries.map(([id, word, clue, category, difficulty, normalized = word]) => ({
    id,
    word,
    normalized,
    language: d.language,
    length: [...normalized].length,
    clue,
    category,
    difficulty,
    categoryAr: d.categories[category][0],
    categoryEn: d.categories[category][1],
  }));
}

const cache = new Map<string, Promise<DictEntry[]>>();
export function loadDictionary(lang: Lang, version: DictVersion = DICT_VERSION): Promise<DictEntry[]> {
  const key = `${lang}@${version}`;
  if (!cache.has(key))
    cache.set(
      key,
      fetch(dataUrl(`dictionaries/${file(lang, version)}`))
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then((d: { entries: DictEntry[] } | Compact) =>
          dictionaryEntries(d).filter((e) => typeof e.normalized === 'string' && typeof e.clue === 'string'),
        )
        .catch((e: unknown) => {
          cache.delete(key); // a failed load (offline, network error) is retried next time, not remembered
          throw e;
        }),
    );
  return cache.get(key)!;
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
