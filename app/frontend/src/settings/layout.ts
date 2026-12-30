// Algevia 4.0 Release S (H02, H03) and Z (G09): how this device arranges the menu and Home. Kept apart from the settings,
// because it describes one screen: it is never synchronised and never part of the exported settings.
import { useSyncExternalStore } from 'react';
import { STORAGE_PREFIX } from './store.ts';

export const LAYOUT_KEY = STORAGE_PREFIX + 'layout';
/** The parts of Home, in the order in which the dialog offers them. */
export const WIDGETS = [
  'continue',
  'lessons',
  'reviews',
  'daily',
  'practice',
  'goals',
  'sections',
  'puzzles',
  'results',
  'library',
  'recent',
  'datasets',
  'concepts',
  'diagnostic',
] as const;
export type Widget = (typeof WIDGETS)[number];
export interface Arrangement {
  /** every widget once, in the order shown on Home */
  order: Widget[];
  hidden: Widget[];
}
const showing = (...shown: Widget[]): Arrangement => {
  const hidden = WIDGETS.filter((w) => !shown.includes(w));
  return { order: [...shown, ...hidden], hidden };
};
/** Ready-made arrangements. The first is what a device shows that never arranged anything. */
export const PRESETS = {
  standard: showing(
    ...(['continue', 'lessons', 'reviews', 'daily', 'practice', 'goals', 'sections'] as const),
    ...(['puzzles', 'results', 'library', 'recent', 'datasets'] as const),
  ),
  learning: showing(
    ...([
      'continue',
      'lessons',
      'reviews',
      'practice',
      'goals',
      'concepts',
      'diagnostic',
      'results',
      'recent',
    ] as const),
  ),
  puzzles: showing('puzzles', 'results', 'daily', 'goals', 'recent', 'sections'),
  short: showing('continue', 'reviews', 'daily', 'practice', 'goals'),
};
export type Preset = keyof typeof PRESETS;
export const visible = (a: Arrangement): Widget[] => a.order.filter((w) => !a.hidden.includes(w));
/** The ready-made arrangement that shows the same, if one does. */
export const presetOf = (a: Arrangement): Preset | null =>
  (Object.keys(PRESETS) as Preset[]).find((p) => visible(PRESETS[p]).join() === visible(a).join()) ?? null;
/** the language lessons are read in: the interface language, one language, or both beside each other (Release T, A11) */
export const READING = ['app', 'ar', 'en', 'both'] as const;
export type Reading = (typeof READING)[number];
export interface Layout extends Arrangement {
  reading: Reading;
  /** the desktop menu shows icons only */
  rail: boolean;
  /** menu groups the learner closed (i18n keys of their titles) */
  closed: string[];
}
export const DEFAULT_LAYOUT: Layout = { reading: 'app', rail: false, closed: [], ...PRESETS.standard };

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const known = <W extends string>(all: readonly W[], v: unknown): W[] => [
  ...new Set(list(v).filter((x): x is W => (all as readonly unknown[]).includes(x))),
];
/** Every one of `all`: a missing one follows the one that stands before it in `all`. */
function complete<W extends string>(all: readonly W[], order: readonly W[]): W[] {
  const out = [...order];
  all.forEach((w, i) => {
    if (out.includes(w)) return;
    const before = all
      .slice(0, i)
      .filter((x) => out.includes(x))
      .at(-1);
    out.splice(before ? out.indexOf(before) + 1 : 0, 0, w);
  });
  return out;
}
/** Before Release Z Home had five parts; "today" held what are seven parts now. */
const FORMER = ['today', 'sections', 'library', 'recent', 'datasets'] as const;
const TODAY: readonly Widget[] = ['continue', 'reviews', 'daily', 'practice', 'goals', 'puzzles', 'results'];
const former = (w: (typeof FORMER)[number]): readonly Widget[] => (w === 'today' ? TODAY : [w]);

/**
 * The arrangement of Home from stored values, which are untrusted. What the learner arranged stays as it was: a part
 * that a later version adds is offered in the dialog and not shown unasked. Who never arranged anything gets the
 * standard arrangement of the version (nothing is stored then; the former version stored its default order).
 */
function arrangementOf(order: unknown, hidden: unknown): Arrangement {
  let stored = known(WIDGETS, order);
  let off = known(WIDGETS, hidden);
  if (list(order).includes('today')) {
    const mine = complete(FORMER, known(FORMER, order));
    const hid = known(FORMER, hidden);
    if (!hid.length && mine.join() === FORMER.join()) return PRESETS.standard;
    stored = mine.flatMap(former);
    off = hid.flatMap(former);
  }
  if (!stored.length) return PRESETS.standard;
  return { order: complete(WIDGETS, stored), hidden: WIDGETS.filter((w) => off.includes(w) || !stored.includes(w)) };
}
/** Stored values are untrusted. */
export function sanitizeLayout(raw: unknown): Layout {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    reading: (READING as readonly unknown[]).includes(o.reading) ? (o.reading as Reading) : 'app',
    rail: o.rail === true,
    closed: [...new Set(list(o.closed).filter((x): x is string => typeof x === 'string' && x.length < 40))].slice(
      0,
      30,
    ),
    ...arrangementOf(o.order, o.hidden),
  };
}
/** The order after moving a widget one place among the visible ones. */
export function moveWidget<A extends Arrangement>(l: A, w: Widget, by: 1 | -1): A {
  const shown = visible(l);
  const other = shown[shown.indexOf(w) + by];
  if (!shown.includes(w) || !other) return l;
  return { ...l, order: l.order.map((x) => (x === w ? other : x === other ? w : x)) };
}

/** What is stored: without the arrangement when it is the standard one, so that it follows the next version. */
export const storedLayout = (l: Layout): Partial<Layout> =>
  presetOf(l) === 'standard' ? { reading: l.reading, rail: l.rail, closed: l.closed } : l;

function read(): Layout {
  try {
    return sanitizeLayout(JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? 'null'));
  } catch {
    return sanitizeLayout(null);
  }
}
let current = read();
const subs = new Set<() => void>();
export function setLayout(change: Partial<Layout> | ((l: Layout) => Layout)) {
  current = sanitizeLayout(typeof change === 'function' ? change(current) : { ...current, ...change });
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(storedLayout(current)));
  } catch {
    /* storage unavailable: the arrangement lasts until the page is closed */
  }
  subs.forEach((f) => f());
}
export const useLayout = (): Layout =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    () => current,
  );
