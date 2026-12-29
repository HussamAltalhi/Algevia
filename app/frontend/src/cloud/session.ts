// O-09 / CL-003, revised by D-56 (CL-004 security closure): owner sign-in on the device
// (docs/cloud/AUTHENTICATION.md §4–5). Loaded only by a build with an API origin after the owner turned cloud sign-in on.
//
// Credential storage (owner policy, D-56): the session lives ONLY in this tab's memory.
//   - access token (15 min) and refresh token (rotating, 4 h idle, 12 h absolute): module variables of the tab that
//     signed in. Never IndexedDB, LocalStorage, sessionStorage or the Cache API; no device key exists. A reload,
//     closing the tab, a browser restart or a long pause ends the session on this device: the owner signs in again.
//     Practice, favourites, settings and queued sync changes are kept (they are not credentials).
//   - other tabs of the app borrow a short-lived ACCESS token from the signed-in tab over a same-origin
//     BroadcastChannel (memory to memory); the refresh token never leaves the tab that holds it.
//   - PKCE verifier during sign-in: sessionStorage of this tab for the redirect to GitHub and back (at most 10 min,
//     useless without the one-time code), removed as soon as the code is redeemed.
// API calls send a bearer header and never cookies (credentials: 'omit'); nothing is put in a URL except the S256
// challenge. Refreshes in the holding tab are serialised (one at a time), because the server ends the session when
// the previous refresh token is presented again (refresh-token reuse detection).
import { API_ORIGIN, VERIFIER_KEY } from './config.ts';
import { PERSONAL_STORES, deleteDatabase, hasDatabase, purgeLegacyCredentials, req, transact } from './idb.ts';
import { withLock } from './lock.ts';

// a device that ran a CL-003/CL-004 build may still hold a refresh token and key in IndexedDB: delete them now
void purgeLegacyCredentials().catch(() => undefined);

export type SigninError = 'not_owner' | 'denied' | 'state' | 'provider' | 'code' | 'server' | 'network';

export class CloudError extends Error {
  readonly code: SigninError;
  constructor(code: SigninError) {
    super(code);
    this.code = code;
  }
}

export type Status =
  | { state: 'signed_out' }
  | { state: 'signed_in'; label: string; sessions: number }
  | { state: 'offline'; label: string }
  | { state: 'unavailable'; label: string }
  | { state: 'expired' };

// ---------- helpers

const enc = new TextEncoder();
function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const random43 = () => b64url(crypto.getRandomValues(new Uint8Array(32)));
const s256 = async (v: string) => b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(v))));

/** A short, non-identifying label for the sessions list ("Edge on Windows"). */
function deviceLabel(): string {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Firefox\//.test(ua)
      ? 'Firefox'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /iPhone|iPad/.test(ua)
    ? 'iOS'
    : /Android/.test(ua)
      ? 'Android'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac OS X/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'device';
  return `${browser} on ${os}`;
}

async function api(path: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(`${API_ORIGIN}${path}`, {
      ...init,
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
    });
  } catch {
    throw new CloudError('network');
  }
}

const isTokenSet = (
  x: unknown,
): x is {
  session_id?: string;
  access_token: string;
  access_expires_at: number;
  refresh_token: string;
  refresh_expires_at: number;
} => {
  const o = x as Record<string, unknown> | null;
  return (
    !!o &&
    typeof o.access_token === 'string' &&
    typeof o.refresh_token === 'string' &&
    typeof o.access_expires_at === 'number' &&
    typeof o.refresh_expires_at === 'number'
  );
};

// ---------- the session, in this tab's memory only

interface Held {
  sessionId: string;
  label: string;
  access: { token: string; expiresAt: number };
  refresh: string;
}
/** This tab signed in: it holds the refresh token. */
let held: Held | null = null;
/** An access token borrowed from the tab that holds the session (never a refresh token). */
let borrowed: { sessionId: string; label: string; token: string; expiresAt: number } | null = null;
/** The server has ended the last session: said until the next sign-in or sign-out, in every tab. */
let over = false;
const FRESH_MS = 30_000;

/** Test and diagnostics hook: whether an access token is held or borrowed (never the token itself). */
export const hasAccessToken = () =>
  (held !== null && held.access.expiresAt > Date.now()) || (borrowed !== null && borrowed.expiresAt > Date.now());

// ---------- sharing between this app's tabs (same origin, memory to memory)

type Msg =
  | { type: 'ask'; id: string; stale?: string }
  | { type: 'here'; id: string; sessionId: string; label: string }
  | { type: 'grant'; id: string; sessionId: string; label: string; token: string; expiresAt: number }
  | { type: 'nogrant'; id: string }
  | { type: 'signed_in' }
  | { type: 'ended'; sessionId: string; byServer?: boolean };

const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('algevia-cloud-session');
const listeners = new Set<() => void>();
/** Called when a session starts or ends in this tab or another one (the sync engine then runs or stops). */
export function onSessionChange(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}
const changed = () => listeners.forEach((f) => f());

