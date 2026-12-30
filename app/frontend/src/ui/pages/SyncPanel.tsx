// O-09 / CL-004: personal-data sync inside the cloud card (Settings). Loaded only in a build with an API origin after
// the owner turned cloud sign-in on. Minimal on purpose: one status line, the actions that apply to it, the explicit
// opt-in migration (preview → optional export → consent) and the "needs attention" list when there is one.
import { Loading } from '../parts.tsx';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { RefreshCw } from 'lucide-react';
import { download } from '../../data/io.ts';
import { getFavorites, getSettings } from '../../settings/store.ts';
import type { AttentionItem, Category } from '../../cloud/local.ts';
import type { Preview } from '../../cloud/sync.ts';
import { needsChoice, usePuzzleSync } from '../../learning/puzzlesync.ts';
import '../../i18n/versions.strings.ts';
import { Btn, useT } from '../kit.tsx';

const loadSync = () => import('../../cloud/sync.ts');
const loadLocal = () => import('../../cloud/local.ts');
type SyncModule = Awaited<ReturnType<typeof loadSync>>;

/** The categories the owner chooses one by one; none of them is switched on by another (the order of this card). */
const CHOICES: readonly Category[] = ['results', 'items', 'learning', 'puzzles'];
function Choices({
  legend,
  value,
  onChange,
  label,
  testId,
}: {
  legend: string;
  value: Readonly<Record<Category, boolean>>;
  onChange: (c: Category, on: boolean) => void;
  label: (c: Category) => string;
  testId: (c: Category) => string;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5 text-sm">
      <legend className="mb-1 text-sub">{legend}</legend>
      {CHOICES.map((c) => (
        <label key={c} className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-1"
            checked={value[c]}
            onChange={(e) => onChange(c, e.target.checked)}
            data-testid={testId(c)}
          />
          <span>{label(c)}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** The status store, once the module is loaded (null until then). */
function useSyncModule(): SyncModule | null {
  const [m, setM] = useState<SyncModule | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all([loadSync(), import('../../cloud/service.ts')]).then(([s, svc]) => {
      svc.startSync();
      if (live) setM(s);
    });
    return () => {
      live = false;
    };
  }, []);
  return m;
}

const noop = () => () => undefined;

export default function SyncPanel({ signedIn }: { signedIn: boolean }) {
  const t = useT();
  const m = useSyncModule();
  const status = useSyncExternalStore(m ? m.subscribeStatus : noop, () => (m ? m.getStatus() : null));
  const [items, setItems] = useState<AttentionItem[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [display, setDisplay] = useState(false);
  const [chosen, setChosen] = useState<Record<Category, boolean>>({
    results: false,
    items: false,
    learning: false,
    puzzles: false,
  });
  /** what the owner just ticked, until it is stored */
  const [ticked, setTicked] = useState<Partial<Record<Category, boolean>>>({});
  const puzzles = usePuzzleSync();
  const undecided = [...(puzzles?.info.values() ?? [])].filter(needsChoice).length;
  const [keepAccount, setKeepAccount] = useState(true);
  const [consent, setConsent] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const attention = status?.attention ?? 0;
  useEffect(() => {
    if (!m) return;
    void m.refreshCounts();
  }, [m]);
  useEffect(() => {
    let live = true;
    void loadLocal()
      .then((l) => (attention === 0 ? [] : l.attentionItems()))
      .then(
        (x) => live && setItems(x),
        () => live && setItems([]),
      );
    return () => {
      live = false;
    };
  }, [attention, status?.pending]);

  const act = async (f: () => Promise<void>) => {
    setBusy(true);
    setNote(null);
    try {
      await f();
    } catch (e) {
      const problem = (e as { problem?: string }).problem;
      setNote(problem ? `sync.err.storage_${problem}` : 'sync.err.server');
    } finally {
      setBusy(false);
    }
  };

  if (!m || !status) return <Loading lines={3} />;

  const openPreview = (withDisplay = display) =>
    act(async () => {
      setPreview(await m.preview(withDisplay));
      setConsent(false);
    });
  const lastSync = status.lastSyncAt
    ? new Intl.DateTimeFormat(t.lang === 'ar' ? 'ar' : 'en', { dateStyle: 'medium', timeStyle: 'short' }).format(
        status.lastSyncAt,
      )
    : null;

  const line = (() => {
    switch (status.state) {
      case 'local_only':
        return t('sync.state.local_only');
      case 'paused':
        return t('sync.state.paused', { n: status.pending });
      case 'blocked':
        return t('sync.state.blocked');
      case 'auth_required':
        return t('sync.state.auth_required', { n: status.pending });
      case 'offline':
        return t('sync.state.offline', { n: status.pending });
      case 'syncing':
        return t('sync.state.syncing');
      case 'pending': // nothing queued yet (sync just started): ready, not 0 changes waiting
        return status.pending > 0 ? t('sync.state.pending', { n: status.pending }) : t('sync.state.ready');
      case 'error':
        return t(`sync.err.${status.error ?? 'server'}`);
      default:
        return lastSync ? t('sync.state.synced') : t('sync.state.ready');
    }
  })();
  const adopted = !['local_only', 'paused', 'blocked'].includes(status.state);

  return (
    <section
      className="flex flex-col gap-3 border-t border-line pt-3"
      aria-labelledby="sync-heading"
      data-testid="sync-panel"
    >
      <h3 id="sync-heading" className="font-semibold">
        {t('sync.title')}
      </h3>
      <p className="text-sm" role="status" aria-live="polite" data-testid="sync-status" data-state={status.state}>
        {line}
      </p>
      {lastSync && (
        <p className="text-xs text-sub" data-testid="sync-last" data-at={status.lastSyncAt}>
          {t('sync.last', { when: lastSync })}
        </p>
      )}
      {status.nextRetryAt !== null && <p className="text-xs text-sub">{t('sync.retrying')}</p>}
      {status.persisted === false && status.pending > 0 && (
        <p className="rounded-md border border-line bg-muted px-3 py-2 text-xs">{t('sync.notPersisted')}</p>
      )}
      {note && (
        <p role="alert" className="rounded-md border border-line bg-muted px-3 py-2 text-sm" data-testid="sync-msg">
          {t(note)}
        </p>
      )}

      {status.massDelete > 0 && (
        <div className="flex flex-col gap-2 rounded-md border border-line px-3 py-2" data-testid="sync-mass">
          <p className="text-sm">{t('sync.mass', { n: status.massDelete })}</p>
          <div className="flex flex-wrap gap-2">
            <Btn disabled={busy} onClick={() => act(() => m.resolveMassDelete(true))}>
              {t('sync.massConfirm')}
            </Btn>
            <Btn variant="primary" disabled={busy} onClick={() => act(() => m.resolveMassDelete(false))}>
              {t('sync.massKeep')}
            </Btn>
          </div>
        </div>
      )}

      {items.length > 0 && (
        <div className="flex flex-col gap-2" data-testid="sync-attention">
          <p className="text-sm font-medium">{t('sync.attention', { n: items.length })}</p>
          <ul className="flex flex-col gap-1">
            {items.map((it) => (
              <li key={it.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 break-words">
                  {t(`sync.att.${it.kind}`, {
                    what:
                      it.entity === 'favorite'
                        ? it.key
                        : it.entity === 'preference'
                          ? t(`sync.key.${it.key}`)
                          : t(`sync.entity.${it.entity}`),
                    why: t(`sync.why.${it.reason}`),
                  })}
                </span>
                {it.kind !== 'unresolved' && (
                  <Btn
                    disabled={busy}
                    onClick={() =>
                      act(async () => {
                        const l = await loadLocal();
                        const { changeTime } = await import('../../cloud/ulid.ts');
                        const restored = await l.retryAttention(it.id, await l.deviceId(), changeTime());
                        if (restored && it.kind === 'trash' && restored.data && 'exercise' in restored.data) {
                          const { favFromRef } = await import('../../cloud/protocol.ts');
                          const { setFavorites } = await import('../../settings/store.ts');
                          const f = favFromRef(restored.data.exercise);
                          if (!getFavorites().some((x) => x.id === f.id)) setFavorites([...getFavorites(), f]);
                        }
                        await m.refreshCounts();
                        m.schedule(1_000);
                      })
                    }
                  >
                    {t(it.kind === 'trash' ? 'sync.restore' : 'sync.retry')}
                  </Btn>
                )}
                <Btn
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    act(async () => {
                      await (await loadLocal()).dismissAttention(it.id);
                      await m.refreshCounts();
                    })
                  }
                >
                  {t('sync.dismiss')}
                </Btn>
              </li>
            ))}
          </ul>
        </div>
      )}

      {undecided > 0 && (
        <p className="text-sm" data-testid="sync-undecided">
          <a href="#/workspace" className="focus-ring rounded text-accent underline">
            {t('sync.puzzlesChoose', { n: undecided })}
          </a>
        </p>
      )}

      {adopted && !preview && (
        <Choices
          legend={t('sync.also')}
          value={{ ...status, ...ticked }}
          onChange={(c, on) => {
            setTicked((x) => ({ ...x, [c]: on }));
            void act(() => m.setCategory(c, on)).then(() =>
              setTicked((x) => {
                const rest = { ...x };
                delete rest[c];
                return rest;
              }),
            );
          }}
          label={(c) => t(`sync.what.${c}`)}
          testId={(c) => `sync-${c}-toggle`}
        />
      )}

      {preview ? (
        <div className="flex flex-col gap-2 rounded-md border border-line px-3 py-3" data-testid="sync-preview">
          <p className="text-sm font-medium">{t('sync.preview.title')}</p>
          <ul className="list-inside list-disc text-sm" data-testid="sync-preview-counts">
            <li>{t('sync.preview.favs', { n: preview.favourites, add: preview.favouritesToAdd })}</li>
            {preview.favouritesToRemove > 0 && <li>{t('sync.preview.remove', { n: preview.favouritesToRemove })}</li>}
            {preview.unresolved.length > 0 && (
              <li>
                {t('sync.preview.unresolved', { n: preview.unresolved.length })}{' '}
                <code className="text-xs">{preview.unresolved.map((u) => u.id).join(', ')}</code>
              </li>
            )}
            <li>
              {t('sync.preview.settings', {
                list: [...preview.learningKeys, ...preview.displayKeys]
                  .map((k) => t(`sync.key.${k}`))
                  .join(t.lang === 'ar' ? '، ' : ', '),
              })}
            </li>
          </ul>
          <p className="text-xs text-sub">{t(display ? 'sync.preview.deviceOnlyNone' : 'sync.preview.deviceOnly')}</p>
          <p className="text-xs text-sub">{t('sync.preview.safe')}</p>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={display}
              onChange={(e) => {
                setDisplay(e.target.checked);
                void openPreview(e.target.checked);
              }}
            />
            <span>{t('sync.preview.display')}</span>
          </label>
          <Choices
            legend={t('sync.also')}
            value={chosen}
            onChange={(c, on) => setChosen({ ...chosen, [c]: on })}
            label={(c) => `${t(`sync.what.${c}`)} (${t('sync.here', { n: preview.has[c] })})`}
            testId={(c) => `sync-${c}`}
          />
          <fieldset className="flex flex-col gap-1 text-sm">
            <legend className="mb-1 text-sub">{t('sync.preview.policy')}</legend>
            <label className="flex items-start gap-2">
              <input
                type="radio"
                name="sync-policy"
                className="mt-1"
                checked={keepAccount}
                onChange={() => setKeepAccount(true)}
              />
              <span>{t('sync.preview.keepAccount')}</span>
            </label>
            <label className="flex items-start gap-2">
              <input
                type="radio"
                name="sync-policy"
                className="mt-1"
                checked={!keepAccount}
                onChange={() => setKeepAccount(false)}
              />
              <span>{t('sync.preview.useDevice')}</span>
            </label>
          </fieldset>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              data-testid="sync-consent"
            />
            <span>{t('sync.preview.consent')}</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <Btn
              onClick={() =>
                download(
                  'algevia-settings.json',
                  JSON.stringify(
                    { format: 'algevia-settings', version: 1, settings: getSettings(), favorites: getFavorites() },
                    null,
                    1,
                  ),
                )
              }
            >
              {t('sync.preview.export')}
            </Btn>
            <Btn
              variant="primary"
              disabled={busy || !consent || !signedIn}
              onClick={() =>
                act(async () => {
                  const plan = await m.adopt({ display, keepAccount, ...chosen });
                  setPreview(null);
                  setNote(plan.unresolved.length > 0 ? 'sync.startedUnresolved' : 'sync.started');
                })
              }
            >
              {t('sync.preview.start')}
            </Btn>
            <Btn variant="ghost" disabled={busy} onClick={() => setPreview(null)}>
              {t('sync.preview.cancel')}
            </Btn>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {(status.state === 'local_only' || status.state === 'paused') && (
            <Btn variant="primary" disabled={busy || !signedIn} onClick={() => openPreview()}>
              {t(status.state === 'paused' ? 'sync.resume' : 'sync.setup')}
            </Btn>
          )}
          {adopted && (
            <Btn
              variant="primary"
              disabled={busy || status.state === 'syncing' || !signedIn}
              onClick={() => act(() => m.runSync('manual'))}
            >
              <RefreshCw size={16} aria-hidden="true" />
              {t('sync.now')}
            </Btn>
          )}
          {adopted && (
            <Btn disabled={busy} onClick={() => act(() => m.pause())}>
              {t('sync.pause')}
            </Btn>
          )}
          {status.state !== 'local_only' && (
            <Btn
              disabled={busy}
              onClick={() =>
                act(async () => {
                  const text = await (await loadLocal()).exportPersonal();
                  download(`algevia-personal-${new Date().toISOString().slice(0, 10)}.json`, text);
                })
              }
            >
              {t('sync.export')}
            </Btn>
          )}
          {status.state !== 'local_only' &&
            (confirmDelete ? (
              <span className="flex flex-wrap items-center gap-2 text-sm" data-testid="sync-delete-confirm">
                {t('sync.deleteConfirm', { n: status.pending })}
                {!!puzzles?.kept.length && ` ${t('sync.deleteKept', { n: puzzles.kept.length })}`}
                <Btn
                  disabled={busy}
                  onClick={() =>
                    act(async () => {
                      await m.deleteHere();
                      setConfirmDelete(false);
                      setNote('sync.deleted');
                    })
                  }
                >
                  {t('sync.deleteYes')}
                </Btn>
                <Btn variant="ghost" onClick={() => setConfirmDelete(false)}>
                  {t('sync.preview.cancel')}
                </Btn>
              </span>
            ) : (
              <Btn variant="ghost" disabled={busy} onClick={() => setConfirmDelete(true)}>
                {t('sync.delete')}
              </Btn>
            ))}
        </div>
      )}
      {!signedIn && status.state !== 'local_only' && <p className="text-xs text-sub">{t('sync.signInToSync')}</p>}
    </section>
  );
}
