// CL-003 owner sign-in, sessions and the owner check, end to end in the local workerd runtime with local D1 and a
// fake GitHub (synthetic ids and credentials only; docs/cloud/AUTHENTICATION.md, docs/cloud/API_DESIGN.md §3).
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { FakeGitHub, OTHER_ID, OWNER_ID, TEST_CLIENT_ID, TEST_CLIENT_SECRET } from './fake-github.ts';
import { APP_ORIGIN, APP_URL, TEST_ACCESS_KEY, startWorker, type Harness } from './support.ts';

const b64url = (b: Buffer | Uint8Array) => Buffer.from(b).toString('base64url');
const s256 = (v: string) => b64url(createHash('sha256').update(v).digest());
const manual = { redirect: 'manual' } as const;

/** A browser tab's sign-in state: only the PKCE verifier (D-56: no device key, nothing stored on the device). */
interface Browser {
  verifier: string;
}
interface Tokens {
  session_id: string;
  access_token: string;
  access_expires_at: number;
  refresh_token: string;
  refresh_expires_at: number;
}

async function newBrowser(): Promise<Browser> {
  return Promise.resolve({ verifier: b64url(randomBytes(32)) });
}

const gh = new FakeGitHub();
let w: Harness;
beforeAll(async () => {
  w = await startWorker({}, true, 'src/index.ts', gh.handler);
});
afterAll(async () => {
  await w.mf.dispose();
});
afterEach(() => {
  gh.failure = null;
});

const count = async (table: string) =>
  ((await w.db.prepare(`SELECT count(*) AS n FROM ${table}`).first<{ n: number }>())?.n ?? -1) as number;

function cookieOf(res: Response): string {
  const set = res.headers.get('set-cookie') ?? '';
  return set.split(';')[0]!;
}

/** Steps 1–2: start, GitHub approval by `userId`, callback. Returns the redirect to the app. */
async function throughGitHub(b: Browser, userId: number) {
  const start = await w.fetch(`/v1/auth/github/start?c=${s256(b.verifier)}`, manual);
  expect(start.status).toBe(302);
  const cookie = cookieOf(start);
  const approved = gh.approve(start.headers.get('location')!, userId);
  const cb = await w.fetch(approved.callback, { ...manual, headers: { Cookie: cookie } });
  return { start, cookie, approved, cb, location: cb.headers.get('location') ?? '' };
}

const handoffOf = (location: string) => /#\/settings\?login=([A-Za-z0-9_-]{43})$/.exec(location)?.[1] ?? null;

async function postJson(path: string, body: unknown, headers: Record<string, string> = {}) {
  return w.fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: APP_ORIGIN, ...headers },
    body: JSON.stringify(body),
  });
}

async function signIn(b?: Browser): Promise<{ b: Browser; t: Tokens }> {
  const browser = b ?? (await newBrowser());
  const { location } = await throughGitHub(browser, OWNER_ID);
  const res = await postJson('/v1/auth/session', {
    code: handoffOf(location),
    verifier: browser.verifier,
    label: 'Test browser',
  });
  expect(res.status).toBe(201);
  return { b: browser, t: (await res.json()) as Tokens };
}

const refreshWith = (sessionId: string, token: string) =>
  postJson('/v1/auth/refresh', { session_id: sessionId, refresh_token: token });

const authed = (token: string) => ({ headers: { Authorization: `Bearer ${token}`, Origin: APP_ORIGIN } });

/** An access token signed with the test key (to test expiry and epoch rules the server must enforce). */
function craftAccess(sessionId: string, exp: number, epoch: number, key = TEST_ACCESS_KEY) {
  const body = `a1.${sessionId}.${exp}.${epoch}`;
  return `${body}.${createHmac('sha256', Buffer.from(key, 'base64')).update(body).digest('base64url')}`;
}

