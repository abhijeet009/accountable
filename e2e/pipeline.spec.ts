// Success criterion 4: the pipeline (FR-50 to FR-57, BR-2 to BR-6).
import type { Locator, Page } from '@playwright/test';
import { test, expect, apiGet } from './fixtures';

type Card = { id: number; name: string; value: number; probability: number; late: boolean };
type Pipeline = { columns: { stage: string; count: number; value: number; expected_revenue: number; cards: Card[] }[]; totals: { open_value: number; open_expected_revenue: number; open_count: number } };
type Deal = { id: number; stage: string; probability: number; close_date: string | null };

const pipeline = () => apiGet<Pipeline>('/pipeline');
const column = (p: Pipeline, stage: string) => p.columns.find((c) => c.stage === stage)!;
const money = (n: number) => `$${n.toLocaleString('en-US')}`;
const card = (page: Page, name: string) => page.locator('[data-card-id]').filter({ hasText: name }).first();
const cardsIn = (page: Page, stage: string) => page.getByRole('list', { name: `${stage} deals` });

/** Drags in small mouse steps so dnd-kit sees every move. */
async function drag(page: Page, from: Locator, to: Locator, offsetY = 0) {
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 8, a.y + a.height / 2 + 8, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + offsetY, { steps: 25 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + offsetY + 2, { steps: 3 });
  await page.mouse.up();
}

test('FR-50 FR-51 FR-52 columns, totals and late cards', async ({ page }) => {
  const p = await pipeline();
  await page.goto('/pipeline');
  for (const c of p.columns) {
    const label = c.stage[0]!.toUpperCase() + c.stage.slice(1);
    const col = page.getByRole('region', { name: new RegExp(`^${label}`) });
    await expect(col.getByRole('heading', { level: 2 })).toContainText(String(c.count));
    await expect(page.getByTestId(`value-${c.stage}`)).toHaveText(money(c.value));
    await expect(page.getByTestId(`expected-${c.stage}`)).toHaveText(money(c.expected_revenue));
  }
  await expect(page.getByTestId('board-totals')).toContainText(money(p.totals.open_value));
  await expect(page.getByTestId('board-totals')).toContainText(`${p.totals.open_count} DEALS`);
  // Late cards have a Raspberry bar and a red "LATE" date.
  const late = page.locator('.pcard.late');
  expect(await late.count()).toBeGreaterThanOrEqual(3);
  await expect(late.first()).toContainText('LATE ·');
});

test('FR-53 FR-54 drag a card across columns: stage, probability and totals change', async ({ page }) => {
  const before = await pipeline();
  const moving = column(before, 'new').cards[0]!;
  await page.goto('/pipeline');
  await drag(page, card(page, moving.name), cardsIn(page, 'Proposal'));
  await expect(cardsIn(page, 'Proposal')).toContainText(moving.name);
  // The totals update straight away.
  await expect(page.getByTestId('value-proposal')).toHaveText(money(column(before, 'proposal').value + moving.value));
  // And the backend has it, with BR-2 and BR-6 applied.
  await expect.poll(async () => (await apiGet<Deal>(`/deals/${moving.id}`)).stage).toBe('proposal');
  expect((await apiGet<Deal>(`/deals/${moving.id}`)).probability).toBe(50);
  const timeline = await apiGet<{ stage_change: { to_stage: string } | null }[]>(`/timeline?deal_id=${moving.id}`);
  expect(timeline.some((i) => i.stage_change?.to_stage === 'proposal')).toBe(true);
  // The deals list shows the change.
  await page.goto(`/deals?q=${encodeURIComponent(moving.name)}`);
  await expect(page.getByRole('row', { name: new RegExp(moving.name) })).toContainText('Proposal');
  await expect(page.getByRole('row', { name: new RegExp(moving.name) })).toContainText('50%');
});

