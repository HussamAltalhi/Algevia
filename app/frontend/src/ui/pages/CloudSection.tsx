// O-09 / CL-003: the optional owner sign-in card in Settings. Rendered only by a build with an API origin
// (SettingsPage drops it otherwise). The sign-in code (src/cloud/session.ts) is loaded only after the owner turns cloud
// sign-in on (GitHub's redirect returns to a tab that already has it on). Nothing here gates the exercise library or practice.
import { Suspense, useEffect, useState } from 'react';
import { Cloud, LogIn, LogOut } from 'lucide-react';
import { cloudEnabled, setCloudEnabled, signInStartedHere } from '../../cloud/config.ts';
import type { Status } from '../../cloud/session.ts';
import { Btn, Card, useT } from '../kit.tsx';
import { later } from '../later.ts';

const loadSession = () => import('../../cloud/session.ts');
// CL-004: favourites and settings sync (own chunk; loaded only while cloud sign-in is on)
const SyncPanel = later(() => import('./SyncPanel.tsx'));
const ERRORS = ['not_owner', 'denied', 'state', 'provider', 'code', 'server', 'network'];

/** Reads and removes the sign-in result from "#/settings?login=…" or "#/settings?cloud_error=…". */
function takeRedirectResult(): { login?: string; error?: string } {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const login = q.get('login') ?? undefined;
  const error = q.get('cloud_error') ?? undefined;
  if (login !== undefined || error !== undefined)
    history.replaceState(history.state, '', `${location.pathname}#/settings`);
  return { login, error: error && ERRORS.includes(error) ? error : error ? 'state' : undefined };
}

// Read once, when this module loads (app start; GitHub's redirect always lands on #/settings): the one-time code
// leaves the address bar and history before anything renders, and is redeemed at most once.
const redirect = takeRedirectResult();
let pendingLogin = redirect.login;
let pendingError = redirect.error;
// A code is redeemed only by the tab that started the sign-in with cloud turned on. Anything else (a forged or
// stale link) is refused here: it neither turns cloud on nor creates the IndexedDB database.
if (pendingLogin && !(cloudEnabled() && signInStartedHere())) {
  pendingLogin = undefined;
  pendingError = 'state';
}

