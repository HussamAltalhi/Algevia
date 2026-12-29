// Focus mode (Algevia 4.0 Release Z, G05): the page alone, without header, menu and breadcrumbs. It lives in this tab's memory
// only, so a reload always starts with the whole application.
import { useSyncExternalStore } from 'react';

let on = false;
const subs = new Set<() => void>();
export function setFocusMode(v: boolean): void {
  if (v === on) return;
  on = v;
  subs.forEach((f) => f());
}
export const toggleFocusMode = (): void => setFocusMode(!on);
export const useFocusMode = (): boolean =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => on,
  );

/** Escape leaves the mode, unless something nearer uses it: a dialog, a list that is open, a chosen square of a board
 *  (they prevent the default action), or a search field that empties itself. */
export function leaveOnEscape(e: KeyboardEvent): void {
  if (!on || e.key !== 'Escape' || e.defaultPrevented || e.isComposing || document.querySelector('dialog[open]'))
    return;
  const el = e.target;
  if (el instanceof HTMLInputElement && el.type === 'search' && el.value) return;
  setFocusMode(false);
}
