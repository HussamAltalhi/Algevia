// AUD-031 fixture, run only by tests/unit/hang-guard.test.ts (a nested Vitest run, not part of the unit suite).
// A test that never yields to the event loop, like the Sudoku search that kept a run busy for 23.6 hours on
// 2026-11-25: testTimeout cannot stop it, the hang guard must. It records its worker's process id so the outer test
// can check that no process is left behind.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'vitest';

it('spins without yielding', () => {
  writeFileSync(join(process.env.ALGEVIA_HANG_FIXTURE_DIR!, 'blocking.pid'), String(process.pid));
  for (;;);
});
