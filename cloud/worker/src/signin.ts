// Owner sign-in with a GitHub OAuth App (CL-003; docs/cloud/AUTHENTICATION.md §4–5, docs/cloud/API_DESIGN.md §3).
//
//  1. GET  /v1/auth/github/start?c=<S256 of the browser's verifier>   top-level navigation; no D1 access
//     → sealed, HttpOnly __Host-oauth cookie {PKCE verifier, state, c, expiry}; 302 to GitHub (PKCE S256 + state)
//  2. GET  /v1/auth/github/callback?code&state                        top-level navigation back from GitHub
//     → cookie opened and cleared; state compared; code exchanged server-side; GET /user; GitHub token revoked;
//       numeric id compared with OWNER_GITHUB_ID. Only for the owner: one-time hand-off code (120 s) written to D1;
//       302 to the app with the code in the URL fragment. Any other account, or any failure, writes nothing.
//  3. POST /v1/auth/session {code, verifier, label, public_key}       the app, cross-origin fetch
//     → code unused and unexpired, S256(verifier) == c (the browser that started sign-in) → session row
//  4. POST /v1/auth/refresh {session_id, refresh_token, timestamp, signature}
//     → ECDSA P-256 signature by the session's non-extractable key; refresh token rotated; any other token with a
//       valid signature (a reused or stolen one) revokes the session.
import { issueAccessToken } from './auth.ts';
import {
  HANDOFF_TTL_MS,
  MAX_SESSIONS_LISTED,
  OAUTH_COOKIE_TTL_MS,
  REFRESH_IDLE_MS,
  REFRESH_SKEW_MS,
  SESSION_MAX_MS,
  type AuthConfig,
} from './config.ts';
import {
  aesKey,
  ecdsaVerify,
  importP256,
  randomToken,
  s256,
  seal,
  sha256Hex,
  timingSafeEqual,
  ulid,
  unseal,
} from './crypto.ts';
import { readEpoch } from './db.ts';
import { ProviderError, authorizeUrl, exchangeCode, fetchUserId, revokeToken } from './github.ts';
import { ApiError, json } from './http.ts';

export const OAUTH_COOKIE = '__Host-oauth';
const B64URL43 = /^[A-Za-z0-9_-]{43}$/;
const SESSION_ID = /^[0-9A-HJKMNP-TV-Z]{26}$/;
const CALLBACK_PATH = '/v1/auth/github/callback';

/** Error codes the app shows after a sign-in redirect (in the URL fragment, never a secret). */
export type SigninError = 'not_owner' | 'denied' | 'state' | 'provider';

function cookieHeader(value: string, maxAgeSeconds: number): string {
  // __Host-: Secure, Path=/, no Domain — the cookie stays on the Worker's own host. SameSite=Lax lets it ride the
  // top-level GET back from GitHub (a first-party navigation), and nothing else.
  return `${OAUTH_COOKIE}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}
const CLEAR_COOKIE = cookieHeader('', 0);

function readCookie(request: Request): string | null {
  const header = request.headers.get('Cookie');
  if (header === null || header.length > 4096) return null;
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === OAUTH_COOKIE) return rest.join('=');
  }
  return null;
}

function redirect(location: string, cookie?: string): Response {
  const headers: Record<string, string> = { Location: location };
  if (cookie !== undefined) headers['Set-Cookie'] = cookie;
  return new Response(null, { status: 302, headers });
}

function toApp(auth: AuthConfig, fragment: string): string {
  return `${auth.appUrl}#/settings?${fragment}`;
}

const stateKeys = new WeakMap<Uint8Array, Promise<CryptoKey>>();
function stateKey(auth: AuthConfig): Promise<CryptoKey> {
  let k = stateKeys.get(auth.stateKey);
  if (k === undefined) {
    k = aesKey(auth.stateKey);
    stateKeys.set(auth.stateKey, k);
  }
  return k;
}

interface OAuthState {
  v: 1;
  p: string; // PKCE verifier for GitHub (the Worker's own; never leaves the sealed cookie)
  n: string; // state nonce
  c: string; // S256 of the browser's verifier
  exp: number;
}

