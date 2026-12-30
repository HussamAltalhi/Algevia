// Algevia 4.0 Release Z (G01): the search over the published names, in both languages, without a browser.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { DomainReference, LearnIndex, Names } from '../../src/learn/types.ts';
import { LEARNING_GOALS_ID } from '../../src/learning/plan.ts';
import type { LearningSession } from '../../src/learning/types.ts';
import { refHref } from '../../src/learn/refs.ts';
import { dirOf } from '../../src/ui/i18n.ts';
import { ROUTES } from '../../src/ui/nav.ts';
import { normalizeText, search, searchItems, type SearchItem } from '../../src/ui/search.ts';
import {
  contentItems,
  ownItems,
  pageItems,
  practiceItems,
  puzzleItems,
  recordItems,
} from '../../src/ui/searchIndex.ts';
import { OTHER_NAMES } from '../../src/ui/searchNames.ts';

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
  it('writes an Arabic name from the right, also when it begins with a Latin word', () => {
    expect(['SQL المتقدم', 'C04 · معادلات', 'الجبر'].map((s) => dirOf('ar', s))).toEqual(['rtl', 'rtl', 'rtl']);
    // a word in the other language, and every text of the English interface, decide by their first letter
    expect([dirOf('ar', 'SQL'), dirOf('en', 'SQL المتقدم'), dirOf('en', 'ملاحظة')]).toEqual(['auto', 'auto', 'auto']);
  });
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
        // a text key shows itself when its file of texts was not loaded
        for (const s of [i.title, i.group, i.note ?? '', i.text ?? '', ...i.also])
          expect(s, i.id).not.toMatch(/(^|\s)[a-z]+(\.[\w-]+)+(\s|$)/);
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
  it('knows no other name for something that does not exist', () => {
    const ids = new Set(
      lists.en.flatMap((i) => {
        const id = i.id.slice(i.id.indexOf(':') + 1);
        const lab = i.link && 'part' in i.link ? [`${i.link.id}/${i.link.part}`] : [];
        return [id, id.replace(/^(logic|lab)-/, ''), id.replace('les-puzzle-', ''), ...lab];
      }),
    );
    expect(Object.keys(OTHER_NAMES).filter((k) => !ids.has(k))).toEqual([]);
    for (const [k, l] of Object.entries(OTHER_NAMES)) expect(new Set(l.map(normalizeText)).size, k).toBe(l.length);
  });
  it('finds what people call by another name, and says so when only a part of the words is known', () => {
    const first = (lang: 'ar' | 'en', q: string) => {
      const { hits, near } = search(lists[lang], q);
      return [hits[0]?.href.replace(/&s=seed/, ''), near];
    };
    for (const [q, href] of [
      ['exam', '#/tests?v=exam'],
      ['dark mode', '#/settings'],
      ['my mistakes', '#/review'],
      ['kakuro tutorial', '#/learn?l=les-puzzle-kakuro'],
      ['Karnaugh map', '#/glossary?t=trm-karnaugh-map'],
      ['full adder', '#/labs?l=digital-logic&p=one-bit'],
      ['paging', '#/learn?l=les-memory-management'],
      ['CRC', '#/learn?l=les-error-detection'],
      ['CIDR', '#/learn?l=les-subnetting'],
      ['venn diagram', '#/tools?l=set-operations'],
      ['shortcuts', '#/settings'],
      ['taylor series', '#/labs?l=calculus&p=taylor'],
      ['base64', '#/glossary?t=trm-base64'],
      ['url encoding', '#/glossary?t=trm-percent-encoding'],
      ['set theory', '#/learn?l=les-set-operations'],
      ['query optimization', '#/learn?l=les-query-tuning'],
      ['research objectives', '#/learn?l=les-research-questions'],
      ['confusion matrices', '#/glossary?t=trm-confusion-matrix'],
      ['vectors', '#/glossary?t=trm-vector'],
    ])
      expect(first('en', q!), q).toEqual([href, false]);
    for (const [q, href] of [
      ['امتحان', '#/tests?v=exam'],
      ['الوضع الداكن', '#/settings'],
      ['أخطائي', '#/review'],
      ['كاكورو', '#/logic?k=kakuro&l=1'],
      ['شرح كاكورو', '#/learn?l=les-puzzle-kakuro'],
      ['جدول الحقيقة', '#/glossary?t=trm-truth-table'],
      ['مخطط كارنوف', '#/glossary?t=trm-karnaugh-map'],
      ['تسجيل الدخول', '#/settings'],
      ['العودية', '#/learn?l=les-programming-fundamentals'],
      ['المصفوفة العكسية', '#/glossary?t=trm-inverse-matrix'],
      ['نظرية المجموعات', '#/learn?l=les-set-operations'],
    ])
      expect(first('ar', q!), q).toEqual([href, false]);
    for (const [lang, q, href] of [
      ['en', 'how to solve a system of equations', '#/labs?l=linear-algebra&p=system'],
      ['en', 'sql join', '#/glossary?t=trm-join'],
      ['en', 'how to solve sudoku', '#/sudoku'],
      ['ar', 'حل السودوكو', '#/sudoku'],
      ['ar', 'كيف أحل نظام معادلات', '#/glossary?t=trm-linear-system'],
    ] as const)
      expect(first(lang, q), q).toEqual([href, true]);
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
  it('English plurals and the American spelling are found like the word itself', () => {
    const list = [
      item('matrix', 'Matrix'),
      item('basis', 'Basis of a space'),
      item('hypothesis', 'Research hypothesis'),
      item('index', 'Database index'),
      item('query', 'Query optimisation'),
      item('colour', 'Colouring a graph'),
      item('class', 'Class'),
    ];
    for (const [q, id] of [
      ['matrices', 'matrix'],
      ['bases', 'basis'],
      ['research hypotheses', 'hypothesis'],
      ['indexes', 'index'],
      ['indices', 'index'],
      ['queries', 'query'],
      ['query optimization', 'query'],
      ['coloring', 'colour'],
      ['graphs', 'colour'],
      ['classes', 'class'],
    ])
      expect(search(list, q!), q).toEqual({ hits: [expect.objectContaining({ id })], near: false });
    for (const q of ['clas', 'class', 'classe', 'classes']) expect(searchItems(list, q).length, q).toBe(1);
  });
  it('most of the words are enough when nothing holds them all: the most words first, then the fewest others', () => {
    const list = [
      item('long', 'Solving a system of linear equations'),
      item('page', 'Sudoku'),
      item('more', 'Advanced Sudoku strategies'),
      item('short', 'System of equations'),
      item('text', 'Something', { text: 'how to solve a sudoku' }),
    ];
    const found = (q: string) => {
      const { hits, near } = search(list, q);
      return [near, ...hits.map((h) => h.id)];
    };
    expect(found('sudoku tutorial')).toEqual([true, 'page', 'more']);
    expect(found('my system of equations today')).toEqual([true, 'short', 'long']);
    // less than half of the words is not enough
    expect(found('system administration course')).toEqual([false]);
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
  it('finds goals, favourite exercises and results, after everything else', () => {
    const math = (id: string, category: string, startedAt: number, more: Partial<LearningSession> = {}) =>
      ({
        id,
        schemaVersion: 1,
        appVersion: 'test',
        activity: 'math',
        mode: 'practice',
        status: 'completed',
        startedAt,
        activeMs: 60_000,
        items: [{ kind: 'math', ref: { id: `${category}-L1-1`, category, difficulty: 1 }, attempts: [] }],
        summary: { kind: 'math', total: 1, answered: 1, correct: 1, percent: 100 },
        ...more,
      }) as unknown as LearningSession;
    const sessions = [
      math('S3', 'CS12', 3, { status: 'abandoned' }),
      math('S2', 'CS12', 2),
      math('S1', 'C07', 1, { mode: 'test' }),
      {
        ...math('S0', 'C07', 0),
        activity: 'sudoku',
        mode: 'play',
        items: [
          {
            kind: 'sudoku',
            ref: { id: 'SDK-1', seed: 'x', generatorVersion: 'v', params: { difficulty: 3 } },
            total: 50,
            correct: 50,
            completed: true,
            hints: 0,
            revealed: false,
          },
        ],
        summary: { kind: 'puzzle', completed: true, correct: 50, total: 50 },
      } as unknown as LearningSession,
    ];
    const goals = {
      id: LEARNING_GOALS_ID,
      kind: 'pref',
      updatedAt: 1,
      data: {
        goals: [{ id: 'g1', kind: 'category', target: 'C07', level: 'strong', date: '2027-01-31', createdAt: 1 }],
      },
    };
    const favorite = { id: 'C07-L2-000123', category: 'C07', kind: 'math' as const };
    for (const lang of ['en', 'ar'] as const) {
      const records = recordItems(lang, [goals], [favorite], sessions, index);
      expect(records.map((r) => r.id)).toEqual([
        'goal-g1',
        'favorite-C07-L2-000123',
        'result-S2',
        'result-S1',
        'result-S0',
      ]);
      const list = [...lists[lang], ...records];
      const found = (q: string) => searchItems(list, q, 1000);
      expect(found('c07-l2-000123')[0]!.href).toBe('#/favorites');
      // a result is found by its subject and category in either language; what the application offers comes first
      for (const q of ['normalisation and keys', 'التطبيع والمفاتيح']) {
        const hits = found(q).map((h) => h.id);
        expect(hits.at(-1), q).toBe('result-S2');
        expect(hits.length, q).toBeGreaterThan(1);
      }
      expect(found('sudoku').at(-1)).toMatchObject({ id: 'result-S0', href: '#/history?s=S0' });
      expect(found('السودوكو').at(-1)).toMatchObject({ link: { type: 'session', id: 'S0' } });
      const row = records.find((r) => r.id === 'result-S0')!;
      expect(row.title).toContain(lang === 'en' ? 'Solved without help' : 'محلول دون مساعدة');
    }
  });
});
