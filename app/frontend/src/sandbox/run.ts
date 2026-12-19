// Algevia 3.5 Release P (D-78): one sandbox query on a fresh in-memory database, shared by the worker
// (src/workers/sql.worker.ts, which loads sql.js and owns the time limit) and the unit tests, so the tests run the
// app's own code. Nothing here can reach storage or the network: the database exists only in memory.
import type initSqlJs from 'sql.js';
import { MAX_ROWS, type SandboxError, type SandboxResult, type SandboxTable, type SqlValue } from './sql.ts';

type SqlJs = Awaited<ReturnType<typeof initSqlJs>>;

export type RunOutcome =
  { type: 'done'; result: SandboxResult } | { type: 'error'; code: SandboxError; message?: string };

/**
 * The CREATE TABLE statement of a synthetic table. A column's type comes from its first non-NULL value; a column
 * with no value has no declared type. (Until Release P the first row decided: a NULL there made a number column
 * TEXT, and SQLite then returned its numbers as text.)
 */
export function createTableSql(t: SandboxTable): string {
  const cols = t.columns.map((c, i) => {
    const v = t.rows.find((r) => r[i] !== null && r[i] !== undefined)?.[i];
    return `"${c}"${v === undefined ? '' : typeof v === 'number' ? ' INTEGER' : ' TEXT'}`;
  });
  return `CREATE TABLE "${t.name}" (${cols.join(', ')})`;
}

/** Build the tables, make the database read-only, run exactly one statement and read at most MAX_ROWS rows. */
export function runQuery(SQL: SqlJs, tables: SandboxTable[], sql: string, t0 = performance.now()): RunOutcome {
  const db = new SQL.Database();
  try {
    for (const t of tables) {
      db.run(createTableSql(t));
      const cols = t.columns.map((c) => `"${c}"`).join(', ');
      const ins = db.prepare(`INSERT INTO "${t.name}" (${cols}) VALUES (${t.columns.map(() => '?').join(', ')})`);
      for (const r of t.rows) ins.run(r);
      ins.free();
    }
    db.run('PRAGMA query_only = ON');
    // the SQLite parser decides how many statements there are (comments and literals included); the iterator frees a
    // statement when it moves on, so the first one is read before asking for a second
    const it = db.iterateStatements(sql);
    const first = it.next();
    if (first.done) return { type: 'error', code: 'oneStatement' };
    const st = first.value;
    const columns = st.getColumnNames();
    const rows: SqlValue[][] = [];
    let truncated = false;
    while (st.step()) {
      if (rows.length >= MAX_ROWS) {
        truncated = true;
        break;
      }
      rows.push(st.get().map((v) => (v instanceof Uint8Array ? `[${v.length} bytes]` : (v as SqlValue))));
    }
    const second = it.next();
    if (!second.done) {
      second.value.free();
      return { type: 'error', code: 'oneStatement' };
    }
    return { type: 'done', result: { columns, rows, truncated, ms: Math.round(performance.now() - t0) } };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return { type: 'error', code: /readonly|query_only/i.test(message) ? 'readOnly' : 'sql', message };
  } finally {
    db.close();
  }
}
