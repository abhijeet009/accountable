// Success criteria 2 and 3: organizations (FR-10 to FR-14, FR-25, FR-30, FR-33, BR-10).
import { test, expect, apiGet, settled } from './fixtures';

test('FR-13 add, search, sort, edit and delete an organization', async ({ page }) => {
  await page.goto('/organizations');
  await page.getByRole('button', { name: 'New organization' }).click();
  const dialog = page.getByRole('dialog', { name: 'New organization' });
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Zephyr Robotics');
  await dialog.getByLabel('Website').fill('zephyr.io');
  await dialog.getByLabel('Industry').fill('Robotics');
  await dialog.getByRole('button', { name: 'Save organization' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: 'Organization saved' })).toBeVisible();

  // FR-10: search ignores case and matches the industry column.
  await page.getByRole('searchbox', { name: 'Search organizations' }).fill('ROBOT');
  await expect(page).toHaveURL(/q=ROBOT/);
  await expect(page.getByRole('row')).toHaveCount(2);
  const row = page.getByRole('row', { name: /Zephyr Robotics/ });
  await expect(row.getByRole('link', { name: 'zephyr.io' })).toHaveAttribute('href', 'https://zephyr.io');
  await expect(row.getByRole('link', { name: 'zephyr.io' })).toHaveAttribute('target', '_blank');

  // Edit.
  await row.getByRole('button', { name: 'Edit Zephyr Robotics' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit organization' });
  await edit.getByLabel('Industry').fill('Industrial robotics');
  await edit.getByRole('button', { name: 'Save organization' }).click();
  await expect(page.getByRole('row', { name: /Industrial robotics/ })).toBeVisible();

  // Delete.
  await page.getByRole('button', { name: 'Delete Zephyr Robotics' }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Delete Zephyr Robotics?' });
  await expect(confirm).toContainText('This can’t be undone.');
  await confirm.getByRole('button', { name: 'Delete organization' }).click();
  await expect(page.getByText('No results found')).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(page.getByRole('row')).toHaveCount(13);
});

test('FR-12 sort by a column heading, both ways', async ({ page }) => {
  await page.goto('/organizations');
  const name = page.getByRole('columnheader', { name: 'Name' });
  await expect(name).toHaveAttribute('aria-sort', 'ascending');
  await expect(page.getByRole('row').nth(1)).toContainText('Alder Health');
  await name.getByRole('button').click();
  await settled(page);
  await expect(name).toHaveAttribute('aria-sort', 'descending');
  await expect(page.getByRole('row').nth(1)).toContainText('Tidewater Marine');
  await page.getByRole('columnheader', { name: 'Open value' }).getByRole('button').click();
  await expect(page.getByRole('columnheader', { name: 'Open value' })).toHaveAttribute('aria-sort', 'ascending');
  await expect(name).not.toHaveAttribute('aria-sort');
});

test('FR-14 25 rows a page, with paging and a count', async ({ page }) => {
  // Add enough organizations for two pages.
  for (let i = 0; i < 14; i++) {
    await fetch(`http://127.0.0.1:${process.env.ACCOUNTABLE_API_PORT}/api/organizations`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: `Paging Co ${String(i).padStart(2, '0')}` }),
    });
  }
  await page.goto('/organizations');
  await expect(page.getByText('Showing 1–25 of 26')).toBeVisible();
  await expect(page.getByRole('row')).toHaveCount(26);
  await expect(page.getByRole('button', { name: 'Previous' })).toBeDisabled();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Showing 26–26 of 26')).toBeVisible();
  await expect(page.getByRole('row')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled();
});

test('FR-25 BR-10 delete shows the impact and keeps linked contacts and deals', async ({ page }) => {
  await page.goto('/organizations?q=kestrel');
  await page.getByRole('button', { name: 'Delete Kestrel Analytics' }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Delete Kestrel Analytics?' });
  await expect(confirm).toContainText('Linked records are kept');
  await expect(confirm).toContainText('3 contacts will have no organization');
  await expect(confirm).toContainText(/\d+ deals will have no organization/);
  await confirm.getByRole('button', { name: 'Delete organization' }).click();
  await expect(page.getByText('No results found')).toBeVisible();
  const priya = await apiGet<{ items: { name: string; organization_id: number | null }[] }>('/contacts?q=Priya%20Raman');
  expect(priya.items[0]!.organization_id).toBeNull();
});

test('FR-30 FR-33 the organization page lists contacts and deals, and deleting goes back to the table', async ({ page }) => {
  await page.goto('/organizations?q=meridian');
  await page.getByRole('link', { name: 'Meridian Foods' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Meridian Foods' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('Organizations');
  const contacts = page.getByRole('region', { name: 'Contacts' });
  await expect(contacts.getByRole('link', { name: 'Tom Haley' })).toBeVisible();
  await expect(contacts.getByRole('listitem')).toHaveCount(3);
  const deals = page.getByRole('region', { name: 'Deals' });
  await expect(deals.getByRole('row')).not.toHaveCount(1);
  await expect(page.getByRole('region', { name: 'At a glance' })).toContainText('Won to date');

  // Add a contact from the page, already linked.
  await contacts.getByRole('button', { name: 'Add contact' }).click();
  const dialog = page.getByRole('dialog', { name: 'New contact' });
  await expect(dialog.getByLabel('Organization')).toHaveText(/Meridian Foods/);
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Nina Meridian');
  await dialog.getByRole('button', { name: 'Save contact' }).click();
  await expect(contacts.getByRole('link', { name: 'Nina Meridian' })).toBeVisible();

  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete organization' }).click();
  await expect(page).toHaveURL('/organizations');
});
