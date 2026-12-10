// HTTP behaviour of the Worker in the local workerd runtime (Miniflare) with an in-memory local D1.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MAX_BODY_BYTES } from '../src/config.ts';
import { APP_ORIGIN, TEST_STATE_KEY, startWorker, type Harness } from './support.ts';

const SECURITY = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'referrer-policy': 'no-referrer',
  vary: 'Origin',
};

function expectSecurityHeaders(res: Response) {
  for (const [k, v] of Object.entries(SECURITY)) expect(res.headers.get(k), k).toBe(v);
  expect(res.headers.get('access-control-allow-credentials')).toBeNull();
}

async function errorCode(res: Response): Promise<string> {
  const body = (await res.json()) as { error: { code: string; message: string } };
  return body.error.code;
}

/** Synthetic token-shaped value; no real credential exists in CL-002. */
const FAKE_TOKEN = 'synthetic.test-token.' + 'x'.repeat(40);
const PRIVATE: [string, string][] = [
  ['POST', '/v1/sync/push'],
  ['GET', '/v1/sync/changes?since=0'],
  ['GET', '/v1/sessions'],
  ['DELETE', '/v1/sessions/01JF5N7M3H8Q2R4T6V8X0Z2B4D'],
  ['POST', '/v1/auth/logout'],
];

