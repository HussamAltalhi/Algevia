// Owner authentication (CL-003, docs/cloud/AUTHENTICATION.md §5).
//
// Access token: "a1.<session id>.<expiry ms>.<epoch>.<HMAC-SHA-256>" with the ACCESS_KEY secret, valid 15 minutes,
// held in the browser's memory only. Every private request: (1) the HMAC and expiry are checked without touching D1 —
// a forged or malformed token never reaches the database; (2) one read batch confirms the session still exists, is
// not revoked or past its absolute limit, and that the token's epoch is the current one. So sign-out, session
// revocation and a restore (new epoch) take effect at once instead of after 15 minutes (D-54).
// Nothing a client sends about identity is trusted: there is no identity header, no user id parameter and no bypass.
import { ACCESS_TTL_MS, MAX_CLOCK_SKEW_MS, type AuthConfig } from './config.ts';
import { hmacKey, hmacSign, hmacVerify } from './crypto.ts';
import { ApiError } from './http.ts';

export interface Principal {
  sessionId: string;
}

const BEARER = /^Bearer ([A-Za-z0-9._~+/-]+=*)$/;
const ACCESS = /^a1\.([0-9A-HJKMNP-TV-Z]{26})\.(\d{13})\.(\d{1,15})\.([A-Za-z0-9_-]{43})$/;

/** Extracts a syntactically valid bearer token, or null. Never logs or echoes the token. */
export function bearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization');
  if (header === null || header.length > 2048) return null;
  const m = BEARER.exec(header);
  return m ? m[1]! : null;
}

const keys = new WeakMap<Uint8Array, Promise<CryptoKey>>();
function accessKey(auth: AuthConfig): Promise<CryptoKey> {
  let k = keys.get(auth.accessKey);
  if (k === undefined) {
    k = hmacKey(auth.accessKey);
    keys.set(auth.accessKey, k);
  }
  return k;
}

export async function issueAccessToken(
  auth: AuthConfig,
  sessionId: string,
  epoch: number,
  now: number,
): Promise<{ token: string; expiresAt: number }> {
  const expiresAt = now + ACCESS_TTL_MS;
  const body = `a1.${sessionId}.${expiresAt}.${epoch}`;
  return { token: `${body}.${await hmacSign(await accessKey(auth), body)}`, expiresAt };
}

/** Checks signature and expiry only (no D1). */
export async function verifyAccessToken(
  auth: AuthConfig,
  token: string,
  now: number,
): Promise<{ sessionId: string; epoch: number } | null> {
  const m = ACCESS.exec(token);
  if (m === null) return null;
  const [, sessionId, exp, epoch, sig] = m as unknown as [string, string, string, string, string];
  if (!(await hmacVerify(await accessKey(auth), `a1.${sessionId}.${exp}.${epoch}`, sig))) return null;
  const expiresAt = Number(exp);
  if (expiresAt <= now || expiresAt > now + ACCESS_TTL_MS + MAX_CLOCK_SKEW_MS) return null;
  return { sessionId, epoch: Number(epoch) };
}

const unauthenticated = () =>
  new ApiError('unauthenticated', 'a valid access token is required', { 'WWW-Authenticate': 'Bearer realm="algevia"' });

/**
 * The owner check in two steps, so a route can run step 2 inside its own first D1 batch (one round trip instead of
 * two; each D1 round trip costs about 1.5–2.5 ms of Worker CPU on Cloudflare, D-59):
 *  1. `verifyOwnerToken` — bearer syntax, HMAC and expiry, without D1. A forged or expired token stops here.
 *  2. `statements` must be the FIRST statements of the request's first batch, and `check(results)` must run on that
 *     batch's results before anything else in it is used. It confirms the session exists, is not revoked or past its
 *     absolute limit, and that the token's epoch is current — in the same transaction as the route's reads.
 * If the route fails before its first batch (invalid body or query), the router runs step 2 on its own before
 * answering, so a revoked or old-epoch token always gets 401, never a validation error (`checked`).
 * Nothing is cached between requests: every private request re-reads the session row.
 */
export interface OwnerCheck {
  statements: [D1PreparedStatement, D1PreparedStatement];
  check: (results: D1Result[]) => Principal;
  readonly checked: boolean;
}

export async function verifyOwnerToken(request: Request, db: D1Database, auth: AuthConfig | null): Promise<OwnerCheck> {
  const token = bearerToken(request);
  if (token === null || auth === null) throw unauthenticated();
  const now = Date.now();
  const claim = await verifyAccessToken(auth, token, now);
  if (claim === null) throw unauthenticated();
  let checked = false;
  return {
    get checked() {
      return checked;
    },
    statements: [
      db.prepare('SELECT revoked_at, expires_at FROM sessions WHERE id = ?1 LIMIT 1').bind(claim.sessionId),
      db.prepare("SELECT value FROM meta WHERE key = 'epoch' LIMIT 1"),
    ],
    check: ([session, epoch]) => {
      checked = true;
      const s = session?.results[0] as { revoked_at: number | null; expires_at: number } | undefined;
      const e = epoch?.results[0] as { value: number } | undefined;
      if (s === undefined || s.revoked_at !== null || s.expires_at <= now) throw unauthenticated();
      if (e === undefined || e.value !== claim.epoch) throw unauthenticated();
      return { sessionId: claim.sessionId };
    },
  };
}

/** Returns the authenticated owner session or throws 401 (both steps, the second in a batch of its own). */
export async function requireOwner(request: Request, db: D1Database, auth: AuthConfig | null): Promise<Principal> {
  const owner = await verifyOwnerToken(request, db, auth);
  return owner.check(await db.batch(owner.statements));
}
