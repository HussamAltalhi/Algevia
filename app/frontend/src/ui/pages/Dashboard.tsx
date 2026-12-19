import { useEffect, useState } from 'react';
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
import { ALL_CATEGORIES, MATH_CATEGORIES } from '../../engines/math/registry.ts';
import { Card, useT } from '../kit.tsx';
import { TodayCard } from './TodayCard.tsx';
import { NAV_GROUPS } from '../nav.ts';

// Algevia 3.0 (D-63): releases A–H complete; keep in step with package.json
const APP_VERSION = '3.5.0';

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

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">{t('dash.title')}</h1>
      <TodayCard />
      {/* Release H (D-70): Home shows every section of the app, grouped as in the menu */}
      <nav aria-label={t('home.sections')} data-testid="home-sections">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {NAV_GROUPS.filter((g) => g.title).map((g) => (
            <li key={g.title} className="rounded-lg border border-line bg-surface p-3">
              <h2 className="text-sm font-semibold">{t(g.title!)}</h2>
              <p className="mb-2 text-xs text-sub">{t(g.blurb!)}</p>
              <ul className="flex flex-col gap-0.5">
                {g.items.map(({ r, icon: Icon, label }) => (
                  <li key={r}>
                    <a
                      href={`#/${r}`}
                      className="focus-ring -mx-1 flex items-center gap-2 rounded px-1 py-1 text-sm hover:bg-muted"
                    >
                      <Icon size={14} aria-hidden className="shrink-0 text-sub" /> {t(label)}
                    </a>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </nav>
      {err && (
        <p className="text-sm text-red-600" role="alert">
          {err}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-sm text-sub">{t('dash.verified')}</p>
          <p className="text-2xl font-semibold" data-testid="verified-count">
            {root && mathRoots ? fmt(mathRoots.reduce((s, r) => s + verifiedOf(r), 0)) : '…'}
          </p>
          {root && ext && (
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
          )}
        </Card>
        <Card>
          <p className="text-sm text-sub">{t('dash.target')}</p>
          <p className="text-2xl font-semibold">
            {mathRoots ? fmt(mathRoots.reduce((s, r) => s + r.totals.target, 0)) : '…'}
          </p>
        </Card>
        <Card>
          <p className="text-sm text-sub">
            {t('dash.categories')} · {t('dash.levels')}
          </p>
          <p className="text-2xl font-semibold">{`${MATH_CATEGORIES.length} · 5`}</p>
        </Card>
        {csRoot && (
          <Card>
            <p className="text-sm text-sub">{t('dash.csVerified')}</p>
            <p className="text-2xl font-semibold" data-testid="cs-verified">
              {fmt(csRoots.reduce((s, r) => s + verifiedOf(r), 0))}
            </p>
            <p className="text-xs text-sub">{t('dash.csNote', { n: csCategoryCount, v: csVersions })}</p>
          </Card>
        )}
        <Card>
          <p className="text-sm text-sub">{t('dash.offline')}</p>
          <p className="font-semibold">{online ? t('dash.online') : t('dash.offlineNow')}</p>
          <p className="text-xs text-sub" data-testid="offline-status">
            {t(SHELL_TEXT[shell])}
          </p>
        </Card>
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        <Card>
          <p className="text-sm text-sub">{t('dash.generators')}</p>
          <p className="text-sm">{t('dash.generatorsReady')}</p>
        </Card>
        <Card>
          <p className="text-sm text-sub">{t('dash.sudoku')}</p>
          <p className="text-sm">{t('dash.sudokuAvail')}</p>
        </Card>
        <Card>
          <p className="text-sm text-sub">{t('dash.crosswords')}</p>
          <p className="text-sm">{dict ? t('dash.crosswordsAvail', { ar: dict.ar, en: dict.en }) : '…'}</p>
        </Card>
      </div>
      <Card title={t('dash.statusTable')}>
        <div className="overflow-x-auto">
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
        </div>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2">
        <Card title={t('dash.favorites')}>
          <p className="text-2xl font-semibold">{favs.length}</p>
        </Card>
        <Card title={t('dash.recent')}>
          <p className="text-sm">{recent.length ? recent.map(name).join(' · ') : t('common.none')}</p>
        </Card>
      </div>
      <p
        className="text-xs text-sub"
        data-testid="dash-versions"
      >{`${t('dash.appVersion')}: ${APP_VERSION} · ${t('dash.datasetVersion')}: ${root?.datasetVersion ?? '…'}${exts.map((r) => ` + ${r.datasetVersion}`).join('')}${csRoot ? ` · ${t('nav.cs')} ${csVersions}` : ''} · ${root?.created?.slice(0, 10) ?? ''}`}</p>
      <p className="text-xs text-sub">{t('dash.storageNote')}</p>
    </div>
  );
}
