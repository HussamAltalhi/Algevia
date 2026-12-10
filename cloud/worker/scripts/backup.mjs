#!/usr/bin/env node
// CL-005 backups of the private D1 database: manifest (SHA-256), verification, and restore into an ISOLATED LOCAL
// database for checking — never into Cloudflare. docs/cloud/BACKUP_AND_RESTORE.md §2–5 is the procedure.
//
//   node scripts/backup.mjs manifest <export.sql> [--env staging|production]   writes <export.sql>.manifest.json
//   node scripts/backup.mjs verify <export.sql>                                 size, SHA-256, rows per table
//   node scripts/backup.mjs restore-local <export.sql> [--keep <dir>]          verify, import into a fresh local D1,
//                                                                               integrity and row-count checks
// The export itself comes from `npx wrangler d1 export <db> --remote --output <file>` (owner, approved), or from
// `--local` for drills. Backups hold private learning records: keep them under the git-ignored backups/ folder or off
// the machine (BACKUP_AND_RESTORE.md §2), never in the repository.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORKER = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WRANGLER = join(WORKER, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
export const LOCAL_DB = 'algevia-personal-local';
const FORMAT = 'algevia-d1-backup';

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const manifestPath = (file) => `${file}.manifest.json`;

/** Rows per table in a Wrangler SQL export (one `INSERT INTO "table"` statement per row) and its migrations. */
export function describeExport(text) {
  const tables = {};
  for (const m of text.matchAll(/^CREATE TABLE (?:IF NOT EXISTS )?["`]?([A-Za-z0-9_]+)["`]?/gm)) tables[m[1]] ??= 0;
  for (const m of text.matchAll(/^INSERT INTO ["`]?([A-Za-z0-9_]+)["`]?/gm)) tables[m[1]] = (tables[m[1]] ?? 0) + 1;
  const migrations = [...text.matchAll(/^INSERT INTO ["`]?d1_migrations["`]?.*?'(\d{4}_[a-z0-9_]+\.sql)'/gm)].map(
    (m) => m[1],
  );
  const schemaVersion = migrations.length ? Math.max(...migrations.map((m) => Number(m.slice(0, 4)))) : null;
  return { tables, migrations, schemaVersion };
}

export function codeSchemaVersion() {
  const src = readFileSync(join(WORKER, 'src', 'config.ts'), 'utf8');
  return Number(/export const SCHEMA_VERSION = (\d+);/.exec(src)[1]);
}

export function writeManifest(file, env = 'unknown', now = new Date()) {
  const buf = readFileSync(file);
  const d = describeExport(buf.toString('utf8'));
  const manifest = {
    format: FORMAT,
    version: 1,
    file: basename(file),
    bytes: buf.length,
    sha256: sha256(buf),
    created_at: now.toISOString(),
    env,
    schema_version: d.schemaVersion,
    migrations: d.migrations,
    tables: d.tables,
  };
  writeFileSync(manifestPath(file), JSON.stringify(manifest, null, 2) + '\n');
  return manifest;
}

/** Checks the export against its manifest. Returns { ok, problems, manifest }. Never trusts the file alone. */
export function verifyBackup(file) {
  const problems = [];
  if (!existsSync(file)) return { ok: false, problems: [`missing file ${file}`], manifest: null };
  if (!existsSync(manifestPath(file)))
    return { ok: false, problems: ['missing manifest (.manifest.json)'], manifest: null };
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath(file), 'utf8'));
  } catch {
    return { ok: false, problems: ['manifest is not valid JSON'], manifest: null };
  }
  if (manifest.format !== FORMAT || manifest.version !== 1) problems.push('unknown manifest format');
  const buf = readFileSync(file);
  if (buf.length !== manifest.bytes) problems.push(`size ${buf.length} ≠ ${manifest.bytes} bytes in the manifest`);
  if (sha256(buf) !== manifest.sha256)
    problems.push('SHA-256 differs from the manifest: the file is damaged or changed');
  const d = describeExport(buf.toString('utf8'));
  if (JSON.stringify(d.tables) !== JSON.stringify(manifest.tables))
    problems.push('rows per table differ from the manifest');
  if (!/;\s*$/.test(buf.toString('utf8')))
    problems.push('the export does not end with a complete statement (truncated?)');
  if (!('meta' in d.tables) || d.schemaVersion === null)
    problems.push('not a full Algevia export (no meta or migrations)');
  return { ok: problems.length === 0, problems, manifest };
}

function wrangler(args, cwd) {
  const r = spawnSync(process.execPath, [WRANGLER, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', NO_COLOR: '1' },
    timeout: 300_000,
    maxBuffer: 1 << 28,
  });
  if (r.status !== 0)
    throw new Error(`wrangler ${args.slice(0, 3).join(' ')} failed (${r.status}): ${r.stderr || r.stdout}`);
  return r.stdout;
}

/** A throw-away Wrangler project whose local state lives in `dir` only (never the developer's .wrangler/). */
export function isolatedProject(dir) {
  mkdirSync(dir, { recursive: true });
  const fwd = (p) => p.replace(/\\/g, '/');
  const local = JSON.parse(
    readFileSync(join(WORKER, 'wrangler.jsonc'), 'utf8')
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/,(\s*[}\]])/g, '$1'),
  );
  writeFileSync(
    join(dir, 'wrangler.jsonc'),
    JSON.stringify(
      {
        name: 'algevia-restore-check',
        main: fwd(join(WORKER, 'src', 'index.ts')),
        compatibility_date: local.compatibility_date,
        workers_dev: false,
        d1_databases: [
          {
            binding: 'DB',
            database_name: LOCAL_DB,
            database_id: '00000000-0000-0000-0000-000000000000',
            migrations_dir: fwd(join(WORKER, 'migrations')),
          },
        ],
      },
      null,
      2,
    ),
  );
  return {
    dir,
    run: (args) => wrangler([...args, '--local', '-c', join(dir, 'wrangler.jsonc')], dir),
    query(sql) {
      const out = wrangler(
        ['d1', 'execute', LOCAL_DB, '--json', '--command', sql, '--local', '-c', join(dir, 'wrangler.jsonc')],
        dir,
      );
      return JSON.parse(out.slice(out.indexOf('['))).flatMap((p) => p.results);
    },
    /** Several statements in one Wrangler call (each takes seconds); one result list per statement. */
    queryEach(sqls) {
      const out = wrangler(
        [
          'd1',
          'execute',
          LOCAL_DB,
          '--json',
          '--command',
          sqls.join(';\n'),
          '--local',
          '-c',
          join(dir, 'wrangler.jsonc'),
        ],
        dir,
      );
      return JSON.parse(out.slice(out.indexOf('['))).map((p) => p.results);
    },
  };
}

/** Restores a verified export into a fresh isolated local database and checks it. Returns a report. */
export function restoreLocal(file, keepDir = null) {
  const v = verifyBackup(file);
  if (!v.ok) return { ok: false, stage: 'verify', problems: v.problems };
  const problems = [];
  if (v.manifest.schema_version > codeSchemaVersion())
    return {
      ok: false,
      stage: 'schema',
      problems: [`backup schema ${v.manifest.schema_version} is newer than this code (${codeSchemaVersion()})`],
    };
  const dir = keepDir ?? mkdtempSync(join(tmpdir(), 'algevia-restore-'));
  const p = isolatedProject(dir);
  try {
    p.run(['d1', 'execute', LOCAL_DB, '--yes', '--file', resolve(file)]);
    // D1 allows quick_check (integrity_check is "not authorized"); one Wrangler call for every check
    const tables = Object.keys(v.manifest.tables);
    const [quick, fk, migrationRows, metaRows, ...countRows] = p.queryEach([
      'PRAGMA quick_check',
      'PRAGMA foreign_key_check',
      'SELECT name FROM d1_migrations ORDER BY id',
      'SELECT key, value FROM meta',
      ...tables.map((t) => `SELECT count(*) AS n FROM "${t}"`),
    ]);
    if (Object.values(quick[0] ?? {})[0] !== 'ok') problems.push(`quick_check: ${JSON.stringify(quick)}`);
    if (fk.length) problems.push(`foreign_key_check: ${fk.length} violation(s)`);
    const counts = {};
    tables.forEach((t, i) => (counts[t] = countRows[i][0].n));
    for (const [t, n] of Object.entries(v.manifest.tables))
      if (counts[t] !== n) problems.push(`table ${t}: ${counts[t]} rows restored, ${n} in the backup`);
    const migrations = migrationRows.map((r) => r.name);
    const files = readdirSync(join(WORKER, 'migrations'))
      .filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f))
      .sort();
    if (JSON.stringify(migrations) !== JSON.stringify(files.slice(0, migrations.length)))
      problems.push('d1_migrations does not match this repository’s migration files');
    const meta = Object.fromEntries(metaRows.map((r) => [r.key, r.value]));
    if (!(meta.epoch >= 1)) problems.push('meta.epoch missing');
    return {
      ok: problems.length === 0,
      stage: 'restore',
      problems,
      dir,
      counts,
      migrations,
      meta,
      sha256: v.manifest.sha256,
    };
  } finally {
    if (!keepDir) rmSync(dir, { recursive: true, force: true });
  }
}

function main(argv) {
  const [cmd, file] = argv;
  const arg = (name) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  if (!['manifest', 'verify', 'restore-local'].includes(cmd) || !file) {
    console.error(
      'usage: node scripts/backup.mjs manifest|verify|restore-local <export.sql> [--env <env>] [--keep <dir>]',
    );
    return 2;
  }
  if (cmd === 'manifest') {
    const m = writeManifest(file, arg('--env'));
    console.log(
      `manifest written: ${basename(manifestPath(file))} (${m.bytes} bytes, sha256 ${m.sha256}, schema ${m.schema_version})`,
    );
    for (const [t, n] of Object.entries(m.tables)) console.log(`  ${t}: ${n} row(s)`);
    return 0;
  }
  if (cmd === 'verify') {
    const v = verifyBackup(file);
    console.log(
      v.ok
        ? `VERIFIED: ${basename(file)} sha256 ${v.manifest.sha256}`
        : `FAILED:\n${v.problems.map((x) => `  - ${x}`).join('\n')}`,
    );
    return v.ok ? 0 : 1;
  }
  const keep = arg('--keep');
  const r = restoreLocal(file, keep ? resolve(keep) : null);
  console.log(JSON.stringify({ ...r, dir: keep ? r.dir : undefined }, null, 2));
  console.log(
    r.ok ? 'RESTORE CHECK PASSED (isolated local database; nothing was sent anywhere)' : 'RESTORE CHECK FAILED',
  );
  return r.ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  process.exit(main(process.argv.slice(2)));