function isOAuthState(x: unknown): x is OAuthState {
  if (typeof x !== 'object' || x === null) return false;
  const o = x as Record<string, unknown>;
  return (
    o.v === 1 &&
    typeof o.p === 'string' &&
    B64URL43.test(o.p) &&
    typeof o.n === 'string' &&
    B64URL43.test(o.n) &&
    typeof o.c === 'string' &&
    B64URL43.test(o.c) &&
    typeof o.exp === 'number' &&
    Number.isSafeInteger(o.exp)
  );
}

// ---------- 1. start

export async function start(url: URL, auth: AuthConfig): Promise<Response> {
  const keys = [...url.searchParams.keys()];
  const c = url.searchParams.get('c');
  if (keys.length !== 1 || keys[0] !== 'c' || c === null || !B64URL43.test(c))
    throw new ApiError('invalid_request', 'c: 43 base64url characters required');
  const p = randomToken();
  const n = randomToken();
  const state: OAuthState = { v: 1, p, n, c, exp: Date.now() + OAUTH_COOKIE_TTL_MS };
  const sealed = await seal(await stateKey(auth), state);
  const location = authorizeUrl(auth.githubClientId, url.origin + CALLBACK_PATH, n, await s256(p));
  return redirect(location, cookieHeader(sealed, OAUTH_COOKIE_TTL_MS / 1000));
}

// ---------- 2. callback

export async function callback(request: Request, url: URL, auth: AuthConfig, db: D1Database): Promise<Response> {
  const fail = (code: SigninError) => redirect(toApp(auth, `cloud_error=${code}`), CLEAR_COOKIE);
  const raw = readCookie(request);
  const opened = raw === null ? null : await unseal(await stateKey(auth), raw);
  const state = isOAuthState(opened) ? opened : null;
  const now = Date.now();
  const returnedState = url.searchParams.get('state');
  if (state === null || state.exp <= now || returnedState === null || !timingSafeEqual(returnedState, state.n))
    return fail('state');
  if (url.searchParams.get('error') !== null) return fail('denied'); // e.g. access_denied on GitHub's page
  const code = url.searchParams.get('code');
  if (code === null || !/^[A-Za-z0-9_-]{8,128}$/.test(code)) return fail('provider');

  let githubId: string;
  try {
    const token = await exchangeCode(
      auth.githubClientId,
      auth.githubClientSecret,
      code,
      url.origin + CALLBACK_PATH,
      state.p,
    );
    try {
      githubId = await fetchUserId(token);
    } finally {
      await revokeToken(auth.githubClientId, auth.githubClientSecret, token); // never kept, never stored
    }
  } catch (err) {
    if (err instanceof ProviderError) return fail('provider');
    throw err;
  }
  if (!timingSafeEqual(githubId, auth.ownerGithubId)) return fail('not_owner'); // nothing was written

  // The owner: a one-time hand-off code bound to the browser's challenge. state_hash is UNIQUE, so a replayed
  // callback (same state) cannot create a second code even if GitHub accepted the same authorization code twice.
  const handoff = randomToken();
  try {
    await db.batch([
      db.prepare('DELETE FROM login_handoffs WHERE expires_at < ?1').bind(now - OAUTH_COOKIE_TTL_MS),
      db
        .prepare(
          'INSERT INTO login_handoffs (code_hash, challenge, state_hash, created_at, expires_at) VALUES (?1, ?2, ?3, ?4, ?5)',
        )
        .bind(await sha256Hex(handoff), state.c, await sha256Hex(state.n), now, now + HANDOFF_TTL_MS),
    ]);
  } catch (err) {
    if (err instanceof Error && /UNIQUE/.test(err.message)) return fail('state');
    throw err;
  }
  return redirect(toApp(auth, `login=${handoff}`), CLEAR_COOKIE);
}

// ---------- shared validation

function strictObject(body: unknown, allowed: readonly string[], what: string): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body))
    throw new ApiError('invalid_request', `${what}: object required`);
  for (const k of Object.keys(body))
    if (!allowed.includes(k)) throw new ApiError('invalid_request', `${what}.${k}: unknown field`);
  return body as Record<string, unknown>;
}

function token43(o: Record<string, unknown>, k: string): string {
  const v = o[k];
  if (typeof v !== 'string' || !B64URL43.test(v))
    throw new ApiError('invalid_request', `${k}: 43 base64url characters required`);
  return v;
}

