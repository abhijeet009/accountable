import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Activity, Dashboard, FeedItem } from '../../lib/api';
import { isoDate } from '../../lib/format';
import { apiReply, mockApi, renderWithApp } from '../../test-utils';
import { DashboardPage } from './DashboardPage';

const NOW = new Date();
const daysFromToday = (days: number) =>
  isoDate(new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() + days));

function followUp(id: number, description: string, due: string, on: Partial<Activity>): Activity {
  return {
    id,
    type: 'call',
    contact_id: null,
    contact_name: null,
    deal_id: null,
    deal_name: null,
    description,
    occurred_at: `${daysFromToday(-10)}T10:00:00`,
    follow_up_date: due,
    follow_up_done: false,
    follow_up_state: null,
    ...on,
  };
}

function feedItem(key: string, kind: FeedItem['kind'], details: Partial<FeedItem>): FeedItem {
  return { key, kind, at: `${daysFromToday(-2)}T09:30:00`, ...details };
}

const recentItems: FeedItem[] = [
  feedItem('s1', 'stage', { deal_id: 11, deal_name: 'Stage deal', to_stage: 'proposal' }),
  feedItem('w1', 'won', { deal_id: 12, deal_name: 'Won deal', value: 25000 }),
  feedItem('l1', 'lost', { deal_id: 13, deal_name: 'Lost deal' }),
  feedItem('c1', 'call', { contact_id: 21, contact_name: 'Contact A', description: 'Intro' }),
  feedItem('n1', 'note', { deal_id: 14, deal_name: 'Note deal', description: 'Pricing' }),
  feedItem('e1', 'email', { contact_id: 22, deal_id: 15, description: 'Sent quote' }),
];

function dashboard(overrides: Partial<Dashboard['tiles']> = {}, followUps = true): Dashboard {
  const month = (label: string, current = false) => ({
    month: '2026-01-01',
    label,
    revenue: current ? 40000 : 10000,
    deals: current ? 3 : 1,
    current,
  });
  return {
    today: daysFromToday(0),
    tiles: {
      open_value: 120000,
      open_count: 8,
      expected_revenue: 54000,
      won_this_month: 40000,
      won_last_month: 32000,
      won_change_pct: 25,
      deals_won_this_month: 3,
      deals_won_last_month: 2,
      average_won_deal: 15000,
      overdue_follow_ups: 1,
      coming_up_follow_ups: 2,
      month_label: 'Dec',
      last_month_label: 'Nov',
      ...overrides,
    },
    months: [month('Nov'), month('Dec', true)],
    funnel: [{ stage: 'new', count: 2, value: 20000, expected_revenue: 2000 }],
    totals: { open_value: 120000, open_expected_revenue: 54000, open_count: 8 },
    follow_ups: followUps
      ? {
          overdue: [
            followUp(1, 'Chase signature', daysFromToday(-3), {
              contact_id: 21,
              contact_name: 'Contact A',
            }),
          ],
          coming_up: [
            followUp(2, 'Send proposal', daysFromToday(0), { deal_id: 14, deal_name: 'Note deal' }),
            followUp(3, 'Book demo', daysFromToday(400), { contact_id: 22, contact_name: 'B' }),
          ],
        }
      : { overdue: [], coming_up: [] },
    recent: { items: recentItems, next_before: null },
  };
}

class SilentResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', SilentResizeObserver);
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => vi.unstubAllGlobals());

function renderDashboard(extraHandlers: Parameters<typeof mockApi>[0] = {}, data = dashboard()) {
  const fetchMock = mockApi({ 'GET /dashboard': data, ...extraHandlers });
  const user = userEvent.setup();
  renderWithApp(<DashboardPage />);
  return { user, fetchMock };
}

async function keyFigures() {
  return within(await screen.findByRole('list', { name: 'Key figures' }));
}

