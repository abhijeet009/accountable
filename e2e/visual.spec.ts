// Success criterion 7: screenshots of each screen at 1440 × 900, to compare by eye with mockup C
// (docs/mockups/c-command-*.png) and docs/design/*.png. Not a pixel-match test.
import { test, expect, apiGet } from './fixtures';

test('screenshots of every screen for the design review', async ({ page }, testInfo) => {
  const org = (await apiGet<{ items: { id: number }[] }>('/organizations')).items[0]!;
  const contact = (await apiGet<{ items: { id: number }[] }>('/contacts')).items[0]!;
  const deal = (await apiGet<{ items: { id: number; name: string }[] }>('/deals')).items[0]!;
  const screens: [string, string][] = [
    ['dashboard', '/'], ['organizations', '/organizations'], ['organization-detail', `/organizations/${org.id}`],
    ['contacts', '/contacts'], ['contact-detail', `/contacts/${contact.id}`], ['deals', '/deals'],
    ['deal-detail', `/deals/${deal.id}`], ['pipeline', '/pipeline'], ['contacts-empty-search', '/contacts?q=zzzz'],
  ];
  for (const [name, path] of screens) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await testInfo.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
  }
  // The add/edit form with errors, and the delete confirmation.
  await page.goto('/deals');
  await page.keyboard.press('n');
  await page.getByRole('dialog').getByRole('button', { name: 'Save deal' }).click();
  await expect(page.getByRole('dialog').getByText('Enter a name for the deal.')).toBeVisible();
  await testInfo.attach('deal-form', { body: await page.screenshot(), contentType: 'image/png' });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: `Delete ${deal.name}` }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await testInfo.attach('delete-confirm', { body: await page.screenshot(), contentType: 'image/png' });
});
