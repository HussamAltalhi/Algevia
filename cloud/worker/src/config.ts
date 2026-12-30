// Versions and runtime configuration. Configuration errors fail closed: the Worker then answers 503 everywhere.
import { fromB64 } from './crypto.ts';

/** Public API version (`/v1`); a breaking change gets `/v2` (docs/cloud/API_DESIGN.md §1). */
export const API_VERSION = 1;
/** Number of the newest migration this code expects; reported by /v1/health without a D1 query. */
export const SCHEMA_VERSION = 8;

export const MAX_BODY_BYTES = 256 * 1024;
/** Sign-in request bodies are small; a tighter cap keeps unauthenticated requests cheap. */
export const MAX_AUTH_BODY_BYTES = 4 * 1024;
/** Mutations per push. 50 since D-59: measured on Cloudflare, a 100-mutation push used up to 8.6–12.3 ms of CPU
 *  (Free limit 10 ms) even after the set-based writes; 50 stayed at or below 6.7 ms. The app pushes at most this many. */
export const MAX_MUTATIONS = 50;
export const CHANGES_DEFAULT_LIMIT = 200;
export const CHANGES_MAX_LIMIT = 500;
/** D-62: a learning session document is at most 60 KiB (the learning_sessions.body CHECK), so a push of the
 *  largest sessions stays under MAX_BODY_BYTES; the app keeps larger sessions on the device and says so. */
export const MAX_SESSION_BYTES = 60 * 1024;
/** Release B (D-63): a personal item document is at most 32 KiB (the personal_items.body CHECK); the app keeps
 *  collections and notes well below it and keeps a larger item on the device. */
export const MAX_ITEM_BYTES = 32 * 1024;
/** Algevia 4.0 Release Z (D-89): an unfinished puzzle (session and play record) is at most 48 KiB (the
 *  puzzle_snapshots.body CHECK); measured, the largest crossword takes 20.5 KB. */
export const MAX_SNAPSHOT_BYTES = 48 * 1024;
/** Unfinished puzzles per change-feed page. Measured on Cloudflare (D-89; Free limit 10 ms of CPU): a page of 8 of the largest
 *  crosswords (20 KB each) took 5–7 ms, one of 20 took 6–13 ms. A puzzle type with much larger states needs another number. */
export const CHANGES_SNAPSHOT_LIMIT = 8;
/** Learning sessions per change-feed page (each up to MAX_SESSION_BYTES), for the same reason: a page of 10 of the largest took
 *  6–11 ms. 20 before D-89. */
export const CHANGES_SESSION_LIMIT = 8;
/** A mutation stamped further than this ahead of the server clock is rejected (docs/cloud/OFFLINE_SYNC.md §4). */
export const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

// Sign-in and session lifetimes (docs/cloud/AUTHENTICATION.md §4–5). Since D-56 the browser keeps a session only in
// the tab's memory (never in IndexedDB, LocalStorage, sessionStorage or the Cache API), so these limits bound what a
// stolen in-memory token could do: the refresh token rotates on every use, idles out after 4 hours and the session
// ends after 12 hours, after which the owner signs in again.
export const ACCESS_TTL_MS = 15 * 60 * 1000;
export const REFRESH_IDLE_MS = 4 * 60 * 60 * 1000;
export const SESSION_MAX_MS = 12 * 60 * 60 * 1000;
export const OAUTH_COOKIE_TTL_MS = 10 * 60 * 1000;
export const HANDOFF_TTL_MS = 120 * 1000;
export const MAX_SESSIONS_LISTED = 50;

export type CloudMode = 'off' | 'read-only' | 'on';

export interface Env {
  DB: D1Database;
  APP_ORIGIN: string;
  APP_URL?: string;
  CLOUD_MODE: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  OWNER_GITHUB_ID?: string;
  STATE_KEY?: string;
  ACCESS_KEY?: string;
}

export interface AuthConfig {
  appUrl: string;
  githubClientId: string;
  githubClientSecret: string;
  ownerGithubId: string;
  stateKey: Uint8Array;
  accessKey: Uint8Array;
}

