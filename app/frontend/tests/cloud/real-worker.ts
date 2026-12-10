// O-09 / CL-004: the REAL Worker (cloud/worker/src) with an in-memory local D1, run in Miniflare (the local workerd
// runtime Wrangler uses) inside the Playwright process, behind the configured build's API origin
// (https://api.algevia.test, a reserved name). Synthetic secrets are generated per run; GitHub is a minimal fake that
// always approves the synthetic owner id. Nothing leaves the machine and no Cloudflare account is involved.
//
// The browser's requests to the API origin are answered by the Worker through context.route(). Two rewrites make the
// test origin acceptable to an unchanged Worker: the request's Origin becomes the production app origin the Worker is
// configured with, and the response's Access-Control-Allow-Origin / sign-in redirect point back to the test server.
// Faults (network down, a response lost after the Worker committed, a failing request) are injected here.
import type { BrowserContext, Route } from '@playwright/test';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORKER_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', 'cloud', 'worker');
const requireWorker = createRequire(join(WORKER_DIR, 'package.json'));
const PROD_ORIGIN = 'https://hussamaltalhi.github.io';
const PROD_APP_URL = 'https://hussamaltalhi.github.io/Algevia/';
export const OWNER_ID = 1000001; // synthetic

type MF = {
  dispatchFetch: (url: string, init: Record<string, unknown>) => Promise<Response>;
  getD1Database: (b: string) => Promise<D1Like>;
  dispose: () => Promise<void>;
};
export interface D1Like {
  prepare: (sql: string) => {
    bind: (...v: unknown[]) => {
      run: () => Promise<unknown>;
      all: () => Promise<{ results: Record<string, unknown>[] }>;
    };
    run: () => Promise<unknown>;
    all: () => Promise<{ results: Record<string, unknown>[] }>;
  };
  batch: (s: unknown[]) => Promise<unknown>;
}

let bundled: string | null = null;
async function bundle(): Promise<string> {
  if (bundled) return bundled;
  const { build } = requireWorker('esbuild') as typeof import('esbuild');
  const out = await build({
    entryPoints: [join(WORKER_DIR, 'src', 'index.ts')],
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    target: 'es2022',
    write: false,
    logLevel: 'silent',
  });
  bundled = out.outputFiles[0]!.text;
  return bundled;
}

function splitSql(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.replace(/--.*$/, ''))
    .join('\n')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** A fake GitHub for the Worker's server-side calls: token exchange, GET /user (the owner), token revocation. */
async function fakeGitHub(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (url.href === 'https://github.com/login/oauth/access_token')
    return Response.json({ access_token: 'gho_' + randomBytes(27).toString('base64url'), token_type: 'bearer' });
  if (url.href === 'https://api.github.com/user') return Response.json({ id: OWNER_ID, login: 'synthetic-owner' });
  if (url.pathname.startsWith('/applications/')) return new Response(null, { status: 204 });
  return new Response('unexpected request in test', { status: 599 });
}

export type Fault = 'down' | 'drop-response' | 'fail-503' | null;

export interface Call {
  method: string;
  path: string;
  status: number;
  body: string;
}

export class RealWorker {
  readonly api: string;
  readonly appUrl: string;
  readonly calls: Call[] = [];
  /** Requests that must never happen (e.g. to the real GitHub); each test asserts this stays empty. */
  readonly problems: string[] = [];
  /** Applied to the next matching request(s); `faultPath` limits it to one route (prefix). */
  fault: Fault = null;
  faultPath = '';
  faultCount = Infinity;
  private mf: MF | null = null;
  private stopped = false;
  db!: D1Like;

  constructor(api: string, appUrl: string) {
    this.api = api;
    this.appUrl = appUrl;
  }

  async start(): Promise<this> {
    const { Miniflare, convertV4MiniflareOptions } = requireWorker('miniflare') as {
      Miniflare: new (o: unknown) => MF;
      convertV4MiniflareOptions: (o: unknown) => Record<string, unknown>;
    };
    const key = () => randomBytes(32).toString('base64');
    this.mf = new Miniflare({
      ...convertV4MiniflareOptions({
        name: 'algevia-personal-api',
        modules: true,
        script: await bundle(),
        compatibilityDate: '2026-12-01',
        bindings: {
          APP_ORIGIN: PROD_ORIGIN,
          APP_URL: PROD_APP_URL,
          CLOUD_MODE: 'on',
          GITHUB_CLIENT_ID: 'Ov23liSyntheticE2E01',
          GITHUB_CLIENT_SECRET: 'synthetic-e2e-secret-' + randomBytes(12).toString('hex'),
          OWNER_GITHUB_ID: String(OWNER_ID),
          STATE_KEY: key(),
          ACCESS_KEY: key(),
        },
        d1Databases: { DB: 'e2e-db' },
        outboundService: fakeGitHub,
      }),
      handleStructuredLogs: () => undefined,
    });
    this.db = await this.mf.getD1Database('DB');
    const dir = join(WORKER_DIR, 'migrations');
    for (const f of readdirSync(dir)
      .filter((x) => /^\d{4}_[a-z0-9_]+\.sql$/.test(x))
      .sort()) {
      const statements = splitSql(readFileSync(join(dir, f), 'utf8'));
      await this.db.batch(statements.map((s) => this.db.prepare(s)));
    }
    return this;
  }

