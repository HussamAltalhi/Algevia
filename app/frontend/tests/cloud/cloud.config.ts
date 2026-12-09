import { defineConfig } from '@playwright/test';
import { outputPath } from '../../scripts/evidence.ts';

// O-09 / CL-003: E2E of the owner sign-in UI in a build made with ALGEVIA_API_ORIGIN (dist-cloud/, git-ignored). The
// API origin is a reserved .test name: every request to it is answered by a strict mock of the Worker inside the test
// (tests/cloud/mock-api.ts); nothing leaves the machine. The default build and its E2E suite are unaffected.
export const API = 'https://api.algevia.test';
const env: Record<string, string> = {};
for (const [k, v] of Object.entries(process.env)) if (v !== undefined) env[k] = v;

export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.ts$/,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['json', { outputFile: outputPath('data/e2e-cloud-results.json', false) }]],
  use: {
    baseURL: 'http://127.0.0.1:4174/',
    channel: process.env.PLAYWRIGHT_CHANNEL === 'chromium' ? undefined : (process.env.PLAYWRIGHT_CHANNEL ?? 'msedge'),
    headless: true,
    actionTimeout: 20_000,
    viewport: { width: 1366, height: 900 },
  },
  webServer: {
    command:
      'npx vite build --outDir dist-cloud --emptyOutDir && npx vite preview --outDir dist-cloud --port 4174 --strictPort --host 127.0.0.1',
    url: 'http://127.0.0.1:4174/',
    cwd: '../..',
    env: { ...env, ALGEVIA_API_ORIGIN: API },
    reuseExistingServer: false,
    timeout: 240_000,
  },
});
