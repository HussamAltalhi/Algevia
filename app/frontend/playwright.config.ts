import { defineConfig } from '@playwright/test';

// Uses the locally installed Microsoft Edge (Playwright browser downloads are blocked by policy on this machine).
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['json', { outputFile: '../../reports/data/e2e-results.json' }]],
  use: {
    baseURL: 'http://127.0.0.1:4173/',
    channel: process.env.PLAYWRIGHT_CHANNEL === 'chromium' ? undefined : (process.env.PLAYWRIGHT_CHANNEL ?? 'msedge'),
    headless: true,
    viewport: { width: 1366, height: 900 },
    acceptDownloads: true,
  },
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort --host 127.0.0.1',
    url: 'http://127.0.0.1:4173/',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