test('FR-53 reorder within a column; the order is kept after a reload', async ({ page }) => {
  const before = column(await pipeline(), 'qualified').cards;
  await page.goto('/pipeline');
  await drag(page, card(page, before[0]!.name), card(page, before[2]!.name), 10);
  await expect.poll(async () => column(await pipeline(), 'qualified').cards[0]!.name).not.toBe(before[0]!.name);
  const after = column(await pipeline(), 'qualified').cards.map((c) => c.name);
  expect(after.indexOf(before[0]!.name)).toBeGreaterThan(0);
  await page.reload();
  await expect(cardsIn(page, 'Qualified').locator('[data-card-id]').first()).toContainText(after[0]!);
  // No stage change entry for a reorder (BR-6).
  const timeline = await apiGet<{ stage_change: { from_stage: string } | null }[]>(`/timeline?deal_id=${before[0]!.id}`);
  expect(timeline.filter((i) => i.stage_change?.from_stage === 'qualified')).toHaveLength(0);
});

test('FR-55 keyboard: Space picks up, arrows move, Space drops, with announcements', async ({ page }) => {
  const moving = column(await pipeline(), 'negotiation').cards[1]!;
  await page.goto('/pipeline');
  await card(page, moving.name).focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('status').filter({ hasText: `Picked up ${moving.name}` })).toBeAttached();
  await page.keyboard.press('ArrowRight');
  await expect(cardsIn(page, 'Won')).toContainText(moving.name);
  await expect(page.getByRole('status').filter({ hasText: `${moving.name}: Won` })).toBeAttached();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Space');
  await expect(page.getByRole('status').filter({ hasText: `Dropped ${moving.name} in Won` })).toBeAttached();
  await expect.poll(async () => (await apiGet<Deal>(`/deals/${moving.id}`)).stage).toBe('won');
  const deal = await apiGet<Deal>(`/deals/${moving.id}`);
  expect(deal.probability).toBe(100);
  expect(deal.close_date).toBe(process.env.ACCOUNTABLE_TODAY); // BR-3

  // Esc cancels a move.
  const other = column(await pipeline(), 'new').cards[0]!;
  await card(page, other.name).focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await expect(cardsIn(page, 'Qualified')).toContainText(other.name);
  await page.keyboard.press('Escape');
  await expect(cardsIn(page, 'New')).toContainText(other.name);
  expect((await apiGet<Deal>(`/deals/${other.id}`)).stage).toBe('new');
});

test('FR-55 Space on another card while one is picked up cancels, and never drops the wrong card', async ({ page }) => {
  const p = await pipeline();
  const picked = column(p, 'new').cards[0]!;
  const other = column(p, 'qualified').cards[0]!;
  await page.goto('/pipeline');
  await card(page, picked.name).focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await expect(cardsIn(page, 'Qualified')).toContainText(picked.name);
  // Moving focus away puts the picked card back.
  await card(page, other.name).focus();
  await expect(cardsIn(page, 'New')).toContainText(picked.name);
  await page.keyboard.press('Space');
  // Space on the other card now picks it up instead of dropping the first one.
  await expect(page.getByRole('status').filter({ hasText: `Picked up ${other.name}` })).toBeAttached();
  await page.keyboard.press('Escape');
  expect((await apiGet<Deal>(`/deals/${picked.id}`)).stage).toBe('new');
  expect((await apiGet<Deal>(`/deals/${other.id}`)).stage).toBe('qualified');
});

test.describe('with shortcuts turned off', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('accountable.shortcuts', 'off'));
  });

  test('FR-55 the Move to menu can still be reached by keyboard', async ({ page }) => {
    const moving = column(await pipeline(), 'proposal').cards[1]!;
    await page.goto('/pipeline');
    await card(page, moving.name).focus();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: `Move ${moving.name} to another stage` })).toBeFocused();
    await page.keyboard.press('Enter');
    await page.getByRole('menuitem', { name: 'Negotiation' }).click();
    await expect.poll(async () => (await apiGet<Deal>(`/deals/${moving.id}`)).stage).toBe('negotiation');
  });
});