channel?.addEventListener('message', (ev: MessageEvent) => {
  const m = ev.data as Msg | null;
  if (!m || typeof m !== 'object') return;
  if (m.type === 'ask' && held) {
    // a borrowing tab was refused with this access token (e.g. the server was restored): refresh before answering
    if (m.stale && m.stale === held.access.token) held = { ...held, access: { token: '', expiresAt: 0 } };
    const h = held;
    channel.postMessage({ type: 'here', id: m.id, sessionId: h.sessionId, label: h.label } satisfies Msg);
    void heldToken().then(
      (token) =>
        channel.postMessage(
          (token && held
            ? {
                type: 'grant',
                id: m.id,
                sessionId: held.sessionId,
                label: held.label,
                token,
                expiresAt: held.access.expiresAt,
              }
            : { type: 'nogrant', id: m.id }) satisfies Msg,
        ),
      () => channel.postMessage({ type: 'nogrant', id: m.id } satisfies Msg),
    );
  } else if (m.type === 'ended') {
    if (borrowed?.sessionId === m.sessionId) borrowed = null;
    if (held?.sessionId === m.sessionId) held = null; // signed out from another tab
    over = m.byServer === true;
    changed();
  } else if (m.type === 'signed_in') {
    over = false;
    changed();
  }
});

/** Asks the other tabs; resolves with the holder's answer: 'here' (label) and, if asked for, a 'grant'. */
function ask(
  wantToken: boolean,
  stale?: string,
): Promise<{ sessionId: string; label: string; token?: string; expiresAt?: number } | null> {
  if (!channel) return Promise.resolve(null);
  const ch = channel;
  return new Promise((resolve) => {
    const id = random43();
    let here: { sessionId: string; label: string } | null = null;
    const finish = (v: { sessionId: string; label: string; token?: string; expiresAt?: number } | null) => {
      ch.removeEventListener('message', on);
      clearTimeout(t1);
      clearTimeout(t2);
      resolve(v);
    };
    const on = (ev: MessageEvent) => {
      const m = ev.data as Msg | null;
      if (!m || !('id' in m) || m.id !== id) return;
      if (m.type === 'here') {
        here = { sessionId: m.sessionId, label: m.label };
        if (!wantToken) finish(here);
      } else if (m.type === 'grant') finish(m);
      else if (m.type === 'nogrant') finish(null);
    };
    ch.addEventListener('message', on);
    ch.postMessage({ type: 'ask', id, ...(stale ? { stale } : {}) } satisfies Msg);
    // no tab answers within 400 ms: nobody holds a session; a holder that answered may need a refresh (network)
    const t1 = setTimeout(() => here === null && finish(null), 400);
    const t2 = setTimeout(() => finish(null), 20_000);
  });
}

// ---------- sign-in

/** Step 1: a PKCE verifier for this tab, then a top-level navigation to the Worker (which goes to GitHub). */
export async function startSignIn(): Promise<void> {
  const verifier = random43();
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  location.assign(`${API_ORIGIN}/v1/auth/github/start?c=${await s256(verifier)}`);
}

/** Step 3: redeem the one-time code from the URL fragment with this tab's verifier; the session stays in memory. */
export async function completeSignIn(code: string): Promise<Status> {
  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  sessionStorage.removeItem(VERIFIER_KEY);
  // a code this tab did not ask for (e.g. a forged link) is refused before anything is sent
  if (!verifier || !/^[A-Za-z0-9_-]{43}$/.test(code)) throw new CloudError('state');
  const label = deviceLabel();
  const res = await api('/v1/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, verifier, label }),
  });
  if (res.status === 401) throw new CloudError('code');
  if (!res.ok) throw new CloudError('server');
  const t = (await res.json()) as unknown;
  if (!isTokenSet(t) || typeof t.session_id !== 'string') throw new CloudError('server');
  held = {
    sessionId: t.session_id,
    label,
    access: { token: t.access_token, expiresAt: t.access_expires_at },
    refresh: t.refresh_token,
  };
  borrowed = null;
  over = false;
  channel?.postMessage({ type: 'signed_in' } satisfies Msg);
  changed();
  return { state: 'signed_in', label, sessions: 1 };
}

// ---------- tokens

/** Forgets the access token in memory (after a 401), so the next call refreshes or borrows again. */
export function dropAccessToken(): void {
  if (held) held = { ...held, access: { token: '', expiresAt: 0 } };
  if (borrowed) stale = borrowed.token;
  borrowed = null;
}
/** The borrowed access token the server last refused; the holder refreshes instead of handing it out again. */
let stale: string | undefined;

/** A valid access token for the sync engine; null when this device has no session (signed out, ended, reloaded). */
export const getAccessToken = (): Promise<string | null> => accessToken();

function endHere(byServer: boolean): void {
  const id = held?.sessionId ?? borrowed?.sessionId;
  held = null;
  borrowed = null;
  over = byServer;
  if (id) channel?.postMessage({ type: 'ended', sessionId: id, byServer } satisfies Msg);
  changed();
}

