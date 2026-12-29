// AUD-029 / D-69: crossword dictionary 3.0. Version 2.0 stays byte-identical so stored crosswords and word searches
// replay; 3.0 = 2.0 with reviewed corrections plus new original entries, and is what new puzzles use.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compactDictionary } from '../../scripts/build-app-dictionaries.ts';
import { DICT_ENTRIES, DICT_VERSION, dictionaryEntries, dictVersionOf } from '../../src/data/dictionaries.ts';
import { isValidArabicAnswer, normalizeArabic, normalizeEnglish } from '../../src/engines/puzzles/arabic.ts';
import { generateCrossword, type DictEntry } from '../../src/engines/puzzles/crossword.ts';
import { generateWordSearch } from '../../src/engines/puzzles/wordsearch.ts';
import type { Difficulty } from '../../src/core/types.ts';

const FRONT = resolve(import.meta.dirname, '../..');
const DIR = resolve(FRONT, 'public/data/dictionaries');
const bytes = (f: string) => readFileSync(resolve(DIR, f));
type Entry = DictEntry & { id: string; word: string; category: string; categoryAr?: string; categoryEn?: string };
const entries = (f: string) => (JSON.parse(bytes(f).toString('utf8')) as { entries: Entry[] }).entries;
const corrections = (
  JSON.parse(readFileSync(resolve(FRONT, '../../data/source/dictionaries/corrections-3.json'), 'utf8')) as {
    corrections: Record<string, { clue?: string; word?: string; drop?: boolean; reason: string }>;
  }
).corrections;
const sha = (f: string) => createHash('sha256').update(bytes(f)).digest('hex');

/** The clue spells out its own answer: a whole word (Arabic also after a clitic or the article), or an English word
 * that starts with an answer of four or more letters. */
function leaks(e: Entry, lang: 'ar' | 'en') {
  if (lang === 'en')
    return (e.clue.toUpperCase().match(/[A-Z]+/g) ?? []).some(
      (w) => w === e.normalized || (e.normalized.length >= 4 && w.startsWith(e.normalized)),
    );
  return e.clue
    .split(/[\s،,.:؛()«»-]+/)
    .filter(Boolean)
    .map(normalizeArabic)
    .some((w) => w === e.normalized || w.replace(/^(?:[وفبلك]?ال|[وفبلك])/, '') === e.normalized);
}

