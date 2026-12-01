// AUD-031: Vitest's testTimeout is a timer on the worker's event loop, so it cannot stop a test that never yields.
// On 2026-11-25 such a test (the Sudoku solver proving that a grid with two 5s in one row has no solution, before
// its early contradiction check existed) kept a run and its Node processes busy for 23.6 hours. This runs a nested
// Vitest on three fixtures (tests/fixtures/hang, hang limit 4 s) and checks that the run ends by itself, names the
// test and the file that blocked, keeps the slow-but-finishing tests and leaves no worker process behind.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const FRONT = resolve(import.meta.dirname, '../..');
const VITEST = join(FRONT, 'node_modules/vitest/vitest.mjs');
const CONFIG = join(FRONT, 'tests/fixtures/hang/vitest.config.ts');

/** process.kill(pid, 0) checks for existence without sending a signal (EPERM: exists, owned by someone else). */
function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

type JsonResults = {
  testResults: { name: string; status: string; assertionResults: { title: string; status: string }[] }[];
};

describe('hang guard (AUD-031)', () => {
  it('stops code that never yields, names it, finishes the run and leaves no worker behind', () => {
    const dir = mkdtempSync(join(tmpdir(), 'algevia-hang-'));
    const jsonFile = join(dir, 'results.json');
    // the outer run's VITEST_* variables would make the nested Vitest believe it runs inside a worker
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('VITEST')));
    try {
      const t0 = Date.now();
      const run = spawnSync(
        process.execPath,
        [VITEST, 'run', '--root', FRONT, '--config', CONFIG, '--outputFile.json', jsonFile],
        {
          cwd: FRONT,
          encoding: 'utf8',
          timeout: 60_000,
          killSignal: 'SIGKILL',
          env: { ...env, ALGEVIA_HANG_FIXTURE_DIR: dir, NO_COLOR: '1', FORCE_COLOR: '0' },
        },
      );
      const seconds = (Date.now() - t0) / 1000;
      const out = `${run.stdout}\n${run.stderr}`;
      // null: the nested run was still going after 60 s and was killed here (the 2026-11-25 failure)
      expect(run.status, out).toBe(1);
      expect(seconds, out).toBeLessThan(45);
      expect(out).toMatch(
        /\[hang-guard\] tests\/fixtures\/hang\/blocking\.fixture\.ts > spins without yielding: still running after \d+ s/,
      );
      expect(out).toMatch(
        /\[hang-guard\] loading tests\/fixtures\/hang\/loading\.fixture\.ts: still running after \d+ s/,
      );
      const results = JSON.parse(readFileSync(jsonFile, 'utf8')) as JsonResults;
      const file = (name: string) => results.testResults.find((f) => f.name.endsWith(name));
      expect(file('slow.fixture.ts')?.assertionResults.map((t) => t.status)).toEqual(['passed', 'passed', 'passed']);
      expect(file('blocking.fixture.ts')?.status).toBe('failed');
      expect(file('loading.fixture.ts')?.status).toBe('failed');
      const pids = readdirSync(dir).filter((f) => f.endsWith('.pid'));
      expect(pids.sort()).toEqual(['blocking.pid', 'loading.pid']);
      for (const f of pids) expect(isRunning(Number(readFileSync(join(dir, f), 'utf8'))), f).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