/** The browser's public key: an EC P-256 JWK (WebCrypto's export form), stored reduced to kty, crv, x, y. */
function publicKey(v: unknown): JsonWebKey {
  const o = strictObject(v, ['kty', 'crv', 'x', 'y', 'ext', 'key_ops'], 'public_key');
  if (o.kty !== 'EC' || o.crv !== 'P-256') throw new ApiError('invalid_request', 'public_key: EC P-256 required');
  for (const k of ['x', 'y'])
    if (typeof o[k] !== 'string' || !B64URL43.test(o[k] as string))
      throw new ApiError('invalid_request', `public_key.${k}: 43 base64url characters required`);
  if (o.ext !== undefined && typeof o.ext !== 'boolean')
    throw new ApiError('invalid_request', 'public_key.ext: boolean');
  if (o.key_ops !== undefined && !(Array.isArray(o.key_ops) && o.key_ops.every((x) => x === 'verify')))
    throw new ApiError('invalid_request', 'public_key.key_ops: only "verify" allowed');
  return { kty: 'EC', crv: 'P-256', x: o.x as string, y: o.y as string };
}

function label(v: unknown): string {
  if (typeof v !== 'string') throw new ApiError('invalid_request', 'label: string required');
  const s = v.trim();
  if (s.length < 1 || s.length > 60 || /[\u0000-\u001f\u007f]/.test(s))
    throw new ApiError('invalid_request', 'label: 1–60 printable characters');
  return s;
}

const invalidGrant = () => new ApiError('unauthenticated', 'sign-in code invalid, used or expired');
const sessionEnded = () => new ApiError('unauthenticated', 'session expired or revoked');

async function tokensFor(auth: AuthConfig, db: D1Database, sessionId: string, now: number, expiresAt: number) {
  const epoch = await readEpoch(db); // one row: the token carries only the epoch
  const access = await issueAccessToken(auth, sessionId, epoch, now);
  return {
    access_token: access.token,
    access_expires_at: access.expiresAt,
    refresh_expires_at: Math.min(now + REFRESH_IDLE_MS, expiresAt),
  };
}

// ---------- 3. session (hand-off)

export async function createSession(body: unknown, auth: AuthConfig, db: D1Database): Promise<Response> {
  const o = strictObject(body, ['code', 'verifier', 'label', 'public_key'], 'body');
  const code = token43(o, 'code');
  const verifier = token43(o, 'verifier');
  const name = label(o.label);
  const jwk = publicKey(o.public_key);
  if ((await importP256(jwk)) === null) throw new ApiError('invalid_request', 'public_key: not a valid P-256 key');

  const now = Date.now();
  const codeHash = await sha256Hex(code);
  const row = await db
    .prepare('SELECT challenge, expires_at, used_at FROM login_handoffs WHERE code_hash = ?1 LIMIT 1')
    .bind(codeHash)
    .first<{ challenge: string; expires_at: number; used_at: number | null }>();
  if (row === null || row.used_at !== null || row.expires_at <= now) throw invalidGrant();
  // Consume the code first (exactly once, also under concurrency); a wrong verifier burns it too.
  const consumed = await db
    .prepare('UPDATE login_handoffs SET used_at = ?1 WHERE code_hash = ?2 AND used_at IS NULL AND expires_at > ?1')
    .bind(now, codeHash)
    .run();
  if (consumed.meta.changes !== 1) throw invalidGrant();
  if (!timingSafeEqual(await s256(verifier), row.challenge)) throw invalidGrant();

  const sessionId = ulid(now);
  const refresh = randomToken();
  const expiresAt = now + SESSION_MAX_MS;
  await db.batch([
    db
      .prepare('DELETE FROM sessions WHERE (revoked_at IS NOT NULL AND revoked_at < ?1) OR expires_at < ?1')
      .bind(now - REFRESH_IDLE_MS),
    db
      .prepare(
        'INSERT INTO sessions (id, label, refresh_hash, key_jwk, created_at, last_used_at, expires_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5, ?6)',
      )
      .bind(sessionId, name, await sha256Hex(refresh), JSON.stringify(jwk), now, expiresAt),
  ]);
  return json(
    { session_id: sessionId, refresh_token: refresh, ...(await tokensFor(auth, db, sessionId, now, expiresAt)) },
    201,
  );
}

// ---------- 4. refresh

