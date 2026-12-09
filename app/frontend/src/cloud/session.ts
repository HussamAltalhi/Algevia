// O-09 / CL-003: owner sign-in on the device (docs/cloud/AUTHENTICATION.md §4–5). Loaded only by a build with an API
// origin after the owner turned cloud sign-in on. Storage:
//   - access token (15 min): this module's memory only — never LocalStorage, sessionStorage or IndexedDB;
//   - refresh token, session id and the ECDSA P-256 key pair: IndexedDB "algevia-personal", store "auth". The private
//     key is generated non-extractable, so its bytes can never be read, copied or sent; every refresh is signed with it;
//   - PKCE verifier during sign-in: sessionStorage of this tab, removed as soon as the code is redeemed.
// API calls send a bearer header and never cookies (credentials: 'omit'); nothing is put in a URL except the S256
// challenge. Refreshes are serialised across tabs with the Web Locks API, because a refresh token is single-use and
// the server ends the session when one is presented twice.
import { API_ORIGIN, VERIFIER_KEY } from './config.ts';
import { PERSONAL_STORES, deleteDatabase, hasDatabase, req, transact } from './idb.ts';

const LOCK = 'algevia-cloud-refresh';

interface StoredSession {
  sessionId: string;
  refreshToken: string;
  refreshExpiresAt: number;
  label: string;
  keys: CryptoKeyPair;
}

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

// ---------- IndexedDB: the "auth" store of algevia-personal (src/cloud/idb.ts; credentials live only here)

const idbGet = <T>(key: string) =>
  transact(['auth'], 'readonly', async (t) => (await req(t.objectStore('auth').get(key))) as T | undefined);
const idbPut = (key: string, value: unknown) =>
  transact(['auth'], 'readwrite', async (t) => void (await req(t.objectStore('auth').put(value, key))));
const idbDelete = (key: string) =>
  transact(['auth'], 'readwrite', async (t) => void (await req(t.objectStore('auth').delete(key))));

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

// ---------- memory-only access token

let access: { sessionId: string; token: string; expiresAt: number } | null = null;

/** Test and diagnostics hook: whether an access token is held (never the token itself). */
export const hasAccessToken = () => access !== null && access.expiresAt > Date.now();

// ---------- sign-in

/** Step 1: a fresh key pair and PKCE verifier, then a top-level navigation to the Worker (which goes to GitHub). */
export async function startSignIn(): Promise<void> {
  const verifier = random43();
  const keys = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  await idbPut('pending', { keys, createdAt: Date.now() });
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  location.assign(`${API_ORIGIN}/v1/auth/github/start?c=${await s256(verifier)}`);
}

/** Step 3: redeem the one-time code from the URL fragment with this tab's verifier and the pending key. */
export async function completeSignIn(code: string): Promise<Status> {
  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  sessionStorage.removeItem(VERIFIER_KEY);
  // a code this tab did not ask for (e.g. a forged link) is refused before any storage is touched
  if (!verifier || !/^[A-Za-z0-9_-]{43}$/.test(code)) throw new CloudError('state');
  const pending = await idbGet<{ keys: CryptoKeyPair }>('pending');
  await idbDelete('pending');
  if (!pending) throw new CloudError('state');
  const label = deviceLabel();
  const res = await api('/v1/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code,
      verifier,
      label,
      public_key: await crypto.subtle.exportKey('jwk', pending.keys.publicKey),
    }),
  });
  if (res.status === 401) throw new CloudError('code');
  if (!res.ok) throw new CloudError('server');
  const t = (await res.json()) as unknown;
  if (!isTokenSet(t) || typeof t.session_id !== 'string') throw new CloudError('server');
  await idbPut('session', {
    sessionId: t.session_id,
    refreshToken: t.refresh_token,
    refreshExpiresAt: t.refresh_expires_at,
    label,
    keys: pending.keys,
  } satisfies StoredSession);
  access = { sessionId: t.session_id, token: t.access_token, expiresAt: t.access_expires_at };
  return { state: 'signed_in', label, sessions: 1 };
}

// ---------- refresh (one tab at a time)

async function withLock<T>(run: () => Promise<T>): Promise<T> {
  return navigator.locks ? (navigator.locks.request(LOCK, run) as Promise<T>) : run();
}

