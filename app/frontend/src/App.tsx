import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Focus, Menu, Minimize2, Search, Languages, Sun, Moon } from 'lucide-react';
import { ROUTES, type Route } from './ui/nav.ts';
import { SideNav } from './ui/SideNav.tsx';
import { Dialog, notify, Overlays } from './ui/overlay.tsx';
import { useLayout } from './settings/layout.ts';
import { API_ORIGIN, cloudEnabled } from './cloud/config.ts';
import { REOPEN } from './learning/launch.ts';
import { needsChoice, useOpenHere, usePuzzleSync } from './learning/puzzlesync.ts';
import { saveAgain, useUnsaved } from './learning/store.ts';
import { useSettings, setSettings } from './settings/store.ts';
import { leaveOnEscape, setFocusMode, toggleFocusMode, useFocusMode } from './ui/focus.ts';
import { onShortcut, SHORTCUTS, useShortcuts } from './ui/shortcuts.ts';
import { familyStack, loadFont } from './typography/fonts.ts';
import { useT } from './ui/i18n.ts';
import { PageSkeleton } from './ui/parts.tsx';
import { DialogBoundary, PageErrorBoundary } from './ui/PageErrorBoundary.tsx';
import { later } from './ui/later.ts';

const loadDashboard = () => import('./ui/pages/Dashboard.tsx');
const loadPractice = () => import('./ui/pages/Practice.tsx');
const loadSudokuPage = () => import('./ui/pages/SudokuPage.tsx');
const loadCrosswordPage = () => import('./ui/pages/CrosswordPage.tsx');
const loadWorkbook = () => import('./ui/pages/Workbook.tsx');
const loadFavorites = () => import('./ui/pages/Favorites.tsx');
const loadSettingsPage = () => import('./ui/pages/SettingsPage.tsx');
const loadOfflinePage = () => import('./ui/pages/OfflinePage.tsx');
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
const Dashboard = later(loadDashboard);
const Practice = later(loadPractice);
const SudokuPage = later(loadSudokuPage);
const CrosswordPage = later(loadCrosswordPage);
const Workbook = later(loadWorkbook);
const Favorites = later(loadFavorites);
const SettingsPage = later(loadSettingsPage);
const OfflinePage = later(loadOfflinePage);
const Typography = later(loadTypography);
const WordSearchPage = later(loadWordSearchPage);
const PerformancePage = later(loadPerformancePage);
const VizPage = later(loadVizPage);
const LabsPage = later(loadLabsPage);
const LogicPage = later(loadLogicPage);
const PackPage = later(loadPackPage);
const EditorPage = later(loadEditorPage);
const HistoryPage = later(loadHistoryPage);
const ReviewPage = later(loadReviewPage);
const SmartPage = later(loadSmartPage);
const TestsPage = later(loadTestsPage);
const PlanPage = later(loadPlanPage);
const DiagnosticPage = later(loadDiagnosticPage);
const RevisionPage = later(loadRevisionPage);
const WorkspacePage = later(loadWorkspacePage);
const FeedbackPage = later(loadFeedbackPage);
const LearnPage = later(loadLearnPage);
const PathsPage = later(loadPathsPage);
const FormulasPage = later(loadFormulasPage);
const GlossaryPage = later(loadGlossaryPage);
const CardsPage = later(loadCardsPage);
const ConceptsPage = later(loadConceptsPage);
const TutorPage = later(loadTutorPage);
const SearchDialog = later(() => import('./ui/SearchDialog.tsx'));
const ShortcutsDialog = later(() => import('./ui/ShortcutList.tsx'));
const VersionBar = later(() => import('./ui/versions.tsx'));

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
  offline: loadOfflinePage,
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

/** Apply theme, language, direction, density and independent typography variables, before the page is drawn with them. */
function useApplySettings(dark: boolean) {
  const s = useSettings();
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);
  useLayoutEffect(() => {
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
    // Only the selected faces are loaded (lazy); failures fall back to the CSS stack.
    void loadFont(s.arabic.family, s.arabic.weight);
    void loadFont(s.english.family, s.english.weight);
    void loadFont(s.code.family, s.code.weight);
  }, [s]);
}

/** The new version takes over first, then the page starts again with it: a page started before that would lose its files
 *  while it loads. */
function applyUpdate(sw: ServiceWorker) {
  if (sw.state === 'activated') return location.reload(); // another tab has already let it take over
  let begun = false;
  const again = () => {
    if (begun) return;
    begun = true;
    location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', again, { once: true });
  sw.postMessage('skipWaiting');
  setTimeout(again, 5000);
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

/** Release Z: what the browser did not store is still in this tab (learning/store.ts). */
function UnsavedNotice() {
  const t = useT();
  const n = useUnsaved();
  const [busy, setBusy] = useState(false);
  if (!n) return null;
  return (
    <div
      role="status"
      className="no-print flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-danger bg-surface px-3 py-1.5 text-sm"
      data-testid="unsaved"
    >
      <span className="text-danger">{t('unsaved.text', { n })}</span>
      <button
        type="button"
        className="focus-ring rounded px-1 underline"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void saveAgain().finally(() => setBusy(false));
        }}
        data-testid="unsaved-again"
      >
        {t('error.page.retry')}
      </button>
      <a href="#/offline" className="focus-ring rounded px-1 underline">
        {t('unsaved.space')}
      </a>
    </div>
  );
}

/** Release Z (G06): the puzzle on the page was continued on another device; the owner chooses above it. */
function OpenPuzzleVersion() {
  const sync = usePuzzleSync();
  const id = useOpenHere().find((x) => needsChoice(sync?.info.get(x)));
  return id ? (
    <Suspense fallback={null}>
      <VersionBar key={id} id={id} />
    </Suspense>
  ) : null;
}

