// The parts of Home about the application itself: its sections, how much it holds, and the state of every dataset. The 66
// category manifests are read only when a part that needs them is shown.
import type { ReactNode } from 'react';
import {
  categoryStates,
  DATASETS,
  loadAllRoots,
  loadCategoryManifest,
  type CategoryManifest,
  type RootManifest,
} from '../../data/corpus.ts';
import { DICT_ENTRIES } from '../../data/dictionaries.ts';
import { useDownloads, type PackStatus } from '../../data/packs.ts';
import { LOGIC_KINDS } from '../../engines/logic/common.ts';
import { useLoaded } from '../../learn/content.ts';
import { Card, useT } from '../kit.tsx';
import { NAV_GROUPS, navHref, plainLink, type NavItem } from '../nav.ts';
import { SHELL_TEXT, useOfflineShell, useOnline } from '../offlineShell.ts';
import { Alert, TableFrame } from '../parts.tsx';
import { LINK, Part, Waiting } from './Part.tsx';

type T = ReturnType<typeof useT>;
const fmt = (t: T, n: number) => n.toLocaleString(t.lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en');

/** Every section of the application, grouped as in the menu (D-70); the one-page groups share one card. */
export function Sections() {
  const t = useT();
  const groups = NAV_GROUPS.filter((g) => g.title);
  const link = (i: NavItem, strong = false) => (
    <a
      href={navHref(i)}
      className={`focus-ring -mx-1 flex items-center gap-2 rounded px-1 py-1 text-sm hover:bg-muted ${strong ? 'font-semibold' : ''}`}
    >
      <i.icon size={15} aria-hidden className="shrink-0 text-accent" /> {t(i.label)}
    </a>
  );
  const tile = 'rounded-lg border border-line bg-surface p-3 shadow-card';
  return (
    <nav aria-label={t('home.sections')} data-testid="home-sections">
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {groups
          .filter((g) => !plainLink(g))
          .map((g) => (
            <li key={g.title} className={tile}>
              <h2 className="mb-1 text-sm font-semibold">{t(g.title!)}</h2>
              <ul className="flex flex-col gap-0.5">
                {g.items.map((i) => (
                  <li key={navHref(i)}>{link(i)}</li>
                ))}
              </ul>
            </li>
          ))}
        <li className={tile}>
          <ul className="flex flex-col gap-1.5">
            {groups.map((g) => {
              const only = plainLink(g);
              return only && <li key={only.r}>{link(only, true)}</li>;
            })}
          </ul>
        </li>
      </ul>
    </nav>
  );
}

/** Offline only what was downloaded can be read. Then `whole` is false, and no total is shown. */
async function loadStatus() {
  const roots = await loadAllRoots();
  const ids = roots.flatMap((r) => r.categories.map((c) => c.id));
  const [read, kept] = await Promise.all([
    Promise.all(ids.map((id) => loadCategoryManifest(id).catch(() => null))),
    categoryStates(ids),
  ]);
  const manifests = new Map(read.flatMap((m) => (m ? [[m.categoryId, m] as const] : [])));
  return { roots, manifests, kept, whole: roots.length === DATASETS && manifests.size === ids.length };
}
/** Read again when the connection comes back, and after a download or a removal. */
function useStatus() {
  const online = useOnline();
  const { revision } = useDownloads();
  return useLoaded(`datasets ${online} ${revision}`, loadStatus);
}
const validated = (m?: CategoryManifest) =>
  m && m.validation.sympy.startsWith('passed') && m.validation.typescriptIndependent.startsWith('passed')
    ? m.exerciseCount
    : 0;

/** The mathematics datasets (the baseline 2.1.0 first, then the extensions) and those of Computer Science, a domain of
 *  its own that is never counted as mathematics (D-66). */
export const datasetGroups = (roots: readonly RootManifest[]) => ({
  base: roots.find((r) => !r.kind),
  exts: roots.filter((r) => r.kind === 'extension'),
  cs: roots.filter((r) => r.kind === 'domain'),
});

export function Library() {
  const t = useT();
  const got = useStatus();
  const online = useOnline();
  const shell = useOfflineShell();
  const s = got.state === 'ready' && got.value.whole ? got.value : null;
  const unread = got.state !== 'loading' && !s;
  const none = unread ? '—' : '…';
  const { base, exts, cs } = datasetGroups(s?.roots ?? []);
  const verified = (list: (RootManifest | undefined)[]) =>
    fmt(
      t,
      list.flatMap((r) => r?.categories ?? []).reduce((n, c) => n + validated(s!.manifests.get(c.id)), 0),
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
  return (
    <Part w="library" notice={unread ? t('home.unread') : null}>
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-4">
        {stat(
          t('dash.verified'),
          base ? verified([base, ...exts]) : none,
          base && exts.length > 0 && (
            <p className="text-xs text-sub" data-testid="verified-split">
              {t('dash.verifiedSplit', {
                base: verified([base]),
                bv: base.datasetVersion,
                ext: verified([exts[0]]),
                ev: exts[0].datasetVersion,
              })}
              {exts.slice(1).map((r) => ` ${t('dash.verifiedMore', { ext: verified([r]), ev: r.datasetVersion })}`)}
            </p>
          ),
          'verified-count',
        )}
        {stat(
          t('dash.csVerified'),
          cs.length ? verified(cs) : none,
          cs.length > 0 && (
            <p className="text-xs text-sub">
              {t('dash.csNote', {
                n: cs.reduce((n, r) => n + r.categories.length, 0),
                v: cs.map((r) => r.datasetVersion).join(' + '),
              })}
            </p>
          ),
          'cs-verified',
        )}
        {/* Sudoku, crosswords and word search beside the logic puzzles */}
        {stat(
          t('dash.puzzleTypes'),
          fmt(t, LOGIC_KINDS.length + 3),
          <p className="text-xs text-sub">
            {t('dash.crosswordsAvail', { ar: fmt(t, DICT_ENTRIES.ar), en: fmt(t, DICT_ENTRIES.en) })}
          </p>,
        )}
        <div className="min-w-0">
          <p className="text-sm text-sub">{t('dash.offline')}</p>
          <p className="text-lg font-semibold">{online ? t('dash.online') : t('dash.offlineNow')}</p>
          <p className="text-xs text-sub" data-testid="offline-status">
            {t(SHELL_TEXT[shell])}
          </p>
        </div>
      </div>
    </Part>
  );
}

const KEPT: Record<PackStatus, [mark: string, label: string]> = {
  current: ['✓', 'dash.cell.downloaded'],
  outdated: ['↻', 'dash.cell.outdated'],
  part: ['—', 'dash.cell.notDownloaded'],
  none: ['—', 'dash.cell.notDownloaded'],
};
export function Datasets() {
  const t = useT();
  const got = useStatus();
  if (got.state === 'loading') return <Waiting w="datasets" />;
  if (got.state === 'failed')
    return (
      <Part w="datasets">
        <Alert tone="warning">{t('home.unread')}</Alert>
      </Part>
    );
  const { roots, manifests, kept, whole } = got.value;
  const badge = (text: string, title: string, testId: string) => (
    <span className="ms-1.5 rounded border border-line px-1 text-xs text-sub" title={title} data-testid={testId}>
      {text}
    </span>
  );
  const number = 'p-1.5 text-end tabular-nums';
  return (
    <Card title={t('dash.statusTable')}>
      <details>
        <summary className="focus-ring w-fit cursor-pointer rounded text-sm" data-testid="datasets-open">
          {t('dash.showAll', {
            n: fmt(
              t,
              roots.reduce((n, r) => n + r.categories.length, 0),
            ),
          })}
        </summary>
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
              {roots.flatMap((r) =>
                r.categories.map((c) => {
                  const m = manifests.get(c.id);
                  const [mark, label] = KEPT[kept[c.id]?.status ?? 'none'];
                  return (
                    <tr key={c.id} className="border-b border-line/60">
                      <td className="whitespace-nowrap p-1.5">
                        <code>{c.id}</code>
                      </td>
                      <td className="p-1.5">
                        {t.lang === 'ar' ? c.nameAr : c.nameEn}
                        {r.kind === 'extension' &&
                          badge(r.datasetVersion, t('dash.newDataset', { v: r.datasetVersion }), 'dataset-badge')}
                        {r.kind === 'domain' &&
                          badge(t('nav.cs'), t('dash.csDataset', { v: r.datasetVersion }), 'cs-badge')}
                      </td>
                      <td className={number}>{fmt(t, c.target)}</td>
                      <td className={number}>{m ? fmt(t, m.exerciseCount) : '—'}</td>
                      <td className={number}>{m ? fmt(t, validated(m)) : '—'}</td>
                      <td className={number}>{fmt(t, c.count)}</td>
                      <td className="p-1.5 text-center">
                        <span title={t(label)} aria-label={t(label)}>
                          {mark}
                        </span>
                      </td>
                    </tr>
                  );
                }),
              )}
            </tbody>
          </table>
        </TableFrame>
      </details>
      {!whole && <p className="mt-2 text-sm text-sub">{t('home.unread')}</p>}
      <a href="#/offline" className={`${LINK} mt-3 inline-block`}>
        {t('nav.offline')}
      </a>
    </Card>
  );
}
