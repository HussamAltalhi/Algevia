// Downloads for use without a connection (Algevia 4.0 Release Z, G07): the packs and their controls, used by the page
// "Offline content" and by the Learning Center. Only published content; personal records are never touched.
import '../i18n/offline.strings.ts';
import { useEffect, useRef, useState } from 'react';
import { CircleCheck, CircleDashed, CloudDownload, RefreshCw, Square, Trash2 } from 'lucide-react';
import { cacheCategory, uncacheCategory, type RootManifest } from '../data/corpus.ts';
import { download, NOTHING, removePack, stopDownload, useDownloads, type Pack, type PackState } from '../data/packs.ts';
import { bytesOf, learnStates, loadIndex, packFiles, removeLessons, storeLessons } from '../learn/content.ts';
import type { IndexDomain, LearnIndex } from '../learn/types.ts';
import { Btn, formatBytes, useT } from './kit.tsx';
import { notify } from './overlay.tsx';
import { ProgressBar } from './parts.tsx';

type T = ReturnType<typeof useT>;

export const domainPack = (t: T, x: LearnIndex, d: IndexDomain): Pack => ({
  id: d.id,
  name: d.title[t.lang],
  bytes: bytesOf(packFiles(x, d, null)),
  parts: d.subjects.map((s) => s.id),
  store: (step, signal) => storeLessons(d.id, null, step, signal),
  remove: () => removeLessons(d, null),
});
export const subjectPack = (t: T, x: LearnIndex, d: IndexDomain, s: IndexDomain['subjects'][number]): Pack => ({
  id: s.id,
  name: s.title[t.lang],
  bytes: bytesOf(packFiles(x, d, s)),
  store: (step, signal) => storeLessons(d.id, s.id, step, signal),
  remove: () => removeLessons(d, s),
});
export const categoryPack = (t: T, c: RootManifest['categories'][number]): Pack => ({
  id: c.id,
  name: t.lang === 'ar' ? c.nameAr : c.nameEn,
  bytes: c.bytes,
  store: (step, signal) => cacheCategory(c.id, step, signal),
  remove: () => uncacheCategory(c.id),
});

export function useLearnStates(x: LearnIndex | null): Record<string, PackState> | null {
  const { revision } = useDownloads();
  const [states, setStates] = useState<Record<string, PackState> | null>(null);
  useEffect(() => {
    let alive = true;
    // the index in memory: a download may have read a newer one than the page did
    if (x) void loadIndex().then(async (now) => alive && setStates(await learnStates(now)));
    return () => {
      alive = false;
    };
  }, [x, revision]);
  return states;
}

/** Runs a download and says how it ended. */
export async function runDownload(t: T, p: Pack, missing?: number) {
  const end = await download(p, missing);
  if (end !== 'stopped') notify(t(`off.${end}`, { name: p.name }), end === 'done' ? undefined : 'danger');
}

/** Removes a download and says so. */
export const runRemoval = (t: T, p: Pack) =>
  removePack(p).then(
    () => notify(t('off.removed', { name: p.name })),
    () => notify(t('off.notRemoved', { name: p.name }), 'danger'),
  );

const ICON = { none: null, part: CircleDashed, current: CircleCheck, outdated: RefreshCw };
/** The state of a download and what can be done with it: download, stop, update, remove. */
export function PackControls({
  pack,
  state = NOTHING,
  only,
}: {
  pack: Pack;
  state?: PackState;
  /** offers one of the two only */
  only?: 'store' | 'remove';
}) {
  const t = useT();
  const { running } = useDownloads();
  const part = running.get(pack.id);
  const box = useRef<HTMLSpanElement>(null);
  const inside = useRef(false);
  // The button that was pressed gives way to another one. The keyboard goes on from this place, not from a button: the
  // next one may be "Remove". Someone who went elsewhere meanwhile is left alone.
  useEffect(() => {
    if (inside.current && document.activeElement === document.body) box.current?.focus({ preventScroll: true });
  });
  const button = (key: string) => ({ 'aria-label': `${t(key)}: ${pack.name}` });
  const Icon = ICON[state.status];
  return (
    <span
      ref={box}
      tabIndex={-1}
      onFocus={() => void (inside.current = true)}
      onBlur={() => void (inside.current = false)}
      className="focus-ring ms-auto flex flex-wrap items-center justify-end gap-x-2 gap-y-1 rounded text-xs text-sub"
      data-testid="pack"
      data-pack={pack.id}
      data-status={part === undefined ? state.status : 'running'}
    >
      {part !== undefined ? (
        <>
          <span className="w-24">
            <ProgressBar value={Math.round(part * 100)} max={100} label={t('off.running', { name: pack.name })} />
          </span>
          <span className="w-9 text-end tabular-nums">{Math.round(part * 100)}%</span>
          <Btn variant="ghost" onClick={() => stopDownload(pack.id)} {...button('off.stop')}>
            <Square size={12} aria-hidden /> {t('off.stop')}
          </Btn>
        </>
      ) : (
        <>
          {Icon && (
            <span className="inline-flex items-center gap-1">
              <Icon size={14} aria-hidden className={state.status === 'current' ? 'text-success' : undefined} />
              {t(`off.s.${state.status}`)}
              {state.status === 'part' && state.bytes > 0 && ` · ${formatBytes(state.bytes)}`}
            </span>
          )}
          {state.status !== 'current' && only !== 'remove' && (
            <Btn
              variant="ghost"
              onClick={() => void runDownload(t, pack, pack.bytes - state.bytes)}
              {...button(state.status === 'outdated' ? 'off.update' : 'off.get')}
            >
              <CloudDownload size={14} aria-hidden /> {t(state.status === 'outdated' ? 'off.update' : 'off.get')}{' '}
              <span className="tabular-nums text-sub">({formatBytes(pack.bytes - state.bytes)})</span>
            </Btn>
          )}
          {state.status !== 'none' && only !== 'store' && (
            <Btn variant="ghost" onClick={() => void runRemoval(t, pack)} {...button('off.remove')}>
              <Trash2 size={14} aria-hidden /> {t('off.remove')}
            </Btn>
          )}
        </>
      )}
    </span>
  );
}