/** Forgets the in-memory access token (after a 401), so the next call refreshes. */
export function dropAccessToken(): void {
  access = null;
}

/** A valid access token for the sync engine (refreshed under the lock if needed); null when the session is over. */
export const getAccessToken = (): Promise<string | null> => accessToken();

/** Returns a valid access token, refreshing if needed; null when the session ended (signed out or expired). */
async function accessToken(): Promise<string | null> {
  if (access && access.expiresAt > Date.now() + 30_000) return access.token;
  return withLock(async () => {
    const s = await idbGet<StoredSession>('session'); // read inside the lock: another tab may have rotated it
    if (!s) return null;
    if (access && access.sessionId === s.sessionId && access.expiresAt > Date.now() + 30_000) return access.token;
    const timestamp = Date.now();
    const message = `POST\n/v1/auth/refresh\n${s.sessionId}\n${timestamp}\n${s.refreshToken}`;
    const signature = new Uint8Array(
      await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, s.keys.privateKey, enc.encode(message)),
    );
    const res = await api('/v1/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        session_id: s.sessionId,
        refresh_token: s.refreshToken,
        timestamp,
        signature: b64url(signature),
      }),
    });
    if (res.status === 401) {
      await idbDelete('session'); // the session is over on the server: forget it here too
      access = null;
      return null;
    }
    if (!res.ok) throw new CloudError('server');
    const t = (await res.json()) as unknown;
    if (!isTokenSet(t)) throw new CloudError('server');
    await idbPut('session', { ...s, refreshToken: t.refresh_token, refreshExpiresAt: t.refresh_expires_at });
    access = { sessionId: s.sessionId, token: t.access_token, expiresAt: t.access_expires_at };
    return access.token;
  });
}

// ---------- status, sign-out, turning off

/** Signed in, offline, server unavailable, expired or signed out. Works offline (no network call when the browser is offline). */
export async function status(): Promise<Status> {
  if (!(await hasDatabase())) return { state: 'signed_out' };
  const s = await idbGet<StoredSession>('session');
  if (!s) return { state: 'signed_out' };
  if (!navigator.onLine) return { state: 'offline', label: s.label };
  try {
    const token = await accessToken();
    if (token === null) return { state: 'expired' };
    let res = await api('/v1/sessions', { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) {
      access = null; // revoked elsewhere or a new epoch: try one refresh
      const again = await accessToken();
      if (again === null) return { state: 'expired' };
      res = await api('/v1/sessions', { headers: { Authorization: `Bearer ${again}` } });
    }
    if (res.status === 401) {
      await idbDelete('session');
      access = null;
      return { state: 'expired' };
    }
    if (!res.ok) return { state: 'unavailable', label: s.label }; // e.g. 503 (cloud off) or 5xx: keep the session
    const body = (await res.json()) as { sessions?: { revoked_at: number | null }[] };
    return {
      state: 'signed_in',
      label: s.label,
      sessions: (body.sessions ?? []).filter((x) => x.revoked_at === null).length,
    };
  } catch (e) {
    if (e instanceof CloudError && e.code === 'network') return { state: 'offline', label: s.label };
    if (e instanceof CloudError && e.code === 'server') return { state: 'unavailable', label: s.label };
    throw e;
  }
}

/** Ends the session on the server when reachable, and always forgets it on this device. */
export async function signOut(): Promise<void> {
  try {
    const token = navigator.onLine ? await accessToken() : null;
    if (token) await api('/v1/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
  } catch {
    /* offline or server down: the local copy is still removed; the server session idles out after 30 days */
  } finally {
    access = null;
    await idbDelete('session');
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
  if (!(await hasDatabase())) return { kept: false };
  await signOut();
  if (await hasPersonalData()) {
    await idbDelete('pending');
    return { kept: true };
  }
  await deleteDatabase();
  return { kept: false };
}

/** Explicit, confirmed removal of everything this device holds for the cloud (credentials and personal records). */
export async function deleteDeviceData(): Promise<void> {
  if (await hasDatabase()) await signOut();
  sessionStorage.removeItem(VERIFIER_KEY);
  await deleteDatabase();
}
