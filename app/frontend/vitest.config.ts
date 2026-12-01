import { defineConfig } from 'vitest/config';
import { outputPath } from './scripts/evidence.ts';

// The JSON results always go to reports/local/latest/data/ (git-ignored), even with ALGEVIA_EVIDENCE=1: the runner
// writes this machine's absolute paths into them, which must not reach the public repository (AUD-018, D-21).
export default defineConfig({ test: { include: ['tests/unit/**/*.test.ts'], environment: 'node', testTimeout: 120_000, reporters: ['default', 'json'], outputFile: { json: outputPath('data/unit-results.json', false) } } });
