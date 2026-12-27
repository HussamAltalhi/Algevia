import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { FileDown, FileUp } from 'lucide-react';
import {
  getSettings,
  resetSettings,
  sanitizeSettings,
  setFavorites,
  setSettings,
  useFavorites,
  useSettings,
  type Settings,
} from '../../settings/store.ts';
import {
  cacheCategory,
  categoryCacheStatus,
  loadAllRoots,
  uncacheCategory,
  type CacheStatus,
  type RootManifest,
} from '../../data/corpus.ts';
import { download, readFileText, safeParse } from '../../data/io.ts';
import { Btn, Card, Field, Select, Toggle, formatBytes, useT } from '../kit.tsx';
import { PageHeader } from '../parts.tsx';
import { askConfirm, notify } from '../overlay.tsx';
import { API_ORIGIN } from '../../cloud/config.ts';
// a constant: in a default build this is null and the cloud chunk is never emitted
const CloudSection = API_ORIGIN ? lazy(() => import('./CloudSection.tsx')) : null;

export default function SettingsPage() {
  const t = useT();
  const s = useSettings();
  const favs = useFavorites();
  const fileRef = useRef<HTMLInputElement>(null);
  // AUD-024: a message is kept as a key and resolved when shown, so it follows a language change (an imported
  // settings file may switch the language); `text` carries a technical detail that has no translation
  const [msg, setMsg] = useState<{ key: string; params?: Record<string, string | number> } | null>(null);
  const [root, setRoot] = useState<RootManifest | null>(null);
  const [cached, setCached] = useState<Record<string, CacheStatus>>({});
  const [progress, setProgress] = useState<Record<string, string>>({});
  const [usage, setUsage] = useState<number | null>(null);
  const refresh = async (r: RootManifest) => {
    const res = await Promise.all(r.categories.map((c) => categoryCacheStatus(c.id)));
    setCached(Object.fromEntries(r.categories.map((c, i) => [c.id, res[i]])));
    try {
      const est = await navigator.storage?.estimate?.();
      setUsage(est?.usage ?? null);
    } catch {
      setUsage(null);
    }
  };
  useEffect(() => {
    // every published dataset: the baseline 2.1.0, then the extension 3.0.0 (Release C, D-65)
    void loadAllRoots().then((rs) => {
      const r = { ...rs[0], categories: rs.flatMap((x) => x.categories) };
      setRoot(r);
      void refresh(r);
    });
  }, []);
  const set = (p: Partial<Settings>) => setSettings(p);
  const exportAll = () =>
    download(
      'algevia-settings.json',
      JSON.stringify({ format: 'algevia-settings', version: 1, settings: getSettings(), favorites: favs }, null, 1),
    );
  const importAll = async (f?: File) => {
    if (!f) return;
    try {
      const doc = safeParse(await readFileText(f)) as { format?: string; settings?: unknown; favorites?: unknown };
      if (!doc || doc.format !== 'algevia-settings') throw new Error('set.importNotSettings');
      setSettings(sanitizeSettings(doc.settings));
      if (doc.favorites) setFavorites(doc.favorites);
      setMsg({ key: 'set.imported' });
    } catch (e) {
      const why = (e as Error).message;
      setMsg({ key: 'set.importFailed', params: { why: why === 'set.importNotSettings' ? t(why) : why } });
    }
  };
  const QTY = [10, 20, 50, 100, 500, 1000, 5000];
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="settings" title={t('set.title')} />
      <Card title={t('set.general')}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={t('set.language')}>
            <Select value={s.language} onChange={(e) => set({ language: e.target.value as 'ar' | 'en' })}>
              <option value="ar">العربية</option>
              <option value="en">English</option>
            </Select>
          </Field>
          <Field label={t('set.theme')}>
            <Select value={s.theme} onChange={(e) => set({ theme: e.target.value as Settings['theme'] })}>
              <option value="system">{t('set.theme.system')}</option>
              <option value="light">{t('set.theme.light')}</option>
              <option value="dark">{t('set.theme.dark')}</option>
            </Select>
          </Field>
          <Field label={t('set.density')}>
            <Select value={s.density} onChange={(e) => set({ density: e.target.value as Settings['density'] })}>
              <option value="compact">{t('set.density.compact')}</option>
              <option value="comfortable">{t('set.density.comfortable')}</option>
              <option value="expanded">{t('set.density.expanded')}</option>
            </Select>
          </Field>
          <Field label={`${t('set.uiScale')} (${s.uiScale}%)`}>
            <input
              type="range"
              min={75}
              max={150}
              step={5}
              value={s.uiScale}
              onChange={(e) => set({ uiScale: Number(e.target.value) })}
            />
          </Field>
        </div>
      </Card>
      <Card title={t('set.defaults')}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={t('set.defaultQuantity')}>
            <Select value={s.defaultQuantity} onChange={(e) => set({ defaultQuantity: Number(e.target.value) })}>
              {QTY.map((q) => (
                <option key={q} value={q}>
                  {q}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('set.defaultLevel')}>
            <Select
              value={String(s.defaultLevel)}
              onChange={(e) => set({ defaultLevel: e.target.value === 'mixed' ? 'mixed' : Number(e.target.value) })}
            >
              {[1, 2, 3, 4, 5].map((l) => (
                <option key={l} value={l}>{`L${l} · ${t(`level.${l}`)}`}</option>
              ))}
              <option value="mixed">{t('common.mixed')}</option>
            </Select>
          </Field>
          <div className="flex flex-col justify-end gap-2">
            <Toggle
              checked={s.answersVisible}
              onChange={(v) => set({ answersVisible: v })}
              label={t('set.answersVisible')}
            />
            <Toggle
              checked={s.solutionsVisible}
              onChange={(v) => set({ solutionsVisible: v })}
              label={t('set.solutionsVisible')}
            />
          </div>
          <div className="flex flex-col justify-end gap-2">
            <Toggle checked={s.shortcuts} onChange={(v) => set({ shortcuts: v })} label={t('set.shortcutsEnabled')} />
          </div>
        </div>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-sub">{t('set.shortcuts')}</summary>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2" dir="ltr">
            {[
              ['Alt+A', 'shortcut.showAll'],
              ['Alt+H', 'shortcut.hideAll'],
              ['Alt+E', 'shortcut.expandAll'],
              ['Alt+C', 'shortcut.collapseAll'],
              ['Alt+N', 'shortcut.newBatch'],
              ['Alt+→ / Alt+←', 'shortcut.next'],
              ['Alt+S', 'shortcut.copySelected'],
              ['/', 'shortcut.search'],
              ['Alt+T', 'shortcut.typography'],
              ['Ctrl+K', 'search.open'],
            ].map(([k, l]) => (
              <li key={k} className="flex gap-2">
                <kbd className="code rounded border border-line px-1">{k}</kbd>
                <span dir={t.lang === 'ar' ? 'rtl' : 'ltr'}>{t(l)}</span>
              </li>
            ))}
          </ul>
        </details>
      </Card>
      <Card title={t('set.data')}>
        <div className="flex flex-wrap gap-2">
          <Btn onClick={exportAll}>
            <FileDown size={14} /> {t('set.export')}
          </Btn>
          <Btn onClick={() => fileRef.current?.click()}>
            <FileUp size={14} /> {t('set.import')}
          </Btn>
          <Btn
            variant="ghost"
            onClick={() =>
              // AUD-025: ask first; the interface language is kept
              void askConfirm({
                title: t('set.reset'),
                body: t('set.resetConfirm'),
                action: t('set.reset'),
              }).then((yes) => {
                if (!yes) return;
                resetSettings();
                notify(t('set.resetDone'));
              })
            }
            data-testid="settings-reset"
          >
            {t('common.reset')}
          </Btn>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => void importAll(e.target.files?.[0])}
          />
        </div>
        {msg && (
          <p className="mt-2 text-sm text-sub" role="status">
            {t(msg.key, msg.params)}
          </p>
        )}
        <h3 className="mt-4 font-semibold">{t('set.offline')}</h3>
        <p className="text-sm text-sub">{t('set.offlineHelp')}</p>
        {usage !== null && <p className="text-xs text-sub">{t('set.cacheSize', { size: formatBytes(usage) })}</p>}
        {/* R-019: grid-cols-1 (minmax(0, 1fr)) lets rows shrink to the screen; a row is two groups that sit side by
            side when they fit and wrap otherwise — the status and buttons then take their own line at the row's end */}
        <ul className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
          {root?.categories.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <span className="flex min-w-0 flex-[1_1_9rem] items-center gap-2">
                <code className="w-12 shrink-0">{c.id}</code>
                <span className="min-w-0 flex-1 truncate">
                  {t.lang === 'ar' ? c.nameAr : c.nameEn} <span className="text-sub">({formatBytes(c.bytes)})</span>
                </span>
              </span>
              <span className="ms-auto flex flex-wrap items-center justify-end gap-x-2 gap-y-1">
                <span className="text-xs text-sub">
                  {progress[c.id] ??
                    t(
                      cached[c.id] === 'current'
                        ? 'set.cached'
                        : cached[c.id] === 'outdated'
                          ? 'set.cacheOutdated'
                          : 'set.notCached',
                    )}
                </span>
                {/* R-004: a download of an earlier dataset version is "outdated" and can be updated in place */}
                {cached[c.id] !== 'current' && (
                  <Btn
                    variant="ghost"
                    disabled={!('caches' in window) || !!progress[c.id]}
                    onClick={async () => {
                      try {
                        await cacheCategory(c.id, (d, n) => setProgress((p) => ({ ...p, [c.id]: `${d}/${n}` })));
                      } catch (e) {
                        setMsg({ key: 'set.cacheFailed', params: { why: String(e) } });
                      }
                      setProgress((p) => {
                        const n = { ...p };
                        delete n[c.id];
                        return n;
                      });
                      await refresh(root);
                    }}
                  >
                    {t(cached[c.id] === 'outdated' ? 'set.cacheUpdate' : 'set.cacheDownload')}
                  </Btn>
                )}
                {cached[c.id] && cached[c.id] !== 'none' && (
                  <Btn
                    variant="ghost"
                    onClick={async () => {
                      await uncacheCategory(c.id);
                      await refresh(root);
                    }}
                  >
                    {t('set.cacheRemove')}
                  </Btn>
                )}
              </span>
            </li>
          ))}
        </ul>
      </Card>
      {/* O-09 / CL-003: only in a build with ALGEVIA_API_ORIGIN; a default build contains none of it */}
      {CloudSection && (
        <Suspense fallback={null}>
          <CloudSection />
        </Suspense>
      )}
      <p className="text-xs text-sub">{t('dash.storageNote')}</p>
    </div>
  );
}
