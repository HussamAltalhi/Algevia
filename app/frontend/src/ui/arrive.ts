// How a page opens (Algevia 4.0 Release AA, D-90). A link opens its page at the top, with its name in the title of the tab and
// the focus on its heading, so that a screen reader says where the reader is. "Back" and "Forward" return to the place that
// was left, also when the content of the page arrives later. All of it lives in the memory of this tab.
import { useEffect, useRef, useSyncExternalStore } from 'react';

/** The values of an address that name another page. The others are a choice on the page: a tab, a filter, a view. */
const PAGES: Record<string, string[]> = {
  learn: ['d', 's', 'l'],
  paths: ['p'],
  labs: ['l'],
  tools: ['l'],
  glossary: ['t'],
  formulas: ['f'],
  history: ['s'],
};
export function pageOf(hash: string): string {
  const [route, query] = hash.replace(/^#\/?/, '').split('?');
  const q = new URLSearchParams(query);
  return [route || 'dashboard', ...(PAGES[route] ?? []).map((k) => q.get(k) ?? '')].join('/');
}

/** How long content may take until "Back" gives up returning to a place that is not there. */
const WAIT_MS = 5000;

let entry = ''; // the entry of the browser's history on screen
let page = '';
let opened = 0; // pages opened by a link, "Back" or "Forward"
let goal: number | null = null; // where the page that opens has to begin
let greeting = false; // its heading has not had the focus yet
let came: Element | null = null; // what had the focus when the page began to open
let greeted: HTMLElement | null = null; // the heading that has it, until the reader does something
let still = 0; // until then the browser moves the window, not the reader
let stop: (() => void) | null = null;
const left = new Map<string, number>(); // where the reader left each entry
const subs = new Set<() => void>();
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};

/** Every entry of the history gets a name of its own, by which it is known again when the browser returns to it. */
function moved() {
  const state = history.state as { entry?: string } | null;
  if (state?.entry && state.entry === entry) return;
  const known = state?.entry;
  entry = known ?? `${Date.now()}.${Math.random()}`;
  if (!known) history.replaceState({ ...state, entry }, '');
  const next = pageOf(location.hash);
  if (next === page) return;
  page = next;
  stop?.(); // nothing leads back to a place of the page before
  opened++;
  greeting = true;
  came = document.activeElement;
  goal = known ? (left.get(entry) ?? null) : 0;
}

/** Goes to `y`, and again whenever content arrives, until the reader does something. */
function goTo(y: number) {
  stop?.();
  scrollTo(0, y);
  if (!y) return;
  const box = new ResizeObserver(() => scrollTo(0, y));
  const timer = setTimeout(() => stop?.(), WAIT_MS);
  stop = () => {
    box.disconnect();
    clearTimeout(timer);
    stop = null;
  };
  box.observe(document.body);
}

/** Called once, before the first page is drawn: its listeners come before those of the pages. */
export function watchArrivals(): void {
  moved();
  greeting = false; // the first page: the keyboard begins at the top, and the browser itself returns to a place after a reload
  goal = null;
  addEventListener('popstate', () => {
    still = performance.now() + 200;
    moved();
  });
  addEventListener('hashchange', () => {
    moved();
    still = 0;
    if (goal === null) return;
    goTo(goal);
    goal = null;
    setTimeout(() => subs.forEach((f) => f())); // after the pages have changed: for a heading that stays
  });
  addEventListener('scroll', () => !stop && performance.now() > still && left.set(entry, scrollY), { passive: true });
  const acts = () => {
    greeting = false;
    greeted = null;
    stop?.();
  };
  for (const e of ['pointerdown', 'keydown', 'wheel', 'touchstart'])
    addEventListener(e, acts, { capture: true, passive: true });
}

/** For a press that loads something and then opens a page: `const here = stillHere()` at the press, and when `here()` is
 *  false after the loading the reader has gone to another page and stays there. */
export function stillHere(): () => boolean {
  const at = opened;
  return () => at === opened;
}

/** For the heading of a page; `title` is what the tab of the browser shows. */
export function useHeading(title: string) {
  const ref = useRef<HTMLHeadingElement>(null);
  const count = () => opened;
  const n = useSyncExternalStore(subscribe, count, count);
  useEffect(() => {
    document.title = title;
    // a page that waits for its content may show another heading first
    const gone = greeted && !greeted.isConnected && document.activeElement === document.body;
    if (!greeting && !gone) return;
    greeting = false;
    // a part of the new page has taken the focus itself: the exam that was prepared, the note that was looked for
    const at = document.activeElement;
    if (at !== came && at?.closest('main')) return;
    greeted = ref.current;
    greeted?.focus({ preventScroll: true });
  }, [title, n]);
  return ref;
}
