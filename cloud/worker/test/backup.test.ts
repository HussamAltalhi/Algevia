// CL-005 backup and recovery drill, LOCAL ONLY (synthetic data; real Wrangler CLI with isolated --local state in
// temporary folders; nothing reaches Cloudflare). It exercises exactly what docs/cloud/BACKUP_AND_RESTORE.md §2–5 asks
// the owner to do: export → SHA-256 manifest → verify → restore into an isolated database → integrity checks, plus an
// accidental deletion, damaged and truncated backups, and a backup from a newer schema.
import { createHash } from 'node:crypto';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error -- plain JavaScript tool script (no declaration file)
import * as backup from '../scripts/backup.mjs';
import { writeResult } from './support.ts';

interface Project {
  dir: string;
  run: (args: string[]) => string;
  query: (sql: string) => Record<string, unknown>[];
  queryEach: (sqls: string[]) => Record<string, unknown>[][];
}
const B = backup as {
  LOCAL_DB: string;
  isolatedProject: (dir: string) => Project;
  writeManifest: (
    file: string,
    env?: string,
  ) => { sha256: string; tables: Record<string, number>; schema_version: number };
  verifyBackup: (file: string) => { ok: boolean; problems: string[] };
  restoreLocal: (
    file: string,
    keep?: string | null,
  ) => {
    ok: boolean;
    stage: string;
    problems: string[];
    counts?: Record<string, number>;
    meta?: Record<string, number>;
  };
};

const ULID = (n: number) => '01JF5N7M3H8Q2R4T6V8X' + String(n).padStart(6, '0');
const PERSONAL = [
  'exercise_refs',
  'favorites',
  'preferences',
  'learning_sessions',
  'personal_items',
  'puzzle_sessions',
  'puzzle_snapshots',
  'learning_items',
  'sessions',
  'meta',
];

/** Synthetic owner data: 30 exercise references, 25 favourites (5 deleted = tombstones), 6 settings, 2 learning
 * sessions (D-62; one a tombstone), 1 sign-in session. */
