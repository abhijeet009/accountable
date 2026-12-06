import { defineConfig } from '@playwright/test';
import os from 'node:os';
import path from 'node:path';

// The e2e tests start the app on their own ports with a temporary database (NFR-7).
// The path is set once here; the test workers inherit it through the environment.
process.env.ACCOUNTABLE_E2E_DB ??= path.join(os.tmpdir(), `accountable-e2e-${Date.now()}.db`);
process.env.ACCOUNTABLE_DATABASE_URL = `sqlite:///${process.env.ACCOUNTABLE_E2E_DB.replaceAll('\\', '/')}`;
process.env.ACCOUNTABLE_TODAY ??= '2026-11-29';
process.env.ACCOUNTABLE_API_PORT = '8765';
const WEB_PORT = '5199';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: `uv run uvicorn backend.main:app --host 127.0.0.1 --port ${process.env.ACCOUNTABLE_API_PORT}`,
      url: `http://127.0.0.1:${process.env.ACCOUNTABLE_API_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `npm run dev -w frontend -- --port ${WEB_PORT} --strictPort --bypass-lock`,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
