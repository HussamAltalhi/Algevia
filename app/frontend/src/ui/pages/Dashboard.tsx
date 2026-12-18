import { useEffect, useState } from 'react';
import {
  categoryCacheStatus,
  loadCategoryManifest,
  loadRootManifest,
  type CacheStatus,
  type RootManifest,
  type CategoryManifest,
} from '../../data/corpus.ts';
import { loadDictionary } from '../../data/dictionaries.ts';
import { getRecent, useFavorites } from '../../settings/store.ts';
import { CATEGORIES } from '../../engines/math/registry.ts';
import { Card, useT } from '../kit.tsx';
import { TodayCard } from './TodayCard.tsx';

const APP_VERSION = '2.0.0';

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
  const [root, setRoot] = useState<RootManifest | null>(null);
  const [mans, setMans] = useState<Record<string, CategoryManifest>>({});
  const [cached, setCached] = useState<Record<string, CacheStatus>>({});
  const [dict, setDict] = useState<{ ar: number; en: number } | null>(null);
  const [err, setErr] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  const shell = useOfflineShell();
  useEffect(() => {
    loadRootManifest()
      .then(async (r) => {
        setRoot(r);
        const ms = await Promise.all(r.categories.map((c) => loadCategoryManifest(c.id)));
        setMans(Object.fromEntries(ms.map((m) => [m.categoryId, m])));
        const cs = await Promise.all(r.categories.map((c) => categoryCacheStatus(c.id)));
        setCached(Object.fromEntries(r.categories.map((c, i) => [c.id, cs[i]])));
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
    const c = CATEGORIES.find((x) => x.id === id);
    return c ? (t.lang === 'ar' ? c.nameAr : c.nameEn) : id;
  };
  const fmt = (n: number) => n.toLocaleString(t.lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en');
  const validated = (m?: CategoryManifest) =>
    m && m.validation.sympy.startsWith('passed') && m.validation.typescriptIndependent.startsWith('passed')
      ? m.exerciseCount
      : 0;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">{t('dash.title')}</h1>
      <TodayCard />
      {err && (
        <p className="text-sm text-red-600" role="alert">
          {err}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-sm text-sub">{t('dash.verified')}</p>
          <p className="text-2xl font-semibold" data-testid="verified-count">
            {root ? fmt(Object.values(mans).reduce((s, m) => s + validated(m), 0)) : '…'}
          </p>
        </Card>
        <Card>
          <p className="text-sm text-sub">{t('dash.target')}</p>
          <p className="text-2xl font-semibold">{root ? fmt(root.totals.target) : '…'}</p>
        </Card>
        <Card>
          <p className="text-sm text-sub">
            {t('dash.categories')} · {t('dash.levels')}
          </p>
          <p className="text-2xl font-semibold">{`${CATEGORIES.length} · 5`}</p>
        </Card>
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
              {root?.categories.map((c) => {
                const m = mans[c.id];
                return (
                  <tr key={c.id} className="border-b border-line/60">
                    <td className="p-1.5">
                      <code>{c.id}</code>
                    </td>
                    <td className="p-1.5">{t.lang === 'ar' ? c.nameAr : c.nameEn}</td>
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
      <p className="text-xs text-sub">{`${t('dash.appVersion')}: ${APP_VERSION} · ${t('dash.datasetVersion')}: ${root?.datasetVersion ?? '…'} · ${root?.created?.slice(0, 10) ?? ''}`}</p>
      <p className="text-xs text-sub">{t('dash.storageNote')}</p>
    </div>
  );
}
