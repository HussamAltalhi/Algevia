// What the search finds (Algevia 4.0 Release Z, G01), from lists that are already on this device: pages, exercise categories,
// laboratories, puzzles, the published learning content by name, and the learner's own notes, collections and templates.
import '../i18n/search.strings.ts';
import { useMemo, useState } from 'react';
import { LOGIC_KINDS } from '../engines/logic/common.ts';
import { ALL_CATEGORIES } from '../engines/math/registry.ts';
import { translate, type Lang } from '../i18n/strings.ts';
import { labHref, LABS } from '../labs/registry.ts';
import { loadIndex, loadNames, useLoaded } from '../learn/content.ts';
import { plainText } from '../learn/inline.ts';
import { allPlaces } from '../learn/places.ts';
import { refHref, refKey, type RefType } from '../learn/refs.ts';
import type { Bi, LearnIndex, Name, Names } from '../learn/types.ts';
import { CUSTOM_ITEM } from '../learning/custom.ts';
import { useItems, type PersonalItem } from '../learning/store.ts';
import { NOTE_KIND, noteHref } from '../learning/notes.ts';
import { COLLECTION_KIND, TEMPLATE_KIND } from '../learning/workspace.ts';
import { useT } from './i18n.ts';
import { NAV_GROUPS } from './nav.ts';
import type { SearchItem } from './search.ts';
import { VIZ_TOOLS } from './viz/tools.ts';

const isCs = (category: string) => /^CS\d/.test(category);
const other = (lang: Lang): Lang => (lang === 'ar' ? 'en' : 'ar');
const both = (key: string) => (['en', 'ar'] as const).map((l) => translate(l, key));

export function pageItems(lang: Lang): SearchItem[] {
  const t = (key: string) => translate(lang, key);
  return NAV_GROUPS.flatMap((g) =>
    g.items.map((i) => ({
      id: i.r,
      title: t(i.label),
      group: t('search.kind.page'),
      note: g.title && g.title !== i.label ? t(g.title) : undefined,
      href: `#/${i.r}`,
      also: both(i.label),
    })),
  );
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
    also: [k, ...both(`logic.kind.${k}`)],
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
      also: [c.id, c.nameAr, c.nameEn],
      link: { type: 'category' as const, id: c.id },
    })),
    ...LABS.map((x) => ({
      id: `lab-${x.id}`,
      title: x.title[lang],
      group: t(x.kind === 'lab' ? 'search.kind.lab' : 'search.kind.tool'),
      note: x.title[other(lang)],
      href: labHref(x),
      also: [x.title.en, x.title.ar],
      link: { type: 'lab' as const, id: x.id, title: x.title },
    })),
    ...VIZ_TOOLS.map((v) => ({
      id: `viz-${v}`,
      title: t(`viz.tool.${v}`),
      group: t('nav.viz'),
      href: `#/viz?t=${v}`,
      also: both(`viz.tool.${v}`),
    })),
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
    also: [plainText(name.en), plainText(name.ar)],
    ...more,
  });
  const content = (type: RefType, id: string, title: Bi, more?: Partial<SearchItem>) =>
    item(type, refKey({ type, id }), title, refHref({ type, id })!, { link: { type, id, title }, ...more });
  const named = (type: 'concept' | 'formula' | 'term', pick: (n: Names[string]) => Name[]) =>
    Object.values(names ?? {})
      .flatMap(pick)
      .map(([id, en, ar, abbr]) =>
        content(type, id, { en, ar }, abbr ? { also: [plainText(en), plainText(ar), abbr] } : {}),
      )
      .sort((a, b) => a.title.localeCompare(b.title, lang));
  const subjects = x.domains.flatMap((d) =>
    d.subjects.filter((s) => s.topics.some((q) => q.lessons.length)).map((s) => ({ d, s })),
  );
  return [
    ...allPlaces(x).map(({ entry, subject, domain }) =>
      content('lesson', entry.id, entry.title, {
        note: `${subject.title[lang]} · ${domain.title[lang]}`,
        text: `${subject.title.en} ${subject.title.ar}`,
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
        text: both('learn.tab.guide').join(' '),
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
    ],
    [lang, own, x, n, seed],
  );
  return { items, missing: index.state === 'failed' ? 'content' : names.state === 'failed' ? 'names' : null };
}
