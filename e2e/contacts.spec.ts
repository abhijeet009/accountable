// Success criteria 2 and 3: contacts, the status filter and the contact page (FR-16, FR-31, BR-10).
import { test, expect, pick, settled } from './fixtures';

test('FR-13 add a lead and a customer, filter by status with search, edit and delete', async ({ page }) => {
  await page.goto('/contacts');
  for (const [name, status] of [['Quentin Lead', 'Lead'], ['Quinn Customer', 'Customer']] as const) {
    await page.getByRole('button', { name: 'New contact' }).click();
    const dialog = page.getByRole('dialog', { name: 'New contact' });
    await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
    await dialog.getByLabel('Email').fill(`${name.split(' ')[0]!.toLowerCase()}@example.com`);
    await dialog.getByLabel('Status').selectOption({ label: status });
    await pick(page, 'Organization', 'harbor', 'Harbor & Pine');
    await dialog.getByRole('button', { name: 'Save contact' }).click();
    await expect(dialog).toBeHidden();
  }

  // FR-16: the filter works together with the search, and each option shows a count.
  await page.getByRole('searchbox', { name: 'Search contacts' }).fill('qu');
  await settled(page);
  const filter = page.getByRole('group', { name: 'Filter by status' });
  await filter.getByRole('button', { name: /Customers/ }).click();
  await expect(filter.getByRole('button', { name: /Customers/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('row', { name: /Quinn Customer/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Quentin Lead/ })).toHaveCount(0);
  await expect(filter.getByRole('button', { name: /Leads/ })).toContainText(/\d+/);
  await filter.getByRole('button', { name: /Leads/ }).click();
  await expect(page.getByRole('row', { name: /Quentin Lead/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Quentin Lead/ }).getByRole('link', { name: 'Harbor & Pine' })).toBeVisible();

  // Edit, then delete.
  await page.getByRole('button', { name: 'Edit Quentin Lead' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit contact' });
  await edit.getByLabel('Status').selectOption({ label: 'Qualified' });
  await edit.getByRole('button', { name: 'Save contact' }).click();
  await expect(page.getByRole('row', { name: /Quentin Lead/ })).toHaveCount(0);
  await filter.getByRole('button', { name: /Qualified/ }).click();
  await page.getByRole('button', { name: 'Delete Quentin Lead' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete contact' }).click();
  await expect(page.getByRole('row', { name: /Quentin Lead/ })).toHaveCount(0);
});

test('FR-31 the contact page shows the organization and deals', async ({ page }) => {
  await page.goto('/contacts?q=priya');
  await page.getByRole('link', { name: 'Priya Raman' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Priya Raman' })).toBeVisible();
  const details = page.getByRole('region', { name: 'Details' });
  await expect(details.getByRole('link', { name: 'Kestrel Analytics' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Deals' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Timeline' })).toBeVisible();
});

test('FR-25 BR-10 deleting a contact names what happens to its deals and activities', async ({ page }) => {
  await page.goto('/contacts?q=priya');
  await page.getByRole('link', { name: 'Priya Raman' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Delete Priya Raman?' });
  await expect(confirm).toContainText(/activit(y|ies) will be deleted/);
  await confirm.getByRole('button', { name: 'Delete contact' }).click();
  await expect(page).toHaveURL('/contacts');
});
