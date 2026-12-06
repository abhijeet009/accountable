// Shared e2e setup: reset the test database to the seed before each file, fix the browser clock
// to the backend's "today", and fail a test on any console error or warning (NFR-5).
import { test as base, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const API = `http://127.0.0.1:${process.env.ACCOUNTABLE_API_PORT}/api`;
export const TODAY = process.env.ACCOUNTABLE_TODAY!;

if (!process.env.ACCOUNTABLE_E2E_DB || !process.env.ACCOUNTABLE_DATABASE_URL?.includes(process.env.ACCOUNTABLE_E2E_DB.replaceAll('\\', '/'))) {
  throw new Error('The e2e tests must run with their own temporary database (NFR-7).');
}

/** Replaces the test database with the sample data (or the large data). */
export function reseed(large = false) {
  execFileSync('uv', ['run', 'python', '-m', 'backend.seed', ...(large ? ['--large'] : [])], {
    cwd: ROOT, env: process.env, stdio: 'pipe', shell: process.platform === 'win32',
  });
}

let lastFile = '';

type Fixtures = { consoleAllow: RegExp[]; resetPerFile: void; guardConsole: void };

export const test = base.extend<Fixtures>({
  consoleAllow: [[], { option: true }],
  resetPerFile: [async ({}, use, testInfo) => {
    if (testInfo.file !== lastFile) {
      reseed();
      lastFile = testInfo.file;
    }
    await use();
  }, { auto: true }],
  guardConsole: [async ({ page, consoleAllow }, use) => {
    const problems: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() !== 'error' && msg.type() !== 'warning') return;
      const text = msg.text();
      if (consoleAllow.some((re) => re.test(text))) return;
      problems.push(`${msg.type()}: ${text}`);
    });
    page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
    // The browser's "today" matches the backend's fixed date, at the real time of day.
    const now = new Date();
    const [y, m, d] = TODAY.split('-').map(Number);
    await page.clock.setFixedTime(new Date(y!, m! - 1, d!, now.getHours(), now.getMinutes(), now.getSeconds()));
    await use();
    expect(problems, 'console errors or warnings').toEqual([]);
  }, { auto: true }],
});

export { expect };

/** Calls the backend directly, to set up or check data. */
export async function apiGet<T>(p: string): Promise<T> {
  const res = await fetch(`${API}${p}`);
  if (!res.ok) throw new Error(`${p}: ${res.status}`);
  return res.json() as Promise<T>;
}

export async function apiSend<T>(method: string, p: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${p}`, {
    method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${p}: ${res.status} ${await res.text()}`);
  return (res.status === 204 ? undefined : res.json()) as Promise<T>;
}

/** Waits until a table has finished loading after a search, sort or page change. */
export async function settled(page: Page) {
  await expect(page.locator('table[aria-busy="true"]')).toHaveCount(0);
}

/** Chooses an option in a searchable picker (FR-23). */
export async function pick(page: Page, label: string | RegExp, search: string, option: string | RegExp) {
  await page.getByLabel(label, { exact: typeof label === 'string' }).click();
  await page.getByRole('combobox', { name: /Search/ }).fill(search);
  await page.getByRole('option', { name: option }).first().click();
}
