// Algevia 4.0 Release S: the menu groups (H02), the arrangement of Home (H03), the search entry (H08), tabs and notices (H10).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STRINGS } from '../../src/i18n/strings.ts';
import { ALL_CATEGORIES } from '../../src/engines/math/registry.ts';
import {
  DEFAULT_LAYOUT,
  moveWidget,
  presetOf,
  PRESETS,
  sanitizeLayout,
  storedLayout,
  visible,
  WIDGETS,
  type Layout,
} from '../../src/settings/layout.ts';
import { WIDGET } from '../../src/ui/home/widgets.ts';
import { groupOf, NAV_GROUPS, plainLink, ROUTES } from '../../src/ui/nav.ts';
import { currentNotices, dismissNotice, notify } from '../../src/ui/overlay.tsx';
import { tabAfterKey } from '../../src/ui/parts.tsx';
import { normalizeText, searchItems, type SearchItem } from '../../src/ui/search.ts';

describe('menu groups', () => {
  // the 20 routes of version 3.5.1: links and bookmarks to them are permanent
  const V351 =
    'dashboard math mixed cs viz smart tests review sudoku crosswords wordsearch logic workbook performance history workspace favorites feedback typography settings';
  // added by Algevia 4.0
  const V4 =
    'learn paths formulas glossary cards concepts tutor labs tools diagnostic plan revision pack editor offline';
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
  const kept = (l: Layout) => sanitizeLayout(JSON.parse(JSON.stringify(storedLayout(l))));
  it('anything stored becomes a complete arrangement', () => {
    for (const bad of [null, 5, 'x', [], { order: 'today', hidden: [1], closed: [{}] }, { order: ['gone'] }])
      expect(sanitizeLayout(bad)).toEqual(DEFAULT_LAYOUT);
    const l = sanitizeLayout({
      rail: true,
      order: ['datasets', 'datasets', 'gone', 'goals'],
      hidden: ['goals', 'gone'],
    });
    expect(l.rail).toBe(true);
    expect([...l.order].sort()).toEqual([...WIDGETS].sort());
    // what the learner chose stays: order, hidden parts, and parts that a later version adds are not shown unasked
    expect(visible(l)).toEqual(['datasets']);
    expect(l.order.indexOf('datasets')).toBeLessThan(l.order.indexOf('goals'));
  });
  it('every part has a name and one place in every ready-made arrangement', () => {
    for (const [name, p] of Object.entries(PRESETS)) {
      expect([...p.order].sort(), name).toEqual([...WIDGETS].sort());
      expect(visible(p).length, name).toBeGreaterThan(0);
      expect(presetOf(p), name).toBe(name);
      expect(kept({ ...DEFAULT_LAYOUT, ...p }), name).toEqual({ ...DEFAULT_LAYOUT, ...p });
    }
    for (const w of WIDGETS)
      for (const lang of ['en', 'ar'] as const) expect(STRINGS[lang][WIDGET[w].title as 'nav.cs'], w).toBeTruthy();
  });
  it('the arrangement of version 3.5.1 and Release S goes over: the one part "today" becomes its parts', () => {
    const old = (order: string[], hidden: string[] = []) => sanitizeLayout({ rail: true, order, hidden });
    const today = ['continue', 'reviews', 'daily', 'practice', 'goals', 'puzzles', 'results'];
    // stored by every change of the menu, not a choice about Home
    expect(old(['today', 'sections', 'library', 'recent', 'datasets'])).toEqual({ ...DEFAULT_LAYOUT, rail: true });
    expect(visible(old(['library', 'today', 'sections', 'recent', 'datasets'], ['datasets']))).toEqual([
      'library',
      ...today,
      'sections',
      'recent',
    ]);
    expect(visible(old(['today', 'sections', 'library', 'recent', 'datasets'], ['today']))).toEqual([
      'sections',
      'library',
      'recent',
      'datasets',
    ]);
    expect(visible(old(['datasets', 'today']))).toEqual(['datasets', ...today, 'sections', 'library', 'recent']);
    const l = old(['library', 'today'], ['sections']);
    expect(kept(l)).toEqual(l); // and stays so once it is stored in the new form
  });
  it('the standard arrangement is not stored, so that it follows the next version', () => {
    expect(storedLayout({ ...DEFAULT_LAYOUT, rail: true })).toEqual({ reading: 'app', rail: true, closed: [] });
    const mine = moveWidget(DEFAULT_LAYOUT, 'lessons', -1);
    expect(storedLayout(mine)).toEqual(mine);
    expect(presetOf(mine)).toBeNull();
    expect(presetOf(moveWidget(mine, 'lessons', 1))).toBe('standard');
  });
  it('a widget moves past the next visible one, and stops at the ends', () => {
    const l: Layout = { ...DEFAULT_LAYOUT, order: ['goals', 'sections', ...WIDGETS.filter((w) => w !== 'goals' && w !== 'sections')], hidden: ['sections'] }; // prettier-ignore
    const down = moveWidget(l, 'goals', 1);
    expect(visible(down).slice(0, 2)).toEqual(['continue', 'goals']);
    expect(moveWidget(down, 'goals', -1).order).toEqual(l.order);
    expect(moveWidget(l, 'goals', -1)).toBe(l);
    expect(moveWidget(l, visible(l).at(-1)!, 1)).toBe(l);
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
