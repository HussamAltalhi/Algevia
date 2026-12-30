// Checks the proposed schema of docs/cloud/DATABASE_DESIGN.md §5 (0001–0008 are implemented; the proposal_* blocks are not planned)
// against local D1, and measures what CL-001 could only estimate: rows written/read per attempt, bytes per row, a
// 100-mutation write batch, change-feed probe cost and validation CPU. Synthetic data only. Results:
// reports/local/latest/data/worker-measurements.json (git-ignored). Local D1 is SQLite in workerd: row counts follow
// the same rules as Cloudflare's, but timings are local and say nothing about remote latency.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MAX_MUTATIONS } from '../src/config.ts';
import { ApiError } from '../src/http.ts';
import { PUSH_SQL, parsePush } from '../src/sync.ts';
import { validatePushRequest } from '../src/validate.ts';
import { REPO_ROOT, splitSql, startWorker, writeResult, type Harness } from './support.ts';

const DESIGN = readFileSync(join(REPO_ROOT, 'docs', 'cloud', 'DATABASE_DESIGN.md'), 'utf8');
const DESIGN_SQL = /```sql\n([\s\S]*?)```/.exec(DESIGN)![1]!;
const SYNCED = [
  'favorites',
  'preferences',
  'learning_sessions',
  'personal_items',
  'puzzle_sessions',
  'puzzle_snapshots',
  'learning_items',
  'practice_sessions',
  'attempts',
  'review_flags',
  'notes',
  'collections',
  'collection_items',
  'goals',
];

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
/** Deterministic synthetic ULID: fixed time prefix + counter in Crockford base 32. */
function ulid(n: number): string {
  let s = '';
  for (let i = 0; i < 16; i++) {
    s = CROCKFORD[n % 32]! + s;
    n = Math.floor(n / 32);
  }
  return '01JF5N7M3H' + s;
}
const DEVICE = ulid(999_999_999);
const refKey = (n: number) => ({
  exercise_id: `C01-A-L1-${String(n).padStart(6, '0')}`,
  fingerprint: (0x10000000 + n).toString(16).padStart(16, '0'),
  generator_version: 'C01-A@2.1.0',
});

let w: Harness;
let probe: Harness;
type FeedRow = { table: string; rowsRead: number; returned: number };
const results: Record<string, unknown> = {};
let mutationCounter = 1;

beforeAll(async () => {
  w = await startWorker({}, false);
  await w.db.batch(splitSql(DESIGN_SQL).map((s) => w.db.prepare(s)));
  probe = await startWorker({}, false, 'test/probe/probe-worker.ts');
  await probe.db.batch(splitSql(DESIGN_SQL).map((s) => probe.db.prepare(s)));
});
afterAll(async () => {
  writeResult('data/worker-measurements.json', {
    generated: new Date().toISOString(),
    note: 'Local D1 (workerd/SQLite) with synthetic data. Row counts follow Cloudflare rules; timings are local only.',
    ...results,
  });
  await w.mf.dispose();
  await probe.mf.dispose();
});

/** Statements of one attempt mutation as CL-006 will issue them: allocate rev, upsert the reference, insert. */
function attemptStatements(n: number, refN: number): D1PreparedStatement[] {
  const r = refKey(refN);
  const mid = ulid(mutationCounter++);
  return [
    w.db.prepare("UPDATE meta SET value = value + 1 WHERE key = 'rev'"),
    w.db
      .prepare(
        `INSERT INTO exercise_refs (kind, exercise_id, fingerprint, generator_version, dataset_version, seed, category, difficulty)
         VALUES ('corpus', ?1, ?2, ?3, '2.1.0', NULL, 'C01-A', 1)
         ON CONFLICT (exercise_id, fingerprint, generator_version) DO NOTHING`,
      )
      .bind(r.exercise_id, r.fingerprint, r.generator_version),
    w.db
      .prepare(
        `INSERT INTO attempts (id, session_id, ref_id, outcome, duration_ms, answered_at, device_id, mutation_id, changed_at, rev)
         VALUES (?1, NULL,
           (SELECT id FROM exercise_refs WHERE exercise_id = ?2 AND fingerprint = ?3 AND generator_version = ?4),
           'incorrect', 95000, ?5, ?6, ?7, ?5, (SELECT value FROM meta WHERE key = 'rev'))`,
      )
      .bind(ulid(1_000_000 + n), r.exercise_id, r.fingerprint, r.generator_version, 1_765_270_000_000 + n, DEVICE, mid),
  ];
}

