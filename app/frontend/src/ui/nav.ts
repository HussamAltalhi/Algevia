// Algevia 3.0 Release H (D-63, D-70): the routes and their navigation groups. Every route of earlier releases is kept
// with the same hash (#/<route>), so links, bookmarks and stored launches keep working; only the menu is grouped.
import {
  BookOpen,
  Brain,
  Calculator,
  CalendarClock,
  ChartColumn,
  ChartSpline,
  ClipboardCheck,
  Cpu,
  FolderOpen,
  Grid3x3,
  History,
  LayoutDashboard,
  MessageSquareText,
  Printer,
  Puzzle,
  Search,
  Settings as SettingsIcon,
  Shuffle,
  Star,
  Type,
  type LucideIcon,
} from 'lucide-react';

export type Route =
  | 'dashboard'
  | 'math'
  | 'mixed'
  | 'cs'
  | 'viz'
  | 'smart'
  | 'tests'
  | 'review'
  | 'sudoku'
  | 'crosswords'
  | 'wordsearch'
  | 'logic'
  | 'workbook'
  | 'performance'
  | 'history'
  | 'workspace'
  | 'favorites'
  | 'feedback'
  | 'settings'
  | 'typography';

export interface NavItem {
  r: Route;
  icon: LucideIcon;
  /** i18n key of the item's label */
  label: string;
}
export interface NavGroup {
  /** i18n key of the group heading (null: no heading, for Home) */
  title: string | null;
  /** i18n key of the one-line description shown on Home */
  blurb: string | null;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  { title: null, blurb: null, items: [{ r: 'dashboard', icon: LayoutDashboard, label: 'nav.dashboard' }] },
  {
    title: 'navg.learn',
    blurb: 'navg.learn.blurb',
    items: [
      { r: 'math', icon: Calculator, label: 'nav.mathematics' },
      { r: 'mixed', icon: Shuffle, label: 'nav.mixed' },
      { r: 'cs', icon: Cpu, label: 'nav.cs' },
      { r: 'viz', icon: ChartSpline, label: 'nav.viz' },
    ],
  },
  {
    title: 'navg.coach',
    blurb: 'navg.coach.blurb',
    items: [
      { r: 'smart', icon: Brain, label: 'nav.smart' },
      { r: 'tests', icon: ClipboardCheck, label: 'nav.tests' },
      { r: 'review', icon: CalendarClock, label: 'nav.review' },
    ],
  },
  {
    title: 'navg.puzzles',
    blurb: 'navg.puzzles.blurb',
    items: [
      { r: 'sudoku', icon: Grid3x3, label: 'nav.sudoku' },
      { r: 'crosswords', icon: BookOpen, label: 'nav.crosswords' },
      { r: 'wordsearch', icon: Search, label: 'nav.wordsearch' },
      { r: 'logic', icon: Puzzle, label: 'nav.logic' },
      { r: 'workbook', icon: Printer, label: 'nav.workbook' },
    ],
  },
  {
    title: 'navg.progress',
    blurb: 'navg.progress.blurb',
    items: [
      { r: 'performance', icon: ChartColumn, label: 'nav.performance' },
      { r: 'history', icon: History, label: 'nav.history' },
      { r: 'workspace', icon: FolderOpen, label: 'nav.workspace' },
      { r: 'favorites', icon: Star, label: 'nav.favorites' },
    ],
  },
  {
    title: 'navg.app',
    blurb: 'navg.app.blurb',
    items: [
      { r: 'feedback', icon: MessageSquareText, label: 'nav.feedback' },
      { r: 'typography', icon: Type, label: 'nav.typography' },
      { r: 'settings', icon: SettingsIcon, label: 'nav.settings' },
    ],
  },
];

export const ROUTES: Route[] = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.r));

/** The group a route belongs to (for the menu's open section). */
export const groupOf = (r: Route): NavGroup | undefined => NAV_GROUPS.find((g) => g.items.some((i) => i.r === r));
