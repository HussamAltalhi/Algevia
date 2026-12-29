// Algevia 3.0 Release H (D-63, D-70): the routes and their navigation groups. Every route of earlier releases is kept
// with the same hash (#/<route>), so links, bookmarks and stored launches keep working; only the menu is grouped.
import {
  BookA,
  BookOpen,
  Brain,
  Calculator,
  CalendarClock,
  CalendarDays,
  ChartColumn,
  ChartSpline,
  ClipboardCheck,
  CloudDownload,
  Compass,
  Cpu,
  FlaskConical,
  FolderOpen,
  GraduationCap,
  Grid3x3,
  History,
  Layers,
  LayoutDashboard,
  ListChecks,
  MessageSquareText,
  PackageOpen,
  PencilRuler,
  Printer,
  Puzzle,
  RefreshCw,
  Route as RouteIcon,
  Search,
  Settings as SettingsIcon,
  Shuffle,
  Sigma,
  Star,
  Wrench,
  Type,
  Waypoints,
  type LucideIcon,
} from 'lucide-react';

export type Route =
  | 'dashboard'
  | 'learn'
  | 'paths'
  | 'formulas'
  | 'glossary'
  | 'cards'
  | 'concepts'
  | 'tutor'
  | 'plan'
  | 'math'
  | 'mixed'
  | 'cs'
  | 'viz'
  | 'labs'
  | 'tools'
  | 'smart'
  | 'tests'
  | 'review'
  | 'diagnostic'
  | 'revision'
  | 'sudoku'
  | 'crosswords'
  | 'wordsearch'
  | 'logic'
  | 'pack'
  | 'editor'
  | 'workbook'
  | 'performance'
  | 'history'
  | 'workspace'
  | 'favorites'
  | 'feedback'
  | 'settings'
  | 'typography'
  | 'offline';

export interface NavItem {
  r: Route;
  icon: LucideIcon;
  /** i18n key of the item's label */
  label: string;
}
export interface NavGroup {
  /** i18n key of the group's name (null: Home, which stands alone) */
  title: string | null;
  items: NavItem[];
}

// Algevia 4.0 Release S (H02): the owner's groups, in the owner's order. A group appears once it has a page: Data &
// AI Academy and Research & Professional Knowledge follow with their content. A group whose only page has the
// group's own name is a plain link.
export const NAV_GROUPS: NavGroup[] = [
  { title: null, items: [{ r: 'dashboard', icon: LayoutDashboard, label: 'nav.dashboard' }] },
  {
    title: 'navg.learn',
    items: [
      { r: 'learn', icon: GraduationCap, label: 'nav.learn' },
      { r: 'paths', icon: RouteIcon, label: 'nav.paths' },
      { r: 'plan', icon: CalendarDays, label: 'nav.plan' },
      { r: 'tutor', icon: ListChecks, label: 'nav.tutor' },
      { r: 'cards', icon: Layers, label: 'nav.cards' },
      { r: 'formulas', icon: Sigma, label: 'nav.formulas' },
      { r: 'glossary', icon: BookA, label: 'nav.glossary' },
      { r: 'concepts', icon: Waypoints, label: 'nav.concepts' },
    ],
  },
  {
    title: 'nav.mathematics',
    items: [
      { r: 'math', icon: Calculator, label: 'nav.mathematics' },
      { r: 'mixed', icon: Shuffle, label: 'nav.mixed' },
    ],
  },
  { title: 'nav.cs', items: [{ r: 'cs', icon: Cpu, label: 'nav.cs' }] },
  {
    title: 'navg.labs',
    items: [
      { r: 'labs', icon: FlaskConical, label: 'nav.labs' },
      { r: 'tools', icon: Wrench, label: 'nav.tools' },
      { r: 'viz', icon: ChartSpline, label: 'nav.viz' },
    ],
  },
  {
    title: 'navg.assessment',
    items: [
      { r: 'diagnostic', icon: Compass, label: 'nav.diagnostic' },
      { r: 'smart', icon: Brain, label: 'nav.smart' },
      { r: 'tests', icon: ClipboardCheck, label: 'nav.tests' },
      { r: 'revision', icon: RefreshCw, label: 'nav.revision' },
      { r: 'review', icon: CalendarClock, label: 'nav.review' },
    ],
  },
  {
    title: 'nav.performance',
    items: [
      { r: 'performance', icon: ChartColumn, label: 'nav.performance' },
      { r: 'history', icon: History, label: 'nav.history' },
    ],
  },
  {
    title: 'navg.puzzles',
    items: [
      { r: 'pack', icon: PackageOpen, label: 'nav.pack' },
      { r: 'sudoku', icon: Grid3x3, label: 'nav.sudoku' },
      { r: 'crosswords', icon: BookOpen, label: 'nav.crosswords' },
      { r: 'wordsearch', icon: Search, label: 'nav.wordsearch' },
      { r: 'logic', icon: Puzzle, label: 'nav.logic' },
      { r: 'editor', icon: PencilRuler, label: 'nav.editor' },
    ],
  },
  { title: 'nav.workbook', items: [{ r: 'workbook', icon: Printer, label: 'nav.workbook' }] },
  {
    title: 'nav.workspace',
    items: [
      { r: 'workspace', icon: FolderOpen, label: 'nav.workspace' },
      { r: 'favorites', icon: Star, label: 'nav.favorites' },
    ],
  },
  { title: 'nav.feedback', items: [{ r: 'feedback', icon: MessageSquareText, label: 'nav.feedback' }] },
  {
    title: 'nav.settings',
    items: [
      { r: 'settings', icon: SettingsIcon, label: 'nav.settings' },
      { r: 'typography', icon: Type, label: 'nav.typography' },
      { r: 'offline', icon: CloudDownload, label: 'nav.offline' },
    ],
  },
];
/** The only page of a group that carries the group's own name, or Home: shown as a link without a heading. */
export const plainLink = (g: NavGroup): NavItem | null =>
  g.items.length === 1 && (g.title === null || g.title === g.items[0].label) ? g.items[0] : null;

export const ROUTES: Route[] = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.r));

/** The level and language a link to a puzzle page names (#/sudoku?l=3, #/crosswords?l=2&g=ar). */
export function puzzleAddress(): { level?: 1 | 2 | 3 | 4 | 5; lang?: 'ar' | 'en' } {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const level = ([1, 2, 3, 4, 5] as const).find((n) => String(n) === q.get('l'));
  const lang = (['ar', 'en'] as const).find((x) => x === q.get('g'));
  return { ...(level ? { level } : {}), ...(lang ? { lang } : {}) };
}

/** The address of a logic puzzle: its type, level and seed; for a puzzle with words also its language, and for a round of
 *  mental arithmetic its options — without them the page takes the language of the interface and the usual round. */
export const logicAddress = (c: {
  kind: string;
  level: number;
  seed: string;
  lang?: 'ar' | 'en';
  opts?: string;
}): string =>
  `#/logic?k=${c.kind}&l=${c.level}&s=${encodeURIComponent(c.seed)}${c.lang ? `&g=${c.lang}` : ''}${c.opts ? `&o=${c.opts}` : ''}`;

/** The group a route belongs to (for the menu's open section). */
export const groupOf = (r: Route): NavGroup | undefined => NAV_GROUPS.find((g) => g.items.some((i) => i.r === r));