describe('sign-in start (no database access)', () => {
  it('redirects to GitHub with PKCE S256, state, exact redirect URI, no scope and no sign-up offer', async () => {
    const b = await newBrowser();
    const res = await w.fetch(`/v1/auth/github/start?c=${s256(b.verifier)}`, manual);
    expect(res.status).toBe(302);
    const loc = new URL(res.headers.get('location')!);
    expect(loc.origin + loc.pathname).toBe('https://github.com/login/oauth/authorize');
    expect(loc.searchParams.get('client_id')).toBe(TEST_CLIENT_ID);
    expect(loc.searchParams.get('redirect_uri')).toBe('http://localhost/v1/auth/github/callback');
    expect(loc.searchParams.get('code_challenge_method')).toBe('S256');
    expect(loc.searchParams.get('code_challenge')).toMatch(/^[A-Za-z0-9_-]{43}$/);
    // GitHub's challenge is the Worker's own PKCE pair, not the browser's
    expect(loc.searchParams.get('code_challenge')).not.toBe(s256(b.verifier));
    expect(loc.searchParams.get('state')).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(loc.searchParams.get('allow_signup')).toBe('false');
    expect(loc.searchParams.has('scope')).toBe(false);
    const set = res.headers.get('set-cookie')!;
    expect(set).toMatch(/^__Host-oauth=[A-Za-z0-9_-]+; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=600$/);
    // the cookie is sealed: neither the state nor the browser challenge is readable in it
    expect(set).not.toContain(loc.searchParams.get('state')!);
    expect(set).not.toContain(s256(b.verifier));
    expect(await count('login_handoffs')).toBe(0);
  });

  it('rejects a missing, malformed or padded challenge and extra parameters', async () => {
    const c = s256('x'.repeat(43));
    for (const q of ['', '?c=short', `?c=${c}&c=${c}`, `?c=${c}&scope=repo`, `?c=${c.slice(0, 42)}+`]) {
      const res = await w.fetch(`/v1/auth/github/start${q}`, manual);
      expect(res.status, q).toBe(400);
      expect(res.headers.get('set-cookie'), q).toBeNull();
    }
  });
});

