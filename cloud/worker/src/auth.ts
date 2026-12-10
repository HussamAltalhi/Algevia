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

/** Returns the authenticated owner session or throws 401. */
export async function requireOwner(request: Request, db: D1Database, auth: AuthConfig | null): Promise<Principal> {
  const token = bearerToken(request);
  if (token === null || auth === null) throw unauthenticated();
  const now = Date.now();
  const claim = await verifyAccessToken(auth, token, now);
  if (claim === null) throw unauthenticated();
  const [session, epoch] = await db.batch<{ revoked_at: number | null; expires_at: number } | { value: number }>([
    db.prepare('SELECT revoked_at, expires_at FROM sessions WHERE id = ?1 LIMIT 1').bind(claim.sessionId),
    db.prepare("SELECT value FROM meta WHERE key = 'epoch' LIMIT 1"),
  ]);
  const s = session?.results[0] as { revoked_at: number | null; expires_at: number } | undefined;
  const e = epoch?.results[0] as { value: number } | undefined;
  if (s === undefined || s.revoked_at !== null || s.expires_at <= now) throw unauthenticated();
  if (e === undefined || e.value !== claim.epoch) throw unauthenticated();
  return { sessionId: claim.sessionId };
}
