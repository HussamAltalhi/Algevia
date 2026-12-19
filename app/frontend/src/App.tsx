import { lazy, Suspense, useEffect, useState } from 'react';
import {
  BookOpen,
  Brain,
  CalendarClock,
  ChartColumn,
  Cpu,
  ChartSpline,
  Puzzle,
  FolderOpen,
  History,
  Search,
  Calculator,
  Grid3x3,
  LayoutDashboard,
  Menu,
  Printer,
  Settings as SettingsIcon,
  Shuffle,
  Star,
  Type,
  X,
  Languages,
  Sun,
  Moon,
} from 'lucide-react';
import { API_ORIGIN, cloudEnabled } from './cloud/config.ts';
import { useSettings, setSettings } from './settings/store.ts';
import { familyStack, loadFont } from './typography/fonts.ts';
import { useT } from './ui/i18n.ts';
import { PageErrorBoundary } from './ui/PageErrorBoundary.tsx';

const Dashboard = lazy(() => import('./ui/pages/Dashboard.tsx'));
const Practice = lazy(() => import('./ui/pages/Practice.tsx'));
const SudokuPage = lazy(() => import('./ui/pages/SudokuPage.tsx'));
const CrosswordPage = lazy(() => import('./ui/pages/CrosswordPage.tsx'));
const Workbook = lazy(() => import('./ui/pages/Workbook.tsx'));
const Favorites = lazy(() => import('./ui/pages/Favorites.tsx'));
const SettingsPage = lazy(() => import('./ui/pages/SettingsPage.tsx'));
const Typography = lazy(() => import('./ui/pages/Typography.tsx'));
const WordSearchPage = lazy(() => import('./ui/pages/WordSearchPage.tsx'));
const PerformancePage = lazy(() => import('./ui/pages/PerformancePage.tsx'));
const VizPage = lazy(() => import('./ui/pages/VizPage.tsx'));
const LogicPage = lazy(() => import('./ui/pages/LogicPage.tsx'));
const HistoryPage = lazy(() => import('./ui/pages/HistoryPage.tsx'));
const ReviewPage = lazy(() => import('./ui/pages/ReviewPage.tsx'));
const SmartPage = lazy(() => import('./ui/pages/SmartPage.tsx'));
const WorkspacePage = lazy(() => import('./ui/pages/WorkspacePage.tsx'));

// O-09 / CL-004: favourites/settings sync runs app-wide once the owner turned cloud sign-in on. Only a build with an
// API origin contains it (API_ORIGIN is the constant "" otherwise, and the bundler drops this import).
const startCloudSync = API_ORIGIN
  ? () => {
      if (cloudEnabled()) void import('./cloud/service.ts').then((m) => m.startSync());
    }
  : null;
startCloudSync?.();

export type Route =
  | 'dashboard'
  | 'math'
  | 'mixed'
  | 'cs'
  | 'viz'
  | 'smart'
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
  | 'settings'
  | 'typography';
const ROUTES: Route[] = [
  'dashboard',
  'math',
  'mixed',
  'cs',
  'viz',
  'smart',
  'review',
  'sudoku',
  'crosswords',
  'wordsearch',
  'logic',
  'workbook',
  'performance',
  'history',
  'workspace',
  'favorites',
  'settings',
  'typography',
];

