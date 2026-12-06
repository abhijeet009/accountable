// Success criterion 10: no axe violations on any screen or dialog (NFR-3), one h1 and headings in
// order (NFR-8), icons hidden or named (NFR-9), and a full task done by keyboard alone.
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, apiGet } from './fixtures';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function checkAxe(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`), label).toEqual([]);
}

async function checkHeadings(page: Page, label: string) {
  const levels = await page.locator('main h1, main h2, main h3, main h4, main h5, main h6')
    .evaluateAll((hs) => hs.map((h) => Number(h.tagName[1])));
  expect(levels.filter((l) => l === 1), `${label}: one h1`).toHaveLength(1);
  expect(levels[0], `${label}: h1 comes first`).toBe(1);
  levels.forEach((l, i) => {
    if (i > 0) expect(l - levels[i - 1]!, `${label}: no skipped heading level`).toBeLessThanOrEqual(1);
  });
}

async function checkIcons(page: Page, label: string) {
  const problems = await page.locator('button, a').evaluateAll((els) => els.flatMap((el) => {
    const out: string[] = [];
    el.querySelectorAll('svg').forEach((svg) => {
      if (svg.getAttribute('aria-hidden') !== 'true') out.push(`svg not aria-hidden in ${el.outerHTML.slice(0, 80)}`);
    });
    const name = el.getAttribute('aria-label') || el.textContent?.trim();
    if (!name) out.push(`no name: ${el.outerHTML.slice(0, 80)}`);
    return out;
  }));
  expect(problems, `${label}: icons (NFR-9)`).toEqual([]);
}

test('NFR-3 NFR-8 NFR-9 every screen', async ({ page }) => {
  const org = (await apiGet<{ items: { id: number }[] }>('/organizations')).items[0]!;
  const contact = (await apiGet<{ items: { id: number }[] }>('/contacts')).items[0]!;
  const deal = (await apiGet<{ items: { id: number }[] }>('/deals')).items[0]!;
  const screens = ['/', '/organizations', `/organizations/${org.id}`, '/contacts', `/contacts/${contact.id}`,
    '/deals', `/deals/${deal.id}`, '/pipeline', '/no-such-page'];
  for (const path of screens) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await checkAxe(page, path);
    await checkHeadings(page, path);
    await checkIcons(page, path);
  }
});

test('NFR-3 every dialog', async ({ page }) => {
  const org = (await apiGet<{ items: { name: string }[] }>('/organizations')).items[0]!;
  await page.goto('/');
  await page.keyboard.press('n');
  await expect(page.getByRole('dialog', { name: 'New deal' })).toBeVisible();
  await checkAxe(page, 'new deal form');
  // The form with errors showing.
  await page.getByRole('dialog').getByRole('button', { name: 'Save deal' }).click();
  await expect(page.getByRole('dialog').getByText('Enter a name for the deal.')).toBeVisible();
  await checkAxe(page, 'deal form with errors');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: /Log activity/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await checkAxe(page, 'log activity form');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  await checkAxe(page, 'shortcuts dialog');
  await page.keyboard.press('Escape');

  await page.goto('/organizations');
  await page.getByRole('button', { name: `Delete ${org.name}` }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await expect(page.getByRole('alertdialog').getByRole('button', { name: 'Delete organization' })).toBeVisible();
  await checkAxe(page, 'delete confirmation');
  await page.keyboard.press('Escape');

  await page.goto('/pipeline');
  await page.locator('[data-card-id]').first().focus();
  await page.keyboard.press('m');
  await expect(page.getByRole('menu')).toBeVisible();
  await checkAxe(page, 'move to menu');
});

test('NFR-3 add, edit and delete a deal, and move it on the pipeline, by keyboard only', async ({ page }) => {
  await page.goto('/deals');
  await page.keyboard.press('n');
  const dialog = page.getByRole('dialog', { name: 'New deal' });
  await expect(dialog).toBeVisible();
  // Focus starts in the dialog, on the name field.
  await page.keyboard.type('Keyboard only deal');
  await expect(dialog.getByRole('textbox', { name: 'Deal name', exact: true })).toHaveValue('Keyboard only deal');
  await dialog.getByLabel('Value (USD)').focus();
  await page.keyboard.type('4200');
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();

  // Find it by search, then edit it from its row.
  await page.keyboard.press('/');
  await page.keyboard.type('Keyboard only');
  const row = page.getByRole('row', { name: /Keyboard only deal/ });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Edit Keyboard only deal' }).focus();
  await page.keyboard.press('Enter');
  const edit = page.getByRole('dialog');
  await expect(edit).toBeVisible();
  await edit.getByLabel('Value (USD)').focus();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('5200');
  await page.keyboard.press('Enter');
  await expect(edit).toBeHidden();
  await expect(row).toContainText('$5,200');

  // Move it on the pipeline with Space and the arrow keys.
  await page.goto('/pipeline');
  const card = page.locator('[data-card-id]').filter({ hasText: 'Keyboard only deal' });
  await card.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await expect(page.getByRole('list', { name: 'Qualified deals' })).toContainText('Keyboard only deal');

  // Delete it from its row.
  await page.goto('/deals?q=Keyboard%20only');
  await page.getByRole('button', { name: 'Delete Keyboard only deal' }).focus();
  await page.keyboard.press('Enter');
  const confirm = page.getByRole('alertdialog');
  const deleteButton = confirm.getByRole('button', { name: 'Delete deal' });
  // The button is enabled once the delete impact has loaded (FR-25).
  await expect(deleteButton).toBeEnabled();
  await deleteButton.focus();
  await expect(deleteButton).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('row', { name: /Keyboard only deal/ })).toHaveCount(0);
});
