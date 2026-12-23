import { defineConfig } from '@playwright/test';

/**
 * Browser tests against the real backend and a fresh local test database.
 * They need the same Postgres and PostgREST as `npm run test:db` in `backend/`.
 */
export default defineConfig({
  testDir: 'e2e',
  // The tests share one database and one server.
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4200',
    // Uses the installed Google Chrome, so no browser download is needed.
    channel: 'chrome',
    viewport: { width: 1280, height: 900 },
    trace: 'retain-on-failure',
  },
  // Never reuses a running server: it could be connected to a real project.
  webServer: [
    {
      command: 'npm run test:e2e:server',
      cwd: '../backend',
      url: 'http://localhost:5000/health',
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'npx ng serve --port 4200 --no-watch --live-reload=false',
      url: 'http://localhost:4200',
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