describe('sign-in callback', () => {
  it('owner: one hand-off code in the URL fragment, the GitHub token revoked and never exposed', async () => {
    const before = await count('login_handoffs');
    const { cb, location } = await throughGitHub(await newBrowser(), OWNER_ID);
    expect(cb.status).toBe(302);
    expect(location.startsWith(`${APP_URL}#/settings?login=`)).toBe(true);
    expect(handoffOf(location)).not.toBeNull();
    expect(cb.headers.get('set-cookie')).toMatch(/^__Host-oauth=; .*Max-Age=0$/);
    expect(await count('login_handoffs')).toBe(before + 1);
    const exchange = gh.requests.filter((r) => r.url.endsWith('/login/oauth/access_token')).at(-1)!;
    const form = new URLSearchParams(exchange.body);
    expect(form.get('code_verifier')).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(form.get('redirect_uri')).toBe('http://localhost/v1/auth/github/callback');
    const issued = [...gh.tokens.keys()].at(-1)!;
    expect(gh.revoked).toContain(issued);
    expect(location).not.toContain(issued);
    expect(w.logs.join('\n')).not.toContain(issued);
  });

  it('another GitHub account: not_owner, nothing written, its token revoked', async () => {
    const [h, s] = [await count('login_handoffs'), await count('sessions')];
    const { location } = await throughGitHub(await newBrowser(), OTHER_ID);
    expect(location).toBe(`${APP_URL}#/settings?cloud_error=not_owner`);
    expect(await count('login_handoffs')).toBe(h);
    expect(await count('sessions')).toBe(s);
    expect(gh.revoked).toContain([...gh.tokens.keys()].at(-1)!);
  });

  it('missing, altered, foreign or mismatched state: "state", and GitHub is never called', async () => {
    const b = await newBrowser();
    const start = await w.fetch(`/v1/auth/github/start?c=${s256(b.verifier)}`, manual);
    const cookie = cookieOf(start);
    const approved = gh.approve(start.headers.get('location')!, OWNER_ID);
    const altered = cookie.slice(0, -2) + (cookie.endsWith('AA') ? 'BB' : 'AA');
    const wrongState = approved.callback.replace(approved.state, b64url(randomBytes(32)));
    const calls = gh.requests.length;
    for (const [what, path, c] of [
      ['no cookie', approved.callback, ''],
      ['altered cookie', approved.callback, altered],
      ['wrong state', wrongState, cookie],
      ['no state', approved.callback.replace(/&state=[^&]+/, ''), cookie],
    ] as const) {
      const res = await w.fetch(path, { ...manual, headers: c ? { Cookie: c } : {} });
      expect(res.headers.get('location'), what).toBe(`${APP_URL}#/settings?cloud_error=state`);
    }
    expect(gh.requests.length).toBe(calls);
  });

  it('a cookie sealed with another STATE_KEY is rejected (keys are not interchangeable)', async () => {
    const other = await startWorker(
      { STATE_KEY: randomBytes(32).toString('base64') },
      true,
      'src/index.ts',
      gh.handler,
    );
    try {
      const b = await newBrowser();
      const start = await other.fetch(`/v1/auth/github/start?c=${s256(b.verifier)}`, manual);
      const approved = gh.approve(start.headers.get('location')!, OWNER_ID);
      const res = await w.fetch(approved.callback, { ...manual, headers: { Cookie: cookieOf(start) } });
      expect(res.headers.get('location')).toBe(`${APP_URL}#/settings?cloud_error=state`);
    } finally {
      await other.mf.dispose();
    }
  });

  it('replay: the same callback twice fails; a second code for the same state cannot create a second hand-off', async () => {
    const b = await newBrowser();
    const { start, cookie, approved, location } = await throughGitHub(b, OWNER_ID);
    expect(handoffOf(location)).not.toBeNull();
    const n = await count('login_handoffs');
    const again = await w.fetch(approved.callback, { ...manual, headers: { Cookie: cookie } });
    expect(again.headers.get('location')).toBe(`${APP_URL}#/settings?cloud_error=provider`); // GitHub: code used
    const second = gh.approve(start.headers.get('location')!, OWNER_ID); // same state, a fresh code
    const third = await w.fetch(second.callback, { ...manual, headers: { Cookie: cookie } });
    expect(third.headers.get('location')).toBe(`${APP_URL}#/settings?cloud_error=state`); // state_hash is UNIQUE
    expect(await count('login_handoffs')).toBe(n);
  });

  it('the owner declines on GitHub: "denied"', async () => {
    const b = await newBrowser();
    const start = await w.fetch(`/v1/auth/github/start?c=${s256(b.verifier)}`, manual);
    const state = new URL(start.headers.get('location')!).searchParams.get('state')!;
    const res = await w.fetch(`/v1/auth/github/callback?error=access_denied&state=${state}`, {
      ...manual,
      headers: { Cookie: cookieOf(start) },
    });
    expect(res.headers.get('location')).toBe(`${APP_URL}#/settings?cloud_error=denied`);
  });

  it('GitHub failures (5xx, no token, not JSON, no id, network): "provider", nothing written', async () => {
    const n = await count('login_handoffs');
    for (const f of ['token_500', 'token_no_token', 'token_not_json', 'user_500', 'user_no_id', 'network'] as const) {
      const b = await newBrowser();
      const start = await w.fetch(`/v1/auth/github/start?c=${s256(b.verifier)}`, manual);
      const approved = gh.approve(start.headers.get('location')!, OWNER_ID);
      gh.failure = f;
      const res = await w.fetch(approved.callback, { ...manual, headers: { Cookie: cookieOf(start) } });
      gh.failure = null;
      expect(res.status, f).toBe(302);
      expect(res.headers.get('location'), f).toBe(`${APP_URL}#/settings?cloud_error=provider`);
    }
    expect(await count('login_handoffs')).toBe(n);
  });
});