describe('DashboardPage key figures', () => {
  it('FR-60 shows the six figures from the dashboard data', async () => {
    renderDashboard();
    const figures = await keyFigures();
    expect(figures.getByTestId('tile-open')).toHaveTextContent('$120,000');
    expect(figures.getByText('8 open deals')).toBeInTheDocument();
    expect(figures.getByTestId('tile-expected')).toHaveTextContent('$54,000');
    expect(figures.getByTestId('tile-won')).toHaveTextContent('$40,000');
    expect(figures.getByText('▲ 25%')).toBeInTheDocument();
    expect(figures.getByTestId('tile-deals-won')).toHaveTextContent('3');
    expect(figures.getByText('2 in Nov')).toBeInTheDocument();
    expect(figures.getByTestId('tile-average')).toHaveTextContent('$15,000');
    expect(figures.getByTestId('tile-overdue')).toHaveTextContent('1');
    expect(figures.getByText('2 due in 7 days')).toBeInTheDocument();
  });

  it('FR-60 shows a fall in revenue won with a down arrow', async () => {
    renderDashboard({}, dashboard({ won_change_pct: -40 }));
    const figures = await keyFigures();
    expect(figures.getByText('▼ 40%')).toBeInTheDocument();
  });

  it('FR-60 shows last month’s revenue when there is no change to compare', async () => {
    renderDashboard({}, dashboard({ won_change_pct: null }));
    const figures = await keyFigures();
    expect(figures.getByText('$32,000 in Nov')).toBeInTheDocument();
  });

  it('FR-62 shows the total deals won over the six months', async () => {
    renderDashboard();
    expect(await screen.findByText('4 total')).toBeInTheDocument();
  });

  it('says when the dashboard can’t be loaded', async () => {
    mockApi({ 'GET /dashboard': apiReply(500, { detail: 'Boom' }) });
    renderWithApp(<DashboardPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load the dashboard');
  });
});

describe('DashboardPage follow-ups', () => {
  async function followUpsTable() {
    return within(await screen.findByRole('table', { name: 'Follow-ups' }));
  }

  it('FR-64 lists overdue follow-ups first, then the ones coming up', async () => {
    renderDashboard();
    const table = await followUpsTable();
    const rows = table.getAllByRole('row').slice(1);
    expect(rows.map((row) => within(row).getAllByRole('cell')[1]!.textContent)).toEqual([
      'Chase signature',
      'Send proposal',
      'Book demo',
    ]);
    expect(rows[0]).toHaveTextContent('(overdue)');
    expect(rows[1]).toHaveTextContent('Today');
    expect(table.getByRole('link', { name: 'Contact A' })).toHaveAttribute('href', '/contacts/21');
    expect(table.getByText('Note deal')).toBeInTheDocument();
    expect(screen.getByText('1 overdue')).toBeInTheDocument();
  });

  it('FR-64 marks a follow-up done with its checkbox', async () => {
    const patches: unknown[] = [];
    const { user } = renderDashboard({
      'PATCH /activities/1': ({ body }: { body: unknown }) => {
        patches.push(body);
        return followUp(1, 'Chase signature', daysFromToday(-3), { follow_up_done: true });
      },
    });
    await user.click(await screen.findByRole('checkbox', { name: 'Mark “Chase signature” done' }));
    expect(patches).toEqual([{ follow_up_done: true }]);
    expect((await screen.findAllByText('Follow-up done')).length).toBeGreaterThan(0);
  });

  it('FR-64 says so when marking a follow-up done fails', async () => {
    const { user } = renderDashboard({ 'PATCH /activities/1': apiReply(500, { detail: 'No' }) });
    await user.click(await screen.findByRole('checkbox', { name: 'Mark “Chase signature” done' }));
    expect((await screen.findAllByText('That didn’t save. Try again.')).length).toBeGreaterThan(0);
  });

  it('FR-64 says when nothing is due', async () => {
    renderDashboard({}, dashboard({}, false));
    expect(await screen.findByText('Nothing due in the next 7 days.')).toBeInTheDocument();
  });
});

describe('DashboardPage recent activity', () => {
  async function recentTable() {
    return within(await screen.findByRole('table', { name: 'Recent activity' }));
  }

  it('FR-65 tags each item and links it to its record', async () => {
    renderDashboard();
    const table = await recentTable();
    expect(table.getByRole('link', { name: 'Stage deal → Proposal' })).toHaveAttribute(
      'href',
      '/deals/11',
    );
    expect(table.getByRole('link', { name: 'Won deal · $25,000' })).toHaveAttribute(
      'href',
      '/deals/12',
    );
    expect(table.getByRole('link', { name: 'Lost deal · $0' })).toHaveAttribute(
      'href',
      '/deals/13',
    );
    expect(table.getByRole('link', { name: 'Contact A · Intro' })).toHaveAttribute(
      'href',
      '/contacts/21',
    );
    expect(table.getByRole('link', { name: 'Note deal · Pricing' })).toHaveAttribute(
      'href',
      '/deals/14',
    );
    expect(table.getByRole('link', { name: /Sent quote/ })).toHaveAttribute('href', '/contacts/22');
    for (const tag of ['STAGE', 'WON', 'LOST', 'CALL', 'NOTE', 'EMAIL']) {
      expect(table.getByText(tag)).toBeInTheDocument();
    }
  });

  it('FR-65 "View all" loads older activity a page at a time', async () => {
    const feedPages = [
      { items: [recentItems[0]!], next_before: '2026-01-01T00:00:00', next_key: 's1' },
      { items: [recentItems[3]!], next_before: null, next_key: null },
    ];
    const feedRequests: URL[] = [];
    const { user } = renderDashboard({
      'GET /activity-feed': ({ url }: { url: URL }) => {
        feedRequests.push(url);
        return feedPages[feedRequests.length - 1];
      },
    });
    await user.click(await screen.findByRole('button', { name: 'View all' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Recent activity' }));
    expect(await dialog.findByRole('link', { name: 'Stage deal → Proposal' })).toBeInTheDocument();

    await user.click(dialog.getByRole('button', { name: 'Load more' }));
    expect(await dialog.findByRole('link', { name: 'Contact A · Intro' })).toBeInTheDocument();
    expect(feedRequests[1]!.searchParams.get('before_key')).toBe('s1');
    expect(dialog.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();

    await user.click(dialog.getByText('Close', { selector: '.modal-foot button' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('DashboardPage shortcuts', () => {
  it('FR-5 "/" focuses the search box', async () => {
    const { user } = renderDashboard();
    await keyFigures();
    await user.keyboard('/');
    expect(screen.getByRole('combobox')).toHaveFocus();
  });

  it('FR-5 "N" opens the new deal form', async () => {
    const { user } = renderDashboard();
    await keyFigures();
    await user.keyboard('n');
    expect(await screen.findByRole('dialog', { name: 'New deal' })).toBeInTheDocument();
  });

  it('FR-5 "L" opens the activity form', async () => {
    const { user } = renderDashboard();
    await keyFigures();
    await user.keyboard('l');
    expect(await screen.findByRole('dialog', { name: 'Log activity' })).toBeInTheDocument();
  });

  it.each(['New deal', 'Log activity'])('the %s button opens its form', async (name) => {
    const { user } = renderDashboard();
    await user.click(await screen.findByRole('button', { name: new RegExp(name) }));
    expect(await screen.findByRole('dialog', { name })).toBeInTheDocument();
  });
});
