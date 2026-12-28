/// <reference lib="webworker" />
// Algevia 3.1 Release K (D-73): the SQL sandbox worker. One request per worker: a fresh in-memory database is built
// from the exercise's synthetic tables, made read-only, the single SELECT runs, the result is posted back and the page
// terminates the worker (also after the time limit). Nothing here can reach storage or the network. The query itself
// runs in src/sandbox/run.ts (Release P), shared with the unit tests.
import initSqlJs from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import { planSql, precheck, type SandboxTable } from '../sandbox/sql.ts';
import { runQuery } from '../sandbox/run.ts';

export interface SqlRequest {
  tables: SandboxTable[];
  sql: string;
  /** the query plan instead of the result */
  plan?: boolean;
}

const post = (m: unknown) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

self.onmessage = async (ev: MessageEvent<SqlRequest>) => {
  const { tables, sql, plan } = ev.data;
  const pre = precheck(sql);
  if (pre) return post({ type: 'error', code: pre });
  let SQL: Awaited<ReturnType<typeof initSqlJs>>;
  try {
    SQL = await initSqlJs({ locateFile: () => wasmUrl });
  } catch {
    return post({ type: 'error', code: 'engine' });
  }
  post({ type: 'ready' }); // the page starts the query time limit now (loading has its own limit)
  post(runQuery(SQL, tables, plan ? planSql(sql) : sql));
};
