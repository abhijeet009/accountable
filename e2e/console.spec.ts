// Success criterion 8 and NFR-5: every screen and dialog, with no console errors or warnings.
// The console check itself is in fixtures.ts and fails the test on any error or warning.
import { test, expect, apiGet } from './fixtures';

type Page<T> = { items: T[] };

test('NFR-5 every screen and dialog, without console errors', async ({ page }) => {
  const org = (await apiGet<Page<{ id: number; name: string }>>('/organizations')).items[0]!;
  const contact = (await apiGet<Page<{ id: number }>>('/contacts')).items[0]!;
  const deal = (await apiGet<Page<{ id: number }>>('/deals')).items[0]!;

  await page.goto('/');
  await expect(page.getByTestId('tile-open')).toBeVisible();
  await page.keyboard.press('n');
  await expect(page.getByRole('dialog', { name: 'New deal' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Log activity/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'View all' }).click();
  await expect(page.getByRole('dialog', { name: 'Recent activity' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.goto('/organizations');
  await expect(page.getByRole('row', { name: new RegExp(org.name) })).toBeVisible();
  await page.getByRole('button', { name: `Edit ${org.name}` }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: `Delete ${org.name}` }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.keyboard.press('Escape');

  for (const path of [`/organizations/${org.id}`, '/contacts', `/contacts/${contact.id}`, '/deals', `/deals/${deal.id}`, '/pipeline', '/no-such-page']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
});
