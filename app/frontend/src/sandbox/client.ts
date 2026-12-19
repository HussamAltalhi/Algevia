// Algevia 3.1 Release K (D-73): runs one sandbox query in its own worker and terminates it when done or too slow.
import { TIME_LIMIT_MS, type SandboxError, type SandboxResult, type SandboxTable } from './sql.ts';

export type SandboxOutcome = { ok: true; result: SandboxResult } | { ok: false; code: SandboxError; message?: string };

export function runSandbox(tables: SandboxTable[], sql: string, limitMs = TIME_LIMIT_MS): Promise<SandboxOutcome> {
  return new Promise((resolve) => {
    const w = new Worker(new URL('../workers/sql.worker.ts', import.meta.url), { type: 'module' });
    const finish = (o: SandboxOutcome) => {
      clearTimeout(timer);
      w.terminate();
      resolve(o);
    };
    const timer = setTimeout(() => finish({ ok: false, code: 'timeout' }), limitMs);
    w.onmessage = (ev) => {
      const m = ev.data as { type: string; result?: SandboxResult; code?: SandboxError; message?: string };
      if (m.type === 'done' && m.result) finish({ ok: true, result: m.result });
      else finish({ ok: false, code: m.code ?? 'engine', message: m.message });
    };
    w.onerror = () => finish({ ok: false, code: 'engine' });
    w.postMessage({ tables, sql });
  });
}