export interface Config {
  appOrigin: string;
  mode: CloudMode;
  /** Present whenever mode is not "off"; with mode "off" no sign-in setting is needed. */
  auth: AuthConfig | null;
}

/** An https origin with no path, query, fragment, credentials or wildcard, e.g. https://hussamaltalhi.github.io. */
export function isExactHttpsOrigin(value: string): boolean {
  if (!/^https:\/\/[a-z0-9.-]+(:\d{1,5})?$/.test(value)) return false;
  try {
    return new URL(value).origin === value;
  } catch {
    return false;
  }
}

/**
 * A loopback origin (http://127.0.0.1:<port> or http://localhost:<port>): only for a STAGING Worker checked with a
 * local build of the app (loopback http is a secure context in browsers). Production must use the GitHub Pages origin;
 * scripts/preflight.mjs refuses any other APP_ORIGIN for production (docs/cloud/CL-005_RELEASE_GUIDE.md).
 */
export function isLoopbackOrigin(value: string): boolean {
  return /^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/.test(value) && Number(value.split(':')[2]) <= 65535;
}

/** The app's address under APP_ORIGIN, ending in "/", without query or fragment (the sign-in redirect target). */
function isAppUrl(value: string, appOrigin: string): boolean {
  if (!value.startsWith(appOrigin + '/') || !value.endsWith('/') || value.length > 200) return false;
  if (!/^[A-Za-z0-9:/._~-]+$/.test(value)) return false;
  try {
    const u = new URL(value);
    return u.origin === appOrigin && u.href === value && !u.search && !u.hash;
  } catch {
    return false;
  }
}

/** A 32-byte key given in base64 or base64url. */
function key32(value: string | undefined): Uint8Array | null {
  if (typeof value !== 'string') return null;
  const bytes = fromB64(value.trim());
  return bytes !== null && bytes.length === 32 ? bytes : null;
}

function readAuth(env: Partial<Env>, appOrigin: string): AuthConfig | null {
  const { APP_URL, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, OWNER_GITHUB_ID } = env;
  if (typeof APP_URL !== 'string' || !isAppUrl(APP_URL, appOrigin)) return null;
  if (typeof GITHUB_CLIENT_ID !== 'string' || !/^[A-Za-z0-9._-]{4,64}$/.test(GITHUB_CLIENT_ID)) return null;
  if (typeof GITHUB_CLIENT_SECRET !== 'string' || !/^[\x21-\x7e]{20,128}$/.test(GITHUB_CLIENT_SECRET)) return null;
  // GitHub's durable numeric user id ("integer, format: int64"), never the login, which can change
  if (typeof OWNER_GITHUB_ID !== 'string' || !/^[1-9]\d{0,18}$/.test(OWNER_GITHUB_ID)) return null;
  const stateKey = key32(env.STATE_KEY);
  const accessKey = key32(env.ACCESS_KEY);
  if (stateKey === null || accessKey === null) return null;
  if (stateKey.every((b, i) => b === accessKey[i])) return null; // one key must not serve two purposes
  return {
    appUrl: APP_URL,
    githubClientId: GITHUB_CLIENT_ID,
    githubClientSecret: GITHUB_CLIENT_SECRET,
    ownerGithubId: OWNER_GITHUB_ID,
    stateKey,
    accessKey,
  };
}

export function readConfig(env: Partial<Env>): Config | null {
  const mode = env.CLOUD_MODE;
  const appOrigin = env.APP_ORIGIN;
  if (mode !== 'off' && mode !== 'read-only' && mode !== 'on') return null;
  if (typeof appOrigin !== 'string' || !(isExactHttpsOrigin(appOrigin) || isLoopbackOrigin(appOrigin))) return null;
  if (mode === 'off') return { appOrigin, mode, auth: null };
  const auth = readAuth(env, appOrigin);
  return auth === null ? null : { appOrigin, mode, auth };
}
