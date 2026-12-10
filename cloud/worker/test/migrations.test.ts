// Migrations through the real Wrangler CLI, local only (--local --persist-to a temporary folder): applying them is
// reproducible, idempotent, recorded in d1_migrations, and gives the same schema as the in-process test harness.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WORKER_DIR, migrationFiles, schemaOf, startWorker } from './support.ts';

const WRANGLER = join(WORKER_DIR, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const DB_NAME = 'algevia-personal-local';

function wrangler(args: string[], persist: string): string {
  const r = spawnSync(process.execPath, [WRANGLER, ...args, '--local', '--persist-to', persist], {
    cwd: WORKER_DIR,
    encoding: 'utf8',
    env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', NO_COLOR: '1' },
    timeout: 120_000,
  });
  if (r.status !== 0) throw new Error(`wrangler ${args.join(' ')} failed (${r.status}): ${r.stderr}\n${r.stdout}`);
  return r.stdout;
}

function query<T>(sql: string, persist: string): T[] {
  const out = wrangler(['d1', 'execute', DB_NAME, '--json', '--command', sql], persist);
  const parsed = JSON.parse(out.slice(out.indexOf('['))) as { results: T[] }[];
  return parsed.flatMap((p) => p.results);
}

describe('wrangler d1 migrations apply --local', () => {
  const dirs: string[] = [];
  const fresh = () => {
    const d = mkdtempSync(join(tmpdir(), 'algevia-d1-'));
    dirs.push(d);
    return d;
  };
  let first: string;
  beforeAll(() => {
    first = fresh();
  });
  afterAll(() => {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
  });

  it('applies every migration to an empty database and records it', () => {
    const out = wrangler(['d1', 'migrations', 'apply', DB_NAME], first);
    for (const f of migrationFiles()) expect(out).toContain(f);
    const applied = query<{ name: string }>('SELECT name FROM d1_migrations ORDER BY id', first);
    expect(applied.map((a) => a.name)).toEqual(migrationFiles());
  });

  it('is idempotent: a second apply has nothing to do and changes nothing', () => {
    const before = query<{ key: string; value: number }>('SELECT key, value FROM meta ORDER BY key', first);
    const out = wrangler(['d1', 'migrations', 'apply', DB_NAME], first);
    expect(out).toMatch(/No migrations to apply/i);
    expect(query('SELECT key, value FROM meta ORDER BY key', first)).toEqual(before);
    expect(before).toEqual([
      { key: 'epoch', value: 1 },
      { key: 'horizon_rev', value: 0 },
      { key: 'horizon_time', value: 0 },
      { key: 'rev', value: 0 },
    ]);
  });

  it('is reproducible: two fresh databases and the test harness have the identical schema', async () => {
    const second = fresh();
    wrangler(['d1', 'migrations', 'apply', DB_NAME], second);
    const sql =
      "SELECT type, name, sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name <> 'd1_migrations' ORDER BY type, name";
    const a = query<{ type: string; name: string; sql: string }>(sql, first);
    const b = query<{ type: string; name: string; sql: string }>(sql, second);
    expect(a).toEqual(b);
    const w = await startWorker();
    try {
      expect(await schemaOf(w.db)).toEqual(a);
    } finally {
      await w.mf.dispose();
    }
  });

  it('migration files are forward-only, numbered without gaps and free of destructive statements', () => {
    // The one reviewed exception (D-56): 0004 drops the CL-003 credentials table (session rows only, no personal
    // record refers to it) to recreate it for memory-only sessions. Every other statement stays non-destructive.
    const allowed: Record<string, RegExp> = { '0004_memory_sessions.sql': /^DROP TABLE SESSIONS;$/m };
    const files = migrationFiles();
    files.forEach((f, i) => expect(f.startsWith(String(i + 1).padStart(4, '0') + '_'), f).toBe(true));
    for (const f of files) {
      let text = readFileSync(join(WORKER_DIR, 'migrations', f), 'utf8').toUpperCase();
      if (allowed[f]) {
        expect(text, f).toMatch(allowed[f]);
        text = text.replace(allowed[f], '');
      }
      expect(text, f).not.toMatch(/\bDROP\s+(TABLE|INDEX)|\bDELETE\s+FROM|\bALTER\s+TABLE\s+\w+\s+(DROP|RENAME)/);
    }
  });
});
