// Algevia 4.0 Release Z (G01): the search over the published names, in both languages, without a browser.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { DomainReference, LearnIndex, Names } from '../../src/learn/types.ts';
import { refHref } from '../../src/learn/refs.ts';
import { ROUTES } from '../../src/ui/nav.ts';
import { normalizeText, search, searchItems, type SearchItem } from '../../src/ui/search.ts';
import { contentItems, ownItems, pageItems, practiceItems, puzzleItems } from '../../src/ui/searchIndex.ts';

const read = <T>(p: string) =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../../public/data/learn/${p}`, import.meta.url)), 'utf8')) as T;
const index = read<LearnIndex>('manifest.json');
const names = read<Names>('names.json');
const all = (lang: 'ar' | 'en') => [
  ...pageItems(lang),
  ...puzzleItems(lang, 'seed'),
  ...contentItems(lang, index, names),
  ...practiceItems(lang),
];
const lists = { ar: all('ar'), en: all('en') };
const item = (id: string, title: string, more: Partial<SearchItem> = {}): SearchItem => ({
  id,
  title,
  group: '',
  href: '',
  also: [],
  ...more,
});

describe('what the search finds', () => {
  it('names every concept, term and formula of the reference files, and nothing else', () => {
    for (const d of index.domains) {
      const r = read<DomainReference>(`${d.id}/reference.json`);
      expect(names[d.id]).toEqual({
        concepts: r.concepts.map((c) => [c.id, c.name.en, c.name.ar]),
        terms: r.terms.map((c) => [c.id, c.term.en, c.term.ar, ...(c.abbr ? [c.abbr] : [])]),
        formulas: r.formulas.map((c) => [c.id, c.name.en, c.name.ar]),
      });
    }
    expect(Object.keys(names).sort()).toEqual(index.domains.map((d) => d.id).sort());
  });
  it('every entry has its own identifier and leads to a page of the application', () => {
    for (const list of Object.values(lists)) {
      expect(new Set(list.map((i) => i.id)).size).toBe(list.length);
      for (const i of list) {
        expect(i.title, i.id).not.toBe('');
        expect(i.group, i.id).not.toMatch(/^search\./);
        expect(ROUTES, i.href).toContain(i.href.replace(/^#\//, '').split('?')[0]);
        const l = i.link;
        if (l && 'title' in l) expect(refHref(l)).toBe(i.href);
      }
    }
  });
  it('finds every entry by its full name in either language, before anything that only contains it', () => {
    for (const lang of ['ar', 'en'] as const)
      for (const i of lists[lang])
        for (const q of i.also.filter((n) => normalizeText(n))) {
          const { hits, near } = search(lists[lang], q);
          expect(near, q).toBe(false);
          const place = hits.findIndex((h) => h.id === i.id);
          expect(place, `${lang}: ${q}`).toBeGreaterThanOrEqual(0);
          // only entries with the same name may stand before it
          const same = (h: SearchItem) => [h.title, ...h.also].some((n) => search([item('x', n)], q).hits.length);
          expect(hits.slice(0, place).every(same), `${lang}: ${q}`).toBe(true);
        }
  });
  it('keeps an entry while its name is typed letter by letter', () => {
    for (const lang of ['ar', 'en'] as const)
      for (const i of lists[lang].filter((x) => x.id.startsWith('lesson:')).slice(0, 60))
        for (let n = 1; n <= i.title.length; n++) {
          const q = i.title.slice(0, n);
          if (normalizeText(q))
            expect(
              search(lists[lang], q).hits.map((h) => h.id),
              q,
            ).toContain(i.id);
        }
  });
});

describe('matching', () => {
  it('an Arabic word is found with or without its article and what is joined to it', () => {
    const list = [item('a', 'المصفوفات والمحددات'), item('b', 'محدد مصفوفة'), item('c', 'الف')];
    for (const q of ['مصفوفات', 'المصفوفات', 'والمصفوفات', 'بالمصفوفات', 'محددات', 'الم', 'ال'])
      expect(
        searchItems(list, q).map((i) => i.id),
        q,
      ).toContain('a');
    expect(searchItems(list, 'المحدد').map((i) => i.id)).toEqual(['b', 'a']);
    expect(searchItems(list, 'ألف').map((i) => i.id)).toEqual(['c']);
  });
  it('short Arabic nouns are found without their article, and plurals by their singular and the other way round', () => {
    const list = [
      item('limit', 'الحد'),
      item('matrix', 'المصفوفة'),
      item('chance', 'احتمال'),
      item('sets', 'المجموعات'),
    ];
    const found = (q: string) => searchItems(list, q).map((i) => i.id);
    expect(found('حد')).toEqual(['limit']);
    expect(found('مصفوفات')).toEqual(['matrix']);
    expect(found('المصفوفات')).toEqual(['matrix']);
    expect(found('مجموعة')).toEqual(['sets']);
    expect(found('احتمالات')).toEqual(['chance']);
    // the article does not make a short word long enough for a typing error
    expect(search(list, 'الجد')).toEqual({ hits: [], near: false });
    // a plural is found by its own name first
    const both = [item('sum', 'مجموع'), item('sets', 'مجموعات')];
    expect(searchItems(both, 'مجموعات').map((i) => i.id)).toEqual(['sets', 'sum']);
  });
  it('digits of either script are the same', () => {
    expect(searchItems([item('a', 'محدد 3 × 3')], 'محدد ٣').length).toBe(1);
    expect(searchItems([item('a', 'سورة ٣')], '3').length).toBe(1);
    expect(normalizeText('۱۲٣')).toBe('123');
  });
  it('a question is found by the words that name something; 2x2 is 2×2', () => {
    const list = [item('a', 'The 2×2 determinant'), item('b', 'Proof of an identity'), item('c', 'محدد المصفوفة 2×2')];
    for (const [q, id] of [
      ['determinant of a 2x2', 'a'],
      ['what is the determinant', 'a'],
      ['2 X 2 determinant', 'a'],
      ['proof of', 'b'],
      ['ما هو محدد المصفوفة ٢×٢', 'c'],
      ['determinnat of a 2x2', 'a'],
    ])
      expect(
        searchItems(list, q!).map((i) => i.id),
        q,
      ).toEqual([id]);
    // names that hold every word come first; one without "of" and "a" is not hidden by them
    const more = [...list, item('d', 'Determinant of a 2×2 matrix')];
    expect(searchItems(more, 'determinant of a 2x2').map((i) => i.id)).toEqual(['d', 'a']);
    expect(searchItems(list, 'of the').map((i) => i.id)).toEqual([]);
    expect(normalizeText('3x + 2')).toBe('3x 2');
  });
  it('one typing error is forgiven only when nothing matches, and it is said', () => {
    const list = [item('a', 'Gradient descent'), item('b', 'Matrix product'), item('c', 'التفاضل والتكامل')];
    for (const [q, id] of [
      ['gradeint', 'a'],
      ['gradint', 'a'],
      ['graddient', 'a'],
      ['grabient', 'a'],
      ['matrx prod', 'b'],
      ['التفاصل', 'c'],
    ])
      expect(search(list, q!), q).toEqual({ hits: [expect.objectContaining({ id })], near: true });
    expect(search(list, 'gradient').near).toBe(false);
    for (const q of ['grxdxent', 'mtx', 'zzqx']) expect(search(list, q), q).toEqual({ hits: [], near: false });
  });
  it('a whole name, then names that begin with the words, then names that hold them, then the rest', () => {
    const list = [
      item('text', 'Something', { text: 'about the mean' }),
      item('holds', 'Test for a mean'),
      item('begins', 'Mean and median'),
      item('whole', 'المتوسط', { also: ['Mean'] }),
    ];
    expect(searchItems(list, 'mean').map((i) => i.id)).toEqual(['whole', 'begins', 'holds', 'text']);
  });
});

describe('own records', () => {
  const note = (id: string, updatedAt: number, data: unknown) => ({ id: `note:${id}`, kind: 'note', updatedAt, data });
  it('finds a note by title, tag and text, and opens it; damaged items do no harm', () => {
    const list = ownItems('en', [
      note('1', 1, { title: 'Row steps', text: 'swap changes the sign', createdAt: 1 }),
      note('2', 2, { title: '', text: 'First line\nsecond line', tags: ['exam', 'determinants'], createdAt: 1 }),
      note('3', 3, null),
      { id: 'collection:9', kind: 'collection', updatedAt: 1, data: { name: 'Hard ones', refs: [], createdAt: 1 } },
      { id: 'custom-puzzle:7', kind: 'custom-puzzle', updatedAt: 1, data: { title: 'My grid' } },
      { id: 'goals', kind: 'pref', updatedAt: 1, data: { enabled: true } },
    ]);
    expect(list.map((i) => i.title)).toEqual(['First line', 'Row steps', 'Hard ones', 'My grid']);
    expect(searchItems(list, 'sign')[0]!.href).toBe('#/workspace?n=1');
    expect(searchItems(list, 'determin').map((i) => i.id)).toEqual(['note:2']);
    expect(searchItems(list, 'hard')[0]!.href).toBe('#/workspace?k=9');
  });
});
