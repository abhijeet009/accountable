// Dark mode: the sidebar toggle switches the whole app and the choice survives a reload.
import AxeBuilder from '@axe-core/playwright';
import { test, expect, apiGet } from './fixtures';

const root = (page: import('@playwright/test').Page) => page.locator('html');

test('the dark mode toggle works and is remembered after a reload', async ({ page }) => {
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'Dark mode' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(root(page)).not.toHaveAttribute('data-theme', 'dark');

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(root(page)).toHaveAttribute('data-theme', 'dark');

  await page.reload();
  await expect(root(page)).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Dark mode' })).toHaveAttribute('aria-pressed', 'true');

  await page.goto('/pipeline');
  await expect(root(page)).toHaveAttribute('data-theme', 'dark');

  await page.getByRole('button', { name: 'Dark mode' }).click();
  await page.reload();
  await expect(root(page)).not.toHaveAttribute('data-theme', 'dark');
});

test('dark mode has no axe violations, contrast included, on any screen', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('accountable.theme', 'dark'));
  const org = (await apiGet<{ items: { id: number }[] }>('/organizations')).items[0]!;
  const contact = (await apiGet<{ items: { id: number }[] }>('/contacts')).items[0]!;
  const deal = (await apiGet<{ items: { id: number }[] }>('/deals')).items[0]!;
  const screens = ['/', '/organizations', `/organizations/${org.id}`, '/contacts', `/contacts/${contact.id}`,
    '/deals', `/deals/${deal.id}`, '/pipeline'];
  for (const path of screens) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`), path).toEqual([]);
  }
});

test('dark mode dialogs and messages follow the mode', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('accountable.theme', 'dark'));
  await page.goto('/deals');
  await page.keyboard.press('n');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Save deal' }).click();
  await expect(dialog.getByText('Enter a name for the deal.')).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2aa']).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await expect(dialog).toHaveCSS('background-color', 'rgb(0, 0, 0)');
});
