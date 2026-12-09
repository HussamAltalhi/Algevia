#!/usr/bin/env node
// CL-005 smoke test of a deployed Worker (staging or production) — READ-ONLY: it sends only requests an anonymous
// visitor could send, writes nothing to D1 (sign-in is started but never completed), and needs no credential.
// Usage: node scripts/verify-worker.mjs <worker-url> [--app-origin <origin>] [--client-id <id>] [--mode off|read-only|on]
// Exit 0 when every check passes. docs/cloud/CL-005_RELEASE_GUIDE.md §6–7 use it before and after enabling the cloud.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const EVIL = 'https://evil.example';

/**
 * Runs the checks with `fetchImpl` (the global fetch, or a test double). Returns [{ name, ok, detail }].
 * `expect.mode` is the CLOUD_MODE the Worker should report; private routes answer 503 when it is "off".
 */
export async function verifyWorker(base, expect, fetchImpl = fetch) {
  const results = [];
  const check = (name, ok, detail = '') => results.push({ name, ok: Boolean(ok), detail });
  const url = (p) => new URL(p, base).href;
  const get = (p, init = {}) => fetchImpl(url(p), { redirect: 'manual', ...init });

  const health = await get('/v1/health');
  const body = await health.json().catch(() => null);
  check('GET /v1/health is 200 JSON', health.status === 200 && body?.ok === true, `status ${health.status}`);
  check('API version 1', body?.api === 1, `api ${body?.api}`);
  if (expect.schema !== undefined)
    check(`schema ${expect.schema}`, body?.schema === expect.schema, `schema ${body?.schema}`);
  if (expect.mode) check(`CLOUD_MODE ${expect.mode}`, body?.mode === expect.mode, `mode ${body?.mode}`);
  for (const [h, v] of [
    ['cache-control', 'no-store'],
    ['x-content-type-options', 'nosniff'],
    ['referrer-policy', 'no-referrer'],
  ])
    check(`header ${h}: ${v}`, health.headers.get(h) === v, String(health.headers.get(h)));
  check('CSP denies everything', /default-src 'none'/.test(health.headers.get('content-security-policy') ?? ''));
  check('no cookies on API answers', health.headers.get('set-cookie') === null);

  const pre = (origin) =>
    get('/v1/sync/push', {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization, content-type',
      },
    });
  const good = await pre(expect.appOrigin);
  check('CORS preflight allows the app origin', good.headers.get('access-control-allow-origin') === expect.appOrigin);
  check('CORS never allows credentials', good.headers.get('access-control-allow-credentials') === null);
  const evil = await pre(EVIL);
  check('CORS preflight refuses another origin', evil.headers.get('access-control-allow-origin') === null);

  const privateStatus = expect.mode === 'off' ? 503 : 401;
  for (const [method, path, init] of [
    ['GET', '/v1/sessions', {}],
    ['GET', '/v1/sync/changes?since=0', {}],
    ['POST', '/v1/sync/push', { body: '{}', headers: { 'Content-Type': 'application/json' } }],
    ['GET', '/v1/sessions', { headers: { Authorization: 'Bearer a1.forged' } }],
  ]) {
    const r = await get(path, { method, ...init, headers: { Origin: expect.appOrigin, ...(init.headers ?? {}) } });
    check(
      `${method} ${path.split('?')[0]}${init.headers?.Authorization ? ' (forged token)' : ''} → ${privateStatus}`,
      r.status === privateStatus,
      `status ${r.status}`,
    );
  }
  const unknown = await get('/v1/nothing-here');
  check('unknown route → 404', unknown.status === 404, `status ${unknown.status}`);

  const start = await get(`/v1/auth/github/start?c=${'A'.repeat(43)}`);
  if (expect.mode === 'off') {
    check('sign-in start is off (503)', start.status === 503, `status ${start.status}`);
  } else {
    const loc = start.headers.get('location') ?? '';
    const to = loc ? new URL(loc) : null;
    check(
      'sign-in start redirects to GitHub',
      start.status === 302 && to?.origin === 'https://github.com',
      `status ${start.status}`,
    );
    check(
      'PKCE S256 and state sent to GitHub',
      to?.searchParams.get('code_challenge_method') === 'S256' && !!to?.searchParams.get('state'),
    );
    check(
      'callback URL is this Worker',
      to?.searchParams.get('redirect_uri') === url('/v1/auth/github/callback'),
      to?.searchParams.get('redirect_uri') ?? '',
    );
    if (expect.clientId) check('OAuth client id', to?.searchParams.get('client_id') === expect.clientId);
    check('no GitHub scope requested', !to?.searchParams.has('scope'));
    check(
      'sign-in cookie is __Host-, Secure, HttpOnly, SameSite=Lax',
      /^__Host-oauth=[^;]+; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=600$/.test(
        start.headers.get('set-cookie') ?? '',
      ),
    );
  }
  return results;
}

async function main(argv) {
  const base = argv[0];
  const arg = (name) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  if (!base || !/^https?:\/\//.test(base)) {
    console.error(
      'usage: node scripts/verify-worker.mjs <worker-url> [--app-origin <origin>] [--client-id <id>] [--mode off|read-only|on] [--schema N]',
    );
    return 2;
  }
  const expect = {
    appOrigin: arg('--app-origin') ?? 'https://hussamaltalhi.github.io',
    clientId: arg('--client-id'),
    mode: arg('--mode'),
    schema: arg('--schema') ? Number(arg('--schema')) : undefined,
  };
  let results;
  try {
    results = await verifyWorker(base, expect);
  } catch (err) {
    // DNS, TLS (a new workers.dev subdomain needs a few minutes for its certificate) or network failure
    const cause = err?.cause?.code ?? err?.cause?.message ?? err?.message ?? String(err);
    console.log(`FAIL  cannot reach ${base} (${cause})`);
    console.log('FAILED: the Worker is not reachable; nothing was checked');
    return 1;
  }
  for (const r of results)
    console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok || !r.detail ? '' : ` (${r.detail})`}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed ? `FAILED: ${failed} of ${results.length} checks` : `PASSED: ${results.length} checks`);
  return failed ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  process.exit(await main(process.argv.slice(2)));
