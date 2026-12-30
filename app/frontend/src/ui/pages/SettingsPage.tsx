import { Suspense, useRef, useState } from 'react';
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
import { download, readFileText, safeParse } from '../../data/io.ts';
import { Btn, Card, Field, Select, Toggle, useT } from '../kit.tsx';
import { PageHeader } from '../parts.tsx';
import { ShortcutList } from '../ShortcutList.tsx';
import { askConfirm, notify } from '../overlay.tsx';
import { API_ORIGIN } from '../../cloud/config.ts';
import { later } from '../later.ts';
// a constant: in a default build this is null and the cloud chunk is never emitted
const CloudSection = API_ORIGIN ? later(() => import('./CloudSection.tsx')) : null;

export default function SettingsPage() {
  const t = useT();
  const s = useSettings();
  const favs = useFavorites();
  const fileRef = useRef<HTMLInputElement>(null);
  // AUD-024: a message is kept as a key and resolved when shown, so it follows a language change (an imported
  // settings file may switch the language); `text` carries a technical detail that has no translation
  const [msg, setMsg] = useState<{ key: string; params?: Record<string, string | number> } | null>(null);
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
          <summary className="focus-ring w-fit cursor-pointer rounded text-sub">{t('sc.title')}</summary>
          <div className="mt-2 max-w-3xl">
            <ShortcutList />
          </div>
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
        <p className="mt-3 text-sm">
          <a href="#/offline" className="focus-ring rounded text-accent underline underline-offset-2">
            {t('nav.offline')}
          </a>
        </p>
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
