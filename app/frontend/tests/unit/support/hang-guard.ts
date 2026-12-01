// Hang guard (AUD-031), a `setupFiles` entry of vitest.config.ts. Vitest's testTimeout is a timer on the worker's
// event loop, so it cannot stop code that never yields — an endless loop or an exhaustive search blocks the worker,
// the run never ends and its Node processes stay behind (2026-11-25: a Sudoku solver search ran for 23.6 hours).
// Each test worker gets one watchdog thread. The worker records what it is running (loading a test file, a test, the
// hooks after a test) in shared memory; the thread keeps running while the worker's own thread is blocked, and once
// one of those has run longer than the hang limit it prints its name and ends the worker. Vitest then reports the
// test file as failed and the run finishes. Use the forks pool (Vitest's default): ending the worker ends its process.
import { relative, sep } from 'node:path';
import { Worker } from 'node:worker_threads';
import { afterAll, afterEach, beforeEach, expect, inject } from 'vitest';

declare module 'vitest' {
  interface ProvidedContext {
    /** Milliseconds a test, or the loading of a test file, may block its worker before the guard stops the worker. */
    hangLimitMs: number;
  }
}

interface Guard {
  arm(what: string): void;
  disarm(): void;
}

// CommonJS, evaluated in the thread. fs.writeSync reaches stderr even while the worker's own thread is blocked.
const WATCHDOG = `
const { workerData } = require('node:worker_threads');
const { writeSync } = require('node:fs');
const since = new Float64Array(workerData.shared, 0, 1);
const label = new Uint16Array(workerData.shared, 8);
setInterval(() => {
  const start = since[0];
  if (!start || Date.now() - start <= workerData.limitMs) return;
  const what = String.fromCharCode(...label.subarray(1, 1 + label[0]));
  writeSync(2, '\\n[hang-guard] ' + what + ': still running after ' + Math.round((Date.now() - start) / 1000) + ' s (hang limit ' + workerData.limitMs / 1000 + ' s).\\n' +
    "[hang-guard] Vitest's testTimeout cannot stop code that never yields to the event loop (an endless loop or an exhaustive search). " +
    'Stopping this test worker (pid ' + process.pid + ') so the run can finish (AUD-031).\\n');
  process.kill(process.pid, 'SIGKILL');
}, Math.min(1000, Math.max(50, workerData.limitMs / 4)));
`;

function startGuard(limitMs: number): Guard {
  // [0, 8): start time in ms (0 = disarmed) · [8, …): label as UTF-16 code units, its length first
  const shared = new SharedArrayBuffer(8 + 2 * 1024);
  const since = new Float64Array(shared, 0, 1);
  const label = new Uint16Array(shared, 8);
  new Worker(WATCHDOG, { eval: true, workerData: { shared, limitMs } }).unref();
  return {
    arm(what) {
      since[0] = 0; // never seen half-written
      const text = what.slice(0, label.length - 1);
      for (let i = 0; i < text.length; i++) label[i + 1] = text.charCodeAt(i);
      label[0] = text.length;
      since[0] = Date.now();
    },
    disarm() {
      since[0] = 0;
    },
  };
}

// one thread per worker process, also when a worker runs several test files (isolate: false)
const KEY = Symbol.for('algevia.hangGuard');
const host = globalThis as typeof globalThis & { [KEY]?: Guard };
const guard = (host[KEY] ??= startGuard(inject('hangLimitMs') ?? 150_000));

const testPath = expect.getState().testPath;
guard.arm(`loading ${testPath ? relative(process.cwd(), testPath).split(sep).join('/') : 'a test file'}`);
beforeEach(({ task }) => guard.arm(task.fullName));
afterEach(({ task }) => guard.arm(`after ${task.fullName} (its hooks, or the next test's setup)`));
afterAll(() => guard.disarm());
