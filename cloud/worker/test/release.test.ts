// CL-005 release tooling, offline: the deployment preflight (scripts/preflight.mjs) and the read-only smoke test of a
// deployed Worker (scripts/verify-worker.mjs), the latter run here against the local Worker in workerd.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error -- plain JavaScript tool script (no declaration file)
import * as preflight from '../scripts/preflight.mjs';
// @ts-expect-error -- plain JavaScript tool script (no declaration file)
import * as smoke from '../scripts/verify-worker.mjs';
// @ts-expect-error -- plain JavaScript tool script (no declaration file)
import { parseJsonc } from '../scripts/jsonc.mjs';
import { SCHEMA_VERSION } from '../src/config.ts';
import { TEST_CLIENT_ID } from './fake-github.ts';
import { APP_ORIGIN, WORKER_DIR, migrationFiles, startWorker, type Harness } from './support.ts';

type Cfg = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const P = preflight as {
  checkConfig: (
    cfg: Cfg,
    env: string,
    ctx: { schemaVersion: number; migrations: string[]; compatibilityDate: string },
  ) => string[];
  nextCommands: (env: string, file: string) => string[];
};
const S = smoke as {
  verifyWorker: (
    base: string,
    expect: { appOrigin: string; clientId?: string; mode?: string; schema?: number },
    fetchImpl: (url: string, init?: RequestInit) => Promise<Response>,
  ) => Promise<{ name: string; ok: boolean; detail: string }[]>;
};

const TEMPLATE = join(WORKER_DIR, 'deploy', 'wrangler.deploy.example.jsonc');
const template = (): Cfg => parseJsonc(readFileSync(TEMPLATE, 'utf8')) as Cfg;
const ctx = {
  schemaVersion: SCHEMA_VERSION,
  migrations: migrationFiles(),
  compatibilityDate: (parseJsonc(readFileSync(join(WORKER_DIR, 'wrangler.jsonc'), 'utf8')) as Cfg).compatibility_date,
};
/** The template filled in with synthetic, well-formed values (no real account). */
function filled(): Cfg {
  const c = template();
  c.env.staging.vars.GITHUB_CLIENT_ID = 'Ov23liStagingSynthetic';
  c.env.staging.d1_databases[0].database_id = '11111111-2222-4333-8444-555555555555';
  c.env.production.vars.GITHUB_CLIENT_ID = 'Ov23liProductionSynth';
  c.env.production.d1_databases[0].database_id = '66666666-7777-4888-9999-aaaaaaaaaaaa';
  return c;
}

