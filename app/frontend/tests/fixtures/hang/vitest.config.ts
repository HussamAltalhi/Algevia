// AUD-031 fixture configuration for the nested Vitest run in tests/unit/hang-guard.test.ts (started with --root
// app/frontend). Same relation as the unit suite, scaled down: testTimeout 3 s, hang limit 4 s.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/fixtures/hang/*.fixture.ts'],
    environment: 'node',
    testTimeout: 3_000,
    setupFiles: ['tests/unit/support/hang-guard.ts'],
    provide: { hangLimitMs: 4_000 },
    reporters: ['default', 'json'],
  },
});