test('FR-55 the Move to menu, opened with M', async ({ page }) => {
  const moving = column(await pipeline(), 'proposal').cards[0]!;
  await page.goto('/pipeline');
  await card(page, moving.name).focus();
  await page.keyboard.press('m');
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem')).toHaveText(['New', 'Qualified', 'Negotiation', 'Won', 'Lost']);
  await menu.getByRole('menuitem', { name: 'Lost' }).click();
  await expect(cardsIn(page, 'Lost').locator('[data-card-id]').first()).toContainText(moving.name);
  await expect.poll(async () => (await apiGet<Deal>(`/deals/${moving.id}`)).stage).toBe('lost');
  await expect(card(page, moving.name)).toBeFocused();
});

test('FR-56 add a deal in a column: the stage is chosen and the card goes to the top', async ({ page }) => {
  await page.goto('/pipeline');
  await page.getByRole('button', { name: '+ Add deal to Negotiation' }).click();
  const dialog = page.getByRole('dialog', { name: 'New deal' });
  await expect(dialog.getByLabel('Stage')).toHaveValue('negotiation');
  await expect(dialog.getByLabel('Probability of close (%)')).toHaveValue('75');
  await dialog.getByRole('textbox', { name: 'Deal name', exact: true }).fill('Column top deal');
  await dialog.getByLabel('Value (USD)').fill('15000');
  await dialog.getByRole('button', { name: 'Save deal' }).click();
  await expect(cardsIn(page, 'Negotiation').locator('[data-card-id]').first()).toContainText('Column top deal');
});

test('FR-57 a long column scrolls by itself and the board fits the window', async ({ page }) => {
  await page.goto('/pipeline');
  const won = cardsIn(page, 'Won');
  await expect(won.locator('[data-card-id]').first()).toBeVisible();
  const sizes = await won.evaluate((el) => ({ scroll: el.scrollHeight, client: el.clientHeight }));
  expect(sizes.scroll).toBeGreaterThan(sizes.client);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(900);
});

test.describe('a failed save', () => {
  test.use({ consoleAllow: [/Failed to load resource/] });

  test('FR-54 rolls the card back and shows an error', async ({ page }) => {
    const moving = column(await pipeline(), 'new').cards[0]!;
    await page.goto('/pipeline');
    await page.route('**/api/deals/*/move', (route) => route.fulfill({ status: 500, body: '{}' }));
    await card(page, moving.name).focus();
    await page.keyboard.press('m');
    await page.getByRole('menuitem', { name: 'Qualified' }).click();
    await expect(page.getByText('The move wasn’t saved, so the card went back.')).toBeVisible();
    await expect(cardsIn(page, 'New')).toContainText(moving.name);
    await expect(cardsIn(page, 'Qualified')).not.toContainText(moving.name);
    expect((await apiGet<Deal>(`/deals/${moving.id}`)).stage).toBe('new');
  });

  test('FR-54 a failed save is reported even when another move overlaps it', async ({ page }) => {
    const p = await pipeline();
    const failing = column(p, 'new').cards[0]!;
    const ok = column(p, 'new').cards[1]!;
    await page.goto('/pipeline');
    let calls = 0;
    await page.route('**/api/deals/*/move', async (route) => {
      calls += 1;
      if (calls === 1) {
        // The first save fails, slowly, after the second move has started.
        await new Promise((r) => setTimeout(r, 1500));
        await route.fulfill({ status: 500, body: '{}' });
      } else {
        await route.continue();
      }
    });
    await card(page, failing.name).focus();
    await page.keyboard.press('m');
    await page.getByRole('menuitem', { name: 'Qualified' }).click();
    await card(page, ok.name).focus();
    await page.keyboard.press('m');
    await page.getByRole('menuitem', { name: 'Proposal' }).click();
    await expect(page.getByText('The move wasn’t saved, so the card went back. Try again.', { exact: true })).toBeVisible();
    await expect(cardsIn(page, 'New')).toContainText(failing.name);
    await expect(cardsIn(page, 'Proposal')).toContainText(ok.name);
    expect((await apiGet<Deal>(`/deals/${failing.id}`)).stage).toBe('new');
    expect((await apiGet<Deal>(`/deals/${ok.id}`)).stage).toBe('proposal');
  });
});
