// What the search finds (Algevia 4.0 Release Z, G01), from lists that are already on this device: pages, exercise categories,
// laboratories, puzzles, the published learning content by name, and the learner's own notes, collections, templates and, since
// Release AA (D-90), goals, favourite exercises and results.
import '../i18n/exam.strings.ts';
import '../i18n/personal.strings.ts';
import '../i18n/search.strings.ts';
import { useMemo, useState } from 'react';
import { LOGIC_KINDS } from '../engines/logic/common.ts';
import { ALL_CATEGORIES } from '../engines/catalog.ts';
import { translate, type Lang } from '../i18n/strings.ts';
import { labHref, LABS } from '../labs/registry.ts';
import { viewsOf } from '../labs/views.ts';
import { loadIndex, loadNames, useLoaded } from '../learn/content.ts';
import { plainText } from '../learn/inline.ts';
import { allPlaces } from '../learn/places.ts';
import { refHref, refKey, type RefType } from '../learn/refs.ts';
import type { Bi, LearnIndex, Name, Names } from '../learn/types.ts';
import { CUSTOM_ITEM } from '../learning/custom.ts';
import { useItems, useSessions, type PersonalItem } from '../learning/store.ts';
import { NOTE_KIND, noteHref } from '../learning/notes.ts';
import { LEARNING_GOALS_ID, normalizeLearningGoals } from '../learning/plan.ts';
import type { LearningSession } from '../learning/types.ts';
import { useFavorites, type FavRef } from '../settings/store.ts';
import { COLLECTION_KIND, TEMPLATE_KIND } from '../learning/workspace.ts';
import { useT } from './i18n.ts';
import { NAV_GROUPS, PAGES } from './nav.ts';
import type { SearchItem } from './search.ts';
import { OTHER_NAMES } from './searchNames.ts';
import { sessionLine, sessionName, topicOf, type T } from './sessionname.ts';

const isCs = (category: string) => /^CS\d/.test(category);
const other = (lang: Lang): Lang => (lang === 'ar' ? 'en' : 'ar');
const both = (key: string) => (['en', 'ar'] as const).map((l) => translate(l, key));
/** Every name something is found by: its names in both languages, and what else people call it. */
const known = (key: string, ...names: string[]) => [...names, ...(OTHER_NAMES[key] ?? [])];

/** Views of a page that have a name of their own. */
const VIEWS = [
  ['tests?v=exam', 'exam.tab.exam', 'nav.tests'],
  ['performance?v=knowledge', 'pv.knowledge', 'nav.performance'],
  ['performance?v=report', 'pv.report', 'nav.performance'],
  ['performance?v=achievements', 'pv.achievements', 'nav.performance'],
] as const;

export function pageItems(lang: Lang): SearchItem[] {
  const t = (key: string) => translate(lang, key);
  const views = VIEWS.map(([address, name, page]) => ({
    id: address,
    title: t(name),
    group: t('search.kind.page'),
    note: t(page),
    href: `#/${address}`,
    also: known(address, ...both(name)),
  }));
  // the domains of the menu are found as domains, from the index of the lessons
  const pages = NAV_GROUPS.flatMap((g) =>
    g.items
      .filter((i) => PAGES.includes(i) && !LABS.some((x) => x.page === i.r))
      .map((i) => ({
        id: i.r,
        title: t(i.label),
        group: t('search.kind.page'),
        note: g.title && g.title !== i.label ? t(g.title) : undefined,
        href: `#/${i.r}`,
        also: known(i.r, ...both(i.label)),
      })),
  );
  return [...pages, ...views];
}
/** `seed`: a link to a logic puzzle names the puzzle it opens. */
export function puzzleItems(lang: Lang, seed: string): SearchItem[] {
  const t = (key: string) => translate(lang, key);
  return LOGIC_KINDS.map((k) => ({
    id: `logic-${k}`,
    title: t(`logic.kind.${k}`),
    group: t('search.kind.puzzle'),
    note: translate(other(lang), `logic.kind.${k}`),
    href: `#/logic?k=${k}&l=1&s=${seed}`,
    also: known(k, k, ...both(`logic.kind.${k}`)),
  }));
}
export function practiceItems(lang: Lang): SearchItem[] {
  const t = (key: string) => translate(lang, key);
  return [
    ...ALL_CATEGORIES.map((c) => ({
      id: c.id,
      title: lang === 'ar' ? c.nameAr : c.nameEn,
      group: t('search.kind.exercises'),
      note: `${t(isCs(c.id) ? 'nav.cs' : 'nav.mathematics')} · ${c.id}`,
      href: `#/${isCs(c.id) ? 'cs' : 'math'}?c=${c.id}`,
      also: [c.id, c.nameAr, c.nameEn, ...(c.publishedAr ? [c.publishedAr] : [])],
      link: { type: 'category' as const, id: c.id },
    })),
    ...LABS.flatMap((x): SearchItem[] => {
      const group = t(x.kind === 'lab' ? 'search.kind.lab' : 'search.kind.tool');
      const views = viewsOf(x.id);
      return [
        {
          id: `lab-${x.id}`,
          title: x.title[lang],
          group,
          note: x.title[other(lang)],
          href: labHref(x),
          also: known(x.id, x.title.en, x.title.ar),
          link: { type: 'lab', id: x.id, title: x.title },
        },
        // its views, when it has several: a Karnaugh map is a view of the laboratory "Digital logic"
        ...(views.length > 1 ? views : []).map((v): SearchItem => {
          const link = {
            type: 'lab' as const,
            id: x.id,
            title: { en: `${x.title.en} · ${v.title.en}`, ar: `${x.title.ar} · ${v.title.ar}` },
            part: v.id,
          };
          return {
            id: `lab-${x.id}-${v.id}`,
            title: v.title[lang],
            group,
            note: x.title[lang],
            href: refHref(link)!,
            also: known(`${x.id}/${v.id}`, v.title.en, v.title.ar),
            text: x.title[other(lang)],
            link,
          };
        }),
      ];
    }),
  ];
}

