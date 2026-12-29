// CL-004 synchronisation endpoints against local D1 (Miniflare/workerd), synthetic data only
// (docs/cloud/API_DESIGN.md §4–5, docs/cloud/OFFLINE_SYNC.md §4–7). Sessions are inserted directly and access tokens
// signed with the synthetic test key; sign-in itself is covered by auth.test.ts.
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  CHANGES_SESSION_LIMIT,
  MAX_BODY_BYTES,
  MAX_ITEM_BYTES,
  MAX_MUTATIONS,
  MAX_SESSION_BYTES,
} from '../src/config.ts';
import { PUSH_SQL } from '../src/sync.ts';
import { APP_ORIGIN, TEST_ACCESS_KEY, applyMigrations, startWorker, type Harness } from './support.ts';

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
let counter = 1;
/** Deterministic, increasing synthetic ULIDs. */
function ulid(n = counter++): string {
  let s = '';
  for (let i = 0; i < 16; i++) {
    s = CROCKFORD[n % 32]! + s;
    n = Math.floor(n / 32);
  }
  return '01JF5N7M3H' + s;
}
const DEVICE_A = '01JF0000000000000000000AAA';
const DEVICE_B = '01JF0000000000000000000BBB';
const T0 = Date.now() - 60_000;

const ref = (n: number, over: Record<string, unknown> = {}) => ({
  kind: 'corpus',
  exercise_id: `C02-L3-${String(n).padStart(6, '0')}`,
  fingerprint: (0xabc00000 + n).toString(16).padStart(16, '0'),
  generator_version: 'C02@2.1.0',
  dataset_version: '2.1.0',
  category: 'C02',
  difficulty: 3,
  ...over,
});
const generated = {
  kind: 'generated',
  exercise_id: 'G-C04-L2-ABCDEF1234',
  fingerprint: 'abcdef1234567890',
  generator_version: 'C04@2.1.0',
  seed: 'synthetic-seed-42',
  category: 'C04',
  difficulty: 2,
};

type Json = Record<string, unknown>;
const fav = (id: string, op: 'upsert' | 'delete', changed_at: number, exercise: Json) => ({
  id,
  entity: 'favorite',
  op,
  changed_at,
  data: { exercise },
});
const pref = (id: string, key: string, value: unknown, changed_at: number, op: 'upsert' | 'delete' = 'upsert') => ({
  id,
  entity: 'preference',
  op,
  changed_at,
  data: op === 'upsert' ? { key, value } : { key },
});

let w: Harness;
let token: string;

function access(sessionId: string, epoch: number, exp = Date.now() + 10 * 60_000) {
  const body = `a1.${sessionId}.${exp}.${epoch}`;
  const sig = createHmac('sha256', Buffer.from(TEST_ACCESS_KEY, 'base64')).update(body).digest('base64url');
  return `${body}.${sig}`;
}

async function newSession(epoch = 1): Promise<string> {
  const id = ulid();
  const now = Date.now();
  await w.db
    .prepare(
      'INSERT INTO sessions (id, label, refresh_hash, created_at, last_used_at, expires_at) VALUES (?1, ?2, ?3, ?4, ?4, ?5)',
    )
    .bind(id, 'Test', createHash('sha256').update(randomBytes(32)).digest('hex'), now, now + 86_400_000)
    .run();
  return access(id, epoch);
}

