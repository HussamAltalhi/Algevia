import { useEffect, useState, type ReactNode } from 'react';
import {
  categoryCacheStatus,
  loadAllRoots,
  loadCategoryManifest,
  type CacheStatus,
  type RootManifest,
  type CategoryManifest,
} from '../../data/corpus.ts';
import { loadDictionary } from '../../data/dictionaries.ts';
import { getRecent, useFavorites } from '../../settings/store.ts';
import { ALL_CATEGORIES } from '../../engines/math/registry.ts';
import { useLayout, type Widget } from '../../settings/layout.ts';
import { LOGIC_KINDS } from '../../engines/logic/common.ts';
import { LayoutGrid } from 'lucide-react';
import { Btn, Card, useT } from '../kit.tsx';
import { Alert, PageHeader, TableFrame } from '../parts.tsx';
import { HomeLayout } from './HomeLayout.tsx';
import { TodayCard } from './TodayCard.tsx';
import { NAV_GROUPS, plainLink, type NavItem } from '../nav.ts';

// Algevia 3.0 (D-63): releases A–H complete; keep in step with package.json
const APP_VERSION = '3.5.1';

// AUD-026: the offline card follows the service worker. On a first visit the page loads before the worker is
// installed; the worker then takes control of the open page (clients.claim) and the card changes to "ready".
type OfflineShell = 'ready' | 'preparing' | 'unsupported' | 'development';
const offlineShell = (): OfflineShell =>
  !import.meta.env.PROD
    ? 'development'
    : !('serviceWorker' in navigator)
      ? 'unsupported'
      : navigator.serviceWorker.controller
        ? 'ready'
        : 'preparing';
function useOfflineShell(): OfflineShell {
  const [state, setState] = useState(offlineShell);
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const on = () => setState(offlineShell());
    navigator.serviceWorker.addEventListener('controllerchange', on);
    on(); // the worker may have taken control between the first render and this subscription
    return () => navigator.serviceWorker.removeEventListener('controllerchange', on);
  }, []);
  return state;
}
const SHELL_TEXT: Record<OfflineShell, string> = {
  ready: 'dash.swActive',
  preparing: 'dash.swPreparing',
  unsupported: 'dash.swUnsupported',
  development: 'dash.swDevelopment',
};

