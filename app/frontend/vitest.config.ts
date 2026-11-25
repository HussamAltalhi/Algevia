import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['tests/unit/**/*.test.ts'], environment: 'node', testTimeout: 120_000, reporters: ['default', 'json'], outputFile: { json: '../../reports/data/unit-results.json' } } });
