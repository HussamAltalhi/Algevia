// A strict mock of the Worker's sign-in API for the browser E2E (synthetic data only). It checks what the real Worker
// checks on the client's side of the protocol: PKCE (S256 of the verifier equals the challenge from start), a
// single-use hand-off code, bearer access tokens, and ECDSA P-256 signatures on every refresh made with the key from
// sign-in; a refresh token presented twice ends the session (as cloud/worker/src/signin.ts does).
import { createHash, createPublicKey, randomBytes, verify } from 'node:crypto';
import type { BrowserContext, Route } from '@playwright/test';

const b64url = (b: Buffer) => b.toString('base64url');
const s256 = (v: string) => b64url(createHash('sha256').update(v).digest());

interface Session {
  id: string;
  jwk: Record<string, unknown>;
  refresh: string;
  access: Set<string>;
  revoked: boolean;
}

export class MockApi {
  /** What GitHub decides for the next sign-in. */
  outcome: 'owner' | 'not_owner' | 'denied' | 'provider' = 'owner';
  /** Every API route answers 503 (cloud turned off on the server, or an outage). */
  down = false;
  readonly calls: { method: string; path: string; auth: string | null; body: string }[] = [];
  readonly sessions = new Map<string, Session>();
  readonly spentRefresh = new Set<string>();
  readonly problems: string[] = [];
  private challenge: string | null = null;
  private code: string | null = null;

  readonly api: string;
  readonly appUrl: string;
  constructor(api: string, appUrl: string) {
    this.api = api;
    this.appUrl = appUrl;
  }

  async install(context: BrowserContext) {
    await context.route(`${this.api}/**`, (route) => this.handle(route));
  }

  private send(route: Route, status: number, body?: unknown, extra: Record<string, string> = {}) {
    return route.fulfill({
      status,
      headers: {
        'Access-Control-Allow-Origin': new URL(this.appUrl).origin,
        'Access-Control-Allow-Methods': 'GET, POST, DELETE',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Cache-Control': 'no-store',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...extra,
      },
      body: body === undefined ? '' : JSON.stringify(body),
    });
  }

  private tokens(s: Session) {
    const access = 'a1.mock.' + b64url(randomBytes(24));
    s.access.add(access);
    s.refresh = b64url(randomBytes(32));
    const now = Date.now();
    return {
      access_token: access,
      access_expires_at: now + 15 * 60_000,
      refresh_token: s.refresh,
      refresh_expires_at: now + 30 * 86_400_000,
    };
  }

  private bearer(auth: string | null): Session | null {
    const token = /^Bearer (.+)$/.exec(auth ?? '')?.[1];
    for (const s of this.sessions.values()) if (!s.revoked && token && s.access.has(token)) return s;
    return null;
  }

  private async handle(route: Route) {
    const req = route.request();
    const url = new URL(req.url());
    const body = req.postData() ?? '';
    this.calls.push({ method: req.method(), path: url.pathname, auth: req.headers()['authorization'] ?? null, body });
    if (req.method() === 'OPTIONS') return this.send(route, 204);
    if (this.down) return this.send(route, 503, { error: { code: 'unavailable', message: 'x' } });
    if (req.headers()['cookie']) this.problems.push(`cookie sent to ${url.pathname}`);
    if (url.search.includes('a1.') || url.search.includes('refresh')) this.problems.push('credential in a URL');

    if (url.pathname === '/v1/auth/github/start' && req.method() === 'GET') {
      const c = url.searchParams.get('c') ?? '';
      if (!/^[A-Za-z0-9_-]{43}$/.test(c)) this.problems.push('start without a valid challenge');
      this.challenge = c;
      this.code = b64url(randomBytes(32));
      const fragment = this.outcome === 'owner' ? `login=${this.code}` : `cloud_error=${this.outcome}`;
      return route.fulfill({ status: 302, headers: { Location: `${this.appUrl}#/settings?${fragment}` } });
    }
    if (url.pathname === '/v1/auth/session' && req.method() === 'POST') {
      const b = JSON.parse(body) as {
        code: string;
        verifier: string;
        label: string;
        public_key: Record<string, unknown>;
      };
      const ok =
        this.code !== null &&
        b.code === this.code &&
        this.challenge !== null &&
        s256(b.verifier) === this.challenge &&
        b.public_key.kty === 'EC' &&
        b.public_key.crv === 'P-256' &&
        !('d' in b.public_key);
      this.code = null; // single use
      if (!ok) return this.send(route, 401, { error: { code: 'unauthenticated', message: 'sign-in code invalid' } });
      const s: Session = {
        id: b64url(randomBytes(13)),
        jwk: b.public_key,
        refresh: '',
        access: new Set(),
        revoked: false,
      };
      this.sessions.set(s.id, s);
      return this.send(route, 201, { session_id: s.id, ...this.tokens(s) });
    }
    if (url.pathname === '/v1/auth/refresh' && req.method() === 'POST') {
      const b = JSON.parse(body) as { session_id: string; refresh_token: string; timestamp: number; signature: string };
      const s = this.sessions.get(b.session_id);
      const message = `POST\n/v1/auth/refresh\n${b.session_id}\n${b.timestamp}\n${b.refresh_token}`;
      const signed =
        !!s &&
        verify(
          'sha256',
          Buffer.from(message),
          { key: createPublicKey({ key: s.jwk as never, format: 'jwk' }), dsaEncoding: 'ieee-p1363' },
          Buffer.from(b.signature, 'base64url'),
        );
      if (!s || !signed || s.revoked)
        return this.send(route, 401, { error: { code: 'unauthenticated', message: 'x' } });
      if (b.refresh_token !== s.refresh) {
        if (this.spentRefresh.has(b.refresh_token)) this.problems.push('a refresh token was presented twice');
        s.revoked = true;
        return this.send(route, 401, { error: { code: 'unauthenticated', message: 'x' } });
      }
      this.spentRefresh.add(b.refresh_token);
      return this.send(route, 200, this.tokens(s));
    }
    if (url.pathname === '/v1/sessions' && req.method() === 'GET') {
      const s = this.bearer(req.headers()['authorization'] ?? null);
      if (!s) return this.send(route, 401, { error: { code: 'unauthenticated', message: 'x' } });
      return this.send(route, 200, {
        sessions: [...this.sessions.values()].map((x) => ({
          id: x.id,
          label: 'mock',
          created_at: 0,
          last_used_at: 0,
          expires_at: 0,
          revoked_at: x.revoked ? 1 : null,
          current: x === s,
        })),
      });
    }
    if (url.pathname === '/v1/auth/logout' && req.method() === 'POST') {
      const s = this.bearer(req.headers()['authorization'] ?? null);
      if (!s) return this.send(route, 401, { error: { code: 'unauthenticated', message: 'x' } });
      s.revoked = true;
      return this.send(route, 204);
    }
    this.problems.push(`unexpected ${req.method()} ${url.pathname}`);
    return this.send(route, 404, { error: { code: 'not_found', message: 'x' } });
  }

  /** Ends every session on the "server" (e.g. revoked from another device or idle expiry). */
  revokeAll() {
    for (const s of this.sessions.values()) s.revoked = true;
  }
}