export default function Dashboard() {
  const t = useT();
  const favs = useFavorites();
  // the baseline dataset 2.1.0 and the extension dataset 3.0.0 (Release C, D-65), each counted from its own manifests
  const [roots, setRoots] = useState<RootManifest[] | null>(null);
  const root = roots?.[0] ?? null;
  // every mathematics extension: 3.0.0 (Release C, D-65), 3.1.0 (Release J, D-72), …
  const exts = roots?.filter((r) => r.kind === 'extension') ?? [];
  const ext = exts[0] ?? null;
  // Release D (D-66): Computer Science is a domain of its own — shown apart, never added to the mathematics counts
  // Release K (D-73): a second Computer Science dataset (1.1.0) — every domain root is shown, none is mathematics
  const csRoots = roots?.filter((r) => r.kind === 'domain') ?? [];
  const csRoot = csRoots[0] ?? null;
  const mathRoots = roots?.filter((r) => r.kind !== 'domain') ?? null;
  const csOf = (id: string) => csRoots.find((r) => r.categories.some((c) => c.id === id));
  const csVersions = csRoots.map((r) => r.datasetVersion).join(' + ');
  const csCategoryCount = csRoots.reduce((s, r) => s + r.categories.length, 0);
  const categories = roots?.flatMap((r) => r.categories) ?? [];
  const extOf = (id: string) => exts.find((r) => r.categories.some((c) => c.id === id));
  const [mans, setMans] = useState<Record<string, CategoryManifest>>({});
  const [cached, setCached] = useState<Record<string, CacheStatus>>({});
  const [dict, setDict] = useState<{ ar: number; en: number } | null>(null);
  const [err, setErr] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  const shell = useOfflineShell();
  const { order, hidden } = useLayout();
  const [arranging, setArranging] = useState(false);
  useEffect(() => {
    loadAllRoots()
      .then(async (rs) => {
        setRoots(rs);
        const cats = rs.flatMap((r) => r.categories);
        const ms = await Promise.all(cats.map((c) => loadCategoryManifest(c.id)));
        setMans(Object.fromEntries(ms.map((m) => [m.categoryId, m])));
        const cs = await Promise.all(cats.map((c) => categoryCacheStatus(c.id)));
        setCached(Object.fromEntries(cats.map((c, i) => [c.id, cs[i]])));
      })
      .catch((e) => setErr(String(e)));
    Promise.all([loadDictionary('ar'), loadDictionary('en')])
      .then(([a, e]) => setDict({ ar: a.length, en: e.length }))
      .catch(() => {});
    const on = () => setOnline(navigator.onLine);
    addEventListener('online', on);
    addEventListener('offline', on);
    return () => {
      removeEventListener('online', on);
      removeEventListener('offline', on);
    };
  }, []);
  const recent = getRecent();
  const name = (id: string) => {
    const c = ALL_CATEGORIES.find((x) => x.id === id);
    return c ? (t.lang === 'ar' ? c.nameAr : c.nameEn) : id;
  };
  const fmt = (n: number) => n.toLocaleString(t.lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en');
  const validated = (m?: CategoryManifest) =>
    m && m.validation.sympy.startsWith('passed') && m.validation.typescriptIndependent.startsWith('passed')
      ? m.exerciseCount
      : 0;
  const verifiedOf = (r: RootManifest | null) => (r ? r.categories.reduce((s, c) => s + validated(mans[c.id]), 0) : 0);

  const link = ({ r, icon: Icon, label }: NavItem, strong = false) => (
    <a
      href={`#/${r}`}
      className={`focus-ring -mx-1 flex items-center gap-2 rounded px-1 py-1 text-sm hover:bg-muted ${strong ? 'font-semibold' : ''}`}
    >
      <Icon size={15} aria-hidden className="shrink-0 text-accent" /> {t(label)}
    </a>
  );
  const stat = (label: string, value: string, more?: ReactNode, testId?: string) => (
    <div className="min-w-0">
      <p className="text-sm text-sub">{label}</p>
      <p className="text-2xl font-semibold tabular-nums" data-testid={testId}>
        {value}
      </p>
      {more}
    </div>
  );
  const groups = NAV_GROUPS.filter((g) => g.title);
  const widgets: Record<Widget, () => ReactNode> = {
    today: () => <TodayCard />,
    // every section of the application, grouped as in the menu (D-70); the one-page groups share one card
    sections: () => (
      <nav aria-label={t('home.sections')}>
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {groups
            .filter((g) => !plainLink(g))
            .map((g) => (
              <li key={g.title} className="rounded-lg border border-line bg-surface p-3 shadow-card">
                <h2 className="mb-1 text-sm font-semibold">{t(g.title!)}</h2>
                <ul className="flex flex-col gap-0.5">
                  {g.items.map((i) => (
                    <li key={i.r}>{link(i)}</li>
                  ))}
                </ul>
              </li>
            ))}
          <li className="rounded-lg border border-line bg-surface p-3 shadow-card">
            <ul className="flex flex-col gap-1.5">
              {groups.map((g) => {
                const only = plainLink(g);
                return only && <li key={only.r}>{link(only, true)}</li>;
              })}
            </ul>
          </li>
        </ul>
      </nav>
    ),
    library: () => (
      <Card title={t('home.widget.library')}>
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-4">
          {stat(
            t('dash.verified'),
            root && mathRoots ? fmt(mathRoots.reduce((s, r) => s + verifiedOf(r), 0)) : '…',
            root && ext && (
              <p className="text-xs text-sub" data-testid="verified-split">
                {t('dash.verifiedSplit', {
                  base: fmt(verifiedOf(root)),
                  bv: root.datasetVersion,
                  ext: fmt(verifiedOf(ext)),
                  ev: ext.datasetVersion,
                })}
                {exts
                  .slice(1)
                  .map((r) => ` ${t('dash.verifiedMore', { ext: fmt(verifiedOf(r)), ev: r.datasetVersion })}`)}
              </p>
            ),
            'verified-count',
          )}
          {stat(
            t('dash.csVerified'),
            csRoot ? fmt(csRoots.reduce((s, r) => s + verifiedOf(r), 0)) : '…',
            csRoot && <p className="text-xs text-sub">{t('dash.csNote', { n: csCategoryCount, v: csVersions })}</p>,
            'cs-verified',
          )}
          {/* Sudoku, crosswords and word search beside the logic puzzles */}
          {stat(
            t('dash.puzzleTypes'),
            fmt(LOGIC_KINDS.length + 3),
            dict && (
              <p className="text-xs text-sub">{t('dash.crosswordsAvail', { ar: fmt(dict.ar), en: fmt(dict.en) })}</p>
            ),
          )}
          <div className="min-w-0">
            <p className="text-sm text-sub">{t('dash.offline')}</p>
            <p className="text-lg font-semibold">{online ? t('dash.online') : t('dash.offlineNow')}</p>
            <p className="text-xs text-sub" data-testid="offline-status">
              {t(SHELL_TEXT[shell])}
            </p>
          </div>
        </div>
      </Card>
    ),
    recent: () => (
      <Card title={t('home.widget.recent')}>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-sub">{t('dash.recent')}</dt>
            <dd>{recent.length ? recent.map(name).join(' · ') : t('common.none')}</dd>
          </div>
          <div>
            <dt className="text-sub">{t('dash.favorites')}</dt>
            <dd className="tabular-nums">{favs.length}</dd>
          </div>
        </dl>
      </Card>
    ),
    datasets: () => (
      <Card title={t('dash.statusTable')}>
        <TableFrame label={t('dash.statusTable')}>
          <table className="w-full text-sm">
            <thead className="text-sub">
              <tr className="border-b border-line text-start">
                <th className="p-1.5 text-start">{t('common.id')}</th>
                <th className="p-1.5 text-start">{t('common.category')}</th>
                <th className="p-1.5 text-end">{t('dash.target')}</th>
                <th className="p-1.5 text-end">{t('dash.col.generated')}</th>
                <th className="p-1.5 text-end">{t('dash.col.validated')}</th>
                <th className="p-1.5 text-end">{t('dash.col.published')}</th>
                <th className="p-1.5 text-center">{t('dash.col.offline')}</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => {
                const m = mans[c.id];
                return (
                  <tr key={c.id} className="border-b border-line/60">
                    <td className="p-1.5">
                      <code>{c.id}</code>
                    </td>
                    <td className="p-1.5">
                      {t.lang === 'ar' ? c.nameAr : c.nameEn}
                      {extOf(c.id) && (
                        <span
                          className="ms-1.5 rounded border border-line px-1 text-xs text-sub"
                          title={t('dash.newDataset', { v: extOf(c.id)!.datasetVersion })}
                          data-testid="dataset-badge"
                        >
                          {extOf(c.id)!.datasetVersion}
                        </span>
                      )}
                      {csOf(c.id) && (
                        <span
                          className="ms-1.5 rounded border border-line px-1 text-xs text-sub"
                          title={t('dash.csDataset', { v: csOf(c.id)!.datasetVersion })}
                          data-testid="cs-badge"
                        >
                          {t('nav.cs')}
                        </span>
                      )}
                    </td>
                    <td className="p-1.5 text-end tabular-nums">{fmt(c.target)}</td>
                    <td className="p-1.5 text-end tabular-nums">{m ? fmt(m.exerciseCount) : '…'}</td>
                    <td className="p-1.5 text-end tabular-nums">{m ? fmt(validated(m)) : '…'}</td>
                    <td className="p-1.5 text-end tabular-nums">{fmt(c.count)}</td>
                    <td className="p-1.5 text-center">
                      {cached[c.id] === 'current' ? (
                        <span title={t('dash.cell.downloaded')} aria-label={t('dash.cell.downloaded')}>
                          ✓
                        </span>
                      ) : cached[c.id] === 'outdated' ? (
                        <span title={t('set.cacheOutdated')} aria-label={t('set.cacheOutdated')}>
                          ↻
                        </span>
                      ) : (
                        <span title={t('dash.cell.notDownloaded')} aria-label={t('dash.cell.notDownloaded')}>
                          —
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableFrame>
      </Card>
    ),
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        route="dashboard"
        title={t('dash.title')}
        actions={
          <Btn onClick={() => setArranging(true)} data-testid="home-arrange">
            <LayoutGrid size={14} aria-hidden /> {t('home.arrange')}
          </Btn>
        }
      />
      <HomeLayout open={arranging} onClose={() => setArranging(false)} />
      {err && <Alert tone="danger">{err}</Alert>}
      {order
        .filter((w) => !hidden.includes(w))
        .map((w) => (
          <div key={w} data-testid={`home-${w}`}>
            {widgets[w]()}
          </div>
        ))}
      <p
        className="text-xs text-sub"
        data-testid="dash-versions"
      >{`${t('dash.appVersion')}: ${APP_VERSION} · ${t('dash.datasetVersion')}: ${root?.datasetVersion ?? '…'}${exts.map((r) => ` + ${r.datasetVersion}`).join('')}${csRoot ? ` · ${t('nav.cs')} ${csVersions}` : ''} · ${root?.created?.slice(0, 10) ?? ''}`}</p>
      <p className="text-xs text-sub">{t('dash.storageNote')}</p>
    </div>
  );
}
