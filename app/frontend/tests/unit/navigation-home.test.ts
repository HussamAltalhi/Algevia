// Algevia 4.0 Release S: the menu groups (H02), the arrangement of Home (H03), the search entry (H08), tabs and notices (H10).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STRINGS } from '../../src/i18n/strings.ts';
import { ALL_CATEGORIES } from '../../src/engines/math/registry.ts';
import { DEFAULT_LAYOUT, moveWidget, sanitizeLayout, WIDGETS } from '../../src/settings/layout.ts';
import { groupOf, NAV_GROUPS, plainLink, ROUTES } from '../../src/ui/nav.ts';
import { currentNotices, dismissNotice, notify } from '../../src/ui/overlay.tsx';
import { tabAfterKey } from '../../src/ui/parts.tsx';
import { normalizeText, searchItems, type SearchItem } from '../../src/ui/search.ts';

describe('menu groups', () => {
  // the 20 routes of version 3.5.1: links and bookmarks to them are permanent
  const V351 =
    'dashboard math mixed cs viz smart tests review sudoku crosswords wordsearch logic workbook performance history workspace favorites feedback typography settings';
  // added by Algevia 4.0
  const V4 = 'learn paths formulas glossary cards concepts tutor labs tools diagnostic plan revision pack editor';
  it('every earlier route exists exactly once, next to the new ones', () => {
    expect([...ROUTES].sort()).toEqual(`${V351} ${V4}`.split(' ').sort());
    for (const r of ROUTES) expect(groupOf(r)).toBeDefined();
  });
  it('the groups stand in the order of the brief, and none is empty', () => {
    expect(NAV_GROUPS.map((g) => (g.title ? STRINGS.en[g.title as 'nav.cs'] : 'Home'))).toEqual([
      'Home',
      'Learn',
      'Mathematics',
      'Computer Science',
      'Laboratories',
      'Assessment',
      'Performance',
      'Puzzles',
      'Workbook Builder',
      'My Workspace',
      'Feedback notebook',
      'Settings',
    ]);
    for (const g of NAV_GROUPS) expect(g.items.length).toBeGreaterThan(0);
    expect(NAV_GROUPS.filter(plainLink).map((g) => g.items[0].r)).toEqual(['dashboard', 'cs', 'workbook', 'feedback']);
  });
});

describe('arrangement of Home', () => {
  it('anything stored becomes a complete arrangement', () => {
    for (const bad of [null, 5, 'x', [], { order: 'today', hidden: [1], closed: [{}] }])
      expect(sanitizeLayout(bad)).toEqual(DEFAULT_LAYOUT);
    const l = sanitizeLayout({
      rail: true,
      order: ['datasets', 'datasets', 'gone', 'today'],
      hidden: ['library', 'gone'],
    });
    expect(l.rail).toBe(true);
    expect([...l.order].sort()).toEqual([...WIDGETS].sort());
    expect(l.hidden).toEqual(['library']);
    expect(l.order.indexOf('datasets')).toBeLessThan(l.order.indexOf('today')); // the learner's order is kept
    expect(l.order.indexOf('sections')).toBe(l.order.indexOf('today') + 1); // a missing one follows its neighbour
  });
  it('a widget moves past the next visible one, and stops at the ends', () => {
    const l = { ...DEFAULT_LAYOUT, hidden: ['sections' as const] };
    const down = moveWidget(l, 'today', 1);
    expect(down.order.filter((w) => w !== 'sections')).toEqual(['library', 'today', 'recent', 'datasets']);
    expect(moveWidget(down, 'today', -1).order).toEqual(l.order);
    expect(moveWidget(l, 'today', -1)).toBe(l);
    expect(moveWidget(l, 'datasets', 1)).toBe(l);
    expect(moveWidget(l, 'sections', 1)).toBe(l);
  });
});

describe('search entry', () => {
  const items: SearchItem[] = ALL_CATEGORIES.map((c) => ({
    id: c.id,
    title: c.nameAr,
    group: 'الرياضيات',
    href: c.id,
    also: [c.id, c.nameEn],
  }));
  it('ignores case, accents, vowel marks and letters often typed for one another', () => {
    expect(normalizeText('  Bézout’s  Identity ')).toBe('bezout s identity');
    expect(normalizeText('مُعادَلة')).toBe(normalizeText('معادله'));
    expect(normalizeText('أعداد إلى')).toBe(normalizeText('اعداد الي'));
  });
  it('finds every category by its identifier, its English and its Arabic name', () => {
    for (const c of ALL_CATEGORIES)
      for (const q of [c.id, c.nameEn, c.nameAr]) expect(searchItems(items, q, 99).map((i) => i.id)).toContain(c.id);
  });
  it('an exact name in the other language comes before a longer title', () => {
    const list: SearchItem[] = [
      { id: 'c', title: 'Linear Algebra II', group: '', href: '', also: ['الجبر الخطي ٢'] },
      { id: 'lab', title: 'Linear algebra', group: '', href: '', also: ['الجبر الخطي'] },
    ];
    expect(searchItems(list, 'الجبر الخطي').map((i) => i.id)).toEqual(['lab', 'c']);
  });
  it('an exact title comes first; nothing is found for nothing or for nonsense', () => {
    const list = ['Tests', 'Test of tests', 'Hypothesis tests'].map((title) => ({
      id: title,
      title,
      group: '',
      href: '',
      also: [],
    }));
    expect(searchItems(list.reverse(), 'tests').map((i) => i.title)[0]).toBe('Tests');
    expect(searchItems(items, '  ')).toEqual([]);
    expect(searchItems(items, 'zzqx')).toEqual([]);
    expect(searchItems(items, 'المعادلات').length).toBeLessThanOrEqual(12);
  });
});

describe('tabs and notices', () => {
  afterEach(() => vi.useRealTimers());
  it('arrow keys follow the reading direction and wrap around', () => {
    expect([tabAfterKey('ArrowRight', 0, 3, false), tabAfterKey('ArrowRight', 0, 3, true)]).toEqual([1, 2]);
    expect([tabAfterKey('ArrowLeft', 0, 3, false), tabAfterKey('ArrowLeft', 2, 3, true)]).toEqual([2, 0]);
    expect([tabAfterKey('Home', 2, 3, false), tabAfterKey('End', 0, 3, true), tabAfterKey('a', 0, 3, false)]).toEqual([
      0,
      2,
      null,
    ]);
  });
  it('a notice leaves by itself; a problem stays until it is closed; at most three are shown', () => {
    vi.useFakeTimers();
    notify('saved');
    notify('broken', 'danger');
    expect(currentNotices().map((n) => n.text)).toEqual(['saved', 'broken']);
    vi.advanceTimersByTime(6100);
    expect(currentNotices().map((n) => n.text)).toEqual(['broken']);
    for (const x of ['a', 'b', 'c', 'c']) notify(x);
    expect(currentNotices().map((n) => n.text)).toEqual(['a', 'b', 'c']);
    vi.advanceTimersByTime(6100);
    for (const n of currentNotices()) dismissNotice(n.id);
    expect(currentNotices()).toEqual([]);
  });
});
