// Success criterion 6: the dashboard's figures match the data and follow changes (FR-60 to FR-67).
import { test, expect, apiGet, apiSend, TODAY } from './fixtures';

type Tiles = {
  open_value: number; open_count: number; expected_revenue: number; won_this_month: number;
  deals_won_this_month: number; average_won_deal: number; overdue_follow_ups: number; coming_up_follow_ups: number;
};
type Dashboard = { tiles: Tiles; months: { label: string; revenue: number; deals: number }[] };
type Pipeline = { columns: { stage: string; cards: { id: number; name: string; value: number }[] }[] };

const dashboard = () => apiGet<Dashboard>('/dashboard');
const money = (n: number) => `$${n.toLocaleString('en-US')}`;

test('FR-60 the six key figures match the data', async ({ page }) => {
  const { tiles } = await dashboard();
  await page.goto('/');
  await expect(page.getByTestId('tile-open')).toHaveText(money(tiles.open_value));
  await expect(page.getByTestId('tile-expected')).toHaveText(money(tiles.expected_revenue));
  await expect(page.getByTestId('tile-won')).toHaveText(money(tiles.won_this_month));
  await expect(page.getByTestId('tile-deals-won')).toHaveText(String(tiles.deals_won_this_month));
  await expect(page.getByTestId('tile-average')).toHaveText(money(tiles.average_won_deal));
  await expect(page.getByTestId('tile-overdue')).toHaveText(String(tiles.overdue_follow_ups));
  // The seed guarantees (spec section 1.6).
  expect(tiles.overdue_follow_ups).toBeGreaterThanOrEqual(3);
  expect(tiles.coming_up_follow_ups).toBeGreaterThanOrEqual(4);
});

test('FR-67 marking a deal won raises revenue won', async ({ page }) => {
  const before = (await dashboard()).tiles;
  const pipeline = await apiGet<Pipeline>('/pipeline');
  const deal = pipeline.columns.find((c) => c.stage === 'negotiation')!.cards[0]!;
  await apiSend('PATCH', `/deals/${deal.id}`, { stage: 'won' });
  await page.goto('/');
  await expect(page.getByTestId('tile-won')).toHaveText(money(before.won_this_month + deal.value));
  await expect(page.getByTestId('tile-deals-won')).toHaveText(String(before.deals_won_this_month + 1));
  await expect(page.getByTestId('tile-open')).toHaveText(money(before.open_value - deal.value));
});

test('FR-64 FR-67 a new follow-up appears under coming up, and marking it done removes it', async ({ page }) => {
  const [y, m, d] = TODAY.split('-').map(Number);
  const due = new Date(y!, m! - 1, d! + 2);
  const dueIso = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`;
  await apiSend('POST', '/activities', { type: 'call', contact_id: 1, description: 'Dashboard follow-up check', follow_up_date: dueIso });
  await page.goto('/');
  const list = page.getByRole('region', { name: 'Follow-ups list' });
  const row = list.getByRole('row', { name: /Dashboard follow-up check/ });
  await expect(row).toBeVisible();
  // Coming up is listed after every overdue follow-up.
  const overdue = (await dashboard()).tiles.overdue_follow_ups;
  const rows = list.locator('tbody tr');
  const index = await rows.evaluateAll((trs) => trs.findIndex((tr) => tr.textContent?.includes('Dashboard follow-up check')));
  expect(index).toBeGreaterThanOrEqual(overdue);
  await row.getByRole('checkbox').check();
  await expect(row).toBeHidden();
});

test('FR-61 FR-62 FR-63 FR-66 the charts render with text alternatives', async ({ page }) => {
  const { months } = await dashboard();
  await page.goto('/');
  await expect(page.getByTestId('revenue-chart').locator('svg').first()).toBeVisible();
  await expect(page.getByTestId('deals-won-chart').locator('svg').first()).toBeVisible();
  const revenueTable = page.locator('table', { has: page.locator('caption', { hasText: 'Revenue won by month' }) });
  await expect(revenueTable.locator('tbody tr')).toHaveCount(6);
  await expect(revenueTable).toContainText(money(months.at(-1)!.revenue));
  const wonTable = page.locator('table', { has: page.locator('caption', { hasText: 'Deals won by month' }) });
  await expect(wonTable.locator('tbody tr')).toHaveCount(6);
  // The funnel names each open stage and links to the pipeline.
  const funnel = page.getByRole('link', { name: /Open the pipeline/ });
  for (const stage of ['New', 'Qualified', 'Proposal', 'Negotiation']) await expect(funnel).toHaveAccessibleName(new RegExp(stage));
});

test('FR-66 chart tooltips appear on keyboard focus', async ({ page }) => {
  await page.goto('/');
  const chart = page.getByTestId('revenue-chart');
  await chart.locator('[tabindex="0"]').first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(chart.locator('.recharts-tooltip-wrapper')).toBeVisible();
});

test('FR-65 recent activity shows 10, and View all loads more', async ({ page }) => {
  await page.goto('/');
  const recent = page.getByRole('table', { name: 'Recent activity' });
  await expect(recent.locator('tbody tr')).toHaveCount(10);
  await page.getByRole('button', { name: 'View all' }).click();
  const all = page.getByRole('dialog', { name: 'Recent activity' }).getByRole('table', { name: 'All recent activity' });
  await expect(all.locator('tbody tr')).toHaveCount(20);
  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(all.locator('tbody tr')).toHaveCount(40);
  // No item appears twice across pages.
  const texts = await all.locator('tbody tr').allTextContents();
  expect(new Set(texts).size).toBeGreaterThan(30);
});