async function push(body: unknown, t = token) {
  const res = await w.fetch('/v1/sync/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}`, Origin: APP_ORIGIN },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as Json };
}
const ok = async (device: string, mutations: unknown[], epoch = 1) => {
  const r = await push({ device_id: device, epoch, mutations });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body as { epoch: number; epoch_changed?: boolean; results: Json[] };
};
async function feed(q: string, t = token) {
  const res = await w.fetch(`/v1/sync/changes?${q}`, { headers: { Authorization: `Bearer ${t}`, Origin: APP_ORIGIN } });
  return { status: res.status, body: (await res.json()) as Json };
}
const rows = async (sql: string) => (await w.db.prepare(sql).all()).results as Json[];
const metaRev = async () => ((await rows("SELECT value FROM meta WHERE key = 'rev'"))[0]!.value as number) ?? -1;

async function reset() {
  for (const t of [
    'favorites',
    'preferences',
    'exercise_refs',
    'learning_sessions',
    'personal_items',
    'puzzle_sessions',
  ])
    await w.db.prepare(`DELETE FROM ${t}`).run();
  await w.db.prepare("UPDATE meta SET value = 0 WHERE key IN ('rev', 'horizon_rev', 'horizon_time')").run();
  await w.db.prepare("UPDATE meta SET value = 1 WHERE key = 'epoch'").run();
  token = await newSession();
}

beforeAll(async () => {
  w = await startWorker();
});
afterAll(async () => {
  await w.mf.dispose();
});
beforeEach(reset);

describe('POST /v1/sync/push', () => {
  it('applies favourites and preferences with increasing revs, one write transaction per push', async () => {
    const m1 = ulid();
    const m2 = ulid();
    const m3 = ulid();
    const r = await ok(DEVICE_A, [
      fav(m1, 'upsert', T0, ref(1)),
      fav(m2, 'upsert', T0 + 1, generated),
      pref(m3, 'language', 'en', T0 + 2),
    ]);
    expect(r.results).toEqual([
      { id: m1, status: 'applied', rev: 1 },
      { id: m2, status: 'applied', rev: 2 },
      { id: m3, status: 'applied', rev: 3 },
    ]);
    expect(await metaRev()).toBe(3);
    expect(await rows('SELECT kind, seed FROM exercise_refs ORDER BY id')).toEqual([
      { kind: 'corpus', seed: null },
      { kind: 'generated', seed: 'synthetic-seed-42' },
    ]);
    expect(await rows('SELECT key, value, device_id, mutation_id FROM preferences')).toEqual([
      { key: 'language', value: '"en"', device_id: DEVICE_A, mutation_id: m3 },
    ]);
  });

  it('first contact (epoch 0) and a restored server (other epoch) apply nothing and return the current epoch', async () => {
    for (const epoch of [0, 7]) {
      const r = await ok(DEVICE_A, [fav(ulid(), 'upsert', T0, ref(1))], epoch);
      expect(r).toEqual({ epoch: 1, epoch_changed: true, results: [] });
    }
    expect(await rows('SELECT * FROM favorites')).toEqual([]);
    expect(await metaRev()).toBe(0);
  });

  it('a replayed push (lost response) is a duplicate and writes nothing', async () => {
    const m = ulid();
    const body = [fav(m, 'upsert', T0, ref(1)), pref(ulid(), 'shortcuts', false, T0)];
    const first = await ok(DEVICE_A, body);
    const before = await metaRev();
    const again = await ok(DEVICE_A, body);
    expect(again.results.map((x) => x.status)).toEqual(['duplicate', 'duplicate']);
    expect(again.results.map((x) => x.rev)).toEqual(first.results.map((x) => x.rev));
    expect(await metaRev()).toBe(before);
  });

  it('last writer wins on (changed_at, device_id), whatever the arrival order', async () => {
    const newer = fav(ulid(), 'delete', T0 + 10, ref(1));
    const older = fav(ulid(), 'upsert', T0 + 5, ref(1));
    expect((await ok(DEVICE_B, [newer])).results[0]!.status).toBe('applied');
    const late = (await ok(DEVICE_A, [older])).results[0]!;
    expect(late.status).toBe('superseded');
    expect(late.current).toMatchObject({ entity: 'favorite', deleted: true, changed_at: T0 + 10, device_id: DEVICE_B });
    // the same two mutations in the other order give the same final row
    await reset();
    await ok(DEVICE_A, [older]);
    expect((await ok(DEVICE_B, [newer])).results[0]!.status).toBe('applied');
    expect(await rows('SELECT changed_at, device_id, deleted_at FROM favorites')).toEqual([
      { changed_at: T0 + 10, device_id: DEVICE_B, deleted_at: T0 + 10 },
    ]);
  });

  it('equal changed_at from two devices: the larger device id wins on every server and in every order', async () => {
    const a = pref(ulid(), 'defaultLevel', 2, T0);
    const b = pref(ulid(), 'defaultLevel', 4, T0);
    await ok(DEVICE_A, [a]);
    expect((await ok(DEVICE_B, [b])).results[0]!.status).toBe('applied');
    await reset();
    await ok(DEVICE_B, [b]);
    const r = (await ok(DEVICE_A, [a])).results[0]!;
    expect(r.status).toBe('superseded');
    expect(r.current).toMatchObject({ data: { key: 'defaultLevel', value: 4 } });
  });

  it('delete then late upsert: the tombstone keeps the record deleted; a newer upsert revives it', async () => {
    await ok(DEVICE_A, [fav(ulid(), 'upsert', T0, ref(1))]);
    await ok(DEVICE_B, [fav(ulid(), 'delete', T0 + 20, ref(1))]);
    expect((await ok(DEVICE_A, [fav(ulid(), 'upsert', T0 + 10, ref(1))])).results[0]!.status).toBe('superseded');
    expect((await ok(DEVICE_A, [fav(ulid(), 'upsert', T0 + 30, ref(1))])).results[0]!.status).toBe('applied');
    expect(await rows('SELECT deleted_at FROM favorites')).toEqual([{ deleted_at: null }]);
  });

  it('a delete of a record the server never had stores a tombstone (an older upsert arriving later loses)', async () => {
    expect((await ok(DEVICE_A, [fav(ulid(), 'delete', T0 + 5, ref(9))])).results[0]!.status).toBe('applied');
    expect((await ok(DEVICE_B, [fav(ulid(), 'upsert', T0, ref(9))])).results[0]!.status).toBe('superseded');
  });

  it('two mutations of one record in one push: both decided in order, the later one is the row', async () => {
    const m1 = ulid();
    const m2 = ulid();
    const r = await ok(DEVICE_A, [pref(m1, 'theme', 'dark', T0), pref(m2, 'theme', 'light', T0 + 1)]);
    expect(r.results[0]).toMatchObject({ id: m1, status: 'superseded', current: { data: { value: 'light' } } });
    expect(r.results[1]).toMatchObject({ id: m2, status: 'applied' });
  });

  it('partial failure: rejected mutations (future, too old, invalid value) do not stop the others', async () => {
    await w.db.prepare("UPDATE meta SET value = ?1 WHERE key = 'horizon_time'").bind(T0).run();
    const good = ulid();
    const r = await ok(DEVICE_A, [
      fav(ulid(), 'upsert', Date.now() + 10 * 60_000, ref(1)),
      fav(ulid(), 'upsert', T0 - 1, ref(2)),
      pref(ulid(), 'uiScale', 900, T0 + 1),
      pref(ulid(), 'arabic', { family: 'x', size: 16 }, T0 + 1),
      fav(good, 'upsert', T0 + 1, ref(3)),
    ]);
    expect(r.results.map((x) => (x.status === 'rejected' ? x.reason : x.status))).toEqual([
      'future',
      'too_old',
      'invalid_value',
      'invalid_value',
      'applied',
    ]);
    expect(await rows('SELECT count(*) AS n FROM favorites')).toEqual([{ n: 1 }]);
  });

  it('keeps independent Arabic and English font settings as separate keys', async () => {
    const ar = { family: 'aref-ruqaa', size: 18, weight: 400, lineHeight: 1.8 };
    const en = { family: 'inter', size: 15, weight: 400, lineHeight: 1.5 };
    await ok(DEVICE_A, [pref(ulid(), 'arabic', ar, T0), pref(ulid(), 'english', en, T0)]);
    await ok(DEVICE_B, [pref(ulid(), 'english', { ...en, size: 17 }, T0 + 1)]);
    const f = await feed('since=0');
    const values = Object.fromEntries(
      (f.body.changes as { key: string; data: { value: unknown } }[]).map((c) => [c.key, c.data.value]),
    );
    expect(values).toEqual({ arabic: ar, english: { ...en, size: 17 } });
  });

  it('SQL-shaped strings are stored verbatim (prepared statements only)', async () => {
    const evil = "x'); DROP TABLE favorites; --";
    await ok(DEVICE_A, [fav(ulid(), 'upsert', T0, { ...generated, seed: evil })]);
    expect(await rows('SELECT seed FROM exercise_refs')).toEqual([{ seed: evil }]);
    expect(await rows('SELECT count(*) AS n FROM favorites')).toEqual([{ n: 1 }]);
  });

  it('rejects malformed requests whole (400/413) and writes nothing', async () => {
    const bads: unknown[] = [
      { device_id: DEVICE_A, epoch: 1, mutations: [fav(ulid(), 'upsert', T0, { ...ref(1), extra: 1 })] },
      { device_id: DEVICE_A, epoch: 1, mutations: [fav(ulid(), 'upsert', T0, { ...ref(1), exercise_id: 'bad id' })] },
      { device_id: DEVICE_A, epoch: 1, mutations: [pref(ulid(), 'password', 'x', T0)] },
      { device_id: DEVICE_A, epoch: 1, mutations: [{ ...pref(ulid(), 'theme', 'dark', T0), data: { key: 'theme' } }] },
      {
        device_id: DEVICE_A,
        epoch: 1,
        mutations: [{ ...fav(ulid(), 'upsert', T0, ref(1)), data: { exercise: ref(1), owner: 1 } }],
      },
      { device_id: DEVICE_A, epoch: 1, mutations: [pref(ulid(), 'pdf', 'x'.repeat(5000), T0)] },
      { device_id: DEVICE_A, epoch: 1, owner_id: 1, mutations: [pref(ulid(), 'theme', 'dark', T0)] },
      { device_id: DEVICE_A, epoch: 1, mutations: [{ ...fav(ulid(), 'upsert', T0, ref(1)), entity: 'attempt' }] },
      { device_id: DEVICE_A, epoch: -1, mutations: [pref(ulid(), 'theme', 'dark', T0)] },
    ];
    for (const b of bads) {
      const r = await push(b);
      expect(r.status, JSON.stringify(b).slice(0, 120)).toBe(400);
      expect((r.body.error as Json).code).toBe('invalid_request');
    }
    const many = Array.from({ length: 101 }, (_, i) => pref(ulid(), 'theme', 'dark', T0 + i));
    expect((await push({ device_id: DEVICE_A, epoch: 1, mutations: many })).status).toBe(413);
    const huge = await w.fetch('/v1/sync/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: 'x'.repeat(MAX_BODY_BYTES + 1),
    });
    expect(huge.status).toBe(413);
    expect(await metaRev()).toBe(0);
    expect(await rows('SELECT count(*) AS n FROM exercise_refs')).toEqual([{ n: 0 }]);
  });

  it('a full push (MAX_MUTATIONS = 50) is applied in one transaction', async () => {
    const ms = Array.from({ length: MAX_MUTATIONS }, (_, i) => fav(ulid(), 'upsert', T0 + i, ref(100 + i)));
    const r = await ok(DEVICE_A, ms);
    expect(r.results.every((x) => x.status === 'applied')).toBe(true);
    expect(await metaRev()).toBe(MAX_MUTATIONS);
  });

  it('set-based writes (D-59): interleaved favourites and preferences get consecutive revs in mutation order', async () => {
    await ok(DEVICE_B, [fav(ulid(), 'upsert', T0 + 50, ref(7))]); // rev 1, newer than the A write of ref(7) below
    const ids = Array.from({ length: 7 }, () => ulid());
    const r = await ok(DEVICE_A, [
      fav(ids[0]!, 'upsert', T0, ref(5)),
      pref(ids[1]!, 'language', 'ar', T0),
      fav(ids[2]!, 'upsert', T0, ref(7)), // superseded in memory: no rev
      fav(ids[3]!, 'delete', T0 + 1, ref(6)), // tombstone of a record the server never had
      pref(ids[4]!, 'theme', 'dark', T0),
      fav(ids[5]!, 'upsert', T0 + 2, ref(5)), // the same record again, later: applied over ids[0]
      fav(ids[6]!, 'upsert', T0 + 3, generated),
    ]);
    expect(r.results.map((x) => [x.status, x.rev])).toEqual([
      ['superseded', 6],
      ['applied', 3],
      ['superseded', 1],
      ['applied', 4],
      ['applied', 5],
      ['applied', 6],
      ['applied', 7],
    ]);
    expect(await metaRev()).toBe(7); // 1 + six planned mutations (the in-memory superseded one takes no number)
    expect(
      await rows(
        'SELECT f.rev, f.mutation_id, f.deleted_at, r.exercise_id FROM favorites f JOIN exercise_refs r ON r.id = f.ref_id ORDER BY f.rev',
      ),
    ).toEqual([
      { rev: 1, mutation_id: expect.any(String), deleted_at: null, exercise_id: ref(7).exercise_id },
      { rev: 4, mutation_id: ids[3], deleted_at: T0 + 1, exercise_id: ref(6).exercise_id },
      { rev: 6, mutation_id: ids[5], deleted_at: null, exercise_id: ref(5).exercise_id },
      { rev: 7, mutation_id: ids[6], deleted_at: null, exercise_id: generated.exercise_id },
    ]);
    expect(await rows('SELECT count(*) AS n FROM exercise_refs')).toEqual([{ n: 4 }]);
    // a snapshot holds the live rows (B's ref(7) kept rev 1; the tombstone, rev 4, is left out)
    const f = (await feed('since=0')).body as { changes: { rev: number }[] };
    expect(f.changes.map((c) => c.rev)).toEqual([1, 3, 5, 6, 7]);
  });

  it('set-based statements use the unique indexes: no table scan, whatever the table size', async () => {
    for (const [name, sql] of Object.entries(PUSH_SQL)) {
      const plan = (
        await w.db
          .prepare(`EXPLAIN QUERY PLAN ${sql}`)
          .bind(...(name.startsWith('UPSERT_') ? ['[]', DEVICE_A, 1] : ['[]']))
          .all()
      ).results as {
        detail: string;
      }[];
      // only the bound JSON array (json_each, alias j) may be scanned; every table is searched through an index
      const scans = plan.map((p) => p.detail).filter((d) => d.startsWith('SCAN ') && !/^SCAN (j |json_each)/.test(d));
      expect(scans, `${name}: ${plan.map((p) => p.detail).join(' / ')}`).toEqual([]);
    }
  });
});