const GO = Object.fromEntries(
  (Object.keys(SHORTCUTS.go) as (keyof typeof SHORTCUTS.go)[]).map((r) => [r, () => navigate(r)]),
);
const ESC = 'Esc'; // as printed on the key, in both languages
/** G05: header, menu and breadcrumbs go, the page and this button stay. */
function LeaveFocus() {
  const t = useT();
  return (
    // a bar of its own, so that the button never lies on the text below it
    <div className="no-print sticky top-0 z-20 flex justify-end border-b border-line bg-bg px-2 py-1">
      <button
        type="button"
        onClick={() => setFocusMode(false)}
        className="focus-ring inline-flex items-center gap-2 rounded-md px-3 py-1 text-sm hover:bg-muted"
        aria-keyshortcuts="Escape"
        data-testid="focus-leave"
      >
        <Minimize2 size={14} aria-hidden />
        {t('focus.leave')}
        <kbd className="hidden text-xs text-sub sm:inline">{ESC}</kbd>
      </button>
    </div>
  );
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
  /** a new number starts the page again (learning/launch.ts, reopenPage) */
  const [visit, setVisit] = useState(0);
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [help, setHelp] = useState(false);
  const failed = (set: (open: boolean) => void) => {
    set(false);
    notify(t('error.dialog'), 'danger');
  };
  const focus = useFocusMode();
  const { rail } = useLayout();
  const update = useServiceWorker();
  // layout effects: a tap on a link and a key count from the moment in which the page appears. After a late effect such a tap
  // had changed the address and not the page, and tapping the same link again did nothing.
  useLayoutEffect(() => {
    const on = () => {
      setRoute(parseHash());
      // the Back button of a phone leaves no dialog standing over another page
      setMenu(false);
      setSearch(false);
      setHelp(false);
    };
    const again = () => {
      on();
      setVisit((n) => n + 1);
    };
    addEventListener('hashchange', on);
    addEventListener(REOPEN, again);
    return () => {
      removeEventListener('hashchange', on);
      removeEventListener(REOPEN, again);
    };
  }, []);
  useLayoutEffect(() => {
    addEventListener('keydown', leaveOnEscape);
    addEventListener('keydown', onShortcut);
    return () => {
      removeEventListener('keydown', leaveOnEscape);
      removeEventListener('keydown', onShortcut);
    };
  }, []);
  useShortcuts('app', {
    search: () => setSearch(true),
    help: () => setHelp(true),
    focus: toggleFocusMode,
    typography: () => navigate('typography'),
  });
  useShortcuts('go', GO);
  // the button that was pressed is gone with the bar it stood on: the focus goes to its counterpart
  const wasFocus = useRef(false);
  useEffect(() => {
    if (focus === wasFocus.current) return;
    wasFocus.current = focus;
    const at = document.activeElement;
    if (!at || at === document.body || at.closest('.nav-part'))
      document.querySelector<HTMLElement>(`[data-testid=${focus ? 'focus-leave' : 'focus-enter'}]`)?.focus();
  }, [focus]);

  return (
    <div className={`density-${s.density} min-h-screen ${focus ? 'focus-mode' : ''}`}>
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
      {focus && <LeaveFocus />}
      <header className="on-bar nav-part no-print sticky top-0 z-20 flex h-12 items-center gap-1 border-b border-bar bg-bar px-2 text-bar-ink min-[360px]:gap-2 min-[360px]:px-3 dark:border-line">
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
          {/* a narrow phone has room for the sign and the five buttons (44 px each on a touch screen), not for the word */}
          <span className="sr-only min-[400px]:not-sr-only">{t('app.name')}</span>
          <span className="hidden text-xs font-normal text-bar-sub sm:inline">{t('app.tagline')}</span>
        </a>
        <div className="ms-auto flex items-center min-[360px]:gap-1">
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
            type="button"
            className="focus-ring rounded p-1.5 hover:bg-bar-ink/10"
            aria-label={t('focus.enter')}
            title={t('focus.enter')}
            onClick={() => setFocusMode(true)}
            data-testid="focus-enter"
          >
            <Focus size={16} aria-hidden />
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
          className="nav-part no-print flex items-center justify-center gap-3 bg-accent px-3 py-1.5 text-sm text-accent-ink"
        >
          {t('update.available')}
          <button className="underline" onClick={() => applyUpdate(update)}>
            {t('update.reload')}
          </button>
        </div>
      )}
      <UnsavedNotice />
      <div className="flex">
        <nav
          aria-label={t('nav.menu')}
          className={`nav-part no-print sticky top-12 hidden h-[calc(100vh-3rem)] shrink-0 scroll-py-12 overflow-y-auto border-e border-line bg-surface px-2 pt-2 lg:block ${rail ? 'w-14' : 'w-60'}`}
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
          <DialogBoundary onFail={() => failed(setSearch)}>
            <Suspense fallback={null}>
              <SearchDialog onClose={() => setSearch(false)} />
            </Suspense>
          </DialogBoundary>
        )}
        {help && (
          <DialogBoundary onFail={() => failed(setHelp)}>
            <Suspense fallback={null}>
              <ShortcutsDialog onClose={() => setHelp(false)} />
            </Suspense>
          </DialogBoundary>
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
              tab: `${t('error.page.title')} · ${t('app.name')}`,
              body: t('error.page.body'),
              retry: t('error.page.retry'),
              home: t('error.page.home'),
              details: t('error.page.details'),
            }}
          >
            <OpenPuzzleVersion />
            <Suspense key={visit} fallback={<PageSkeleton />}>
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
              {route === 'offline' && <OfflinePage />}
            </Suspense>
          </PageErrorBoundary>
        </main>
      </div>
      <Overlays />
    </div>
  );
}