describe('crossword dictionaries 2.0 (frozen) and 3.0 (AUD-029, D-69)', () => {
  it('the numbers on Home are those of the files', () => {
    for (const lang of ['ar', 'en'] as const) {
      const file = JSON.parse(bytes(`app/${lang}-3.json`).toString('utf8')) as Parameters<typeof dictionaryEntries>[0];
      expect(DICT_ENTRIES[lang], lang).toBe(dictionaryEntries(file).length);
    }
  });
  it('2.0 is byte-identical to the published files stored puzzles were made from', () => {
    expect(sha('ar.json')).toBe('196d03bf66bda8925666dc773be4f16d8f9fa61d793c441150c562b83e909521');
    expect(sha('en.json')).toBe('3c6cc5379d6294bc7a90f442273a5d88fa177c7a115f986dd0cd78997b14f0b2');
  });

  it('the compact copies the app loads hold every entry of the full files, in the same order (D-88)', () => {
    for (const f of ['ar-3.json', 'en-3.json']) {
      const text = bytes(`app/${f}`).toString('utf8');
      expect(compactDictionary(bytes(f).toString('utf8'), '3.0'), 'run scripts/build-app-dictionaries.ts').toBe(text);
      const got = dictionaryEntries(JSON.parse(text) as Parameters<typeof dictionaryEntries>[0]);
      const full = entries(f).map((e) => {
        const rest: Partial<Entry> = { ...e };
        for (const k of ['source', 'license', 'verificationStatus'] as const) delete rest[k];
        return rest;
      });
      expect(got).toEqual(full);
    }
  });

  it('the manifest lists both versions with matching sizes and hashes', () => {
    const m = JSON.parse(bytes('manifest.json').toString('utf8')) as {
      dictionaries: {
        language: string;
        file: string;
        entries: number;
        bytes: number;
        sha256: string;
        version: string;
      }[];
    };
    expect(m.dictionaries.map((d) => `${d.file}@${d.version}`).sort()).toEqual([
      'ar-3.json@3.0',
      'ar.json@2.0',
      'en-3.json@3.0',
      'en.json@2.0',
    ]);
    for (const d of m.dictionaries) {
      expect(d.bytes).toBe(bytes(d.file).length);
      expect(d.sha256).toBe(sha(d.file));
      expect(d.entries).toBe(entries(d.file).length);
    }
  });

  for (const lang of ['ar', 'en'] as const)
    it(`${lang} 3.0: valid, unique, labelled, no clue gives its own answer`, () => {
      const list = entries(`${lang}-3.json`);
      expect(new Set(list.map((e) => e.id)).size).toBe(list.length);
      // 2.0 keeps a few repeated answers with different clues (a puzzle never repeats an answer); new ones are unique
      const old = new Set(entries(`${lang}.json`).map((e) => e.id));
      const answers = new Map<string, number>();
      for (const e of list) answers.set(e.normalized, (answers.get(e.normalized) ?? 0) + 1);
      for (const e of list.filter((x) => !old.has(x.id))) expect(answers.get(e.normalized), e.id).toBe(1);
      for (const e of list) {
        const n = lang === 'ar' ? normalizeArabic(e.word) : normalizeEnglish(e.word);
        expect(n, e.id).toBe(e.normalized);
        expect(e.length, e.id).toBe([...n].length);
        if (lang === 'ar') expect(isValidArabicAnswer(n), e.id).toBe(true);
        else expect(n, e.id).toMatch(/^[A-Z]{2,}$/);
        expect(e.categoryAr && e.categoryEn, `${e.id} theme labels`).toBeTruthy();
        expect(leaks(e, lang), `${e.id} ${e.word}: ${e.clue}`).toBe(false);
      }
      // every theme is large enough for a themed puzzle
      const themes = new Map<string, number>();
      for (const e of list) themes.set(e.category, (themes.get(e.category) ?? 0) + 1);
      for (const [th, n] of themes) expect(n, th).toBeGreaterThanOrEqual(20);
    });

  it('3.0 = 2.0 with the reviewed corrections applied, plus new entries', () => {
    for (const lang of ['ar', 'en'] as const) {
      const v2 = entries(`${lang}.json`);
      const v3 = new Map(entries(`${lang}-3.json`).map((e) => [e.id, e]));
      for (const e of v2) {
        const f = corrections[e.id];
        if (f?.drop) {
          expect(v3.has(e.id), e.id).toBe(false);
          continue;
        }
        const n = v3.get(e.id)!;
        expect(n, e.id).toBeDefined();
        expect(n.normalized, `${e.id} keeps its grid form`).toBe(e.normalized);
        expect(n.clue, e.id).toBe(f?.clue ?? e.clue);
        expect(n.word, e.id).toBe(f?.word ?? e.word);
      }
      expect(v3.size).toBeGreaterThan(v2.length);
    }
    // every correction names a 2.0 entry and says why
    const ids = new Set([...entries('ar.json'), ...entries('en.json')].map((e) => e.id));
    for (const [id, f] of Object.entries(corrections)) {
      expect(ids.has(id), id).toBe(true);
      expect(f.reason.length, id).toBeGreaterThan(5);
    }
  });

  it('the 2.0 clue that gave its own answer away is the kind of defect 3.0 removes', () => {
    const v2 = entries('en.json').find((e) => e.id === 'EN-programming-023')!;
    expect(leaks(v2, 'en')).toBe(true);
    expect(
      leaks(
        entries('en-3.json').find((e) => e.id === 'EN-programming-023')!,
        'en',
      ),
    ).toBe(false);
  });

  it('every 3.0 theme makes crosswords and word searches', () => {
    for (const lang of ['ar', 'en'] as const) {
      const list = entries(`${lang}-3.json`);
      for (const th of new Set(list.map((e) => e.category))) {
        for (const level of [1, 3] as Difficulty[]) {
          const c = generateCrossword(list, lang, level, `dict3/${th}`, th);
          expect(c, `${lang} ${th} L${level}`).not.toBeNull();
          for (const w of c!.words) expect(w.entry.category).toBe(th);
        }
        const ws = generateWordSearch(list, { language: lang, size: 12, difficulty: 'medium', theme: th, seed: 'd3' });
        expect(ws, `${lang} ${th} word search`).not.toBeNull();
      }
    }
  });

  it('stored puzzles name their dictionary; none recorded means 2.0', () => {
    expect(DICT_VERSION).toBe('3.0');
    expect(dictVersionOf(undefined)).toBe('2.0');
    expect(dictVersionOf(null)).toBe('2.0');
    expect(dictVersionOf('3.0')).toBe('3.0');
    expect(dictVersionOf('9.9')).toBeNull();
  });

  it('a 2.0 crossword regenerates from 2.0 and not from 3.0 (why 2.0 is kept)', () => {
    const v2 = entries('ar.json');
    const v3 = entries('ar-3.json');
    let differs = 0;
    for (const seed of ['r1', 'r2', 'r3', 'r4', 'r5']) {
      const a = generateCrossword(v2, 'ar', 2, seed)!;
      expect(generateCrossword(v2, 'ar', 2, seed)!.fingerprint).toBe(a.fingerprint);
      if (generateCrossword(v3, 'ar', 2, seed)?.fingerprint !== a.fingerprint) differs++;
    }
    expect(differs).toBeGreaterThan(0);
  });
});