function parseHash(): Route {
  const h = location.hash.replace(/^#\/?/, '').split('?')[0] as Route;
  return ROUTES.includes(h) ? h : 'dashboard';
}
export const navigate = (r: Route) => {
  location.hash = `#/${r}`;
};

const darkQuery = () => matchMedia('(prefers-color-scheme: dark)');
/** The computer's light/dark setting, updated when it changes while the app is open. */
function useSystemDark() {
  const [dark, setDark] = useState(() => darkQuery().matches);
  useEffect(() => {
    const q = darkQuery();
    const on = () => setDark(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return dark;
}

/** Apply theme, language, direction, density and independent typography variables. */
function useApplySettings(dark: boolean) {
  const s = useSettings();
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);
  useEffect(() => {
    const root = document.documentElement;
    root.lang = s.language;
    root.dir = s.language === 'ar' ? 'rtl' : 'ltr';
    root.style.setProperty('--ui-scale', String(s.uiScale / 100));
    root.style.setProperty('--font-ar', familyStack(s.arabic.family));
    root.style.setProperty('--font-en', familyStack(s.english.family));
    root.style.setProperty('--font-code', familyStack(s.code.family));
    root.style.setProperty('--size-ar', `${s.arabic.size}px`);
    root.style.setProperty('--size-en', `${s.english.size}px`);
    root.style.setProperty('--size-code', `${s.code.size}px`);
    root.style.setProperty('--weight-ar', String(s.arabic.weight));
    root.style.setProperty('--weight-en', String(s.english.weight));
    root.style.setProperty('--lh-ar', String(s.arabic.lineHeight));
    root.style.setProperty('--lh-en', String(s.english.lineHeight));
    root.style.setProperty('--lh-code', String(s.code.lineHeight));
    root.style.setProperty('--math-scale', String(s.math.scale));
    root.style.setProperty('--eq-spacing', `${s.math.spacing}rem`);
    root.style.setProperty('--code-liga', s.code.ligatures ? 'normal' : 'none');
    root.style.setProperty('--code-feat', s.code.ligatures ? "'liga' 1, 'calt' 1" : "'liga' 0, 'calt' 0");
    document.title = s.language === 'ar' ? 'ألجيفيا · Algevia' : 'Algevia · ألجيفيا';
    // Only the selected faces are loaded (lazy); failures fall back to the CSS stack.
    void loadFont(s.arabic.family, s.arabic.weight);
    void loadFont(s.english.family, s.english.weight);
    void loadFont(s.code.family, s.code.weight);
  }, [s]);
}

function useServiceWorker() {
  const [update, setUpdate] = useState<ServiceWorker | null>(null);
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .then((reg) => {
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          nw?.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) setUpdate(nw);
          });
        });
      })
      .catch(() => {});
  }, []);
  return update;
}