const sum = (rs: D1Result[], k: 'rows_written' | 'rows_read') => rs.reduce((a, r) => a + (r.meta[k] ?? 0), 0);

describe('proposed schema (DATABASE_DESIGN.md §5) on local D1', () => {
  it('documents the implemented migrations exactly (0001–0008), comments and spacing aside', () => {
    const norm = (sql: string) =>
      splitSql(sql).map((s) => s.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')'));
    for (const [file, marker, next] of [
      ['0001_foundation.sql', '-- 0001_foundation.sql', '-- 0002_auth.sql'],
      ['0002_auth.sql', '-- 0002_auth.sql', '-- 0003_personal_core.sql'],
      ['0003_personal_core.sql', '-- 0003_personal_core.sql', '-- 0004_memory_sessions.sql'],
      ['0004_memory_sessions.sql', '-- 0004_memory_sessions.sql', '-- 0005_learning_results.sql'],
      ['0005_learning_results.sql', '-- 0005_learning_results.sql', '-- 0006_personal_items.sql'],
      ['0006_personal_items.sql', '-- 0006_personal_items.sql', '-- 0007_puzzle_sessions.sql'],
      ['0007_puzzle_sessions.sql', '-- 0007_puzzle_sessions.sql', '-- 0008_learning_and_puzzles.sql'],
      ['0008_learning_and_puzzles.sql', '-- 0008_learning_and_puzzles.sql', '-- proposal_history.sql'],
    ] as const) {
      const block = DESIGN_SQL.slice(DESIGN_SQL.indexOf(marker), DESIGN_SQL.indexOf(next));
      expect(norm(block), file).toEqual(
        norm(readFileSync(join(REPO_ROOT, 'cloud', 'worker', 'migrations', file), 'utf8')),
      );
    }
  });

  it('creates all 18 tables', async () => {
    const { results: t } = await w.db
      .prepare(
        "SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name",
      )
      .all<{ name: string }>();
    expect(t.map((x) => x.name)).toHaveLength(18);
    results.tables = t.map((x) => x.name);
  });

  it('enforces foreign keys and json_valid (confirming the design assumptions)', async () => {
    const fk = await w.db.prepare('PRAGMA foreign_keys').all<{ foreign_keys: number }>();
    results.foreignKeysPragma = fk.results[0]?.foreign_keys;
    const orphan = w.db
      .prepare(
        "INSERT INTO attempts (id, ref_id, outcome, answered_at, device_id, mutation_id, changed_at, rev) VALUES (?1, 999999, 'correct', 1, ?2, ?3, 1, 1)",
      )
      .bind(ulid(1), DEVICE, ulid(2))
      .run();
    await expect(orphan).rejects.toThrow(/FOREIGN KEY constraint failed/);
    results.foreignKeysEnforced = true;
    const badJson = w.db
      .prepare(
        "INSERT INTO preferences (key, value, device_id, mutation_id, changed_at, rev) VALUES ('language', 'not json', ?1, ?2, 1, 1)",
      )
      .bind(DEVICE, ulid(3))
      .run();
    await expect(badJson).rejects.toThrow(/CHECK constraint failed/);
    results.jsonValidAvailable = true;
  });

  it('measures rows written and read per attempt (new reference vs. existing reference)', async () => {
    const withNewRef = await w.db.batch(attemptStatements(1, 1));
    const withExistingRef = await w.db.batch(attemptStatements(2, 1));
    results.perAttempt = {
      newReference: { rowsWritten: sum(withNewRef, 'rows_written'), rowsRead: sum(withNewRef, 'rows_read') },
      existingReference: {
        rowsWritten: sum(withExistingRef, 'rows_written'),
        rowsRead: sum(withExistingRef, 'rows_read'),
      },
      estimateInCostDoc: 'about 6 written (3 for the attempt and its 2 indexes, 1 meta, 1.2 new-ref share, 0.8 other)',
    };
    expect(sum(withExistingRef, 'rows_written')).toBeLessThanOrEqual(sum(withNewRef, 'rows_written'));
  });

  it('measures the rows of one unfinished puzzle (G06, D-89): first state, next state, end, and what a pull reads', async () => {
    const sid = ulid(7_000_000);
    let rev = (await w.db.prepare("SELECT value FROM meta WHERE key = 'rev'").first<number>('value'))!;
    const write = async (over: Record<string, unknown>) => {
      const row = {
        zid: sid,
        activity: 'crossword',
        ended: null,
        base_rev: rev,
        id: ulid(7_000_000 + mutationCounter),
      };
      const body = JSON.stringify({ board: 'x'.repeat(20_000) });
      const out = await w.db.batch([
        w.db.prepare(PUSH_SQL.SELECT_SNAPSHOTS).bind(JSON.stringify([sid])),
        w.db.prepare("UPDATE meta SET value = value + 1 WHERE key = 'rev'"),
        w.db
          .prepare(PUSH_SQL.UPSERT_SNAPSHOTS)
          .bind(
            JSON.stringify([{ ...row, body, changed_at: ++mutationCounter, deleted_at: null, i: 1, ...over }]),
            DEVICE,
            1,
          ),
      ]);
      rev++;
      return { rowsWritten: sum(out, 'rows_written'), rowsRead: sum(out, 'rows_read') };
    };
    const first = await write({ base_rev: 0 });
    const next = await write({});
    const end = await write({ ended: 'completed', body: '{}', deleted_at: 1 });
    const kept = await w.db.prepare('SELECT ended, rev FROM puzzle_snapshots WHERE id = ?1').bind(sid).first();
    expect(kept).toEqual({ ended: 'completed', rev });
    results.unfinishedPuzzle = { first, next, end };
    // COST_AND_CAPACITY.md §8 is written with these numbers
    expect(first.rowsWritten).toBeLessThanOrEqual(4);
    expect(next.rowsWritten).toBeLessThanOrEqual(4);
    expect(end.rowsWritten).toBeLessThanOrEqual(4);
    expect(next.rowsRead).toBeLessThanOrEqual(12);
  });

  it('applies a 100-mutation push (300 statements) in one batch inside workerd and measures bytes per row', async () => {
    const get = async <T>(path: string) => (await (await probe.fetch(path)).json()) as T;
    type Push = { statements: number; ms: number; rowsWritten: number; rowsRead: number; sizeAfter: number };
    const emptyFeed = await get<FeedRow[]>(`/probe?since=0&limit=200&tables=${SYNCED.join(',')}`);
    const sizeBefore = (await get<Push>('/push?start=0&count=0')).sizeAfter;
    const newRefs: Push[] = [];
    for (let b = 0; b < 20; b++) newRefs.push(await get<Push>(`/push?start=${10 + b * 100}&count=100`));
    const existingRefs: Push[] = [];
    for (let b = 0; b < 20; b++)
      existingRefs.push(await get<Push>(`/push?start=${5000 + b * 100}&count=100&refBase=10&refMod=2000`));
    const ms = [...newRefs, ...existingRefs].map((p) => p.ms).sort((a, b) => a - b);
    const sizeMid = newRefs[19]!.sizeAfter;
    const sizeAfter = existingRefs[19]!.sizeAfter;
    results.batch = {
      statementsPerBatch: newRefs[0]!.statements,
      batches: 40,
      allSucceeded: true,
      localMillisMedian: ms[20],
      localMillisMax: ms[39],
      rowsWrittenPer100WithNewRefs: newRefs[0]!.rowsWritten,
      rowsWrittenPer100WithExistingRefs: existingRefs[0]!.rowsWritten,
      rowsReadPer100: newRefs[0]!.rowsRead,
    };
    results.storage = {
      bytesPerAttemptWithNewReference: Math.round((sizeMid - sizeBefore) / 2000),
      bytesPerAttemptExistingReference: Math.round((sizeAfter - sizeMid) / 2000),
      estimateInDesignDoc: 'about 210 bytes per attempt with indexes, about 200 per reference',
    };
    for (const p of [...newRefs, ...existingRefs]) expect(p.statements).toBe(300);

    const rev = 10 + 4000; // 4,000 attempts applied above, one rev each, on a fresh database
    const caughtUp = await get<FeedRow[]>(`/probe?since=${rev}&limit=200&tables=${SYNCED.join(',')}`);
    const onePage = await get<FeedRow[]>(`/probe?since=${rev - 200 - 10}&limit=200&tables=${SYNCED.join(',')}`);
    const rows = (f: FeedRow[]) => f.reduce((a, r) => a + r.rowsRead, 0);
    results.changeFeed = {
      tables: SYNCED.length,
      rowsReadEmptyDatabase: rows(emptyFeed),
      rowsReadCaughtUp: rows(caughtUp),
      rowsReadCaughtUpPerTable: Object.fromEntries(caughtUp.map((r) => [r.table, r.rowsRead])),
      rowsReadOnePageOf200: rows(onePage),
      rowsReturnedOnePage: onePage.reduce((a, r) => a + r.returned, 0),
      estimateInCostDoc: '9 rows read per empty pull (counted as 1 per table)',
    };
    expect(onePage.reduce((a, r) => a + r.returned, 0)).toBe(200);
  });
});

