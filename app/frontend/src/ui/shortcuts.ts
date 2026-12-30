// Keyboard shortcuts (Algevia 4.0 Release Z, G08). This list is the only place that names a key: the listener, the help
// (ShortcutList.tsx) and the tests read it. A page says what a shortcut does while it is open.
// Single keys work only outside fields, puzzle boards and other elements with keys of their own (`data-keys`), and never
// while a dialog is open. Everything can be turned off in Settings.
import { useLayoutEffect, useRef } from 'react';
import { getSettings } from '../settings/store.ts';

export const SHORTCUTS = {
  app: { search: 'mod+k', help: '?', focus: 'f', typography: 'alt+t' },
  /** G, then the letter */
  go: {
    dashboard: 'g h',
    learn: 'g l',
    paths: 'g p',
    math: 'g m',
    cs: 'g c',
    tests: 'g t',
    review: 'g r',
    pack: 'g d',
    workspace: 'g w',
    favorites: 'g b',
    settings: 'g s',
    offline: 'g o',
  },
  reading: { next: 'n', previous: 'p', bookmark: 'b' },
  practice: {
    showAll: 'alt+a',
    hideAll: 'alt+h',
    expandAll: 'alt+e',
    collapseAll: 'alt+c',
    newBatch: 'alt+n',
    copySelected: 'alt+s',
    forward: 'alt+arrowright',
    back: 'alt+arrowleft',
    filter: '/',
  },
} as const;
export type Group = keyof typeof SHORTCUTS;

const AFTER_G_MS = 1500;
/** The key as the list writes it, or null. A letter counts by what it types; a keyboard that types another script (or Alt on a
 *  Mac) counts by the place of the key. */
export function keyOf(
  e: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>,
): string | null {
  const letter = /^[a-z]$/i.test(e.key) ? e.key : /^Key[A-Z]$/.test(e.code) ? e.code[3]! : null;
  const mod = e.ctrlKey || e.metaKey;
  if (mod || e.altKey) {
    if ((mod && e.altKey) || e.shiftKey) return null; // AltGr types signs
    const key = letter ?? (/^Arrow/.test(e.key) ? e.key : null);
    return key && `${mod ? 'mod' : 'alt'}+${key.toLowerCase()}`;
  }
  if (e.key === '?' || e.key === '؟') return '?';
  if (e.shiftKey) return null;
  // the key that types "/" types this letter on an Arabic keyboard
  if (e.key === '/' || e.key === 'ظ') return '/';
  return letter && letter.toLowerCase();
}

const does = new Map<string, () => void>();
let g = -Infinity; // when G was pressed

/** The listener of the application (App.tsx). */
export function onShortcut(e: KeyboardEvent): void {
  if (e.defaultPrevented || e.isComposing || !getSettings().shortcuts) return;
  let key = keyOf(e);
  if (!key) return;
  const el = e.target instanceof HTMLElement ? e.target : null;
  const busy = !!document.querySelector('dialog[open]');
  const field = !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  const plain = !key.includes('+');
  if (busy || (field && !key.startsWith('mod+')) || (plain && el?.closest('[data-keys]'))) {
    // the browser's own meaning of the key would leave the application
    if (busy && key === SHORTCUTS.app.search) e.preventDefault();
    return;
  }
  const after = plain && e.timeStamp - g < AFTER_G_MS;
  g = -Infinity;
  if (after) key = `g ${key}`;
  else if (key === 'g') {
    g = e.timeStamp;
    return;
  }
  const f = does.get(key);
  if (!f || (e.repeat && !key.includes('arrow'))) return;
  e.preventDefault();
  f();
}

/** What the shortcuts of a group do while this component is on the page: from the moment it is shown (layout effects). */
export function useShortcuts<G extends Group>(
  group: G,
  what: Partial<Record<keyof (typeof SHORTCUTS)[G], () => void>>,
) {
  const now = useRef(what);
  useLayoutEffect(() => {
    now.current = what;
  });
  const ids = Object.keys(what).join(' ');
  useLayoutEffect(() => {
    const mine = ids.split(' ').flatMap((id) => {
      const key = (SHORTCUTS[group] as Record<string, string>)[id];
      if (!key) return [];
      const f = () => (now.current as Record<string, (() => void) | undefined>)[id]?.();
      does.set(key, f);
      return [[key, f] as const];
    });
    return () => mine.forEach(([key, f]) => does.get(key) === f && does.delete(key));
  }, [group, ids]);
}