describe('deployment preflight (offline)', () => {
  it('the tracked template is refused until every placeholder is filled; filled, both environments pass', () => {
    for (const env of ['staging', 'production']) {
      expect(P.checkConfig(template(), env, ctx).join()).toMatch(/placeholders/);
      expect(P.checkConfig(filled(), env, ctx)).toEqual([]);
    }
    // the template's production starts with the cloud off; staging checks a local build on a loopback origin
    expect(template().env.production.vars.CLOUD_MODE).toBe('off');
    expect(template().env.staging.vars.CLOUD_MODE).toBe('off');
    expect(template().env.staging.vars.APP_ORIGIN).toBe('http://127.0.0.1:4174');
  });

  it('staging can go first: production may stay unfilled, and the OAuth client id may wait while the cloud is off', () => {
    const c = template();
    c.env.staging.d1_databases[0].database_id = '11111111-2222-4333-8444-555555555555';
    expect(P.checkConfig(c, 'staging', ctx)).toEqual([]); // CLOUD_MODE off, client id still a placeholder
    expect(P.checkConfig(c, 'production', ctx).join()).toMatch(/placeholders/); // production itself is not ready
    c.env.staging.vars.CLOUD_MODE = 'on';
    expect(P.checkConfig(c, 'staging', ctx).join()).toMatch(/placeholders|GITHUB_CLIENT_ID/); // on needs a real id
    c.env.staging.vars.GITHUB_CLIENT_ID = 'Ov23liStagingSynthetic';
    expect(P.checkConfig(c, 'staging', ctx)).toEqual([]);
  });

  it('refuses unsafe or inconsistent configurations', () => {
    const cases: [string, (c: Cfg) => void, RegExp][] = [
      [
        'production on a loopback origin',
        (c) => (c.env.production.vars.APP_ORIGIN = 'http://127.0.0.1:4174'),
        /production APP_ORIGIN/,
      ],
      [
        'production on another site',
        (c) => (c.env.production.vars.APP_URL = 'https://example.test/'),
        /production APP_URL/,
      ],
      ['a secret written as a var', (c) => (c.env.production.vars.STATE_KEY = 'x'.repeat(44)), /STATE_KEY is a secret/],
      ['an unknown var', (c) => (c.env.production.vars.DEBUG = '1'), /not an approved public var/],
      [
        'shared database',
        (c) => (c.env.staging.d1_databases[0].database_id = c.env.production.d1_databases[0].database_id),
        /different databases/,
      ],
      [
        'shared OAuth App',
        (c) => (c.env.staging.vars.GITHUB_CLIENT_ID = c.env.production.vars.GITHUB_CLIENT_ID),
        /different GitHub OAuth Apps/,
      ],
      [
        'local placeholder id',
        (c) => (c.env.production.d1_databases[0].database_id = '00000000-0000-0000-0000-000000000000'),
        /real id/,
      ],
      ['paid CPU limit', (c) => (c.env.production.limits = { cpu_ms: 50 }), /limits/],
      ['a route on a zone', (c) => (c.env.production.routes = ['api.example.test/*']), /routes/],
      ['an extra product', (c) => (c.env.production.kv_namespaces = []), /kv_namespaces/],
      ['bad CLOUD_MODE', (c) => (c.env.production.vars.CLOUD_MODE = 'ON'), /CLOUD_MODE/],
      ['preview URLs', (c) => delete c.env.production.preview_urls, /preview_urls/],
      ['other compatibility date', (c) => (c.compatibility_date = '2025-01-01'), /compatibility_date/],
      ['stored logs on', (c) => (c.observability = { enabled: true }), /observability/],
      [
        'stored logs on in the environment',
        (c) => (c.env.production.observability = { enabled: true }),
        /observability/,
      ],
      ['top-level bindings', (c) => (c.d1_databases = []), /top-level/],
    ];
    for (const [what, change, rule] of cases) {
      const c = filled();
      change(c);
      expect(P.checkConfig(c, 'production', ctx).join(' | '), what).toMatch(rule);
    }
    expect(P.checkConfig(filled(), 'production', { ...ctx, schemaVersion: SCHEMA_VERSION + 1 }).join()).toMatch(
      /SCHEMA_VERSION/,
    );
  });

  it('the command line refuses the template, and prints commands without running them', () => {
    const r = spawnSync(
      process.execPath,
      ['scripts/preflight.mjs', '--env', 'production', '--config', 'deploy/wrangler.deploy.example.jsonc'],
      {
        cwd: WORKER_DIR,
        encoding: 'utf8',
      },
    );
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/placeholders/);
    const cmds = P.nextCommands('staging', 'wrangler.deploy.jsonc');
    expect(cmds.every((c) => c.includes('--env staging') || c.startsWith('node scripts/verify-worker.mjs'))).toBe(true);
    expect(cmds.filter((c) => c.includes('secret put')).length).toBe(4);
    expect(cmds.join('\n')).not.toMatch(/--var|=/); // no secret value ever appears on a command line
  });
});

describe('smoke test of a deployed Worker (run here against the local Worker)', () => {
  let on: Harness;
  let off: Harness;
  beforeAll(async () => {
    on = await startWorker();
    off = await startWorker({ CLOUD_MODE: 'off' });
  });
  afterAll(async () => {
    await on.mf.dispose();
    await off.mf.dispose();
  });
  const via = (w: Harness) => (url: string, init?: RequestInit) => {
    const u = new URL(url);
    return w.fetch(u.pathname + u.search, init);
  };

  it('cloud on: every check passes, and the D1 tables are untouched (nothing written)', async () => {
    const before = await on.db
      .prepare('SELECT (SELECT count(*) FROM sessions) + (SELECT count(*) FROM login_handoffs) AS n')
      .first<{ n: number }>();
    const results = await S.verifyWorker(
      'http://localhost/',
      { appOrigin: APP_ORIGIN, clientId: TEST_CLIENT_ID, mode: 'on', schema: SCHEMA_VERSION },
      via(on),
    );
    expect(results.filter((r) => !r.ok)).toEqual([]);
    expect(results.length).toBeGreaterThanOrEqual(20);
    const after = await on.db
      .prepare('SELECT (SELECT count(*) FROM sessions) + (SELECT count(*) FROM login_handoffs) AS n')
      .first<{ n: number }>();
    expect(after).toEqual(before);
  });

  it('cloud off: private routes and sign-in answer 503; a wrong expectation is reported as a failure', async () => {
    const results = await S.verifyWorker(
      'http://localhost/',
      { appOrigin: APP_ORIGIN, mode: 'off', schema: SCHEMA_VERSION },
      via(off),
    );
    expect(results.filter((r) => !r.ok)).toEqual([]);
    const wrong = await S.verifyWorker(
      'http://localhost/',
      { appOrigin: 'https://example.test', mode: 'on' },
      via(off),
    );
    expect(wrong.filter((r) => !r.ok).map((r) => r.name)).toEqual(
      expect.arrayContaining(['CLOUD_MODE on', 'CORS preflight allows the app origin']),
    );
  });
});
