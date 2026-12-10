// CL-004 synchronisation endpoints against local D1 (Miniflare/workerd), synthetic data only
// (docs/cloud/API_DESIGN.md §4–5, docs/cloud/OFFLINE_SYNC.md §4–7). Sessions are inserted directly and access tokens
// signed with the synthetic test key; sign-in itself is covered by auth.test.ts.
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MAX_BODY_BYTES, MAX_MUTATIONS } from '../src/config.ts';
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
  for (const t of ['favorites', 'preferences', 'exercise_refs']) await w.db.prepare(`DELETE FROM ${t}`).run();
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
          .bind(...(name === 'UPSERT_FAVORITES' ? ['[]', DEVICE_A, 1] : ['[]']))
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