function seedSql(): string {
  const now = 1_765_270_000_000;
  const lines: string[] = [];
  for (let i = 1; i <= 30; i++)
    lines.push(
      `INSERT INTO exercise_refs (id, kind, exercise_id, fingerprint, generator_version, dataset_version, seed, category, difficulty) VALUES (${i}, ${
        i % 3
          ? `'corpus', 'C01-A-L1-${String(i).padStart(6, '0')}', '${(0xabc00000 + i).toString(16).padStart(16, '0')}', 'C01@2.1.0', '2.1.0', NULL`
          : `'generated', 'G-C04-L2-DRILL${String(i).padStart(6, '0')}', '${(0xdef00000 + i).toString(16).padStart(16, '0')}', 'C04@2.1.0', NULL, 'drill-seed-${i}'`
      }, '${i % 3 ? 'C01' : 'C04'}', ${(i % 5) + 1});`,
    );
  for (let i = 1; i <= 25; i++)
    lines.push(
      `INSERT INTO favorites (ref_id, device_id, mutation_id, changed_at, rev, deleted_at) VALUES (${i}, '${ULID(1)}', '${ULID(100 + i)}', ${now + i}, ${i}, ${i > 20 ? now + 100 + i : 'NULL'});`,
    );
  const prefs: [string, string][] = [
    ['defaultLevel', '4'],
    ['theme', '"dark"'],
    ['language', '"ar"'],
    ['batchSize', '10'],
    ['showSteps', 'true'],
    ['arabic', '{"family":"aref-ruqaa","size":18}'],
  ];
  prefs.forEach(([k, v], j) =>
    lines.push(
      `INSERT INTO preferences (key, value, device_id, mutation_id, changed_at, rev, deleted_at) VALUES ('${k}', '${v}', '${ULID(2)}', '${ULID(200 + j)}', ${now + 50 + j}, ${26 + j}, NULL);`,
    ),
  );
  lines.push(
    `INSERT INTO sessions (id, label, refresh_hash, prev_refresh_hash, created_at, last_used_at, expires_at, revoked_at) VALUES ('${ULID(3)}', 'Drill browser', '${'a'.repeat(64)}', NULL, ${now}, ${now}, ${now + 43_200_000}, NULL);`,
  );
  const doc = (id: string) =>
    JSON.stringify({
      id,
      activity: 'math',
      mode: 'test',
      status: 'completed',
      startedAt: now,
      items: [],
      note: "it's",
    }).replace(/'/g, "''");
  lines.push(
    `INSERT INTO learning_sessions (id, activity, mode, status, started_at, body, device_id, mutation_id, changed_at, rev, deleted_at) VALUES ('${ULID(4)}', 'math', 'test', 'completed', ${now}, '${doc(ULID(4))}', '${ULID(1)}', '${ULID(300)}', ${now + 60}, 32, NULL);`,
    `INSERT INTO learning_sessions (id, activity, mode, status, started_at, body, device_id, mutation_id, changed_at, rev, deleted_at) VALUES ('${ULID(5)}', 'wordsearch', 'play', 'completed', ${now}, '{}', '${ULID(1)}', '${ULID(301)}', ${now + 61}, 33, ${now + 61});`,
  );
  lines.push(
    `INSERT INTO personal_items (id, kind, body, device_id, mutation_id, changed_at, rev, deleted_at) VALUES ('note:drill', 'note', '{"id":"note:drill","kind":"note","updatedAt":${now},"data":{"text":"it''s"}}', '${ULID(1)}', '${ULID(302)}', ${now + 62}, 34, NULL);`,
    `INSERT INTO personal_items (id, kind, body, device_id, mutation_id, changed_at, rev, deleted_at) VALUES ('goals', 'pref', '{}', '${ULID(1)}', '${ULID(303)}', ${now + 63}, 35, ${now + 63});`,
  );
  lines.push(
    `INSERT INTO puzzle_sessions (id, activity, mode, status, started_at, body, device_id, mutation_id, changed_at, rev, deleted_at) VALUES ('${ULID(6)}', 'kakuro', 'play', 'completed', ${now}, '{"id":"${ULID(6)}","activity":"kakuro"}', '${ULID(1)}', '${ULID(304)}', ${now + 64}, 36, NULL);`,
  );
  const snap = JSON.stringify({
    id: ULID(7),
    activity: 'sudoku',
    format: 1,
    session: { note: "it's" },
    play: null,
    times: { [ULID(1)]: 60_000 },
  }).replace(/'/g, "''");
  lines.push(
    `INSERT INTO puzzle_snapshots (id, activity, ended, base_rev, body, device_id, mutation_id, changed_at, rev, deleted_at) VALUES ('${ULID(7)}', 'sudoku', NULL, 0, '${snap}', '${ULID(1)}', '${ULID(305)}', ${now + 65}, 37, NULL);`,
    `INSERT INTO puzzle_snapshots (id, activity, ended, base_rev, body, device_id, mutation_id, changed_at, rev, deleted_at) VALUES ('${ULID(8)}', 'chess', 'completed', 37, '{}', '${ULID(1)}', '${ULID(306)}', ${now + 66}, 38, ${now + 66});`,
    `INSERT INTO learning_items (id, kind, base_rev, body, device_id, mutation_id, changed_at, rev, deleted_at) VALUES ('lesson:drill', 'lesson', 12, '{"id":"lesson:drill","kind":"lesson","updatedAt":${now},"data":{}}', '${ULID(1)}', '${ULID(307)}', ${now + 67}, 39, NULL);`,
  );
  lines.push(`UPDATE meta SET value = 39 WHERE key = 'rev';`);
  return lines.join('\n') + '\n';
}

/** Content digests of the personal tables (all columns, in primary-key order), to prove a restore is identical, not just as
 * large. */
function digests(p: Project): Record<string, string> {
  const rows = p.queryEach(PERSONAL.map((t) => `SELECT * FROM ${t} ORDER BY 1`));
  return Object.fromEntries(
    PERSONAL.map((t, i) => [t, createHash('sha256').update(JSON.stringify(rows[i])).digest('hex')]),
  );
}

const dirs: string[] = [];
const temp = (prefix: string) => {
  const d = mkdtempSync(join(tmpdir(), `algevia-${prefix}-`));
  dirs.push(d);
  return d;
};
let source: Project;
let file: string;
const evidence: Record<string, unknown> = { date: new Date().toISOString(), data: 'synthetic only' };

beforeAll(() => {
  source = B.isolatedProject(temp('source'));
  source.run(['d1', 'migrations', 'apply', B.LOCAL_DB]);
  const seed = join(source.dir, 'seed.sql');
  writeFileSync(seed, seedSql());
  source.run(['d1', 'execute', B.LOCAL_DB, '--yes', '--file', seed]);
  file = join(temp('backups'), 'algevia-personal-drill-20261209T000000Z.sql');
  source.run(['d1', 'export', B.LOCAL_DB, '--output', file]);
}, 300_000);
afterAll(() => {
  writeResult('data/backup-drill.json', evidence);
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

// (many Wrangler commands one after the other: beside the browser tests of a full gate they take twice as long)
describe('backup and restore drill (local, synthetic)', { timeout: 180_000 }, () => {
  it('export → manifest with SHA-256 → verify → restore into an isolated database: identical content', () => {
    const m = B.writeManifest(file, 'drill');
    expect(m.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(m.schema_version).toBe(8);
    expect(m.tables).toMatchObject({
      exercise_refs: 30,
      favorites: 25,
      preferences: 6,
      learning_sessions: 2,
      personal_items: 2,
      puzzle_sessions: 1,
      puzzle_snapshots: 2,
      learning_items: 1,
      sessions: 1,
      meta: 4,
    });
    expect(B.verifyBackup(file)).toEqual({ ok: true, problems: [], manifest: expect.anything() });
    const target = B.isolatedProject(temp('restored'));
    const r = B.restoreLocal(file, target.dir);
    expect(r.problems).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.meta).toMatchObject({ epoch: 1, rev: 39 });
    expect(digests(target)).toEqual(digests(source));
    // the restored database serves the same tombstones: 5 deletions are kept, so they cannot come back
    expect(target.query('SELECT count(*) AS n FROM favorites WHERE deleted_at IS NOT NULL')[0]!.n).toBe(5);
    evidence.restore = { ok: r.ok, counts: r.counts, sha256: m.sha256, identical: PERSONAL };
  });

  it('accidental deletion: the live database loses every favourite; the backup restores them; the epoch is raised', () => {
    source.run([
      'd1',
      'execute',
      B.LOCAL_DB,
      '--yes',
      '--command',
      'UPDATE favorites SET deleted_at = 1; DELETE FROM favorites',
    ]);
    expect(source.query('SELECT count(*) AS n FROM favorites')[0]!.n).toBe(0);
    const recovered = B.isolatedProject(temp('recovered'));
    const r = B.restoreLocal(file, recovered.dir);
    expect(r.ok).toBe(true);
    expect(recovered.query('SELECT count(*) AS n FROM favorites')[0]!.n).toBe(25);
    // BACKUP_AND_RESTORE.md §3: after any restore the epoch goes up and rev above the old maximum, so every device
    // re-sends what it holds (its queued changes included) and takes a fresh snapshot (OFFLINE_SYNC.md §7)
    recovered.run([
      'd1',
      'execute',
      B.LOCAL_DB,
      '--yes',
      '--command',
      "UPDATE meta SET value = value + 1 WHERE key = 'epoch'; UPDATE meta SET value = value + 1000 WHERE key = 'rev'",
    ]);
    const meta = Object.fromEntries(recovered.query('SELECT key, value FROM meta').map((x) => [x.key, x.value]));
    expect(meta).toMatchObject({ epoch: 2, rev: 1039 });
    evidence.accidentalDeletion = { live: 0, restored: 25, epochAfter: meta.epoch };
  });

  it('damaged, truncated, unlisted or tampered backups are refused before anything is imported', () => {
    const work = temp('damaged');
    const copy = (name: string) => {
      const f = join(work, name);
      copyFileSync(file, f);
      copyFileSync(`${file}.manifest.json`, `${f}.manifest.json`);
      return f;
    };
    const flipped = copy('flipped.sql');
    const bytes = readFileSync(flipped);
    const at = Math.floor(bytes.length / 2);
    bytes[at] = bytes[at]! ^ 0x01;
    writeFileSync(flipped, bytes);
    expect(B.verifyBackup(flipped).problems.join()).toMatch(/SHA-256 differs/);

    const truncated = copy('truncated.sql');
    writeFileSync(truncated, readFileSync(truncated).subarray(0, -120));
    const t = B.verifyBackup(truncated);
    expect(t.ok).toBe(false);
    expect(t.problems.join()).toMatch(/size .* bytes in the manifest/);

    const lonely = join(work, 'no-manifest.sql');
    copyFileSync(file, lonely);
    expect(B.verifyBackup(lonely).problems).toEqual(['missing manifest (.manifest.json)']);

    const tampered = copy('tampered.sql');
    const m = JSON.parse(readFileSync(`${tampered}.manifest.json`, 'utf8')) as { tables: Record<string, number> };
    m.tables.favorites = 99;
    writeFileSync(`${tampered}.manifest.json`, JSON.stringify(m));
    expect(B.verifyBackup(tampered).problems.join()).toMatch(/rows per table differ/);

    const r = B.restoreLocal(flipped);
    expect(r).toMatchObject({ ok: false, stage: 'verify' });
    evidence.refused = ['bit flip', 'truncation', 'missing manifest', 'tampered manifest'];
  });

  it('a backup from a newer schema than this code is not restored by it', () => {
    const work = temp('newer');
    const newer = join(work, 'newer.sql');
    writeFileSync(
      newer,
      readFileSync(file, 'utf8') +
        `\nINSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(99,'0099_future.sql','2027-01-01 00:00:00');\n`,
    );
    B.writeManifest(newer, 'drill');
    expect(B.verifyBackup(newer).ok).toBe(true);
    expect(B.restoreLocal(newer)).toMatchObject({ ok: false, stage: 'schema' });
  });
});
