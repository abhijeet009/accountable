// Success criterion 1: the app opens on the dashboard with sample data on every screen (FR-1 to FR-4, NFR-1).
import { test, expect } from './fixtures';

const SCREENS = [
  { name: 'Dashboard', path: '/', title: 'Dashboard · Accountable', heading: 'Dashboard' },
  { name: 'Organizations', path: '/organizations', title: 'Organizations · Accountable', heading: 'Organizations' },
  { name: 'Contacts', path: '/contacts', title: 'Contacts · Accountable', heading: 'Contacts' },
  { name: 'Deals', path: '/deals', title: 'Deals · Accountable', heading: 'Deals' },
  { name: 'Pipeline', path: '/pipeline', title: 'Pipeline · Accountable', heading: 'Pipeline' },
];

for (const viewport of [{ width: 1440, height: 900 }, { width: 1280, height: 800 }]) {
  test.describe(`at ${viewport.width}px`, () => {
    test.use({ viewport });

    test('FR-2 opens on the dashboard with sample data', async ({ page }) => {
      await page.goto('/');
      await expect(page).toHaveTitle('Dashboard · Accountable');
      await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
      await expect(page.getByTestId('tile-open')).toHaveText(/^\$[\d,]+$/);
      await expect(page.getByRole('region', { name: 'Follow-ups list' }).getByRole('row')).not.toHaveCount(0);
      // Nothing is cut off horizontally (NFR-1).
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });

    test('FR-1 every sidebar link works and has a name and a tooltip; FR-4 titles', async ({ page }) => {
      await page.goto('/');
      const nav = page.getByRole('navigation', { name: 'Main' });
      for (const screen of SCREENS) {
        const link = nav.getByRole('link', { name: screen.name, exact: true });
        await link.hover();
        await expect(page.getByRole('tooltip', { name: screen.name })).toBeVisible();
        await link.click();
        await expect(page).toHaveURL(screen.path);
        await expect(page).toHaveTitle(screen.title);
        await expect(page.getByRole('heading', { level: 1, name: screen.heading })).toBeVisible();
        await expect(link).toHaveAttribute('aria-current', 'page');
        if (screen.path !== '/' && screen.path !== '/pipeline') {
          await expect(page.getByRole('table').getByRole('row')).not.toHaveCount(1);
        }
      }
      // The product mark goes to the dashboard.
      await page.getByRole('link', { name: 'Accountable, go to the dashboard' }).click();
      await expect(page).toHaveURL('/');
    });

    test('FR-1 tooltips also show on keyboard focus', async ({ page }) => {
      await page.goto('/deals');
      await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Contacts' }).focus();
      await expect(page.getByRole('tooltip', { name: 'Contacts' })).toBeVisible();
    });
  });
}

test('FR-2 each record has its own URL, and refresh keeps the screen', async ({ page }) => {
  await page.goto('/contacts?q=priya');
  await page.getByRole('link', { name: 'Priya Raman' }).click();
  await expect(page).toHaveURL(/\/contacts\/\d+$/);
  await expect(page).toHaveTitle('Priya Raman · Accountable');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Priya Raman' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL('/contacts?q=priya');
});

test.describe('not found', () => {
  test.use({ consoleAllow: [/status of 404/] });

  test('FR-3 an unknown URL or a deleted record shows Page not found', async ({ page }) => {
    await page.goto('/no-such-page');
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    await expect(page).toHaveTitle('Page not found · Accountable');
    await page.goto('/deals/999999');
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    await page.getByRole('link', { name: 'Go to the dashboard', exact: true }).click();
    await expect(page).toHaveURL('/');
  });
});
