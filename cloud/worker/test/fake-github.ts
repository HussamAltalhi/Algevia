// A fake GitHub for tests (no network, synthetic accounts). It behaves like GitHub's OAuth App web flow where it
// matters for security: codes are single-use and bound to client, redirect URI and PKCE challenge; the token endpoint
// needs the client secret; GET /user needs the token; token revocation needs Basic auth. Wired in as Miniflare's
// outbound service, so the Worker calls the real GitHub URLs and has no test-only switch.
import { createHash, randomBytes } from 'node:crypto';

export const TEST_CLIENT_ID = 'Ov23liSyntheticTest1';
export const TEST_CLIENT_SECRET = 'synthetic-client-secret-0123456789abcdef';
export const OWNER_ID = 1000001;
export const OTHER_ID = 2000002;

export type Failure = 'token_500' | 'token_no_token' | 'token_not_json' | 'user_500' | 'user_no_id' | 'network' | null;

const b64url = (b: Buffer) => b.toString('base64url');
const s256 = (v: string) => b64url(createHash('sha256').update(v).digest());

interface Grant {
  userId: number;
  clientId: string;
  redirectUri: string;
  challenge: string;
  used: boolean;
}

export class FakeGitHub {
  failure: Failure = null;
  readonly grants = new Map<string, Grant>();
  readonly tokens = new Map<string, number>();
  readonly revoked: string[] = [];
  readonly requests: { method: string; url: string; body: string }[] = [];

  /** The owner (or someone else) approves on GitHub's page: returns the callback path GitHub would redirect to. */
  approve(authorizeLocation: string, userId: number): { callback: string; code: string; state: string } {
    const u = new URL(authorizeLocation);
    if (u.origin + u.pathname !== 'https://github.com/login/oauth/authorize') throw new Error('not GitHub authorize');
    const p = u.searchParams;
    if (p.get('code_challenge_method') !== 'S256') throw new Error('PKCE S256 missing');
    const code = b64url(randomBytes(15));
    this.grants.set(code, {
      userId,
      clientId: p.get('client_id')!,
      redirectUri: p.get('redirect_uri')!,
      challenge: p.get('code_challenge')!,
      used: false,
    });
    const cb = new URL(p.get('redirect_uri')!);
    cb.searchParams.set('code', code);
    cb.searchParams.set('state', p.get('state')!);
    return { callback: cb.pathname + cb.search, code, state: p.get('state')! };
  }

  readonly handler = async (request: Request): Promise<Response> => {
    const body = request.method === 'GET' ? '' : await request.text();
    this.requests.push({ method: request.method, url: request.url, body });
    if (this.failure === 'network') throw new Error('simulated network failure');
    const url = new URL(request.url);
    if (url.href === 'https://github.com/login/oauth/access_token' && request.method === 'POST') {
      if (this.failure === 'token_500') return new Response('oops', { status: 500 });
      if (this.failure === 'token_not_json') return new Response('<html>', { status: 200 });
      const f = new URLSearchParams(body);
      const grant = this.grants.get(f.get('code') ?? '');
      const ok =
        grant !== undefined &&
        !grant.used &&
        f.get('client_id') === TEST_CLIENT_ID &&
        f.get('client_secret') === TEST_CLIENT_SECRET &&
        f.get('client_id') === grant.clientId &&
        f.get('redirect_uri') === grant.redirectUri &&
        s256(f.get('code_verifier') ?? '') === grant.challenge;
      if (grant) grant.used = true; // single use, even when the exchange fails
      if (!ok || this.failure === 'token_no_token')
        return Response.json({
          error: 'bad_verification_code',
          error_description: 'The code is incorrect or expired.',
        });
      const token = 'gho_' + b64url(randomBytes(27));
      this.tokens.set(token, grant.userId);
      return Response.json({ access_token: token, token_type: 'bearer', scope: '' });
    }
    if (url.href === 'https://api.github.com/user' && request.method === 'GET') {
      if (this.failure === 'user_500') return new Response('oops', { status: 500 });
      const token = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1] ?? '';
      const id = this.tokens.get(token);
      if (id === undefined || this.revoked.includes(token))
        return Response.json({ message: 'Bad credentials' }, { status: 401 });
      if (this.failure === 'user_no_id') return Response.json({ login: 'synthetic-user' });
      return Response.json({ id, login: `synthetic-${id}` });
    }
    if (url.href === `https://api.github.com/applications/${TEST_CLIENT_ID}/token` && request.method === 'DELETE') {
      const basic = 'Basic ' + Buffer.from(`${TEST_CLIENT_ID}:${TEST_CLIENT_SECRET}`).toString('base64');
      if (request.headers.get('Authorization') !== basic) return new Response(null, { status: 401 });
      const token = (JSON.parse(body) as { access_token: string }).access_token;
      this.revoked.push(token);
      return new Response(null, { status: 204 });
    }
    return new Response('unexpected request in test', { status: 599 });
  };
}
