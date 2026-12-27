// Algevia 4.0 Release S (H02, H03): how this device arranges the menu and Home. Kept apart from the settings, because it
// describes one screen: it is never synchronised and never part of the exported settings.
import { useSyncExternalStore } from 'react';
import { STORAGE_PREFIX } from './store.ts';

export const LAYOUT_KEY = STORAGE_PREFIX + 'layout';
export const WIDGETS = ['today', 'sections', 'library', 'recent', 'datasets'] as const;
export type Widget = (typeof WIDGETS)[number];
/** the language lessons are read in: the interface language, one language, or both beside each other (Release T, A11) */
export const READING = ['app', 'ar', 'en', 'both'] as const;
export type Reading = (typeof READING)[number];
export interface Layout {
  reading: Reading;
  /** the desktop menu shows icons only */
  rail: boolean;
  /** menu groups the learner closed (i18n keys of their titles) */
  closed: string[];
  /** every widget once, in the order shown on Home */
  order: Widget[];
  hidden: Widget[];
}
export const DEFAULT_LAYOUT: Layout = { reading: 'app', rail: false, closed: [], order: [...WIDGETS], hidden: [] };

const isWidget = (v: unknown): v is Widget => (WIDGETS as readonly unknown[]).includes(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/** Stored values are untrusted. A widget a later version adds appears at its default place. */
export function sanitizeLayout(raw: unknown): Layout {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const order = [...new Set(list(o.order).filter(isWidget))];
  WIDGETS.forEach((w, i) => {
    if (order.includes(w)) return;
    const before = WIDGETS.slice(0, i)
      .filter((x) => order.includes(x))
      .pop();
    order.splice(before ? order.indexOf(before) + 1 : 0, 0, w);
  });
  return {
    reading: (READING as readonly unknown[]).includes(o.reading) ? (o.reading as Reading) : 'app',
    rail: o.rail === true,
    closed: [...new Set(list(o.closed).filter((x): x is string => typeof x === 'string' && x.length < 40))].slice(
      0,
      30,
    ),
    order,
    hidden: [...new Set(list(o.hidden).filter(isWidget))],
  };
}
/** The order after moving a widget one place among the visible ones. */
export function moveWidget(l: Layout, w: Widget, by: 1 | -1): Layout {
  const shown = l.order.filter((x) => !l.hidden.includes(x));
  const other = shown[shown.indexOf(w) + by];
  if (!shown.includes(w) || !other) return l;
  return { ...l, order: l.order.map((x) => (x === w ? other : x === other ? w : x)) };
}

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
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(current));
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
