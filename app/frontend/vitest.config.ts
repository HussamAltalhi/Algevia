import { defineConfig } from 'vitest/config';
import { outputPath } from './scripts/evidence.ts';

// testTimeout fails a test that waits too long. A test that never yields to the event loop (an endless loop or search)
// cannot be stopped by it; the hang guard stops that worker after the hang limit and names the test (AUD-031).
const TEST_TIMEOUT_MS = 120_000;
const HANG_LIMIT_MS = TEST_TIMEOUT_MS + 30_000;

// The JSON results always go to reports/local/latest/data/ (git-ignored), even with ALGEVIA_EVIDENCE=1: the runner
// writes this machine's absolute paths into them, which must not reach the public repository (AUD-018, D-21).
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    testTimeout: TEST_TIMEOUT_MS,
    setupFiles: ['tests/unit/support/hang-guard.ts'],
    provide: { hangLimitMs: HANG_LIMIT_MS },
    reporters: ['default', 'json'],
    outputFile: { json: outputPath('data/unit-results.json', false) },
  },
});
