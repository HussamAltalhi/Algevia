// Algevia 4.0 Release Z (G08): one list of keys, without clashes between themselves, with the browser, with text or boards.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import '../../src/i18n/shortcuts.strings.ts';
import { STRINGS } from '../../src/i18n/strings.ts';
import { ROUTES } from '../../src/ui/nav.ts';
import { keyOf, SHORTCUTS } from '../../src/ui/shortcuts.ts';

const press = (
  key: string,
  code: string,
  mods: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey', true>> = {},
) => keyOf({ key, code, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods });
const all = Object.entries(SHORTCUTS).flatMap(([g, l]) => Object.entries(l).map(([id, key]) => ({ g, id, key })));

describe('keyboard shortcuts', () => {
  it('every key has one meaning, and no page key is the G of "open a page"', () => {
    expect(new Set(all.map((x) => x.key)).size).toBe(all.length);
    expect(all.map((x) => x.key)).not.toContain('g');
    for (const id of Object.keys(SHORTCUTS.go)) expect(ROUTES).toContain(id);
  });
  it('takes no key that browsers use for themselves', () => {
    // tabs, windows, address bar, reload, print, save, find, zoom, history, menus
    const taken = 'mod+t mod+n mod+w mod+l mod+r mod+p mod+s mod+f mod+g mod+h mod+j mod+d mod+o mod+u mod+a mod+c mod+v mod+x mod+z alt+d alt+f alt+home'; // prettier-ignore
    expect(all.filter((x) => taken.split(' ').includes(x.key))).toEqual([]);
  });
  it('has a text in both languages for everything but the names of pages', () => {
    for (const { g, id } of all.filter((x) => x.g !== 'go'))
      for (const lang of ['en', 'ar'] as const)
        expect((STRINGS[lang] as Record<string, string>)[`sc.${g}.${id}`], `${lang} ${g}.${id}`).toBeTruthy();
  });
  it('reads a key on Latin, Arabic and Mac keyboards', () => {
    expect(press('f', 'KeyF')).toBe('f');
    expect(press('ب', 'KeyF')).toBe('f');
    expect(press('a', 'KeyQ', { altKey: true })).toBe('alt+a'); // French keyboard: what is typed counts
    expect(press('å', 'KeyA', { altKey: true })).toBe('alt+a');
    expect(press('ش', 'KeyA', { altKey: true })).toBe('alt+a');
    expect(press('k', 'KeyK', { ctrlKey: true })).toBe('mod+k');
    expect(press('ن', 'KeyK', { metaKey: true })).toBe('mod+k');
    expect(press('?', 'Slash', { shiftKey: true })).toBe('?');
    expect(press('؟', 'Slash', { shiftKey: true })).toBe('?');
    expect(press('/', 'Slash')).toBe('/');
    expect(press('ArrowRight', 'ArrowRight', { altKey: true })).toBe('alt+arrowright');
  });
  it('leaves everything else alone', () => {
    expect(press('F', 'KeyF', { shiftKey: true })).toBeNull();
    expect(press('K', 'KeyK', { ctrlKey: true, shiftKey: true })).toBeNull(); // the console of some browsers
    expect(press('@', 'KeyQ', { ctrlKey: true, altKey: true })).toBeNull(); // AltGr
    for (const k of ['Enter', ' ', 'Tab', 'Escape', 'ArrowDown', '1', 'F5']) expect(press(k, k)).toBeNull();
  });
  it('an element with keys of its own says so (data-keys), unless it is a field', () => {
    const SRC = fileURLToPath(new URL('../../src/ui', import.meta.url));
    const missing: string[] = [];
    for (const f of readdirSync(SRC, { recursive: true }) as string[]) {
      if (!f.endsWith('.tsx')) continue;
      const code = readFileSync(`${SRC}/${f}`, 'utf8');
      for (const m of code.matchAll(/onKeyDown=/g)) {
        const from = code.lastIndexOf('\n', code.slice(0, m.index).search(/<[a-zA-Z]+[^<]*$/)) + 1;
        const tag = /<([a-zA-Z]+)/.exec(code.slice(from))?.[1];
        const element = code.slice(from, m.index + 200);
        if (tag === 'input' || tag === 'textarea' || /data-keys|role="(?:tablist|combobox)"/.test(element)) continue;
        missing.push(`${f}:${code.slice(0, m.index).split('\n').length} <${tag}>`);
      }
    }
    expect(missing).toEqual([]);
  });
});