describe('authorisation of the sync routes', () => {
  it('refuses missing, forged, expired, revoked and old-epoch tokens before touching data', async () => {
    const body = { device_id: DEVICE_A, epoch: 1, mutations: [pref(ulid(), 'theme', 'dark', T0)] };
    const sid = token.split('.')[1]!;
    const forged = token.slice(0, -2) + (token.endsWith('AA') ? 'BB' : 'AA');
    for (const t of ['', 'garbage', forged, access(sid, 1, Date.now() - 1), access(sid, 2)]) {
      expect((await push(body, t)).status).toBe(401);
      expect((await feed('since=0', t)).status).toBe(401);
    }
    await w.db.prepare('UPDATE sessions SET revoked_at = ?1 WHERE id = ?2').bind(Date.now(), sid).run();
    expect((await push(body)).status).toBe(401);
    expect((await feed('since=0')).status).toBe(401);
    expect(await metaRev()).toBe(0);
  });

  it('a signed token of a revoked or old-epoch session gets 401, not a validation error, for bad bodies and queries (D-59)', async () => {
    const raw = async (body: string, t: string) =>
      (
        await w.fetch('/v1/sync/push', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}`, Origin: APP_ORIGIN },
          body,
        })
      ).status;
    const badBodies = [
      '{"device_id":',
      JSON.stringify({ device_id: 'nope', epoch: 1, mutations: [] }),
      'x'.repeat(MAX_BODY_BYTES + 1),
    ];
    // the live session: the same requests are refused as invalid (400 or 413), so the 401s below come from the session
    for (const b of badBodies) expect([400, 413]).toContain(await raw(b, token));
    expect((await feed('since=-1')).status).toBe(400);

    const oldEpoch = token.split('.')[1]!;
    const stale = access(oldEpoch, 2); // signed, but for another epoch
    const revoked = await newSession();
    await w.db
      .prepare('UPDATE sessions SET revoked_at = ?1 WHERE id = ?2')
      .bind(Date.now(), revoked.split('.')[1])
      .run();
    for (const t of [stale, revoked]) {
      for (const b of badBodies) expect(await raw(b, t)).toBe(401);
      expect((await feed('since=-1', t)).status).toBe(401);
      expect((await feed('since=0', t)).status).toBe(401);
    }
    expect(await metaRev()).toBe(0);
  });

  it('read-only mode refuses pushes (503) but serves the change feed; off refuses both', async () => {
    const ro = await startWorker({ CLOUD_MODE: 'read-only' }, false);
    try {
      await applyMigrations(ro.db);
      const now = Date.now();
      const sid = ulid();
      await ro.db
        .prepare(
          'INSERT INTO sessions (id, label, refresh_hash, created_at, last_used_at, expires_at) VALUES (?1, ?2, ?3, ?4, ?4, ?5)',
        )
        .bind(sid, 'Test', 'a'.repeat(64), now, now + 86_400_000)
        .run();
      const t = access(sid, 1);
      const h = { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' };
      const body = JSON.stringify({ device_id: DEVICE_A, epoch: 1, mutations: [pref(ulid(), 'theme', 'dark', T0)] });
      expect((await ro.fetch('/v1/sync/push', { method: 'POST', headers: h, body })).status).toBe(503);
      expect((await ro.fetch('/v1/sync/changes?since=0', { headers: h })).status).toBe(200);
    } finally {
      await ro.mf.dispose();
    }
  });
});

describe('GET /v1/sync/changes', () => {
  it('pages by rev across tables, with tombstones in incremental pages and none in a snapshot', async () => {
    await ok(DEVICE_A, [fav(ulid(), 'upsert', T0, ref(1)), pref(ulid(), 'theme', 'dark', T0)]);
    await ok(DEVICE_A, [fav(ulid(), 'upsert', T0 + 1, ref(2)), pref(ulid(), 'shortcuts', false, T0 + 1)]);
    await ok(DEVICE_A, [fav(ulid(), 'delete', T0 + 2, ref(1))]);
    const p1 = await feed('since=0&limit=2');
    expect(p1.body).toMatchObject({ epoch: 1, next: 3, more: true, snapshot: true });
    expect((p1.body.changes as Json[]).map((c) => c.rev)).toEqual([2, 3]); // rev 1 was deleted later (rev 5)
    const p2 = await feed('since=3&limit=2&snapshot=1');
    expect((p2.body.changes as Json[]).map((c) => c.rev)).toEqual([4]);
    expect(p2.body.more).toBe(false);
    const inc = await feed('since=2');
    expect((inc.body.changes as Json[]).map((c) => [c.rev, c.deleted])).toEqual([
      [3, false],
      [4, false],
      [5, true],
    ]);
    const tomb = (inc.body.changes as Json[])[2]!;
    expect(tomb).toMatchObject({ entity: 'favorite', key: `${ref(1).exercise_id}|${ref(1).fingerprint}|C02@2.1.0` });
    expect((tomb.data as Json).exercise).toMatchObject({ exercise_id: ref(1).exercise_id });
    const empty = await feed('since=5');
    expect(empty.body).toMatchObject({ changes: [], next: 5, more: false });
  });

  it('a checkpoint below the pruning horizon gets 410; a snapshot never does', async () => {
    await w.db.prepare("UPDATE meta SET value = 10 WHERE key = 'horizon_rev'").run();
    expect((await feed('since=5')).status).toBe(410);
    expect(((await feed('since=5')).body.error as Json).code).toBe('checkpoint_expired');
    expect((await feed('since=0')).status).toBe(200);
    expect((await feed('since=5&snapshot=1')).status).toBe(200);
    expect((await feed('since=10')).status).toBe(200);
  });

  it('validates the query strictly', async () => {
    for (const q of [
      '',
      'since=-1',
      'since=1&since=2',
      'since=0&limit=0',
      'since=0&limit=501',
      'since=0&snapshot=yes',
      'since=0&user=1',
    ])
      expect((await feed(q)).status, q).toBe(400);
  });

  it('two devices converge: every device that pulls everything ends with the same rows', async () => {
    const tokenB = await newSession();
    await ok(DEVICE_A, [fav(ulid(), 'upsert', T0, ref(1)), pref(ulid(), 'language', 'en', T0)]);
    const pb = await push(
      {
        device_id: DEVICE_B,
        epoch: 1,
        mutations: [fav(ulid(), 'delete', T0 + 5, ref(1)), pref(ulid(), 'language', 'ar', T0 - 5)],
      },
      tokenB,
    );
    expect((pb.body.results as Json[]).map((r) => r.status)).toEqual(['applied', 'superseded']);
    const a = await feed('since=0');
    const b = await feed('since=0', tokenB);
    expect(a.body.changes).toEqual(b.body.changes);
    expect(a.body.changes).toEqual([
      expect.objectContaining({ entity: 'preference', key: 'language', data: { key: 'language', value: 'en' } }),
    ]);
  });
});

// ---------- learning sessions (D-62, owner feedback FB-07; migration 0005)

const session = (sid: string, status: 'active' | 'completed', over: Json = {}) => ({
  schema: 1,
  id: sid,
  activity: 'math',
  mode: 'test',
  status,
  startedAt: T0,
  updatedAt: T0,
  activeMs: 1000,
  language: 'en',
  items: [{ kind: 'math', ref: ref(1), points: 1, attempts: [], hints: 0, revealed: false, activeMs: 1000 }],
  summary: { kind: 'math', earned: status === 'completed' ? 1 : 0, possible: 1 },
  ...over,
});
const sess = (id: string, op: 'upsert' | 'delete', changed_at: number, s: Json) => ({
  id,
  entity: 'practice_session',
  op,
  changed_at,
  data: { session: s },
});

describe('learning sessions (D-62)', () => {
  it('a session is stored verbatim and comes back through the feed as JSON text', async () => {
    const sid = ulid();
    const doc = session(sid, 'active', { note: "'; DROP TABLE learning_sessions; --", ar: 'اختبار' });
    const r = await ok(DEVICE_A, [sess(ulid(), 'upsert', T0, doc)]);
    expect(r.results[0]).toMatchObject({ status: 'applied', rev: 1 });
    const [row] = await rows('SELECT id, activity, mode, status, started_at, body FROM learning_sessions');
    expect(row).toMatchObject({ id: sid, activity: 'math', mode: 'test', status: 'active', started_at: T0 });
    expect(JSON.parse(row!.body as string)).toEqual(doc);
    const f = (await feed('since=0')).body as { changes: Json[] };
    expect(f.changes).toHaveLength(1);
    expect(f.changes[0]).toMatchObject({ entity: 'practice_session', key: sid, deleted: false });
    expect(JSON.parse((f.changes[0]!.data as { session_json: string }).session_json)).toEqual(doc);
  });

  it('a completed session is final: a later upsert is superseded by it, whatever its time; a delete still works', async () => {
    const sid = ulid();
    await ok(DEVICE_A, [sess(ulid(), 'upsert', T0, session(sid, 'active'))]);
    await ok(DEVICE_A, [sess(ulid(), 'upsert', T0 + 10, session(sid, 'completed'))]);
    const later = await ok(DEVICE_B, [sess(ulid(), 'upsert', T0 + 20, session(sid, 'active', { activeMs: 5 }))]);
    expect(later.results[0]).toMatchObject({ status: 'superseded', current: { key: sid, deleted: false } });
    const kept = await rows('SELECT status, body FROM learning_sessions');
    expect(kept[0]!.status).toBe('completed');
    expect(JSON.parse(kept[0]!.body as string).activeMs).toBe(1000);
    const del = await ok(DEVICE_B, [
      sess(ulid(), 'delete', T0 + 30, { id: sid, activity: 'math', mode: 'test', status: 'completed', startedAt: T0 }),
    ]);
    expect(del.results[0]).toMatchObject({ status: 'applied' });
    const f = (await feed('since=2')).body as { changes: Json[] };
    expect(f.changes.at(-1)).toMatchObject({ key: sid, deleted: true });
    expect(f.changes.at(-1)!.data).toBeUndefined();
    // the deletion removes the document itself: only the tombstone's sync columns remain (D-62, owner deletion)
    expect(await rows('SELECT body FROM learning_sessions')).toEqual([{ body: '{}' }]);
  });

  it('later upserts of a completed session are superseded, also within one push', async () => {
    const sid = ulid();
    await ok(DEVICE_A, [sess(ulid(), 'upsert', T0 + 50, session(sid, 'completed'))]);
    // the same push applies "active" first then "completed": the second is final; a third upsert loses
    const r = await ok(DEVICE_A, [sess(ulid(), 'upsert', T0 + 60, session(sid, 'active'))]);
    expect(r.results[0]).toMatchObject({ status: 'superseded' });
    const sid2 = ulid();
    const two = await ok(DEVICE_A, [
      sess(ulid(), 'upsert', T0, session(sid2, 'completed')),
      sess(ulid(), 'upsert', T0 + 1, session(sid2, 'active')),
    ]);
    expect(two.results.map((x) => x.status)).toEqual(['applied', 'superseded']);
  });

  it('the SQL guard alone keeps a completed session final (a write decided before a racing completion)', async () => {
    const sid = ulid();
    await ok(DEVICE_A, [sess(ulid(), 'upsert', T0, session(sid, 'completed'))]);
    const write = JSON.stringify([
      {
        sid,
        activity: 'math',
        mode: 'test',
        status: 'active',
        started_at: T0,
        body: '{}',
        id: ulid(),
        changed_at: T0 + 99,
        deleted_at: null,
        i: 1,
      },
    ]);
    await w.db.prepare(PUSH_SQL.UPSERT_SESSIONS).bind(write, DEVICE_B, 1).run();
    const [row] = await rows('SELECT status, device_id, changed_at FROM learning_sessions');
    expect(row).toEqual({ status: 'completed', device_id: DEVICE_A, changed_at: T0 });
  });

  it('a replayed push is a duplicate; an older write loses to a newer one (last writer wins)', async () => {
    const sid = ulid();
    const m = sess(ulid(), 'upsert', T0 + 5, session(sid, 'active', { activeMs: 2 }));
    await ok(DEVICE_A, [m]);
    expect((await ok(DEVICE_A, [m])).results[0]).toMatchObject({ status: 'duplicate' });
    const older = await ok(DEVICE_B, [sess(ulid(), 'upsert', T0, session(sid, 'active', { activeMs: 1 }))]);
    expect(older.results[0]).toMatchObject({ status: 'superseded' });
  });

  it('a session over 60 KiB is rejected on its own (too_large); the rest of the push is applied', async () => {
    const big = session(ulid(), 'completed', { pad: 'x'.repeat(MAX_SESSION_BYTES) });
    const r = await ok(DEVICE_A, [sess(ulid(), 'upsert', T0, big), pref(ulid(), 'language', 'ar', T0)]);
    expect(r.results.map((x) => x.status)).toEqual(['rejected', 'applied']);
    expect(r.results[0]).toMatchObject({ reason: 'too_large' });
    expect(await rows('SELECT count(*) AS n FROM learning_sessions')).toEqual([{ n: 0 }]);
  });

  it('malformed session payloads are refused whole (400)', async () => {
    const bad = [
      { session: { ...session('not-a-ulid', 'active') } },
      { session: { ...session(ulid(), 'active'), activity: 'draughts' } },
      { session: { ...session(ulid(), 'active'), status: 'graded' } },
      { session: { ...session(ulid(), 'active'), startedAt: -1 } },
      { session: 'text' },
      { session: session(ulid(), 'active'), extra: 1 },
    ];
    for (const data of bad) {
      const r = await push({
        device_id: DEVICE_A,
        epoch: 1,
        mutations: [{ id: ulid(), entity: 'practice_session', op: 'upsert', changed_at: T0, data }],
      });
      expect(r.status, JSON.stringify(data).slice(0, 80)).toBe(400);
    }
    expect(await rows('SELECT count(*) AS n FROM learning_sessions')).toEqual([{ n: 0 }]);
  });

  it('the feed pages sessions at most CHANGES_SESSION_LIMIT at a time and never skips a change of another table', async () => {
    // 25 sessions interleaved with 25 preferences writes: revs alternate
    const keys = ['language', 'defaultQuantity', 'defaultLevel', 'answersVisible', 'solutionsVisible'];
    for (let i = 0; i < 25; i++)
      await ok(
        DEVICE_A,
        [
          sess(ulid(), 'upsert', T0 + i, session(ulid(), 'completed')),
          pref(ulid(), keys[i % 5]!, i % 2 === 0 ? 'ar' : 'en', T0 + i, 'upsert'),
        ].filter((m) => m.entity === 'practice_session' || keys[i % 5] === 'language'),
      );
    const seen: number[] = [];
    let since = 0;
    let snapshot = false;
    for (let guard = 0; guard < 10; guard++) {
      const q = `since=${since}&limit=200${snapshot ? '&snapshot=1' : ''}`;
      const page = (await feed(q)).body as { changes: { rev: number; entity: string }[]; next: number; more: boolean };
      expect(page.changes.filter((c) => c.entity === 'practice_session').length).toBeLessThanOrEqual(
        CHANGES_SESSION_LIMIT,
      );
      seen.push(...page.changes.map((c) => c.rev));
      since = page.next;
      snapshot = true;
      if (!page.more) break;
    }
    expect(new Set(seen).size).toBe(seen.length); // nothing twice
    const live = await rows(
      'SELECT count(*) AS n FROM (SELECT rev FROM learning_sessions UNION ALL SELECT rev FROM preferences WHERE deleted_at IS NULL)',
    );
    expect(seen.length).toBe(live[0]!.n);
    expect([...seen].sort((a, b) => a - b)).toEqual(seen); // in rev order
  });
});

// ---------- personal items (Algevia 3.0 Release B, D-63; migration 0006)

const item = (id: string, kind: string, data: Json, updatedAt = T0) => ({ id, kind, updatedAt, data });
const itm = (id: string, op: 'upsert' | 'delete', changed_at: number, it: Json) => ({
  id,
  entity: 'personal_item',
  op,
  changed_at,
  data: { item: it },
});

// ---------- logic-puzzle sessions (Algevia 3.0 Release F, D-68; migration 0007)

const puzzleSession = (sid: string, activity: string, status: 'active' | 'completed', over: Json = {}) => ({
  ...session(sid, status),
  activity,
  mode: 'play',
  items: [{ kind: activity, ref: { id: 'KAK-L1-0123ABCD', seed: 's' }, total: 9, correct: 4, completed: false }],
  summary: { kind: 'puzzle', total: 9, correct: 4, completed: false, assisted: false, percent: 44.4 },
  ...over,
});

describe('logic-puzzle sessions (Release F, D-68)', () => {
  it('a puzzle session goes to puzzle_sessions, a mathematics session stays in learning_sessions; one feed has both', async () => {
    const p = ulid();
    const m = ulid();
    const r = await ok(DEVICE_A, [
      sess(ulid(), 'upsert', T0, puzzleSession(p, 'kakuro', 'active')),
      sess(ulid(), 'upsert', T0 + 1, session(m, 'active')),
    ]);
    expect(r.results.map((x) => x.status)).toEqual(['applied', 'applied']);
    expect(await rows('SELECT id, activity, mode FROM puzzle_sessions')).toEqual([
      { id: p, activity: 'kakuro', mode: 'play' },
    ]);
    expect(await rows('SELECT id FROM learning_sessions')).toEqual([{ id: m }]);
    const f = (await feed('since=0')).body as { changes: Json[] };
    expect(f.changes.map((c) => c.key)).toEqual([p, m]);
    expect(f.changes.map((c) => c.rev)).toEqual([1, 2]);
  });

  it('every new puzzle activity is accepted; finality, supersession and deletion work as for other sessions', async () => {
    // Release F kinds, then Release L (D-74) groups B and C, then Algevia 4.0 Release Y (D-88)
    const kinds = ['nonogram', 'cages', 'futoshiki', 'magic', 'cryptarithm'];
    kinds.push('numberpath', 'consecutive', 'numsearch', 'logicgrid', 'pattern', 'mines', 'sliding', 'memory');
    kinds.push('chess', 'cryptogram', 'anagram', 'arithcross', 'mental');
    for (const a of kinds) await ok(DEVICE_A, [sess(ulid(), 'upsert', T0, puzzleSession(ulid(), a, 'completed'))]);
    expect(await rows('SELECT count(*) AS n FROM puzzle_sessions')).toEqual([{ n: kinds.length }]);
    const sid = ulid();
    await ok(DEVICE_A, [sess(ulid(), 'upsert', T0, puzzleSession(sid, 'futoshiki', 'completed'))]);
    const later = await ok(DEVICE_B, [sess(ulid(), 'upsert', T0 + 20, puzzleSession(sid, 'futoshiki', 'active'))]);
    expect(later.results[0]).toMatchObject({ status: 'superseded', current: { key: sid, deleted: false } });
    const del = await ok(DEVICE_B, [
      sess(ulid(), 'delete', T0 + 30, {
        id: sid,
        activity: 'futoshiki',
        mode: 'play',
        status: 'completed',
        startedAt: T0,
      }),
    ]);
    expect(del.results[0]).toMatchObject({ status: 'applied' });
    // the document itself is removed; only the tombstone's sync columns remain, and a snapshot leaves it out
    expect(await rows(`SELECT body, deleted_at IS NOT NULL AS gone FROM puzzle_sessions WHERE id = '${sid}'`)).toEqual([
      { body: '{}', gone: 1 },
    ]);
    const snap = (await feed('since=0')).body as { changes: Json[] };
    expect(snap.changes.some((c) => c.key === sid)).toBe(false);
    // an older upsert arriving after the deletion is superseded: the deletion is never undone
    const again = await ok(DEVICE_B, [sess(ulid(), 'upsert', T0 + 10, puzzleSession(sid, 'futoshiki', 'active'))]);
    expect(again.results[0]).toMatchObject({ status: 'superseded' });
  });

  it('an unknown puzzle activity, or a puzzle in a mode other than play, is refused before anything is written', async () => {
    const r = await push({
      device_id: DEVICE_A,
      epoch: 1,
      mutations: [sess(ulid(), 'upsert', T0, puzzleSession(ulid(), 'hidato', 'active'))],
    });
    expect(r.status).toBe(400);
    expect(await rows('SELECT count(*) AS n FROM puzzle_sessions')).toEqual([{ n: 0 }]);
    expect(await metaRev()).toBe(0);
    const test = await push({
      device_id: DEVICE_A,
      epoch: 1,
      mutations: [sess(ulid(), 'upsert', T0, puzzleSession(ulid(), 'magic', 'active', { mode: 'test' }))],
    });
    expect(test.status).toBe(400);
    expect(JSON.stringify(test.body)).toContain('must be play');
    expect(await metaRev()).toBe(0);
  });

  it('the table itself refuses the four activities of learning_sessions and any mode but play', async () => {
    const ins = (activity: string, mode: string) =>
      w.db
        .prepare(
          `INSERT INTO puzzle_sessions (id, activity, mode, status, started_at, body, device_id, mutation_id, changed_at, rev) VALUES (?1, ?2, ?3, 'active', 1, '{}', ?4, ?4, 1, 1)`,
        )
        .bind(ulid(), activity, mode, DEVICE_A)
        .run();
    for (const a of ['math', 'sudoku', 'crossword', 'wordsearch', 'Kakuro', 'ka', "x'; --"])
      await expect(ins(a, 'play')).rejects.toThrow(/CHECK constraint failed/);
    await expect(ins('kakuro', 'test')).rejects.toThrow(/CHECK constraint failed/);
    await expect(ins('kakuro', 'play')).resolves.toBeDefined();
  });
});

describe('personal items (Release B, D-63)', () => {
  it('an item is stored verbatim and comes back through the feed as JSON text; a deletion keeps only a tombstone', async () => {
    const doc = item('note:01JF00000000000000000NOTE', 'note', { title: 'ملاحظة', text: "'; DROP TABLE x; --" });
    const r = await ok(DEVICE_A, [itm(ulid(), 'upsert', T0, doc)]);
    expect(r.results[0]).toMatchObject({ status: 'applied', rev: 1 });
    const [row] = await rows('SELECT id, kind, body FROM personal_items');
    expect(row).toMatchObject({ id: doc.id, kind: 'note' });
    expect(JSON.parse(row!.body as string)).toEqual(doc);
    const f = (await feed('since=0')).body as { changes: Json[] };
    expect(f.changes[0]).toMatchObject({ entity: 'personal_item', key: doc.id, deleted: false });
    expect(JSON.parse((f.changes[0]!.data as { item_json: string }).item_json)).toEqual(doc);
    const del = await ok(DEVICE_B, [itm(ulid(), 'delete', T0 + 10, { id: doc.id, kind: 'note' })]);
    expect(del.results[0]).toMatchObject({ status: 'applied' });
    expect(await rows('SELECT body, deleted_at FROM personal_items')).toEqual([{ body: '{}', deleted_at: T0 + 10 }]);
    const after = (await feed('since=1')).body as { changes: Json[] };
    expect(after.changes.at(-1)).toMatchObject({ key: doc.id, deleted: true });
    expect(after.changes.at(-1)!.data).toBeUndefined();
    // a snapshot sends live rows only: the deleted item is not resurrected on a new device
    expect(((await feed('since=0')).body as { changes: Json[] }).changes).toHaveLength(0);
  });

  it('last writer wins by (changed_at, device_id); a replay is a duplicate; an older edit cannot undo a deletion', async () => {
    const id = 'goals';
    const m = itm(ulid(), 'upsert', T0 + 5, item(id, 'pref', { enabled: true, daily: 10 }));
    await ok(DEVICE_A, [m]);
    expect((await ok(DEVICE_A, [m])).results[0]).toMatchObject({ status: 'duplicate' });
    const older = await ok(DEVICE_B, [itm(ulid(), 'upsert', T0, item(id, 'pref', { enabled: false }))]);
    expect(older.results[0]).toMatchObject({ status: 'superseded', current: { key: id, deleted: false } });
    await ok(DEVICE_B, [itm(ulid(), 'delete', T0 + 20, { id, kind: 'pref' })]);
    const stale = await ok(DEVICE_A, [itm(ulid(), 'upsert', T0 + 15, item(id, 'pref', { enabled: true }))]);
    expect(stale.results[0]).toMatchObject({ status: 'superseded', current: { deleted: true } });
    expect(await rows('SELECT deleted_at FROM personal_items')).toEqual([{ deleted_at: T0 + 20 }]);
  });

  it('an item over 32 KiB is rejected on its own (too_large); the rest of the push is applied', async () => {
    const big = item('note:big', 'note', { text: 'x'.repeat(MAX_ITEM_BYTES) });
    const r = await ok(DEVICE_A, [itm(ulid(), 'upsert', T0, big), pref(ulid(), 'language', 'ar', T0)]);
    expect(r.results.map((x) => x.status)).toEqual(['rejected', 'applied']);
    expect(r.results[0]).toMatchObject({ reason: 'too_large' });
    expect(await rows('SELECT count(*) AS n FROM personal_items')).toEqual([{ n: 0 }]);
  });

  it('malformed item payloads are refused whole (400)', async () => {
    const bad = [
      { item: item('has space', 'note', {}) },
      { item: item('x'.repeat(161), 'note', {}) },
      { item: item('a', 'password', {}) },
      { item: { id: 'a', kind: 'note', data: {} } },
      { item: { id: 'a', kind: 'note', updatedAt: T0 } },
      { item: item('a', 'note', {}), extra: 1 },
      { item: 'text' },
    ];
    for (const data of bad) {
      const r = await push({
        device_id: DEVICE_A,
        epoch: 1,
        mutations: [{ id: ulid(), entity: 'personal_item', op: 'upsert', changed_at: T0, data }],
      });
      expect(r.status, JSON.stringify(data).slice(0, 80)).toBe(400);
    }
    expect(await rows('SELECT count(*) AS n FROM personal_items')).toEqual([{ n: 0 }]);
  });

  it('items share the change feed with the other tables without skipping any change', async () => {
    const ms: Json[] = [];
    for (let i = 0; i < 30; i++)
      ms.push(
        i % 3 === 0
          ? pref(ulid(), 'defaultQuantity', i + 1, T0 + i)
          : itm(
              ulid(),
              'upsert',
              T0 + i,
              item(`review:C01-A-L1-${String(i).padStart(6, '0')}|abcdef12`, 'review', { i }),
            ),
      );
    await ok(DEVICE_A, ms);
    const seen: number[] = [];
    let since = 0;
    for (let guard = 0; guard < 20; guard++) {
      const f = (await feed(`since=${since}&limit=7`)).body as {
        changes: { rev: number }[];
        next: number;
        more: boolean;
      };
      seen.push(...f.changes.map((c) => c.rev));
      since = f.next;
      if (!f.more) break;
    }
    // the last preference write replaces the earlier ones (one row per key): every live row's rev appears once
    const live = (await rows('SELECT rev FROM personal_items UNION ALL SELECT rev FROM preferences ORDER BY rev')).map(
      (r) => r.rev as number,
    );
    expect(seen).toEqual(live);
  });
});