describe('validation CPU (Node V8, a proxy for the Worker isolate)', () => {
  // A full push: 100 mutations in CL-002, MAX_MUTATIONS (50) since D-59.
  it('parses and validates a full push body (MAX_MUTATIONS mutations)', () => {
    const exercise = {
      kind: 'corpus',
      exercise_id: 'C01-A-L1-000001',
      fingerprint: '75b1d7f0ff806e78',
      generator_version: 'C01-A@2.1.0',
      dataset_version: '2.1.0',
      category: 'C01-A',
      difficulty: 1,
    };
    const body = JSON.stringify({
      device_id: DEVICE,
      epoch: 1,
      mutations: Array.from({ length: MAX_MUTATIONS }, (_, i) => ({
        id: ulid(5_000_000 + i),
        entity: 'attempt',
        op: 'upsert',
        changed_at: 1_765_270_000_000 + i,
        data: {
          id: ulid(6_000_000 + i),
          exercise,
          session_id: null,
          outcome: 'incorrect',
          duration_ms: 95000,
          answered_at: 1_765_270_000_000,
        },
      })),
    });
    const runs: number[] = [];
    for (let i = 0; i < 300; i++) {
      const t0 = performance.now();
      try {
        validatePushRequest(JSON.parse(body));
      } catch (e) {
        // CL-002 enables no entity: the last check rejects the request after every structural check has run.
        if (!(e instanceof ApiError) || !e.message.endsWith('not enabled on this server')) throw e;
      }
      runs.push(performance.now() - t0);
    }
    runs.sort((a, b) => a - b);
    results.validation = {
      mutations: MAX_MUTATIONS,
      bodyBytes: body.length,
      millisMedian: +runs[150]!.toFixed(3),
      millisP99: +runs[296]!.toFixed(3),
      workersFreeCpuLimitMillis: 10,
    };
    expect(runs[150]!).toBeLessThan(10);
  });

  it('parses and checks the largest unfinished puzzles that fit in one request (four of about 45 KiB)', () => {
    const doc = (n: number) => {
      const id = ulid(8_000_000 + n);
      const cells = Array.from({ length: 2_200 }, (_, i) => ({ r: i % 21, l: 'س' }));
      return {
        id,
        activity: 'crossword',
        format: 1,
        session: {
          id,
          activity: 'crossword',
          mode: 'play',
          status: 'active',
          startedAt: 1,
          updatedAt: 1,
          activeMs: 1,
          items: [{ kind: 'crossword', ref: { id: 'x' } }],
        },
        play: { id, schema: 1, kind: 'crossword', puzzle: { cells }, state: {} },
        times: { [DEVICE]: 1 },
      };
    };
    const body = JSON.stringify({
      device_id: DEVICE,
      epoch: 1,
      mutations: Array.from({ length: 4 }, (_, n) => ({
        id: ulid(9_000_000 + n),
        entity: 'puzzle_snapshot',
        op: 'upsert',
        changed_at: 1_765_270_000_000,
        base_rev: 0,
        data: { snapshot: doc(n) },
      })),
    });
    const runs: number[] = [];
    for (let i = 0; i < 200; i++) {
      const t0 = performance.now();
      const parsed = parsePush(JSON.parse(body));
      runs.push(performance.now() - t0);
      expect(parsed.mutations.every((m) => m.entity === 'puzzle_snapshot' && !m.data.tooLarge)).toBe(true);
    }
    runs.sort((a, b) => a - b);
    results.unfinishedPuzzleValidation = {
      bodyBytes: new TextEncoder().encode(body).byteLength,
      millisMedian: +runs[100]!.toFixed(3),
      millisP99: +runs[197]!.toFixed(3),
    };
    expect(runs[100]!).toBeLessThan(10);
  });
});