/** The learning content: lessons, subjects with their study guides, domains and paths from the index; concepts, formulas and
 *  terms from the names, when they are on this device. */
export function contentItems(lang: Lang, x: LearnIndex, names: Names | null): SearchItem[] {
  const t = (key: string) => translate(lang, key);
  const item = (kind: string, id: string, name: Bi, href: string, more: Partial<SearchItem> = {}): SearchItem => ({
    id,
    title: plainText(name[lang]),
    group: t(`search.kind.${kind}`),
    note: plainText(name[other(lang)]),
    href,
    also: known(id.slice(id.indexOf(':') + 1), plainText(name.en), plainText(name.ar)),
    ...more,
  });
  const content = (type: RefType, id: string, title: Bi, more?: Partial<SearchItem>) =>
    item(type, refKey({ type, id }), title, refHref({ type, id })!, { link: { type, id, title }, ...more });
  const named = (type: 'concept' | 'formula' | 'term', pick: (n: Names[string]) => Name[]) =>
    Object.values(names ?? {})
      .flatMap(pick)
      .map(([id, en, ar, abbr]) =>
        content(type, id, { en, ar }, abbr ? { also: known(id, plainText(en), plainText(ar), abbr) } : {}),
      )
      .sort((a, b) => a.title.localeCompare(b.title, lang));
  const subjects = x.domains.flatMap((d) =>
    d.subjects.filter((s) => s.topics.some((q) => q.lessons.length)).map((s) => ({ d, s })),
  );
  return [
    ...allPlaces(x).map(({ entry, topic, subject, domain }) =>
      content('lesson', entry.id, entry.title, {
        // also by the name of its topic; the tutorial of a puzzle by the names of the puzzle
        also: [
          ...new Set(
            known(
              entry.id.replace('les-puzzle-', ''),
              ...[entry.title, ...(topic.lessons.length === 1 ? [topic.title] : [])].flatMap((b) => [
                plainText(b.en),
                plainText(b.ar),
              ]),
            ),
          ),
        ],
        note: `${subject.title[lang]} · ${domain.title[lang]}`,
        text: `${subject.title.en} ${subject.title.ar}${domain.id === 'dom-puzzles' ? ' tutorial rules شرح قواعد' : ''}`,
      }),
    ),
    ...subjects.map(({ s, d }) =>
      item('subject', s.id, s.title, `#/learn?s=${s.id}`, { note: d.title[lang], text: d.title[other(lang)] }),
    ),
    ...x.domains.map((d) => item('domain', d.id, d.title, `#/learn?d=${d.id}`)),
    ...x.paths.map((p) => content('path', p.id, p.title)),
    ...named('concept', (n) => n.concepts),
    ...named('formula', (n) => n.formulas),
    ...named('term', (n) => n.terms),
    ...subjects.map(({ s, d }) =>
      item('guide', `guide-${s.id}`, s.title, `#/learn?s=${s.id}&g=1`, {
        note: d.title[lang],
        text: both('search.kind.guide').join(' '),
      }),
    ),
  ];
}

