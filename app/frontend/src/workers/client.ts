import type { WorkerRequest } from './gen.worker.ts';

export interface Job<T> {
  promise: Promise<{ result: T; ms: number }>;
  cancel: () => void;
}

/** Run a generation request in a dedicated worker; terminating the worker cancels it immediately. */
export function runInWorker<T>(req: WorkerRequest, onProgress?: (n: number) => void): Job<T> {
  const w = new Worker(new URL('./gen.worker.ts', import.meta.url), { type: 'module' });
  let cancel = () => {};
  const promise = new Promise<{ result: T; ms: number }>((resolve, reject) => {
    cancel = () => {
      w.terminate();
      reject(new Error('cancelled'));
    };
    w.onmessage = (ev) => {
      const m = ev.data;
      if (m.type === 'progress') onProgress?.(m.n);
      else if (m.type === 'done') {
        w.terminate();
        resolve({ result: m.result as T, ms: m.ms });
      } else if (m.type === 'error') {
        w.terminate();
        reject(new Error(m.message));
      }
    };
    w.onerror = (e) => {
      w.terminate();
      reject(new Error(e.message));
    };
    w.postMessage(req);
  });
  return { promise, cancel: () => cancel() };
}
