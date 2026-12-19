/// <reference lib="webworker" />
// Algevia 3.1 Release K (D-73): the SQL sandbox worker. One request per worker: a fresh in-memory database is built
// from the exercise's synthetic tables, made read-only, the single SELECT runs, the result is posted back and the page
// terminates the worker (also after the time limit). Nothing here can reach storage or the network.
import initSqlJs from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import { MAX_ROWS, precheck, type SandboxTable, type SqlValue } from '../sandbox/sql.ts';

export interface SqlRequest {
  tables: SandboxTable[];
  sql: string;
}

const post = (m: unknown) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

self.onmessage = async (ev: MessageEvent<SqlRequest>) => {
  const t0 = performance.now();
  const { tables, sql } = ev.data;
  const pre = precheck(sql);
  if (pre) return post({ type: 'error', code: pre });
  let SQL: Awaited<ReturnType<typeof initSqlJs>>;
  try {
    SQL = await initSqlJs({ locateFile: () => wasmUrl });
  } catch {
    return post({ type: 'error', code: 'engine' });
  }
  const db = new SQL.Database();
  try {
    for (const t of tables) {
      const cols = t.columns.map((c) => `"${c}"`).join(', ');
      const types = t.columns.map((c, i) => `"${c}" ${typeof t.rows[0]?.[i] === 'number' ? 'INTEGER' : 'TEXT'}`);
      db.run(`CREATE TABLE "${t.name}" (${types.join(', ')})`);
      const ins = db.prepare(`INSERT INTO "${t.name}" (${cols}) VALUES (${t.columns.map(() => '?').join(', ')})`);
      for (const r of t.rows) ins.run(r);
      ins.free();
    }
    db.run('PRAGMA query_only = ON');
    // the SQLite parser decides how many statements there are (comments and literals included); the iterator frees a
    // statement when it moves on, so the first one is read before asking for a second
    const it = db.iterateStatements(sql);
    const first = it.next();
    if (first.done) return post({ type: 'error', code: 'oneStatement' });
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
      return post({ type: 'error', code: 'oneStatement' });
    }
    post({ type: 'done', result: { columns, rows, truncated, ms: Math.round(performance.now() - t0) } });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    post({ type: 'error', code: /readonly|query_only/i.test(message) ? 'readOnly' : 'sql', message });
  } finally {
    db.close();
  }
};
