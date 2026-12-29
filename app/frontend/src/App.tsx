import { lazy, Suspense, useEffect, useState } from 'react';
import { Menu, Search, Languages, Sun, Moon } from 'lucide-react';
import { ROUTES, type Route } from './ui/nav.ts';
import { SideNav } from './ui/SideNav.tsx';
import { Dialog, Overlays } from './ui/overlay.tsx';
import { useLayout } from './settings/layout.ts';
import { API_ORIGIN, cloudEnabled } from './cloud/config.ts';
import { useSettings, setSettings } from './settings/store.ts';
import { familyStack, loadFont } from './typography/fonts.ts';
import { useT } from './ui/i18n.ts';
import { PageSkeleton } from './ui/parts.tsx';
import { PageErrorBoundary } from './ui/PageErrorBoundary.tsx';

const loadDashboard = () => import('./ui/pages/Dashboard.tsx');
const loadPractice = () => import('./ui/pages/Practice.tsx');
const loadSudokuPage = () => import('./ui/pages/SudokuPage.tsx');
const loadCrosswordPage = () => import('./ui/pages/CrosswordPage.tsx');
const loadWorkbook = () => import('./ui/pages/Workbook.tsx');
const loadFavorites = () => import('./ui/pages/Favorites.tsx');
const loadSettingsPage = () => import('./ui/pages/SettingsPage.tsx');
const loadTypography = () => import('./ui/pages/Typography.tsx');
const loadWordSearchPage = () => import('./ui/pages/WordSearchPage.tsx');
const loadPerformancePage = () => import('./ui/pages/PerformancePage.tsx');
const loadVizPage = () => import('./ui/pages/VizPage.tsx');
const loadLabsPage = () => import('./ui/pages/LabsPage.tsx');
const loadLogicPage = () => import('./ui/pages/LogicPage.tsx');
const loadPackPage = () => import('./ui/pages/PackPage.tsx');
const loadEditorPage = () => import('./ui/pages/EditorPage.tsx');
const loadHistoryPage = () => import('./ui/pages/HistoryPage.tsx');
const loadReviewPage = () => import('./ui/pages/ReviewPage.tsx');
const loadSmartPage = () => import('./ui/pages/SmartPage.tsx');
const loadTestsPage = () => import('./ui/pages/TestsPage.tsx');
const loadPlanPage = () => import('./ui/pages/PlanPage.tsx');
const loadDiagnosticPage = () => import('./ui/pages/DiagnosticPage.tsx');
const loadRevisionPage = () => import('./ui/pages/RevisionPage.tsx');
const loadWorkspacePage = () => import('./ui/pages/WorkspacePage.tsx');
const loadFeedbackPage = () => import('./ui/pages/FeedbackPage.tsx');
const loadLearnPage = () => import('./ui/learn/LearnPage.tsx');
const loadPathsPage = () => import('./ui/learn/PathsPage.tsx');
const loadFormulasPage = () => import('./ui/learn/FormulasPage.tsx');
const loadGlossaryPage = () => import('./ui/learn/GlossaryPage.tsx');
const loadCardsPage = () => import('./ui/learn/CardsPage.tsx');
const loadConceptsPage = () => import('./ui/learn/ConceptsPage.tsx');
const loadTutorPage = () => import('./ui/learn/TutorPage.tsx');
const Dashboard = lazy(loadDashboard);
const Practice = lazy(loadPractice);
const SudokuPage = lazy(loadSudokuPage);
const CrosswordPage = lazy(loadCrosswordPage);
const Workbook = lazy(loadWorkbook);
const Favorites = lazy(loadFavorites);
const SettingsPage = lazy(loadSettingsPage);
const Typography = lazy(loadTypography);
const WordSearchPage = lazy(loadWordSearchPage);
const PerformancePage = lazy(loadPerformancePage);
const VizPage = lazy(loadVizPage);
const LabsPage = lazy(loadLabsPage);
const LogicPage = lazy(loadLogicPage);
const PackPage = lazy(loadPackPage);
const EditorPage = lazy(loadEditorPage);
const HistoryPage = lazy(loadHistoryPage);
const ReviewPage = lazy(loadReviewPage);
const SmartPage = lazy(loadSmartPage);
const TestsPage = lazy(loadTestsPage);
const PlanPage = lazy(loadPlanPage);
const DiagnosticPage = lazy(loadDiagnosticPage);
const RevisionPage = lazy(loadRevisionPage);
const WorkspacePage = lazy(loadWorkspacePage);
const FeedbackPage = lazy(loadFeedbackPage);
const LearnPage = lazy(loadLearnPage);
const PathsPage = lazy(loadPathsPage);
const FormulasPage = lazy(loadFormulasPage);
const GlossaryPage = lazy(loadGlossaryPage);
const CardsPage = lazy(loadCardsPage);
const ConceptsPage = lazy(loadConceptsPage);
const TutorPage = lazy(loadTutorPage);
const SearchDialog = lazy(() => import('./ui/SearchDialog.tsx'));