describe('hand-off → session', () => {
  it('creates a session bound to the browser that started sign-in; tokens have the documented shape', async () => {
    const { t } = await signIn();
    expect(t.session_id).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(t.access_token).toMatch(/^a1\.[0-9A-Z]{26}\.\d{13}\.\d+\.[A-Za-z0-9_-]{43}$/);
    expect(t.refresh_token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(t.access_expires_at - Date.now()).toBeGreaterThan(14 * 60_000);
    // workerd keeps its own clock (it advances with I/O), so it can be a few ms ahead of this process: allow 1 s
    expect(t.access_expires_at - Date.now()).toBeLessThanOrEqual(15 * 60_000 + 1_000);
    // short limits for a session that lives only in a tab's memory (D-56): 4 h idle, 12 h absolute
    expect(t.refresh_expires_at - Date.now()).toBeLessThanOrEqual(4 * 3_600_000 + 1_000);
    expect(t.refresh_expires_at - Date.now()).toBeGreaterThan(4 * 3_600_000 - 60_000);
    const row = await w.db
      .prepare('SELECT * FROM sessions WHERE id = ?1')
      .bind(t.session_id)
      .first<Record<string, unknown>>();
    expect(row!.refresh_hash).toBe(createHash('sha256').update(t.refresh_token).digest('hex')); // only the hash
    expect(row!.prev_refresh_hash).toBeNull();
    expect((row!.expires_at as number) - (row!.created_at as number)).toBe(12 * 3_600_000);
    expect(Object.keys(row!).sort()).toEqual([
      'created_at',
      'expires_at',
      'id',
      'label',
      'last_used_at',
      'prev_refresh_hash',
      'refresh_hash',
      'revoked_at',
    ]); // no device key or other device data on the server
    const list = await w.fetch('/v1/sessions', authed(t.access_token));
    expect(list.status).toBe(200);
    const body = (await list.json()) as { sessions: { id: string; current: boolean }[] };
    expect(body.sessions.find((s) => s.id === t.session_id)?.current).toBe(true);
  });

  it('a wrong verifier burns the code; a used, unknown or expired code is refused (login CSRF, code theft)', async () => {
    const a = await newBrowser();
    const attacker = await newBrowser();
    const code = handoffOf((await throughGitHub(a, OWNER_ID)).location)!;
    const body = (v: string) => ({ code, verifier: v, label: 'x' });
    expect((await postJson('/v1/auth/session', body(attacker.verifier))).status).toBe(401);
    expect((await postJson('/v1/auth/session', body(a.verifier))).status).toBe(401); // burnt
    const code2 = handoffOf((await throughGitHub(a, OWNER_ID)).location)!;
    const ok = { code: code2, verifier: a.verifier, label: 'x' };
    expect((await postJson('/v1/auth/session', ok)).status).toBe(201);
    expect((await postJson('/v1/auth/session', ok)).status).toBe(401); // used
    const code3 = handoffOf((await throughGitHub(a, OWNER_ID)).location)!;
    await w.db
      .prepare('UPDATE login_handoffs SET expires_at = created_at + 1 WHERE code_hash = ?1')
      .bind(createHash('sha256').update(code3).digest('hex'))
      .run();
    expect((await postJson('/v1/auth/session', { ...ok, code: code3 })).status).toBe(401); // expired
    expect((await postJson('/v1/auth/session', { ...ok, code: b64url(randomBytes(32)) })).status).toBe(401);
  });

  it('two requests racing with one code: exactly one session', async () => {
    const a = await newBrowser();
    const code = handoffOf((await throughGitHub(a, OWNER_ID)).location)!;
    const body = { code, verifier: a.verifier, label: 'race' };
    const results = await Promise.all([postJson('/v1/auth/session', body), postJson('/v1/auth/session', body)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 401]);
  });

  it('strict input: unknown fields (including the retired public_key), bad label, wrong type, oversized body', async () => {
    const a = await newBrowser();
    const base = { code: b64url(randomBytes(32)), verifier: a.verifier, label: 'x' };
    const cases: [unknown, number][] = [
      [{ ...base, owner_id: OWNER_ID }, 400],
      [{ ...base, public_key: { kty: 'EC', crv: 'P-256' } }, 400], // the CL-003 field is no longer accepted
      [{ ...base, label: 'bad\u0000label' }, 400],
      [{ ...base, label: 'x'.repeat(61) }, 400],
      [{ ...base, verifier: 'short' }, 400],
      [[], 400],
    ];
    for (const [body, status] of cases)
      expect((await postJson('/v1/auth/session', body)).status, JSON.stringify(body).slice(0, 80)).toBe(status);
    expect((await postJson('/v1/auth/session', { ...base, label: 'x'.repeat(5000) })).status).toBe(413);
    const res = await w.fetch('/v1/auth/session', { method: 'POST', body: JSON.stringify(base) });
    expect(res.status).toBe(415);
  });
});

/** Changes one base64url character: by default to a different value; with `bits` only those low bits (padding bits in the
 * last character of a 32-byte value, so the decoded bytes stay the same). */
function flip(text: string, at: number, bits = 32): string {
  const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  return text.slice(0, at) + ABC[ABC.indexOf(text[at]!) ^ bits] + text.slice(at + 1);
}

describe('the owner check on private routes', () => {
  it('rejects malformed, forged, re-signed, expired, far-future and old-epoch tokens', async () => {
    const { t } = await signIn();
    const [, sid, exp, epoch, sig] = t.access_token.split('.');
    const otherKey = randomBytes(32).toString('base64');
    const now = Date.now();
    const bad = [
      `a1.${sid}.${exp}.${epoch}.${flip(sig!, 10)}`, // signature altered (a data character)
      `a1.${sid}.${exp}.${epoch}.${flip(sig!, sig!.length - 1, 1)}`, // same bytes, non-canonical last character
      `a1.01JF5N7M3H8Q2R4T6V8X0Z2B4D.${exp}.${epoch}.${sig}`, // another session id, same signature
      `a1.${sid}.${Number(exp) + 1}.${epoch}.${sig}`, // expiry stretched
      craftAccess(sid!, now + 60_000, Number(epoch), otherKey), // signed with another key
      craftAccess(sid!, now - 1, Number(epoch)), // expired
      craftAccess(sid!, now + 60 * 60_000, Number(epoch)), // longer than 15 minutes (+ skew)
      craftAccess(sid!, now + 60_000, Number(epoch) + 1), // a future epoch
      craftAccess(sid!, now + 60_000, Number(epoch) - 1), // an older epoch
      `a2.${sid}.${exp}.${epoch}.${sig}`,
      'not-a-token',
      '',
    ];
    for (const token of bad) {
      const res = await w.fetch('/v1/sessions', authed(token));
      expect(res.status, token.slice(0, 40)).toBe(401);
    }
    expect((await w.fetch('/v1/sessions', authed(craftAccess(sid!, now + 60_000, Number(epoch))))).status).toBe(200);
  });

  it('a restore (new epoch) ends every access token at once', async () => {
    const { t } = await signIn();
    expect((await w.fetch('/v1/sessions', authed(t.access_token))).status).toBe(200);
    await w.db.prepare("UPDATE meta SET value = value + 1 WHERE key = 'epoch'").run();
    expect((await w.fetch('/v1/sessions', authed(t.access_token))).status).toBe(401);
  });

  it('spoofed identity headers, cookies and query parameters grant nothing', async () => {
    const spoofs: Record<string, string>[] = [
      { 'X-GitHub-User-Id': String(OWNER_ID) },
      { 'X-Owner-Id': String(OWNER_ID), 'X-Forwarded-User': 'owner' },
      { 'Cf-Access-Authenticated-User-Email': 'owner@example.test' },
      { Cookie: '__Host-oauth=anything; session=1' },
      { Authorization: `Basic ${Buffer.from(`${TEST_CLIENT_ID}:${TEST_CLIENT_SECRET}`).toString('base64')}` },
      { Authorization: `token ${OWNER_ID}` },
    ];
    for (const headers of spoofs)
      for (const path of ['/v1/sessions', `/v1/sessions?owner=${OWNER_ID}`]) {
        const res = await w.fetch(path, { headers: { Origin: APP_ORIGIN, ...headers } });
        expect(res.status, JSON.stringify(headers)).toBe(401);
        expect(res.headers.get('www-authenticate')).toBe('Bearer realm="algevia"');
      }
  });
});

describe('refresh (rotating token, reuse detection; D-56)', () => {
  it('rotates: the new pair works, the old refresh token is spent', async () => {
    const { t } = await signIn();
    const res = await refreshWith(t.session_id, t.refresh_token);
    expect(res.status).toBe(200);
    const next = (await res.json()) as Tokens;
    expect(next.refresh_token).not.toBe(t.refresh_token);
    expect((await w.fetch('/v1/sessions', authed(next.access_token))).status).toBe(200);
    const row = await w.db
      .prepare('SELECT refresh_hash, prev_refresh_hash FROM sessions WHERE id = ?1')
      .bind(t.session_id)
      .first<{ refresh_hash: string; prev_refresh_hash: string }>();
    const hash = (v: string) => createHash('sha256').update(v).digest('hex');
    expect(row).toEqual({ refresh_hash: hash(next.refresh_token), prev_refresh_hash: hash(t.refresh_token) });
  });

  it('token theft and replay: the previous (already rotated) token revokes the session at once — even its live access token', async () => {
    const { t } = await signIn();
    const next = (await (await refreshWith(t.session_id, t.refresh_token)).json()) as Tokens;
    expect((await refreshWith(t.session_id, t.refresh_token)).status).toBe(401); // replay of the old one
    expect((await w.fetch('/v1/sessions', authed(next.access_token))).status).toBe(401);
    expect((await refreshWith(t.session_id, next.refresh_token)).status).toBe(401); // the thief's copy is dead too
  });

  it("a thief who uses a stolen token first: the owner's next refresh is a reuse and ends the session for both", async () => {
    const { t } = await signIn();
    const thief = (await (await refreshWith(t.session_id, t.refresh_token)).json()) as Tokens;
    expect((await refreshWith(t.session_id, t.refresh_token)).status).toBe(401); // the owner's tab, same token
    expect((await w.fetch('/v1/sessions', authed(thief.access_token))).status).toBe(401);
    expect((await refreshWith(t.session_id, thief.refresh_token)).status).toBe(401);
  });

  it('two refreshes racing with one token: one wins, the session then ends (theft rule; the app serialises refreshes)', async () => {
    const { t } = await signIn();
    const results = await Promise.all([
      refreshWith(t.session_id, t.refresh_token),
      refreshWith(t.session_id, t.refresh_token),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
  });

  it('guesses do nothing: a wrong token, another session id or malformed input → 401/400 and no revocation', async () => {
    const { t } = await signIn();
    expect((await refreshWith(t.session_id, b64url(randomBytes(32)))).status).toBe(401); // a guess
    expect((await refreshWith('01JF5N7M3H8Q2R4T6V8X0Z2B4D', t.refresh_token)).status).toBe(401);
    for (const body of [
      { session_id: t.session_id, refresh_token: 'short' },
      { session_id: 'x', refresh_token: t.refresh_token },
      { session_id: t.session_id, refresh_token: t.refresh_token, signature: b64url(Buffer.alloc(64)) },
      { session_id: t.session_id, refresh_token: t.refresh_token, timestamp: Date.now() },
    ])
      expect((await postJson('/v1/auth/refresh', body)).status).toBe(400);
    // none of that ended the session (a session id is not secret: it is inside every access token)
    expect((await refreshWith(t.session_id, t.refresh_token)).status).toBe(200);
  });

  it('idle (4 hours) and absolute (12 hours) limits end the session', async () => {
    const one = await signIn();
    await w.db
      .prepare('UPDATE sessions SET last_used_at = ?1 WHERE id = ?2')
      .bind(Date.now() - 4 * 3_600_000 - 1_000, one.t.session_id)
      .run();
    expect((await refreshWith(one.t.session_id, one.t.refresh_token)).status).toBe(401);
    const two = await signIn();
    await w.db
      .prepare('UPDATE sessions SET created_at = ?1, expires_at = ?2 WHERE id = ?3')
      .bind(Date.now() - 13 * 3_600_000, Date.now() - 1, two.t.session_id)
      .run();
    expect((await refreshWith(two.t.session_id, two.t.refresh_token)).status).toBe(401);
    expect((await w.fetch('/v1/sessions', authed(two.t.access_token))).status).toBe(401);
    // a refresh never extends the absolute limit
    const three = await signIn();
    const r = (await (await refreshWith(three.t.session_id, three.t.refresh_token)).json()) as Tokens;
    const row = await w.db
      .prepare('SELECT created_at, expires_at FROM sessions WHERE id = ?1')
      .bind(three.t.session_id)
      .first<{ created_at: number; expires_at: number }>();
    expect(row!.expires_at - row!.created_at).toBe(12 * 3_600_000);
    expect(r.refresh_expires_at).toBeLessThanOrEqual(row!.expires_at);
  });
});

describe('logout and session management', () => {
  it('logout revokes the session at once: access token and refresh both stop', async () => {
    const { t } = await signIn();
    const out = await w.fetch('/v1/auth/logout', { method: 'POST', ...authed(t.access_token) });
    expect(out.status).toBe(204);
    expect((await w.fetch('/v1/sessions', authed(t.access_token))).status).toBe(401);
    expect((await refreshWith(t.session_id, t.refresh_token)).status).toBe(401);
    expect((await w.fetch('/v1/auth/logout', { method: 'POST', ...authed(t.access_token) })).status).toBe(401);
  });

  it('revoking another listed session ends it; unknown ids are 404; listing is bounded', async () => {
    const mine = await signIn();
    const other = await signIn();
    const del = await w.fetch(`/v1/sessions/${other.t.session_id}`, {
      method: 'DELETE',
      ...authed(mine.t.access_token),
    });
    expect(del.status).toBe(204);
    expect((await w.fetch('/v1/sessions', authed(other.t.access_token))).status).toBe(401);
    expect((await w.fetch('/v1/sessions', authed(mine.t.access_token))).status).toBe(200);
    const unknown = await w.fetch('/v1/sessions/01JF5N7M3H8Q2R4T6V8X0Z2B4D', {
      method: 'DELETE',
      ...authed(mine.t.access_token),
    });
    expect(unknown.status).toBe(404);
    const list = (await (await w.fetch('/v1/sessions', authed(mine.t.access_token))).json()) as {
      sessions: unknown[];
    };
    expect(list.sessions.length).toBeLessThanOrEqual(50);
  });
});

describe('CORS and CSRF for the sign-in endpoints', () => {
  it('preflight and responses allow only the app origin; no credentials mode', async () => {
    for (const path of ['/v1/auth/session', '/v1/auth/refresh', '/v1/auth/logout', '/v1/sessions']) {
      const ok = await w.fetch(path, {
        method: 'OPTIONS',
        headers: { Origin: APP_ORIGIN, 'Access-Control-Request-Method': 'POST' },
      });
      expect(ok.headers.get('access-control-allow-origin')).toBe(APP_ORIGIN);
      expect(ok.headers.get('access-control-allow-credentials')).toBeNull();
      const evil = await w.fetch(path, {
        method: 'OPTIONS',
        headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' },
      });
      expect(evil.headers.get('access-control-allow-origin')).toBeNull();
      expect(evil.headers.get('access-control-allow-methods')).toBeNull();
    }
    const fromEvil = await postJson('/v1/auth/session', {}, { Origin: 'https://evil.example' });
    expect(fromEvil.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('a forged callback without the browser cookie writes nothing (login CSRF)', async () => {
    const n = await count('login_handoffs');
    const b = await newBrowser();
    const start = await w.fetch(`/v1/auth/github/start?c=${s256(b.verifier)}`, manual);
    const approved = gh.approve(start.headers.get('location')!, OWNER_ID); // the attacker's own approval
    const res = await w.fetch(approved.callback, manual); // delivered to a victim browser without the cookie
    expect(res.headers.get('location')).toBe(`${APP_URL}#/settings?cloud_error=state`);
    expect(await count('login_handoffs')).toBe(n);
  });
});

describe('no credential leaks', () => {
  it('logs carry route, method, status, code and duration only — never tokens, codes, state or GitHub data', async () => {
    const { b, t } = await signIn();
    const next = (await (await refreshWith(t.session_id, t.refresh_token)).json()) as Tokens;
    await w.fetch('/v1/auth/logout', { method: 'POST', ...authed(next.access_token) });
    const all = w.logs.join('\n');
    for (const secret of [
      t.access_token,
      t.refresh_token,
      next.refresh_token,
      b.verifier,
      TEST_CLIENT_SECRET,
      String(OWNER_ID),
      ...gh.tokens.keys(),
      ...[...gh.grants.keys()],
    ])
      expect(all.includes(secret), secret.slice(0, 12)).toBe(false);
    for (const line of w.logs) {
      const o = JSON.parse(line) as Record<string, unknown>;
      expect(Object.keys(o).every((k) => ['route', 'method', 'status', 'code', 'ms'].includes(k))).toBe(true);
    }
  });

  it('error bodies never echo request data', async () => {
    const marker = 'MARKER-' + b64url(randomBytes(9));
    const res = await postJson('/v1/auth/session', { code: marker, verifier: marker, label: marker });
    expect(res.status).toBe(400);
    expect(await res.text()).not.toContain(marker);
  });
});
