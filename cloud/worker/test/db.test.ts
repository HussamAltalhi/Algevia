// Local D1 behaviour the design relies on: constraints, batch transactions, prepared statements.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CURRENT_REV_SQL, afterRestoreStatements, nextRevStatement, readMeta } from '../src/db.ts';
import { startWorker, type Harness } from './support.ts';

let w: Harness;
beforeAll(async () => {
  w = await startWorker();
});
afterAll(async () => {
  await w.mf.dispose();
});

const rev = async () => (await readMeta(w.db)).rev;

describe('migration 0001', () => {
  it('creates meta with its four counters', async () => {
    expect(await readMeta(w.db)).toEqual({ rev: 0, epoch: 1, horizonRev: 0, horizonTime: 0 });
  });

  it('rejects unknown keys, negative values and non-integers (CHECK constraints)', async () => {
    const insert = (key: unknown, value: unknown) =>
      w.db.prepare('INSERT INTO meta (key, value) VALUES (?1, ?2)').bind(key, value).run();
    await expect(insert('schema', 1)).rejects.toThrow(/CHECK constraint failed/);
    await expect(insert('users', 1)).rejects.toThrow(/CHECK constraint failed/);
    await expect(w.db.prepare("UPDATE meta SET value = -1 WHERE key = 'rev'").run()).rejects.toThrow(/CHECK/);
    await expect(w.db.prepare("UPDATE meta SET value = 1.5 WHERE key = 'rev'").run()).rejects.toThrow(/CHECK/);
    await expect(w.db.prepare("UPDATE meta SET value = 'abc' WHERE key = 'rev'").run()).rejects.toThrow(/CHECK/);
    await expect(w.db.prepare("UPDATE meta SET value = NULL WHERE key = 'rev'").run()).rejects.toThrow(/NOT NULL/);
    await expect(insert('rev', 5)).rejects.toThrow(/UNIQUE|PRIMARY KEY/);
    expect(await readMeta(w.db)).toEqual({ rev: 0, epoch: 1, horizonRev: 0, horizonTime: 0 });
  });
});

describe('batch() is one transaction', () => {
  it('applies every statement of a successful batch', async () => {
    const before = await rev();
    const results = await w.db.batch([
      nextRevStatement(w.db),
      nextRevStatement(w.db),
      w.db.prepare(`SELECT ${CURRENT_REV_SQL} AS r`),
    ]);
    expect((results[2]!.results[0] as { r: number }).r).toBe(before + 2);
    expect(await rev()).toBe(before + 2);
  });

  it('rolls back every statement when one fails', async () => {
    const before = await rev();
    await expect(
      w.db.batch([
        nextRevStatement(w.db),
        nextRevStatement(w.db),
        w.db.prepare('INSERT INTO meta (key, value) VALUES (?1, ?2)').bind('not-a-counter', 1),
      ]),
    ).rejects.toThrow(/CHECK constraint failed/);
    expect(await rev()).toBe(before);
  });

  it('after-restore step bumps the epoch and raises rev, never lowers it', async () => {
    const before = await readMeta(w.db);
    await w.db.batch(afterRestoreStatements(w.db, before.rev + 1_000_000));
    const after = await readMeta(w.db);
    expect(after.epoch).toBe(before.epoch + 1);
    expect(after.rev).toBe(before.rev + 1_000_000);
    await w.db.batch(afterRestoreStatements(w.db, 5));
    expect((await readMeta(w.db)).rev).toBe(after.rev);
    expect(() => afterRestoreStatements(w.db, -1)).toThrow();
    expect(() => afterRestoreStatements(w.db, 1.5)).toThrow();
  });
});

describe('prepared statements resist SQL injection', () => {
  const payloads = [
    "rev' OR '1'='1",
    "rev'; DROP TABLE meta; --",
    "') OR 1=1 --",
    'rev" OR "1"="1',
    'rev\u0000',
    "rev' UNION SELECT name, 1 FROM sqlite_schema --",
  ];

  it('treats bound strings as data in WHERE clauses', async () => {
    for (const p of payloads) {
      const { results } = await w.db.prepare('SELECT key, value FROM meta WHERE key = ?1 LIMIT 4').bind(p).all();
      expect(results, p).toEqual([]);
    }
  });

  it('treats bound strings as data in writes (rejected by CHECK, table intact)', async () => {
    for (const p of payloads)
      await expect(w.db.prepare('INSERT INTO meta (key, value) VALUES (?1, 0)').bind(p).run(), p).rejects.toThrow(
        /CHECK constraint failed/,
      );
    const { results } = await w.db.prepare("SELECT count(*) AS n FROM sqlite_schema WHERE name = 'meta'").all();
    expect(results).toEqual([{ n: 1 }]);
    expect(Object.keys(await readMeta(w.db))).toHaveLength(4);
  });

  it('readMeta fails loudly when the foundation is damaged, instead of inventing counters', async () => {
    await w.db.prepare("DELETE FROM meta WHERE key = 'horizon_time'").run();
    await expect(readMeta(w.db)).rejects.toThrow(/meta.horizon_time missing/);
    await w.db.prepare("INSERT INTO meta (key, value) VALUES ('horizon_time', 0)").run();
    await expect(readMeta(w.db)).resolves.toMatchObject({ horizonTime: 0 });
  });
});