export default function App() {
  const s = useSettings();
  // AUD-010: derived from the settings and the computer's setting, never read back from the page during render
  // (on the first render the class is not applied yet: the button showed the moon and its first click did nothing)
  const systemDark = useSystemDark();
  const dark = s.theme === 'dark' || (s.theme === 'system' && systemDark);
  useApplySettings(dark);
  const t = useT();
  const [route, setRoute] = useState<Route>(parseHash());
  const [menu, setMenu] = useState(false);
  const update = useServiceWorker();
  useEffect(() => {
    const on = () => {
      setRoute(parseHash());
      setMenu(false);
    };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!s.shortcuts || !e.altKey || e.ctrlKey || e.metaKey) return;
      const el = e.target as HTMLElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.code === 'KeyT') {
        e.preventDefault();
        navigate('typography');
      }
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [s.shortcuts]);

  const nav: { r: Route; icon: typeof Calculator; label: string }[] = [
    { r: 'dashboard', icon: LayoutDashboard, label: t('nav.dashboard') },
    { r: 'math', icon: Calculator, label: t('nav.mathematics') },
    { r: 'mixed', icon: Shuffle, label: t('nav.mixed') },
    { r: 'cs', icon: Cpu, label: t('nav.cs') },
    { r: 'viz', icon: ChartSpline, label: t('nav.viz') },
    { r: 'smart', icon: Brain, label: t('nav.smart') },
    { r: 'review', icon: CalendarClock, label: t('nav.review') },
    { r: 'sudoku', icon: Grid3x3, label: t('nav.sudoku') },
    { r: 'crosswords', icon: BookOpen, label: t('nav.crosswords') },
    { r: 'wordsearch', icon: Search, label: t('nav.wordsearch') },
    { r: 'logic', icon: Puzzle, label: t('nav.logic') },
    { r: 'workbook', icon: Printer, label: t('nav.workbook') },
    { r: 'performance', icon: ChartColumn, label: t('nav.performance') },
    { r: 'history', icon: History, label: t('nav.history') },
    { r: 'workspace', icon: FolderOpen, label: t('nav.workspace') },
    { r: 'favorites', icon: Star, label: t('nav.favorites') },
    { r: 'typography', icon: Type, label: t('nav.typography') },
    { r: 'settings', icon: SettingsIcon, label: t('nav.settings') },
  ];

  return (
    <div className={`density-${s.density} min-h-screen`}>
      {/* AUD-022: the first stop of the keyboard skips the header and the menu. The hash router owns "#…" URLs, so
          the link moves the focus itself instead of navigating. */}
      <a
        href="#main-content"
        className="skip-link focus-ring no-print"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
      >
        {t('a11y.skip')}
      </a>
      <header className="no-print sticky top-0 z-20 flex h-12 items-center gap-2 border-b border-line bg-surface/95 px-3 backdrop-blur">
        <button
          className="focus-ring rounded p-1 lg:hidden"
          aria-label={t('nav.menu')}
          aria-expanded={menu}
          onClick={() => setMenu((m) => !m)}
        >
          {menu ? <X size={20} /> : <Menu size={20} />}
        </button>
        <a href="#/dashboard" className="flex items-center gap-2 font-semibold">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-6 w-6" />
          <span>{t('app.name')}</span>
          <span className="hidden text-xs font-normal text-sub sm:inline">{t('app.tagline')}</span>
        </a>
        <div className="ms-auto flex items-center gap-1">
          <button
            className="focus-ring inline-flex items-center gap-1 rounded px-2 py-1 text-sm hover:bg-muted"
            onClick={() => setSettings({ language: s.language === 'ar' ? 'en' : 'ar' })}
            aria-label={t('set.language')}
          >
            <Languages size={16} />{' '}
            <span lang={s.language === 'ar' ? 'en' : 'ar'}>{s.language === 'ar' ? 'English' : 'العربية'}</span>
          </button>
          <button
            className="focus-ring rounded p-1.5 hover:bg-muted"
            aria-label={t('set.theme')}
            onClick={() => setSettings({ theme: dark ? 'light' : 'dark' })}
          >
            {dark ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </header>
      {update && (
        <div
          role="status"
          className="no-print flex items-center justify-center gap-3 bg-accent px-3 py-1.5 text-sm text-accent-ink"
        >
          {t('update.available')}
          <button
            className="underline"
            onClick={() => {
              update.postMessage('skipWaiting');
              location.reload();
            }}
          >
            {t('update.reload')}
          </button>
        </div>
      )}
      <div className="flex">
        <nav
          aria-label={t('nav.menu')}
          className={`no-print fixed inset-y-12 start-0 z-10 w-56 shrink-0 overflow-y-auto border-e border-line bg-surface p-2 lg:sticky lg:top-12 lg:block lg:h-[calc(100vh-3rem)] ${menu ? 'block' : 'hidden'}`}
        >
          <ul className="flex flex-col gap-0.5">
            {nav.map(({ r, icon: Icon, label }) => (
              <li key={r}>
                <a
                  href={`#/${r}`}
                  aria-current={route === r ? 'page' : undefined}
                  className={`focus-ring flex items-center gap-2 rounded-md px-2.5 py-2 text-sm ${route === r ? 'bg-accent/10 font-semibold text-accent' : 'hover:bg-muted'}`}
                >
                  <Icon size={16} aria-hidden /> {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 p-3 outline-none sm:p-5">
          <PageErrorBoundary
            resetKey={route}
            labels={{
              title: t('error.page.title'),
              body: t('error.page.body'),
              retry: t('error.page.retry'),
              home: t('error.page.home'),
              details: t('error.page.details'),
            }}
          >
            <Suspense fallback={<p className="text-sub">{t('common.loading')}</p>}>
              {route === 'dashboard' && <Dashboard />}
              {route === 'math' && <Practice mixed={false} />}
              {route === 'mixed' && <Practice mixed />}
              {route === 'cs' && <Practice key="cs" mixed={false} domain="cs" />}
              {route === 'viz' && <VizPage />}
              {route === 'smart' && <SmartPage />}
              {route === 'review' && <ReviewPage />}
              {route === 'workspace' && <WorkspacePage />}
              {route === 'sudoku' && <SudokuPage />}
              {route === 'crosswords' && <CrosswordPage />}
              {route === 'wordsearch' && <WordSearchPage />}
              {route === 'logic' && <LogicPage />}
              {route === 'performance' && <PerformancePage />}
              {route === 'history' && <HistoryPage />}
              {route === 'workbook' && <Workbook />}
              {route === 'favorites' && <Favorites />}
              {route === 'settings' && <SettingsPage />}
              {route === 'typography' && <Typography />}
            </Suspense>
          </PageErrorBoundary>
        </main>
      </div>
    </div>
  );
}
