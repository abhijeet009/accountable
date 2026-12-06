// Success criterion 5: timelines and follow-ups (FR-40 to FR-42, BR-6, BR-7).
import { test, expect, apiGet } from './fixtures';

type Deal = { id: number; name: string; stage: string; contact_id: number | null; contact_name: string | null };

async function openDeal() {
  const deals = await apiGet<{ items: Deal[] }>('/deals?stage=qualified&page_size=50');
  return deals.items.find((d) => d.contact_id)!;
}

test('FR-40 FR-41 log a note, a call and an email with follow-ups on a contact, newest first', async ({ page }) => {
  await page.goto('/contacts?q=elena');
  await page.getByRole('link', { name: 'Elena Ortiz' }).click();
  const composer = page.getByRole('form', { name: 'Log an activity' });
  const timeline = page.getByRole('list', { name: 'Timeline' });

  const entries: [string, string, string][] = [
    ['Note', 'Budget approved for Q1.', '2026-11-27T09:00'],
    ['Call', 'Walked through pricing tiers.', '2026-11-28T10:00'],
    ['Email', 'Sent the annual plan quote.', '2026-11-29T08:00'],
  ];
  for (const [type, text, when] of entries) {
    await composer.getByRole('button', { name: type, exact: true }).click();
    await composer.getByRole('textbox', { name: 'Description' }).fill(text);
    await composer.getByLabel('Happened').fill(when);
    await composer.getByLabel('Follow up on').fill(type === 'Note' ? '2026-11-28' : '2026-12-03');
    await composer.getByRole('button', { name: `Log ${type.toLowerCase()}` }).click();
    await expect(timeline.getByText(text)).toBeVisible();
    await expect(composer.getByRole('textbox', { name: 'Description' })).toHaveValue('');
  }
  // Newest first.
  const items = timeline.getByRole('listitem');
  await expect(items.nth(0)).toContainText('Sent the annual plan quote.');
  await expect(items.nth(1)).toContainText('Walked through pricing tiers.');
  await expect(items.nth(2)).toContainText('Budget approved for Q1.');
  // A past follow-up shows as overdue.
  await expect(items.nth(2)).toContainText('Overdue');

  // Validation: the description is required.
  await composer.getByRole('button', { name: /^Log / }).click();
  await expect(composer.getByText('Describe what happened.')).toBeVisible();
});

test('FR-42 edit, delete and mark a follow-up done from the timeline', async ({ page }) => {
  await page.goto('/contacts?q=elena');
  await page.getByRole('link', { name: 'Elena Ortiz' }).click();
  const timeline = page.getByRole('list', { name: 'Timeline' });
  const item = timeline.getByRole('listitem').filter({ hasText: 'Budget approved for Q1.' });

  await item.getByRole('button', { name: 'Mark done' }).click();
  await expect(item).toContainText('Follow-up done');
  await item.getByRole('button', { name: 'Mark not done' }).click();
  await expect(item).toContainText('Overdue');

  await item.getByRole('button', { name: /^Edit note/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit activity' });
  await dialog.getByRole('textbox', { name: 'Description' }).fill('Budget approved for Q1 and Q2.');
  await dialog.getByRole('button', { name: 'Save activity' }).click();
  await expect(timeline.getByText('Budget approved for Q1 and Q2.')).toBeVisible();

  const edited = timeline.getByRole('listitem').filter({ hasText: 'Budget approved for Q1 and Q2.' });
  await edited.getByRole('button', { name: /^Delete note/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete activity' }).click();
  await expect(timeline.getByText('Budget approved for Q1 and Q2.')).toHaveCount(0);
});

test('BR-6 BR-7 an activity on a deal shows on the main contact’s timeline, with stage changes', async ({ page }) => {
  const deal = await openDeal();
  await page.goto(`/deals/${deal.id}`);
  await expect(page.getByRole('heading', { level: 1, name: deal.name })).toBeVisible();
  const timeline = page.getByRole('list', { name: 'Timeline' });
  await expect(timeline.getByText('Moved from New to Qualified')).toBeVisible();

  // L focuses the composer (FR-5).
  await page.locator('body').click({ position: { x: 5, y: 400 } });
  await page.keyboard.press('l');
  const description = page.getByRole('form', { name: 'Log an activity' }).getByRole('textbox', { name: 'Description' });
  await expect(description).toBeFocused();
  await description.fill('Agreed a 12-month term.');
  await page.getByRole('form', { name: 'Log an activity' }).getByRole('button', { name: 'Call', exact: true }).click();
  await page.getByRole('button', { name: 'Log call' }).click();
  await expect(timeline.getByText('Agreed a 12-month term.')).toBeVisible();

  // Move the deal to Proposal from the edit form: a new stage change entry.
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Stage').selectOption({ label: 'Proposal' });
  await page.getByRole('button', { name: 'Save deal' }).click();
  await expect(timeline.getByText('Moved from Qualified to Proposal')).toBeVisible();

  // On the main contact's page, the activity names the deal, and the stage change shows.
  await page.getByRole('region', { name: 'Details' }).getByRole('link', { name: deal.contact_name! }).click();
  const contactTimeline = page.getByRole('list', { name: 'Timeline' });
  const call = contactTimeline.getByRole('listitem').filter({ hasText: 'Agreed a 12-month term.' });
  await expect(call).toContainText(`On deal: ${deal.name}`);
  await expect(contactTimeline.getByText(`${deal.name} moved from Qualified to Proposal`)).toBeVisible();
  await expect(contactTimeline.getByRole('listitem').first()).toContainText(/moved from Qualified to Proposal|Agreed a 12-month term/);
});
