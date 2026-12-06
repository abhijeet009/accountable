// Success criterion 2: deals table and form (FR-15, FR-20 to FR-24, BR-5).
import { test, expect, apiGet, pick, settled } from './fixtures';

test('FR-15 the table shows the deal columns, with Late tags', async ({ page }) => {
  await page.goto('/deals');
  const headers = page.getByRole('columnheader');
  await expect(headers).toHaveText(['Deal', 'Organization', 'Main contact', 'Stage', 'Value', 'Probability', 'Close date', 'Actions']);
  // Default sort is by close date, earliest first.
  await expect(page.getByRole('columnheader', { name: 'Close date' })).toHaveAttribute('aria-sort', 'ascending');
  // BR-5: late deals are tagged.
  await page.getByRole('searchbox', { name: 'Search deals' }).fill('proposal');
  await settled(page);
  await expect(page.locator('tr.late').first().getByText('Late', { exact: true })).toBeVisible();
});

test('FR-21 to FR-24 add with validation errors at the fields, then fix and save', async ({ page }) => {
  await page.goto('/deals');
  const opener = page.getByRole('button', { name: /New deal/ });
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'New deal' });
  const name = dialog.getByRole('textbox', { name: 'Deal name', exact: true });
  await expect(name).toBeFocused();

  // FR-24: choosing a stage fills in its probability.
  await dialog.getByLabel('Stage').selectOption({ label: 'Negotiation' });
  await expect(dialog.getByLabel('Probability of close (%)')).toHaveValue('75');

  await dialog.getByLabel('Probability of close (%)').fill('120');
  await dialog.getByLabel('Value (USD)').fill('-5000');
  await dialog.getByRole('button', { name: 'Save deal' }).click();
  await expect(dialog.getByText('Enter a name for the deal.')).toBeVisible();
  await expect(dialog.getByText('Enter a number from 0 to 100.')).toBeVisible();
  await expect(dialog.getByText("Value can't be negative.")).toBeVisible();
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toBeFocused();
  // Errors are linked to their fields.
  await expect(name).toHaveAccessibleDescription('Enter a name for the deal.');

  // Fixing a field with an error clears it as you type.
  await name.fill('Harbor loyalty app');
  await expect(dialog.getByText('Enter a name for the deal.')).toBeHidden();
  await dialog.getByLabel('Probability of close (%)').fill('70');
  await dialog.getByLabel('Value (USD)').fill('44,000');
  await dialog.getByLabel('Expected close date').fill('2027-01-20');

  // FR-23: pickers can be searched, have None, and list the organization's contacts first.
  await pick(page, 'Organization', 'harbor', 'Harbor & Pine');
  await expect(dialog.getByText('Contacts at Harbor & Pine are listed first.')).toBeVisible();
  await dialog.getByLabel('Main contact').click();
  const options = page.getByRole('listbox').getByRole('option');
  await expect(options.first()).toHaveText('None');
  const harbor = await apiGet<{ items: { name: string }[] }>('/contacts?q=harbor');
  await expect(options.nth(1)).toContainText(harbor.items[0]!.name.split(' ')[0]!);
  await expect(options.nth(1)).toContainText('Harbor & Pine');
  await options.nth(1).click();

  await dialog.getByRole('button', { name: 'Save deal' }).click();
  await expect(dialog).toBeHidden();
  // FR-22: a short confirmation.
  await expect(page.getByRole('status').filter({ hasText: 'Deal saved' })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search deals' }).fill('loyalty');
  const row = page.getByRole('row', { name: /Harbor loyalty app/ });
  await expect(row).toContainText('$44,000');
  await expect(row).toContainText('70%');
  await expect(row).toContainText('Negotiation');
  await expect(row).toContainText('Jan 20, 2027');
});

test('FR-20 Esc closes the dialog and focus goes back to the button that opened it', async ({ page }) => {
  await page.goto('/deals');
  const opener = page.getByRole('button', { name: /New deal/ });
  await opener.click();
  await expect(page.getByRole('dialog', { name: 'New deal' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(opener).toBeFocused();

  // The same for an Edit button in a row.
  const edit = page.getByRole('button', { name: /^Edit / }).first();
  await edit.click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(edit).toBeFocused();
});

test('FR-13 search, sort, edit and delete a deal; picker None clears a link', async ({ page }) => {
  await page.goto('/deals');
  await page.getByRole('columnheader', { name: 'Value' }).getByRole('button').click();
  await page.getByRole('columnheader', { name: 'Value' }).getByRole('button').click();
  await expect(page.getByRole('columnheader', { name: 'Value' })).toHaveAttribute('aria-sort', 'descending');
  await settled(page);
  await expect(page.getByRole('row').nth(1)).toContainText('$120,000');

  await page.getByRole('searchbox', { name: 'Search deals' }).fill('tidewater');
  await settled(page);
  const first = page.getByRole('row').nth(1);
  const dealName = (await first.getByRole('link').first().textContent())!;
  await first.getByRole('button', { name: `Edit ${dealName}` }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit deal' });
  await dialog.getByLabel('Organization').click();
  await page.getByRole('option', { name: 'None' }).click();
  await dialog.getByRole('button', { name: 'Save deal' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('searchbox', { name: 'Search deals' }).fill(dealName);
  await settled(page);
  await expect(page.getByRole('row', { name: new RegExp(dealName) }).getByRole('link', { name: 'Tidewater Marine' })).toHaveCount(0);

  await page.getByRole('button', { name: `Delete ${dealName}` }).click();
  const confirm = page.getByRole('alertdialog', { name: `Delete ${dealName}?` });
  await expect(confirm).toContainText('stage change');
  await confirm.getByRole('button', { name: 'Delete deal' }).click();
  await expect(page.getByText('No results found')).toBeVisible();
});

test('FR-32 the deal page shows the stepper, figures and a red close date when late', async ({ page }) => {
  await page.goto('/deals?q=proposal');
  await page.locator('tr.late').first().getByRole('link').first().click();
  await expect(page.getByRole('list', { name: 'Stage' }).locator('[aria-current="step"]')).toHaveText('Proposal');
  await expect(page.getByText(/^Late · expected/)).toBeVisible();
  await expect(page.locator('.figures .v.late-text')).toBeVisible();
  await expect(page.locator('.figures')).toContainText('Expected revenue');
});