const text = (x: unknown) => (typeof x === 'string' ? x : '');
/** Notes by title, tag and text; collections, test templates and own puzzles by name. */
export function ownItems(lang: Lang, items: readonly PersonalItem[]): SearchItem[] {
  const t = (key: string) => translate(lang, key);
  const of = (kind: string) =>
    items
      .filter((i) => i.kind === kind && !!i.data && typeof i.data === 'object')
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((i) => ({ id: i.id, d: i.data as Record<string, unknown> }));
  const key = (id: string) => encodeURIComponent(id.slice(id.indexOf(':') + 1));
  const first = (s: string) => s.trim().split('\n')[0]!.slice(0, 80);
  return [
    ...of(NOTE_KIND).map(({ id, d }) => ({
      id,
      title: text(d.title) || first(text(d.text)) || '—',
      group: t('search.kind.note'),
      note: Array.isArray(d.tags) && d.tags.length ? d.tags.map(text).join(' · ') : undefined,
      href: noteHref(id),
      also: [],
      text: text(d.text),
    })),
    ...of(COLLECTION_KIND).map(({ id, d }) => ({
      id,
      title: text(d.name) || '—',
      group: t('search.kind.collection'),
      href: `#/workspace?k=${key(id)}`,
      also: [],
    })),
    ...of(TEMPLATE_KIND).map(({ id, d }) => ({
      id,
      title: text(d.name) || '—',
      group: t('search.kind.template'),
      href: '#/workspace?part=templates',
      also: [],
    })),
    ...of(CUSTOM_ITEM).map(({ id, d }) => ({
      id,
      title: text(d.title) || '—',
      group: t('search.kind.own'),
      href: `#/editor?c=${key(id)}`,
      also: [],
    })),
  ];
}

const texts = (lang: Lang): T =>
  Object.assign((k: string, p?: Record<string, string | number>) => translate(lang, k, p), { lang });
/** Learning goals by what they are for, favourite exercises by identifier, and results by subject, category and date. */
export function recordItems(
  lang: Lang,
  items: readonly PersonalItem[],
  favorites: readonly FavRef[],
  sessions: readonly LearningSession[],
  x: LearnIndex | null,
): SearchItem[] {
  const t = texts(lang);
  const alt = texts(other(lang));
  const category = (id: string) => {
    const c = ALL_CATEGORIES.find((y) => y.id === id);
    return c ? { en: c.nameEn, ar: c.nameAr } : null;
  };
  const goals = normalizeLearningGoals(items.find((i) => i.id === LEARNING_GOALS_ID)?.data);
  return [
    ...goals.flatMap((g): SearchItem[] => {
      const name = category(g.target) ?? x?.paths.find((p) => p.id === g.target)?.title;
      if (!name) return [];
      const title = plainText(name[lang]);
      return [
        {
          id: `goal-${g.id}`,
          title,
          group: t('search.kind.goal'),
          note: g.date,
          href: '#/plan',
          also: [plainText(name.en), plainText(name.ar)],
          late: true,
        },
      ];
    }),
    ...favorites.map((f): SearchItem => {
      const c = category(f.category);
      return {
        id: `favorite-${f.id}`,
        title: f.id,
        group: t('search.kind.favorite'),
        note: c?.[lang],
        href: '#/favorites',
        also: [],
        late: true,
      };
    }),
    ...sessions
      .filter((s) => s.status !== 'abandoned')
      .map((s): SearchItem => {
        const label = sessionLine(t, s);
        return {
          id: `result-${s.id}`,
          title: label,
          group: t('search.kind.result'),
          href: `#/history?s=${encodeURIComponent(s.id)}`,
          also: [],
          text: `${sessionName(alt, s)} ${topicOf(alt, s)}`,
          late: true,
          link: { type: 'session', id: s.id, label: label.slice(0, 120) },
        };
      }),
  ];
}

const NOTHING: PersonalItem[] = [];
export interface SearchIndex {
  items: SearchItem[];
  /** what cannot be searched now: concepts, terms and formulas ('names'), or all learning content */
  missing: 'names' | 'content' | null;
}
export function useSearchIndex(): SearchIndex {
  const { lang } = useT();
  const [seed] = useState(() => Math.random().toString(36).slice(2, 8)); // a new puzzle each time the search opens
  const index = useLoaded('index', loadIndex);
  const names = useLoaded('names', loadNames);
  const own = useItems() ?? NOTHING;
  const sessions = useSessions();
  const favorites = useFavorites();
  const x = index.state === 'ready' ? index.value : null;
  const n = names.state === 'ready' ? names.value : null;
  const items = useMemo(
    () => [
      ...pageItems(lang),
      ...ownItems(lang, own),
      // what is alike keeps this order: a puzzle before its lesson, a lesson before its exercises
      ...puzzleItems(lang, seed),
      ...(x ? contentItems(lang, x, n) : []),
      ...practiceItems(lang),
      ...recordItems(lang, own, favorites, sessions ?? [], x),
    ],
    [lang, own, x, n, seed, sessions, favorites],
  );
  return { items, missing: index.state === 'failed' ? 'content' : names.state === 'failed' ? 'names' : null };
}
