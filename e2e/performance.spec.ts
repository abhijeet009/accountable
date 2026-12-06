// Success criterion 9 and NFR-2: with the large seed, every screen loads and every search shows
// results in under a second.
import type { Page } from '@playwright/test';
import { test, expect, apiGet, reseed } from './fixtures';

const LIMIT_MS = 1000;
let large = false;

test.describe.configure({ mode: 'serial' });

// The per-file reset (an auto fixture) loads the sample data first; the large data replaces it here.
test.beforeEach(() => {
  if (!large) {
    reseed(true);
    large = true;
  }
});

test.afterAll(() => reseed());

async function timed(action: () => Promise<unknown>) {
  const start = Date.now();
  await action();
  return Date.now() - start;
}

/** Loads a path once to warm the dev server, then times a fresh load until `ready` is visible. */
async function loadTime(page: Page, path: string, ready: () => Promise<unknown>) {
  await page.goto(path);
  await ready();
  return timed(async () => {
    await page.goto(path);
    await ready();
  });
}

test('NFR-2 the large data is loaded', async () => {
  const orgs = await apiGet<{ total: number }>('/organizations');
  expect(orgs.total).toBeGreaterThanOrEqual(1000);
});

test('NFR-2 every screen loads in under a second', async ({ page }) => {
  const deal = (await apiGet<{ items: { id: number }[] }>('/deals')).items[0]!;
  const contact = (await apiGet<{ items: { id: number }[] }>('/contacts')).items[0]!;
  const org = (await apiGet<{ items: { id: number }[] }>('/organizations')).items[0]!;
  const screens: [string, () => Promise<unknown>][] = [
    ['/', () => expect(page.getByTestId('tile-open')).toBeVisible()],
    ['/organizations', () => expect(page.locator('tbody tr').first()).toBeVisible()],
    ['/contacts', () => expect(page.locator('tbody tr').first()).toBeVisible()],
    ['/deals', () => expect(page.locator('tbody tr').first()).toBeVisible()],
    ['/pipeline', () => expect(page.locator('[data-card-id]').first()).toBeVisible()],
    [`/organizations/${org.id}`, () => expect(page.getByRole('heading', { level: 1 })).toBeVisible()],
    [`/contacts/${contact.id}`, () => expect(page.getByRole('heading', { level: 1 })).toBeVisible()],
    [`/deals/${deal.id}`, () => expect(page.getByRole('heading', { level: 1 })).toBeVisible()],
  ];
  for (const [path, ready] of screens) {
    const ms = await loadTime(page, path, ready);
    expect(ms, `${path} took ${ms} ms`).toBeLessThan(LIMIT_MS);
  }
});

test('NFR-2 every table search shows results in under a second', async ({ page }) => {
  for (const [path, term] of [['/organizations', 'Labs'], ['/contacts', 'Priya'], ['/deals', 'Pilot']] as const) {
    await page.goto(path);
    await expect(page.locator('tbody tr').first()).toBeVisible();
    const box = page.getByRole('searchbox').or(page.getByRole('textbox', { name: /^Search/ })).first();
    const ms = await timed(async () => {
      await box.fill(term);
      // The search runs after a 200 ms pause (FR-10), which counts toward the second.
      await expect(page.locator('tbody tr').first()).toContainText(new RegExp(term, 'i'));
      await expect(page.locator('table[aria-busy="true"]')).toHaveCount(0);
    });
    expect(ms, `${path} search took ${ms} ms`).toBeLessThan(LIMIT_MS);
  }
});
