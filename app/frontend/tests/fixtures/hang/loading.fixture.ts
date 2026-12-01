// AUD-031 fixture, run only by tests/unit/hang-guard.test.ts: top-level code of a test file that never yields blocks
// the loading of the file, before any test starts. It records its worker's process id like blocking.fixture.ts.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

writeFileSync(join(process.env.ALGEVIA_HANG_FIXTURE_DIR!, 'loading.pid'), String(process.pid));
for (;;);