  async stop(): Promise<void> {
    this.stopped = true; // a background sync still running in the page is refused like a network failure
    await this.mf?.dispose();
  }

  async rows(sql: string, ...bind: unknown[]): Promise<Record<string, unknown>[]> {
    const st = this.db.prepare(sql);
    return (await (bind.length ? st.bind(...bind).all() : st.all())).results;
  }
  async run(sql: string, ...bind: unknown[]): Promise<void> {
    const st = this.db.prepare(sql);
    await (bind.length ? st.bind(...bind).run() : st.run());
  }

  /** Routes this context's API requests to the Worker and GitHub's authorize page to an instant owner approval. */
  async install(context: BrowserContext): Promise<void> {
    let cookie = ''; // the Worker's __Host-oauth cookie for this context's sign-in (a browser would keep it)
    const appOrigin = new URL(this.appUrl).origin;
    // nothing may reach the real GitHub: the authorize step is answered inside the API route below
    await context.route('https://github.com/**', (route) => {
      this.problems.push(`request to ${route.request().url()}`);
      return route.abort('blockedbyclient');
    });
    const handle = async (route: Route) => {
      if (this.stopped) return route.abort('connectionrefused').catch(() => undefined);
      const r = route.request();
      const url = new URL(r.url());
      const body = r.postDataBuffer();
      const record = (status: number) =>
        this.calls.push({ method: r.method(), path: url.pathname + url.search, status, body: body?.toString() ?? '' });
      const faulty = this.fault !== null && url.pathname.startsWith(this.faultPath) && this.faultCount > 0;
      if (faulty && this.fault === 'down') {
        this.faultCount--;
        record(0);
        return route.abort('internetdisconnected');
      }
      if (faulty && this.fault === 'fail-503' && r.method() !== 'OPTIONS') {
        this.faultCount--;
        record(503);
        return route.fulfill({
          status: 503,
          headers: { 'Access-Control-Allow-Origin': appOrigin, 'Content-Type': 'application/json', 'Retry-After': '1' },
          body: JSON.stringify({ error: { code: 'unavailable', message: 'test outage' } }),
        });
      }
      const headers: Record<string, string> = {};
      for (const [k, v] of Object.entries(await r.allHeaders())) if (!k.startsWith(':')) headers[k] = v;
      if (headers.origin) headers.origin = PROD_ORIGIN;
      delete headers.cookie;
      const keepCookie = (res: Response) => {
        const v = res.headers.get('set-cookie');
        if (v) cookie = v.split(';')[0]!.endsWith('=') ? '' : v.split(';')[0]!;
      };
      let res = await this.mf!.dispatchFetch(url.href, {
        method: r.method(),
        headers,
        body: body && r.method() !== 'GET' ? body : undefined,
        redirect: 'manual',
      });
      keepCookie(res);
      const to = res.headers.get('location') ?? '';
      if (res.status === 302 && to.startsWith('https://github.com/login/oauth/authorize')) {
        // the fake GitHub approves the synthetic owner at once: follow its redirect back to the Worker's callback
        const u = new URL(to);
        const cb = new URL(u.searchParams.get('redirect_uri')!);
        cb.searchParams.set('code', randomBytes(15).toString('base64url'));
        cb.searchParams.set('state', u.searchParams.get('state')!);
        res = await this.mf!.dispatchFetch(cb.href, { method: 'GET', headers: { cookie }, redirect: 'manual' });
        keepCookie(res);
      }
      const out: Record<string, string> = {};
      res.headers.forEach((v, k) => {
        if (k === 'set-cookie') return;
        else if (k === 'access-control-allow-origin') out[k] = appOrigin;
        else if (k === 'location' && v.startsWith(PROD_APP_URL)) out[k] = this.appUrl + v.slice(PROD_APP_URL.length);
        else out[k] = v;
      });
      const payload = Buffer.from(await res.arrayBuffer());
      record(res.status);
      if (faulty && this.fault === 'drop-response' && r.method() !== 'OPTIONS') {
        // the Worker has committed the request; the browser never sees the answer
        this.faultCount--;
        return route.abort('connectionreset');
      }
      return route.fulfill({ status: res.status, headers: out, body: payload });
    };
    await context.route(`${this.api}/**`, async (route: Route) => {
      try {
        await handle(route);
      } catch (e) {
        // the Worker was disposed under a request still in flight (test teardown): answered like a lost connection;
        // any other failure is reported by the test's afterEach
        if (!this.stopped) this.problems.push(`worker error: ${String(e)}`);
        await route.abort('connectionreset').catch(() => undefined);
      }
    });
  }
}
