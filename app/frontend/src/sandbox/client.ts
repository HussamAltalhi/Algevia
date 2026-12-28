// Algevia 3.1 Release K (D-73): runs one sandbox query in its own worker and terminates it when done or too slow.
import { LOAD_LIMIT_MS, TIME_LIMIT_MS, type SandboxError, type SandboxResult, type SandboxTable } from './sql.ts';

export type SandboxOutcome = { ok: true; result: SandboxResult } | { ok: false; code: SandboxError; message?: string };

export function runSandbox(
  tables: SandboxTable[],
  sql: string,
  limitMs = TIME_LIMIT_MS,
  loadLimitMs = LOAD_LIMIT_MS,
  /** true: only how the query would be answered (planSql) */
  plan = false,
): Promise<SandboxOutcome> {
  return new Promise((resolve) => {
    const w = new Worker(new URL('../workers/sql.worker.ts', import.meta.url), { type: 'module' });
    const finish = (o: SandboxOutcome) => {
      clearTimeout(timer);
      w.terminate();
      resolve(o);
    };
    // Release P fix (D-78): the query limit starts when the worker reports the engine ready. It used to start before
    // the WebAssembly download, which takes about 3 s uncached on a slow line: every first run was stopped mid-download
    // (and so never cached), and the sandbox could not run at all until the file came from elsewhere.
    let timer = setTimeout(() => finish({ ok: false, code: 'engine' }), loadLimitMs);
    w.onmessage = (ev) => {
      const m = ev.data as { type: string; result?: SandboxResult; code?: SandboxError; message?: string };
      if (m.type === 'ready') {
        clearTimeout(timer);
        timer = setTimeout(() => finish({ ok: false, code: 'timeout' }), limitMs);
        return;
      }
      if (m.type === 'done' && m.result) finish({ ok: true, result: m.result });
      else finish({ ok: false, code: m.code ?? 'engine', message: m.message });
    };
    w.onerror = () => finish({ ok: false, code: 'engine' });
    w.postMessage(plan ? { tables, sql, plan } : { tables, sql });
  });
}