let refreshing: Promise<string | null> | null = null;
/** The holding tab's access token, refreshed (one refresh at a time) when it is about to expire. */
function heldToken(): Promise<string | null> {
  if (!held) return Promise.resolve(null);
  if (held.access.expiresAt > Date.now() + FRESH_MS) return Promise.resolve(held.access.token);
  refreshing ??= (async () => {
    const h = held!;
    const res = await api('/v1/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: h.sessionId, refresh_token: h.refresh }),
    });
    if (res.status === 401) {
      if (held?.sessionId === h.sessionId) endHere(true); // the session is over on the server
      return null;
    }
    if (!res.ok) throw new CloudError('server');
    const t = (await res.json()) as unknown;
    if (!isTokenSet(t)) throw new CloudError('server');
    if (held?.sessionId !== h.sessionId) return null; // signed out meanwhile
    held = { ...h, access: { token: t.access_token, expiresAt: t.access_expires_at }, refresh: t.refresh_token };
    return held.access.token;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** Returns a valid access token (own or borrowed); null when this device has no session. */
async function accessToken(): Promise<string | null> {
  if (held) return heldToken();
  if (borrowed && borrowed.expiresAt > Date.now() + FRESH_MS) return borrowed.token;
  const g = await ask(true, stale);
  stale = undefined;
  borrowed =
    g && g.token && g.expiresAt
      ? { sessionId: g.sessionId, label: g.label, token: g.token, expiresAt: g.expiresAt }
      : null;
  return borrowed?.token ?? null;
}

// ---------- status, sign-out, turning off

/** Signed in, offline, server unavailable, expired or signed out. Works offline (no network call when offline). */
export async function status(): Promise<Status> {
  let label = held?.label ?? borrowed?.label ?? null;
  if (label === null) label = (await ask(false))?.label ?? null;
  if (label === null) return { state: over ? 'expired' : 'signed_out' };
  if (!navigator.onLine) return { state: 'offline', label };
  try {
    const token = await accessToken();
    if (token === null) return { state: 'expired' };
    let res = await api('/v1/sessions', { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) {
      dropAccessToken(); // revoked elsewhere or a new epoch: try one refresh
      const again = await accessToken();
      if (again === null) return { state: 'expired' };
      res = await api('/v1/sessions', { headers: { Authorization: `Bearer ${again}` } });
    }
    if (res.status === 401) {
      endHere(true);
      return { state: 'expired' };
    }
    if (!res.ok) return { state: 'unavailable', label }; // e.g. 503 (cloud off) or 5xx: keep the session
    const body = (await res.json()) as { sessions?: { revoked_at: number | null }[] };
    return {
      state: 'signed_in',
      label,
      sessions: (body.sessions ?? []).filter((x) => x.revoked_at === null).length,
    };
  } catch (e) {
    if (e instanceof CloudError && e.code === 'network') return { state: 'offline', label };
    if (e instanceof CloudError && e.code === 'server') return { state: 'unavailable', label };
    throw e;
  }
}

/** Ends the session on the server when reachable, and always forgets it in this tab and the app's other tabs. */
export async function signOut(): Promise<void> {
  try {
    const token = navigator.onLine && (held || borrowed) ? await accessToken() : null;
    if (token) await api('/v1/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
  } catch {
    /* offline or server down: forgotten here anyway; on the server it idles out after 4 hours at most */
  } finally {
    endHere(false);
  }
}

/** Whether this device holds personal records, queued changes or items that need attention (CL-004). */
export async function hasPersonalData(): Promise<boolean> {
  if (!(await hasDatabase())) return false;
  return transact(PERSONAL_STORES, 'readonly', async (t) => {
    for (const s of ['records', 'outbox', 'attention'] as const)
      if ((await req(t.objectStore(s).count())) > 0) return true;
    return false;
  });
}

/**
 * Turning cloud sign-in off on this device: sign out. Without personal data the database is deleted (as in CL-003).
 * With personal data (CL-004) it is kept: unsynchronised changes and the synced copy are never destroyed by turning
 * the cloud off; "Delete this device's sync data" removes them explicitly. Returns whether the database was kept.
 */
export async function forgetDevice(): Promise<{ kept: boolean }> {
  sessionStorage.removeItem(VERIFIER_KEY);
  await signOut();
  return withLock(async () => {
    if (await hasPersonalData()) return { kept: true };
    if (await hasDatabase()) await deleteDatabase();
    return { kept: false };
  });
}

/** Explicit, confirmed removal of everything this device holds for the cloud (the session and personal records). */
export async function deleteDeviceData(): Promise<void> {
  await signOut();
  sessionStorage.removeItem(VERIFIER_KEY);
  const { detachPuzzles } = await import('./puzzles.ts');
  // not beside a running cycle, which would create the database again
  await withLock(async () => {
    // what the account knows of the unfinished puzzles stays with them; if that fails, the deletion still counts
    if (await hasDatabase()) await detachPuzzles().catch(() => undefined);
    await deleteDatabase();
  });
}