// O-09 / CL-004: favourites/settings sync runs app-wide once the owner turned cloud sign-in on. Only a build with an
// API origin contains it (API_ORIGIN is the constant "" otherwise, and the bundler drops this import).
const startCloudSync = API_ORIGIN
  ? () => {
      if (cloudEnabled()) void import('./cloud/service.ts').then((m) => m.startSync());
    }
  : null;
startCloudSync?.();

export type { Route };

function parseHash(): Route {
  const h = location.hash.replace(/^#\/?/, '').split('?')[0] as Route;
  return ROUTES.includes(h) ? h : 'dashboard';
}
const PAGE_CODE: Record<Route, () => Promise<unknown>> = {
  dashboard: loadDashboard,
  learn: loadLearnPage,
  paths: loadPathsPage,
  formulas: loadFormulasPage,
  glossary: loadGlossaryPage,
  cards: loadCardsPage,
  concepts: loadConceptsPage,
  tutor: loadTutorPage,
  math: loadPractice,
  mixed: loadPractice,
  cs: loadPractice,
  viz: loadVizPage,
  labs: loadLabsPage,
  tools: loadLabsPage,
  smart: loadSmartPage,
  tests: loadTestsPage,
  plan: loadPlanPage,
  diagnostic: loadDiagnosticPage,
  revision: loadRevisionPage,
  review: loadReviewPage,
  workspace: loadWorkspacePage,
  sudoku: loadSudokuPage,
  crosswords: loadCrosswordPage,
  wordsearch: loadWordSearchPage,
  logic: loadLogicPage,
  pack: loadPackPage,
  editor: loadEditorPage,
  performance: loadPerformancePage,
  history: loadHistoryPage,
  workbook: loadWorkbook,
  favorites: loadFavorites,
  feedback: loadFeedbackPage,
  settings: loadSettingsPage,
  typography: loadTypography,
};
/** The code of the page to open first, requested before the first render (H12). A failed load is reported by the page. */
void PAGE_CODE[parseHash()]().catch(() => {});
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
        // a new version installed earlier and still waiting (the page was reloaded or reopened): offer it again
        if (reg.waiting && navigator.serviceWorker.controller) setUpdate(reg.waiting);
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
  const [search, setSearch] = useState(false);
  const { rail } = useLayout();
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
      if (!s.shortcuts) return;
      // H08: Ctrl+K (⌘K) opens the search from anywhere, also from a field
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === 'KeyK') {
        e.preventDefault();
        setSearch(true);
        return;
      }
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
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
      <header className="on-bar no-print sticky top-0 z-20 flex h-12 items-center gap-2 border-b border-bar bg-bar px-3 text-bar-ink dark:border-line">
        <button
          type="button"
          className="focus-ring rounded p-1 lg:hidden"
          aria-label={t('nav.menu')}
          aria-haspopup="dialog"
          aria-expanded={menu}
          onClick={() => setMenu(true)}
        >
          <Menu size={20} aria-hidden />
        </button>
        <a href="#/dashboard" className="focus-ring flex items-center gap-2 rounded font-semibold">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-6 w-6" />
          <span>{t('app.name')}</span>
          <span className="hidden text-xs font-normal text-bar-sub sm:inline">{t('app.tagline')}</span>
        </a>
        <div className="ms-auto flex items-center gap-1">
          <button
            type="button"
            className="focus-ring inline-flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-bar-ink/10 md:border md:border-bar-sub/60"
            aria-label={t('search.open')}
            aria-haspopup="dialog"
            onClick={() => setSearch(true)}
            data-testid="search-open"
          >
            <Search size={16} aria-hidden />
            <span className="hidden text-bar-sub md:inline md:w-36 md:text-start">{t('search.open')}</span>
          </button>
          <button
            className="focus-ring inline-flex items-center gap-1 rounded px-2 py-1 text-sm hover:bg-bar-ink/10"
            onClick={() => setSettings({ language: s.language === 'ar' ? 'en' : 'ar' })}
            aria-label={t('set.language')}
          >
            <Languages size={16} />{' '}
            <span lang={s.language === 'ar' ? 'en' : 'ar'}>{s.language === 'ar' ? 'English' : 'العربية'}</span>
          </button>
          <button
            className="focus-ring rounded p-1.5 hover:bg-bar-ink/10"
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
          className={`no-print sticky top-12 hidden h-[calc(100vh-3rem)] shrink-0 overflow-y-auto border-e border-line bg-surface p-2 lg:block ${rail ? 'w-14' : 'w-60'}`}
        >
          <SideNav route={route} rail={rail} railToggle />
        </nav>
        {/* phones and small tablets: the same menu in a drawer that keeps the focus and closes with Escape */}
        <Dialog open={menu} onClose={() => setMenu(false)} title={t('nav.menu')} side="start" testId="drawer">
          <nav aria-label={t('nav.menu')} className="-mx-2">
            <SideNav route={route} rail={false} />
          </nav>
        </Dialog>
        {search && (
          <Suspense fallback={null}>
            <SearchDialog onClose={() => setSearch(false)} />
          </Suspense>
        )}
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto min-w-0 max-w-[90rem] flex-1 p-3 outline-none sm:p-5 lg:px-7"
        >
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
            <Suspense fallback={<PageSkeleton />}>
              {route === 'dashboard' && <Dashboard />}
              {route === 'learn' && <LearnPage />}
              {route === 'paths' && <PathsPage />}
              {route === 'formulas' && <FormulasPage />}
              {route === 'glossary' && <GlossaryPage />}
              {route === 'cards' && <CardsPage />}
              {route === 'concepts' && <ConceptsPage />}
              {route === 'tutor' && <TutorPage />}
              {route === 'math' && <Practice mixed={false} />}
              {route === 'mixed' && <Practice mixed />}
              {route === 'cs' && <Practice key="cs" mixed={false} domain="cs" />}
              {route === 'viz' && <VizPage />}
              {route === 'labs' && <LabsPage kind="lab" />}
              {route === 'tools' && <LabsPage kind="tool" />}
              {route === 'smart' && <SmartPage />}
              {route === 'tests' && <TestsPage />}
              {route === 'plan' && <PlanPage />}
              {route === 'diagnostic' && <DiagnosticPage />}
              {route === 'revision' && <RevisionPage />}
              {route === 'review' && <ReviewPage />}
              {route === 'workspace' && <WorkspacePage />}
              {route === 'sudoku' && <SudokuPage />}
              {route === 'crosswords' && <CrosswordPage />}
              {route === 'wordsearch' && <WordSearchPage />}
              {route === 'logic' && <LogicPage />}
              {route === 'pack' && <PackPage />}
              {route === 'editor' && <EditorPage />}
              {route === 'performance' && <PerformancePage />}
              {route === 'history' && <HistoryPage />}
              {route === 'workbook' && <Workbook />}
              {route === 'favorites' && <Favorites />}
              {route === 'feedback' && <FeedbackPage />}
              {route === 'settings' && <SettingsPage />}
              {route === 'typography' && <Typography />}
            </Suspense>
          </PageErrorBoundary>
        </main>
      </div>
      <Overlays />
    </div>
  );
}