describe('cloud on (local test configuration)', () => {
  let w: Harness;
  beforeAll(async () => {
    w = await startWorker({ CLOUD_MODE: 'on' });
  });
  afterAll(async () => {
    await w.mf.dispose();
  });

  it('health answers without a database query and reports versions and mode', async () => {
    const res = await w.fetch('/v1/health', { headers: { Origin: APP_ORIGIN } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, api: 1, schema: 4, mode: 'on' });
    expectSecurityHeaders(res);
    expect(res.headers.get('access-control-allow-origin')).toBe(APP_ORIGIN);
    expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8');
  });

  it('gives CORS only to the exact app origin', async () => {
    for (const origin of [
      'https://evil.example',
      'https://hussamaltalhi.github.io.evil.example',
      'http://hussamaltalhi.github.io',
      'null',
    ]) {
      const res = await w.fetch('/v1/health', { headers: { Origin: origin } });
      expect(res.status).toBe(200);
      expect(res.headers.get('access-control-allow-origin'), origin).toBeNull();
      expectSecurityHeaders(res);
    }
    const none = await w.fetch('/v1/health');
    expect(none.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('answers preflight with the allowed methods and headers for the app origin only', async () => {
    const ok = await w.fetch('/v1/sync/push', {
      method: 'OPTIONS',
      headers: { Origin: APP_ORIGIN, 'Access-Control-Request-Method': 'POST' },
    });
    expect(ok.status).toBe(204);
    expect(ok.headers.get('access-control-allow-origin')).toBe(APP_ORIGIN);
    expect(ok.headers.get('access-control-allow-methods')).toBe('GET, POST, DELETE');
    expect(ok.headers.get('access-control-allow-headers')).toBe('Authorization, Content-Type');
    expect(ok.headers.get('access-control-max-age')).toBe('600');
    expectSecurityHeaders(ok);
    const forged = await w.fetch('/v1/sync/push', {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' },
    });
    expect(forged.status).toBe(204);
    expect(forged.headers.get('access-control-allow-origin')).toBeNull();
    expect(forged.headers.get('access-control-allow-methods')).toBeNull();
  });

  it('returns 404 for unknown routes and 405 with Allow for a wrong method', async () => {
    for (const path of [
      '/',
      '/v1',
      '/v1/health/',
      '/v2/health',
      '/v1/admin',
      '/v1/sessions/not-an-id',
      '/v1/auth/github', // CL-003 registers only start and callback below it
      '/v1/auth/github/start/',
      '/v1/debug',
      '/v1/users',
      '/v1/register',
    ]) {
      const res = await w.fetch(path);
      expect(res.status, path).toBe(404);
      expect(await errorCode(res)).toBe('not_found');
      expectSecurityHeaders(res);
    }
    const res = await w.fetch('/v1/health', { method: 'POST' });
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('GET');
    expect(await errorCode(res)).toBe('method_not_allowed');
  });

  it('denies every private route with 401 whatever the request carries (default deny until CL-003)', async () => {
    const variants: Record<string, string>[] = [
      {},
      { Authorization: '' },
      { Authorization: 'Bearer' },
      { Authorization: 'Bearer ' },
      { Authorization: `Basic ${btoa('owner:password')}` },
      { Authorization: `Bearer ${FAKE_TOKEN}` },
      { Authorization: `Bearer ${FAKE_TOKEN}`, Origin: APP_ORIGIN },
      { Authorization: `Bearer ${FAKE_TOKEN}`, Origin: 'https://evil.example' },
      { Authorization: `Bearer ${'a'.repeat(5000)}` },
    ];
    for (const [method, path] of PRIVATE)
      for (const headers of variants) {
        const res = await w.fetch(path, { method, headers });
        expect(res.status, `${method} ${path} ${JSON.stringify(Object.keys(headers))}`).toBe(401);
        expect(await errorCode(res)).toBe('unauthenticated');
        expect(res.headers.get('www-authenticate')).toBe('Bearer realm="algevia"');
        expectSecurityHeaders(res);
      }
  });

  it('checks the owner before reading the body: oversized, malformed or non-JSON bodies still get 401', async () => {
    const bodies: [string, string][] = [
      ['application/json', 'x'.repeat(MAX_BODY_BYTES + 1)],
      ['application/json', '{"device_id":'],
      ['text/plain', 'hello'],
      ['application/json', JSON.stringify({ device_id: "'); DROP TABLE meta; --", epoch: 1, mutations: [] })],
    ];
    for (const [type, body] of bodies) {
      const res = await w.fetch('/v1/sync/push', {
        method: 'POST',
        headers: { 'Content-Type': type, Authorization: `Bearer ${FAKE_TOKEN}` },
        body,
      });
      expect(res.status).toBe(401);
    }
  });

  it('writes nothing to D1 for any of the requests above', async () => {
    const { results } = await w.db.prepare('SELECT key, value FROM meta ORDER BY key').all();
    expect(results).toEqual([
      { key: 'epoch', value: 1 },
      { key: 'horizon_rev', value: 0 },
      { key: 'horizon_time', value: 0 },
      { key: 'rev', value: 0 },
    ]);
    const tables = await w.db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'meta'").all();
    expect(tables.results).toHaveLength(1);
  });

  it('logs one line per request with route, status and code — never tokens, paths with ids, queries or bodies', async () => {
    await new Promise((r) => setTimeout(r, 200)); // let the runtime flush its stdout
    const lines = w.logs.filter((l) => l.startsWith('{'));
    expect(lines.length).toBeGreaterThan(50);
    const all = w.logs.join('\n');
    for (const secret of [
      FAKE_TOKEN,
      'owner:password',
      btoa('owner:password'),
      'DROP TABLE',
      '01JF5N7M3H8Q2R4T6V8X0Z2B4D',
      'since=0',
    ])
      expect(all, secret).not.toContain(secret);
    const parsed = JSON.parse(lines[0]!) as Record<string, unknown>;
    expect(Object.keys(parsed).sort()).toEqual(['method', 'ms', 'route', 'status']);
  });
});

describe('cloud modes and configuration', () => {
  it('off (the default in wrangler.jsonc): health reports off, every other route answers 503 before auth', async () => {
    const w = await startWorker({ CLOUD_MODE: 'off' });
    try {
      const health = await w.fetch('/v1/health');
      expect(await health.json()).toEqual({ ok: true, api: 1, schema: 4, mode: 'off' });
      for (const [method, path] of PRIVATE) {
        const res = await w.fetch(path, { method, headers: { Authorization: `Bearer ${FAKE_TOKEN}` } });
        expect(res.status, path).toBe(503);
        expect(await errorCode(res)).toBe('unavailable');
        expect(res.headers.get('retry-after')).toBe('3600');
      }
    } finally {
      await w.mf.dispose();
    }
  });

  it('read-only: data writes answer 503; reads, logout and session revocation still need the owner (401)', async () => {
    const w = await startWorker({ CLOUD_MODE: 'read-only' });
    try {
      expect((await w.fetch('/v1/sync/push', { method: 'POST' })).status).toBe(503);
      expect((await w.fetch('/v1/auth/logout', { method: 'POST' })).status).toBe(401);
      expect((await w.fetch('/v1/sessions/01JF5N7M3H8Q2R4T6V8X0Z2B4D', { method: 'DELETE' })).status).toBe(401);
      expect((await w.fetch('/v1/sync/changes?since=0')).status).toBe(401);
      expect((await w.fetch('/v1/sessions')).status).toBe(401);
    } finally {
      await w.mf.dispose();
    }
  });

  it('fails closed with 503 when the configuration is invalid', async () => {
    for (const vars of [
      { CLOUD_MODE: 'yes' },
      { APP_ORIGIN: '*' },
      { APP_ORIGIN: 'https://hussamaltalhi.github.io/Algevia/' },
      // CL-003: with cloud on, every sign-in setting must be present and well-formed
      { OWNER_GITHUB_ID: '' },
      { OWNER_GITHUB_ID: 'octocat' },
      { GITHUB_CLIENT_SECRET: 'short' },
      { GITHUB_CLIENT_ID: '' },
      { STATE_KEY: 'short' },
      { ACCESS_KEY: Buffer.alloc(16).toString('base64') },
      { ACCESS_KEY: TEST_STATE_KEY },
      { APP_URL: 'https://evil.example/Algevia/' },
      { APP_URL: 'https://hussamaltalhi.github.io/Algevia/#x' },
      { APP_URL: 'https://hussamaltalhi.github.io/Algevia' },
    ]) {
      const w = await startWorker(vars);
      try {
        const res = await w.fetch('/v1/health', { headers: { Origin: APP_ORIGIN } });
        expect(res.status, JSON.stringify(vars)).toBe(503);
        expect(res.headers.get('access-control-allow-origin')).toBeNull();
        expectSecurityHeaders(res);
      } finally {
        await w.mf.dispose();
      }
    }
  });

  it('a missing migration does not break health (no D1 query) and private routes still deny first', async () => {
    const w = await startWorker({}, false);
    try {
      expect((await w.fetch('/v1/health')).status).toBe(200);
      expect((await w.fetch('/v1/sync/changes?since=0')).status).toBe(401);
    } finally {
      await w.mf.dispose();
    }
  });
});