describe('crossword generation does not depend on the JavaScript engine (crossword@2.1.0, D-69)', () => {
  /** Run `f` with Array.prototype.sort replaced by another correct sort (stable insertion sort): a different engine. */
  function withOtherSort<T>(f: () => T): T {
    const native = Array.prototype.sort;
    Array.prototype.sort = function <U>(this: U[], cmp?: (a: U, b: U) => number) {
      const c = cmp ?? ((a: U, b: U) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0));
      for (let i = 1; i < this.length; i++) {
        const v = this[i];
        let j = i - 1;
        while (j >= 0 && c(this[j], v) > 0) {
          this[j + 1] = this[j];
          j--;
        }
        this[j + 1] = v;
      }
      return this;
    } as typeof native;
    try {
      return f();
    } finally {
      Array.prototype.sort = native;
    }
  }
  const v3 = entries('en-3.json');
  const seeds = ['e1', 'e2', 'e3', 'e4', 'e5', 'e6'];

  it('the same seed gives the same crossword with any sort implementation', () => {
    for (const seed of seeds) {
      const here = generateCrossword(v3, 'en', 3, seed)!;
      expect(here.generatorVersion).toBe('crossword@2.1.0');
      expect(withOtherSort(() => generateCrossword(v3, 'en', 3, seed))!.fingerprint, seed).toBe(here.fingerprint);
    }
  });

  it('the defect it fixes: the 2.0.0 order (kept for old records) changes with the sort implementation', () => {
    let differs = 0;
    for (const seed of seeds) {
      const here = generateCrossword(v3, 'en', 3, seed, null, 40, true)!;
      expect(here.generatorVersion).toBe('crossword@2.0.0');
      if (withOtherSort(() => generateCrossword(v3, 'en', 3, seed, null, 40, true))!.fingerprint !== here.fingerprint)
        differs++;
    }
    expect(differs).toBeGreaterThan(0);
  });
});
