import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Deal, DealPage } from '../../lib/api';
import { apiReply, mockApi, renderWithApp } from '../../test-utils';
import { DealsPage } from './DealsPage';

const harborDeal: Deal = {
  id: 9,
  name: 'Harbor renewal',
  organization_id: 3,
  organization_name: 'Harbor Freight Co',
  contact_id: 5,
  contact_name: 'Dana Lee',
  stage: 'proposal',
  value: 12500,
  probability: 50,
  expected_revenue: 6250,
  close_date: '2026-11-20',
  position: 0,
  late: true,
  created_at: '2026-11-01T10:00:00',
};

const looseDeal: Deal = {
  ...harborDeal,
  id: 10,
  name: 'Walk-in order',
  organization_id: null,
  organization_name: null,
  contact_id: null,
  contact_name: null,
  stage: 'new',
  value: 800,
  probability: 10,
  close_date: null,
  late: false,
};

const dealPage: DealPage = {
  items: [harborDeal, looseDeal],
  total: 2,
  page: 1,
  page_size: 25,
  open_value: 13300,
};

function showDeals(reply: DealPage | ReturnType<typeof apiReply> = dealPage) {
  mockApi({
    'GET /deals': reply,
    'GET /deals/9/delete-impact': { activities: 2, stage_changes: 0 },
  });
  renderWithApp(<DealsPage />, '/deals');
}

const rowFor = async (name: string) =>
  (await screen.findByRole('link', { name })).closest('tr') as HTMLElement;

describe('DealsPage', () => {
  it('FR-14 lists deals with their count and open value', async () => {
    showDeals();

    expect(await screen.findByText(/2 deals/)).toBeInTheDocument();
    expect(screen.getByText('$13,300')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Harbor renewal' })).toHaveAttribute(
      'href',
      '/deals/9',
    );
  });

  it('FR-14 shows each deal’s organization, contact, stage, figures and a late close date', async () => {
    showDeals();
    const row = within(await rowFor('Harbor renewal'));

    expect(row.getByRole('link', { name: 'Harbor Freight Co' })).toHaveAttribute(
      'href',
      '/organizations/3',
    );
    expect(row.getByRole('link', { name: 'Dana Lee' })).toHaveAttribute('href', '/contacts/5');
    expect(row.getByText('Proposal')).toBeInTheDocument();
    expect(row.getByText('$12,500')).toBeInTheDocument();
    expect(row.getByText('50%')).toBeInTheDocument();
    expect(row.getByText('Nov 20, 2026')).toBeInTheDocument();
    expect(row.getByText('Late')).toBeInTheDocument();
  });

  it('FR-14 leaves blank cells for a deal with no organization, contact or close date', async () => {
    showDeals();
    const row = within(await rowFor('Walk-in order'));

    expect(row.getAllByRole('link')).toHaveLength(1);
    expect(row.queryByText('Late')).not.toBeInTheDocument();
  });

  it('says so when the deals can’t be loaded', async () => {
    showDeals(apiReply(500));
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load deals');
  });

  it('FR-20 New deal opens an empty deal form', async () => {
    showDeals();
    await userEvent.click(await screen.findByRole('button', { name: /New deal/ }));

    const dialog = await screen.findByRole('dialog', { name: 'New deal' });
    expect(within(dialog).getByLabelText(/Deal name/)).toHaveValue('');
  });

  it('FR-5 N opens the new deal form', async () => {
    showDeals();
    await screen.findByText(/2 deals/);
    await userEvent.keyboard('n');
    expect(await screen.findByRole('dialog', { name: 'New deal' })).toBeInTheDocument();
  });

  it('FR-5 / focuses the search box', async () => {
    showDeals();
    await screen.findByText(/2 deals/);
    await userEvent.keyboard('/');
    expect(screen.getByPlaceholderText('Search deal, organization, contact, stage')).toHaveFocus();
  });

  it('FR-20 a row’s edit button opens that deal in the form, and Cancel closes it', async () => {
    showDeals();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Harbor renewal' }));

    const dialog = await screen.findByRole('dialog', { name: 'Edit deal' });
    expect(within(dialog).getByLabelText(/Deal name/)).toHaveValue('Harbor renewal');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('FR-25 a row’s delete button asks to confirm with what else goes', async () => {
    showDeals();
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Harbor renewal' }));

    expect(
      await screen.findByRole('heading', { name: 'Delete Harbor renewal?' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('2 activities will be deleted')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });
});