/** The exact text the browser signs for a refresh (method, path, session, time and the token it presents). */
export function refreshMessage(sessionId: string, timestamp: number, refreshToken: string): string {
  return `POST\n/v1/auth/refresh\n${sessionId}\n${timestamp}\n${refreshToken}`;
}

export async function refresh(body: unknown, auth: AuthConfig, db: D1Database): Promise<Response> {
  const o = strictObject(body, ['session_id', 'refresh_token', 'timestamp', 'signature'], 'body');
  const sessionId = o.session_id;
  if (typeof sessionId !== 'string' || !SESSION_ID.test(sessionId))
    throw new ApiError('invalid_request', 'session_id: ULID required');
  const token = token43(o, 'refresh_token');
  const timestamp = o.timestamp;
  if (typeof timestamp !== 'number' || !Number.isSafeInteger(timestamp))
    throw new ApiError('invalid_request', 'timestamp: integer (ms) required');
  const signature = o.signature;
  if (typeof signature !== 'string' || !/^[A-Za-z0-9_-]{86}$/.test(signature))
    throw new ApiError('invalid_request', 'signature: 86 base64url characters required');

  const now = Date.now();
  if (Math.abs(now - timestamp) > REFRESH_SKEW_MS) throw sessionEnded();
  const s = await db
    .prepare('SELECT refresh_hash, key_jwk, last_used_at, expires_at, revoked_at FROM sessions WHERE id = ?1 LIMIT 1')
    .bind(sessionId)
    .first<{
      refresh_hash: string;
      key_jwk: string;
      last_used_at: number;
      expires_at: number;
      revoked_at: number | null;
    }>();
  if (s === null || s.revoked_at !== null || s.expires_at <= now || s.last_used_at + REFRESH_IDLE_MS <= now)
    throw sessionEnded();
  const key = await importP256(JSON.parse(s.key_jwk) as JsonWebKey);
  if (key === null || !(await ecdsaVerify(key, refreshMessage(sessionId, timestamp, token), signature)))
    throw sessionEnded(); // without the browser's key nothing happens — not even a revocation

  const presented = await sha256Hex(token);
  const next = randomToken();
  const rotated = timingSafeEqual(presented, s.refresh_hash)
    ? await db
        .prepare(
          'UPDATE sessions SET refresh_hash = ?1, last_used_at = ?2 WHERE id = ?3 AND refresh_hash = ?4 AND revoked_at IS NULL',
        )
        .bind(await sha256Hex(next), now, sessionId, presented)
        .run()
    : null;
  if (rotated === null || rotated.meta.changes !== 1) {
    // A signed request with a token that is not the current one: an old (already rotated) token was replayed, or two
    // requests raced with the same token. Both are treated as theft: the session ends (AUTHENTICATION.md §5).
    await db
      .prepare('UPDATE sessions SET revoked_at = ?1 WHERE id = ?2 AND revoked_at IS NULL')
      .bind(now, sessionId)
      .run();
    throw sessionEnded();
  }
  return json({ refresh_token: next, ...(await tokensFor(auth, db, sessionId, now, s.expires_at)) });
}

// ---------- 5. logout and session management (owner only; called after requireOwner)

export async function revokeSession(db: D1Database, sessionId: string): Promise<boolean> {
  const r = await db
    .prepare('UPDATE sessions SET revoked_at = ?1 WHERE id = ?2 AND revoked_at IS NULL')
    .bind(Date.now(), sessionId)
    .run();
  return r.meta.changes === 1;
}

export async function listSessions(db: D1Database, current: string): Promise<Response> {
  const { results } = await db
    .prepare(
      'SELECT id, label, created_at, last_used_at, expires_at, revoked_at FROM sessions ORDER BY created_at DESC LIMIT ?1',
    )
    .bind(MAX_SESSIONS_LISTED)
    .all<{
      id: string;
      label: string;
      created_at: number;
      last_used_at: number;
      expires_at: number;
      revoked_at: number | null;
    }>();
  return json({ sessions: results.map((r) => ({ ...r, current: r.id === current })) });
}

export async function deleteSession(db: D1Database, id: string): Promise<Response> {
  const exists = await db.prepare('SELECT 1 AS x FROM sessions WHERE id = ?1 LIMIT 1').bind(id).first();
  if (exists === null) throw new ApiError('not_found', 'unknown session');
  await revokeSession(db, id);
  return new Response(null, { status: 204 });
}
