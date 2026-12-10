// TEST-ONLY measurement Worker. Never part of the deployable Worker (src/), never configured in wrangler.jsonc:
// test/design-schema.test.ts bundles it on its own and runs it in Miniflare against a local in-memory D1, so that
// batches are timed inside workerd instead of through the Node-to-workerd proxy. Synthetic data only.

interface Env {
  DB: D1Database;
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
function ulid(n: number): string {
  let s = '';
  for (let i = 0; i < 16; i++) {
    s = CROCKFORD[n % 32]! + s;
    n = Math.floor(n / 32);
  }
  return '01JF5N7M3H' + s;
}
const DEVICE = ulid(999_999_999);

function attemptStatements(db: D1Database, n: number, refN: number): D1PreparedStatement[] {
  const exerciseId = `C01-A-L1-${String(refN).padStart(6, '0')}`;
  const fingerprint = (0x10000000 + refN).toString(16).padStart(16, '0');
  return [
    db.prepare("UPDATE meta SET value = value + 1 WHERE key = 'rev'"),
    db
      .prepare(
        `INSERT INTO exercise_refs (kind, exercise_id, fingerprint, generator_version, dataset_version, seed, category, difficulty)
         VALUES ('corpus', ?1, ?2, 'C01-A@2.1.0', '2.1.0', NULL, 'C01-A', 1)
         ON CONFLICT (exercise_id, fingerprint, generator_version) DO NOTHING`,
      )
      .bind(exerciseId, fingerprint),
    db
      .prepare(
        `INSERT INTO attempts (id, session_id, ref_id, outcome, duration_ms, answered_at, device_id, mutation_id, changed_at, rev)
         VALUES (?1, NULL,
           (SELECT id FROM exercise_refs WHERE exercise_id = ?2 AND fingerprint = ?3 AND generator_version = 'C01-A@2.1.0'),
           'incorrect', 95000, ?4, ?5, ?6, ?4, (SELECT value FROM meta WHERE key = 'rev'))`,
      )
      .bind(ulid(1_000_000 + n), exerciseId, fingerprint, 1_765_270_000_000 + n, DEVICE, ulid(3_000_000 + n)),
  ];
}

const total = (rs: D1Result[], k: 'rows_written' | 'rows_read') => rs.reduce((a, r) => a + (r.meta[k] ?? 0), 0);

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const p = (k: string) => Number(url.searchParams.get(k));
    if (url.pathname === '/push') {
      // ?start=&count=&refBase=&refMod=  → one batch of count attempt mutations (3 statements each)
      const start = p('start');
      const count = p('count');
      if (count === 0) {
        const r = await env.DB.prepare('SELECT 1').run();
        return Response.json({ statements: 0, ms: 0, rowsWritten: 0, rowsRead: 0, sizeAfter: r.meta.size_after });
      }
      const statements: D1PreparedStatement[] = [];
      for (let i = 0; i < count; i++) {
        const n = start + i;
        const refN = p('refMod') > 0 ? p('refBase') + (n % p('refMod')) : n;
        statements.push(...attemptStatements(env.DB, n, refN));
      }
      const t0 = Date.now();
      const rs = await env.DB.batch(statements);
      return Response.json({
        statements: statements.length,
        ms: Date.now() - t0,
        rowsWritten: total(rs, 'rows_written'),
        rowsRead: total(rs, 'rows_read'),
        sizeAfter: rs[rs.length - 1]!.meta.size_after,
      });
    }
    if (url.pathname === '/probe') {
      // ?since=&limit=&tables=a,b  → one read batch, one statement per table, rows read per table
      const tables = (url.searchParams.get('tables') ?? '').split(',');
      const rs = await env.DB.batch(
        tables.map((t) =>
          env.DB.prepare(`SELECT * FROM ${t} WHERE rev > ?1 ORDER BY rev LIMIT ?2`).bind(p('since'), p('limit')),
        ),
      );
      return Response.json(
        tables.map((t, i) => ({ table: t, rowsRead: rs[i]!.meta.rows_read, returned: rs[i]!.results.length })),
      );
    }
    return new Response('not found', { status: 404 });
  },
};