export default function CloudSection() {
  const t = useT();
  const [enabled, setEnabled] = useState(cloudEnabled);
  const [status, setStatus] = useState<Status | 'checking'>('checking');
  // read here, cleared only once this card is really on screen (a render React discards must not consume it)
  const [noteKey, setNoteKey] = useState<string | null>(() => (pendingError ? `cloud.err.${pendingError}` : null));
  const [noteParams, setNoteParams] = useState<Record<string, number>>({});
  useEffect(() => {
    pendingError = undefined;
  }, []);
  const [busy, setBusy] = useState(false);

  // Cloud turned off with personal data kept (CL-004): say so. The database is only looked up, never created.
  useEffect(() => {
    if (enabled) return;
    let live = true;
    void (async () => {
      const { hasDatabase } = await import('../../cloud/idb.ts');
      if (!(await hasDatabase())) return;
      const l = await import('../../cloud/local.ts');
      const c = await l.counts().catch(() => null);
      if (live && c && c.records + c.outbox + c.attention > 0) {
        setNoteParams({ n: c.outbox });
        setNoteKey('sync.keptOff');
      }
    })();
    return () => {
      live = false;
    };
  }, [enabled]);

  useEffect(() => {
    const login = pendingLogin;
    pendingLogin = undefined;
    if (!enabled) return;
    let live = true;
    // Checks overlap: an answer that was under way when the device went offline must not replace the newer result.
    let started = 0;
    let shown = 0;
    const begin = () => {
      const n = ++started;
      return (st: Status) => {
        if (!live || n < shown) return;
        shown = n;
        setStatus(st);
      };
    };
    void (async () => {
      const show = begin();
      const m = await loadSession();
      try {
        show(login ? await m.completeSignIn(login) : await m.status());
      } catch (e) {
        if (live) {
          setNoteKey(`cloud.err.${e instanceof m.CloudError ? e.code : 'server'}`);
          begin()(await m.status().catch(() => ({ state: 'signed_out' }) as Status));
        }
      }
    })();
    // going offline shows the local state; coming back online checks the session with the server again
    const recheck = () => {
      const show = begin();
      void loadSession().then((m) => m.status().then(show, () => undefined));
    };
    addEventListener('online', recheck);
    addEventListener('offline', recheck);
    // a sign-in or sign-out in another tab of the app (the session is shared between tabs in memory, D-56)
    let unsubscribe = () => undefined as unknown;
    void loadSession().then((m) => {
      if (live) unsubscribe = m.onSessionChange(recheck);
    });
    return () => {
      live = false;
      unsubscribe();
      removeEventListener('online', recheck);
      removeEventListener('offline', recheck);
    };
  }, [enabled]);

  const run = async (f: (m: Awaited<ReturnType<typeof loadSession>>) => Promise<void>) => {
    setBusy(true);
    setNoteKey(null);
    try {
      await f(await loadSession());
    } catch (e) {
      const m = await loadSession();
      setNoteKey(`cloud.err.${e instanceof m.CloudError ? e.code : 'server'}`);
    } finally {
      setBusy(false);
    }
  };

  const signIn = () => run((m) => m.startSignIn());
  const signOut = () =>
    run(async (m) => {
      // a deliberate sign-out pauses sync: nothing more is queued for the account until the owner resumes it
      // (with a new preview and consent); queued changes and the synced copy stay on this device
      await (await import('../../cloud/sync.ts')).pause().catch(() => undefined);
      await m.signOut();
      setStatus({ state: 'signed_out' });
      setNoteKey('cloud.signedOutDone');
    });

  return (
    <Card
      title={
        <span className="inline-flex items-center gap-2">
          <Cloud size={18} aria-hidden="true" />
          {t('cloud.title')}
        </span>
      }
    >
      <div className="flex flex-col gap-3" data-testid="cloud-section">
        <p className="text-sm text-sub">{t('cloud.intro')}</p>
        {noteKey && (
          <p role="status" className="rounded-md border border-line bg-muted px-3 py-2 text-sm" data-testid="cloud-msg">
            {t(noteKey, noteParams)}
          </p>
        )}
        {!enabled ? (
          <div className="flex flex-wrap gap-2">
            <Btn
              onClick={() => {
                setCloudEnabled(true);
                setStatus('checking');
                setEnabled(true); // the effect above checks the status
              }}
            >
              {t('cloud.enable')}
            </Btn>
          </div>
        ) : (
          <>
            <p className="text-sm" data-testid="cloud-status" aria-live="polite">
              {status === 'checking'
                ? t('cloud.checking')
                : status.state === 'signed_in'
                  ? t('cloud.signedIn', { label: status.label, n: status.sessions })
                  : status.state === 'offline'
                    ? t('cloud.offline', { label: status.label })
                    : status.state === 'unavailable'
                      ? t('cloud.unavailable', { label: status.label })
                      : status.state === 'expired'
                        ? t('cloud.expired')
                        : t('cloud.signedOut')}
            </p>
            <p className="text-xs text-sub" data-testid="cloud-memory-note">
              {t('cloud.memoryNote')}
            </p>
            <div className="flex flex-wrap gap-2">
              {status !== 'checking' && (status.state === 'signed_out' || status.state === 'expired') && (
                <Btn variant="primary" disabled={busy || !navigator.onLine} onClick={signIn}>
                  <LogIn size={16} aria-hidden="true" />
                  {t('cloud.signIn')}
                </Btn>
              )}
              {status !== 'checking' &&
                (status.state === 'signed_in' || status.state === 'offline' || status.state === 'unavailable') && (
                  <Btn disabled={busy} onClick={signOut}>
                    <LogOut size={16} aria-hidden="true" />
                    {t('cloud.signOut')}
                  </Btn>
                )}
              <Btn
                variant="ghost"
                disabled={busy}
                onClick={() =>
                  run(async (m) => {
                    if (await m.hasPersonalData()) await (await import('../../cloud/sync.ts')).pause();
                    await m.forgetDevice();
                    setCloudEnabled(false);
                    setEnabled(false);
                    setStatus('checking');
                  })
                }
              >
                {t('cloud.disable')}
              </Btn>
            </div>
            {status !== 'checking' && (
              <Suspense fallback={null}>
                {/* a session held on this device counts even while the server cannot be reached: sync then reports offline */}
                <SyncPanel
                  signedIn={
                    status.state === 'signed_in' || status.state === 'offline' || status.state === 'unavailable'
                  }
                />
              </Suspense>
            )}
          </>
        )}
      </div>
    </Card>
  );
}
