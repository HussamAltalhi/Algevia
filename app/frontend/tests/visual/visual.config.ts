import { defineConfig } from '@playwright/test';

// Visual evidence and layout/typography measurements (not part of the default E2E run).
// Usage (app/frontend, after `npx vite build`):
//   VISUAL_OUT=../../reports/visual/<label> npx playwright test --config tests/visual/visual.config.ts
// Writes screenshots and metrics.json into VISUAL_OUT (default: the git-ignored reports/local/latest/visual/);
// never touches other tracked evidence.
export default defineConfig({
  testDir: '.',
  testMatch: /.*\.visual\.ts$/,
  timeout: 600_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4173/',
    channel: process.env.PLAYWRIGHT_CHANNEL === 'chromium' ? undefined : (process.env.PLAYWRIGHT_CHANNEL ?? 'msedge'),
    headless: true,
    viewport: { width: 1366, height: 900 },
  },
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort --host 127.0.0.1',
    cwd: '../..',
    url: 'http://127.0.0.1:4173/',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
