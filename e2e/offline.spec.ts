// NFR-4: the app runs offline, with its fonts bundled, not loaded from the internet.
import { test, expect } from './fixtures';

test('NFR-4 works with every request outside localhost blocked, fonts included', async ({ page }) => {
  const blocked: string[] = [];
  await page.route('**/*', (route) => {
    const { hostname } = new URL(route.request().url());
    if (hostname === 'localhost' || hostname === '127.0.0.1') return route.continue();
    blocked.push(route.request().url());
    return route.abort();
  });
  await page.goto('/');
  await expect(page.getByTestId('tile-open')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const fonts = await page.evaluate(() => ({
    sans: document.fonts.check('600 16px "Instrument Sans"'),
    mono: document.fonts.check('500 16px "JetBrains Mono"'),
    loaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replaceAll('"', '')),
  }));
  expect(fonts.sans).toBe(true);
  expect(fonts.mono).toBe(true);
  expect(fonts.loaded).toEqual(expect.arrayContaining(['Instrument Sans', 'JetBrains Mono']));
  expect(blocked, 'requests outside localhost').toEqual([]);
});
