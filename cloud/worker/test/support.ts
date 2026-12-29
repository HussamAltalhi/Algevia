// Test support: bundles the Worker with esbuild and runs it in Miniflare (the local workerd runtime Wrangler uses),
// with an in-memory local D1 database. Synthetic data only; no network, no Cloudflare account.
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OWNER_ID, TEST_CLIENT_ID, TEST_CLIENT_SECRET } from './fake-github.ts';

export const WORKER_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const REPO_ROOT = resolve(WORKER_DIR, '..', '..');
export const MIGRATIONS_DIR = join(WORKER_DIR, 'migrations');
export const APP_ORIGIN = 'https://hussamaltalhi.github.io';
export const COMPATIBILITY_DATE = '2026-12-01';
export const APP_URL = 'https://hussamaltalhi.github.io/Algevia/';

/** Synthetic sign-in settings: fresh random keys per run, a fake OAuth client and synthetic numeric ids. */
export const TEST_STATE_KEY = randomBytes(32).toString('base64');
export const TEST_ACCESS_KEY = randomBytes(32).toString('base64');
export const AUTH_VARS: Record<string, string> = {
  APP_URL,
  GITHUB_CLIENT_ID: TEST_CLIENT_ID,
  GITHUB_CLIENT_SECRET: TEST_CLIENT_SECRET,
  OWNER_GITHUB_ID: String(OWNER_ID),
  STATE_KEY: TEST_STATE_KEY,
  ACCESS_KEY: TEST_ACCESS_KEY,
};

const bundles = new Map<string, string>();
/** Bundles a Worker entry point (default: the deployable Worker in src/). */
export async function workerBundle(entry = 'src/index.ts'): Promise<string> {
  let bundled = bundles.get(entry);
  if (bundled === undefined) {
    const out = await build({
      entryPoints: [join(WORKER_DIR, entry)],
      bundle: true,
      format: 'esm',
      platform: 'neutral',
      target: 'es2022',
      write: false,
      logLevel: 'silent',
    });
    bundled = out.outputFiles[0]!.text;
    bundles.set(entry, bundled);
  }
  return bundled;
}

export interface Harness {
  mf: Miniflare;
  db: D1Database;
  logs: string[];
  fetch: (path: string, init?: RequestInit) => Promise<Response>;
}

/**
 * Starts the Worker with the given vars (on top of CLOUD_MODE "on" and the synthetic sign-in settings); the D1
 * database is in memory and has the migrations applied. Outbound fetches go to `outbound` (a fake GitHub) or fail.
 */
export async function startWorker(
  vars: Record<string, string> = {},
  migrate = true,
  entry = 'src/index.ts',
  outbound: (request: Request) => Promise<Response> = async () => {
    throw new Error('no network in tests');
  },
): Promise<Harness> {
  const logs: string[] = [];
  const mf = new Miniflare({
    ...convertV4MiniflareOptions({
      name: 'algevia-personal-api',
      modules: true,
      script: await workerBundle(entry),
      compatibilityDate: COMPATIBILITY_DATE,
      bindings: { APP_ORIGIN, CLOUD_MODE: 'on', ...AUTH_VARS, ...vars },
      d1Databases: { DB: 'test-db' },
      outboundService: outbound as never,
    }),
    handleStructuredLogs: (log) => logs.push(log.message),
  });
  const db = (await mf.getD1Database('DB')) as unknown as D1Database;
  if (migrate) await applyMigrations(db);
  return {
    mf,
    db,
    logs,
    fetch: async (path, init) => {
      // A body that is too large is refused before it has been read. The local server then closes the connection, and under
      // heavy load that can reach this side before the answer does; the request is sent again.
      const large = typeof init?.body === 'string' && init.body.length > 4096;
      for (let left = large ? 4 : 0; ; left--)
        try {
          return (await mf.dispatchFetch(`http://localhost${path}`, init as never)) as unknown as Response;
        } catch (e) {
          // the same event under the names of the operating systems and of the HTTP client
          const code = (e as { cause?: { code?: string } }).cause?.code ?? '';
          if (!left || !/^(ECONNRESET|EPIPE|UND_ERR_SOCKET)$/.test(code)) throw e;
        }
    },
  };
}

/** Splits a migration file into statements (comments removed). The migrations contain no ';' inside literals. */
export function splitSql(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.replace(/--.*$/, ''))
    .join('\n')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f))
    .sort();
}

/** Applies every migration in order, each file as one batch (one transaction). */
export async function applyMigrations(db: D1Database): Promise<void> {
  for (const f of migrationFiles()) {
    const statements = splitSql(readFileSync(join(MIGRATIONS_DIR, f), 'utf8'));
    await db.batch(statements.map((s) => db.prepare(s)));
  }
}

/** Our tables and indexes as SQLite stores them (internal and Cloudflare tables excluded), for comparisons. */
export async function schemaOf(db: D1Database): Promise<{ type: string; name: string; sql: string }[]> {
  const { results } = await db
    .prepare(
      "SELECT type, name, sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name <> 'd1_migrations' ORDER BY type, name",
    )
    .all<{ type: string; name: string; sql: string }>();
  return results;
}

/** Results go to the git-ignored reports/local/latest/ (AUD-018); tests never change tracked files. */
export function writeResult(file: string, data: unknown): string {
  const path = join(REPO_ROOT, 'reports', 'local', 'latest', file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data, null, 2) + '\n');
  return path;
}
