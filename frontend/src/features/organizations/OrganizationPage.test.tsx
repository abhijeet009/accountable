import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Contact, Deal, Organization } from '../../lib/api';
import { mockApi, renderRoutes } from '../../test-utils';
import { OrganizationPage } from './OrganizationPage';

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

const kestrel: Organization = {
  id: 1,
  name: 'Kestrel Air',
  website: 'https://kestrel.com',
  industry: 'Logistics',
  notes: 'Prefers email',
  created_at: '2026-01-01T00:00:00',
  contact_count: 2,
  open_deal_count: 1,
  open_value: 12500,
  won_value: 40000,
};

const priya: Contact = {
  id: 7,
  name: 'Priya Shah',
  email: 'priya@kestrel.com',
  phone: null,
  job_title: 'Buyer',
  organization_id: 1,
  organization_name: 'Kestrel Air',
  status: 'customer',
  created_at: '2026-01-01T00:00:00',
};

const deal = (overrides: Partial<Deal>): Deal => ({
  id: 20,
  name: 'Fleet renewal',
  organization_id: 1,
  organization_name: 'Kestrel Air',
  contact_id: null,
  contact_name: null,
  stage: 'proposal',
  value: 12500,
  probability: 50,
  expected_revenue: 6250,
  close_date: '2026-03-01',
  position: 0,
  late: false,
  created_at: '2026-01-01T00:00:00',
  ...overrides,
});

const contactPage = (items: Contact[]) => ({
  items,
  total: items.length,
  page: 1,
  page_size: 200,
  counts: { all: items.length, lead: 0, qualified: 0, customer: items.length },
});
const dealPage = (items: Deal[]) => ({
  items,
  total: items.length,
  page: 1,
  page_size: 200,
  open_value: 0,
});

function showPage(handlers: Parameters<typeof mockApi>[0] = {}, url = '/organizations/1') {
  const fetchMock = mockApi({
    'GET /organizations/1': kestrel,
    'GET /contacts': contactPage([priya]),
    'GET /deals': dealPage([
      deal({}),
      deal({ id: 21, name: 'Spare parts', close_date: '2026-01-02', late: true }),
      deal({ id: 22, name: 'Hangar lease', close_date: null }),
    ]),
    ...handlers,
  });
  const view = renderRoutes([{ path: '/organizations/:id', element: <OrganizationPage /> }], url);
  return { ...view, fetchMock, user: userEvent.setup() };
}

describe('OrganizationPage', () => {
  it('FR-30 shows the details, summary, contacts and deals', async () => {
    showPage();

    expect(await screen.findByRole('heading', { name: 'Kestrel Air', level: 1 })).toBeVisible();
    const details = screen.getByRole('region', { name: 'Details' });
    expect(within(details).getByText('Prefers email')).toBeInTheDocument();
    expect(within(details).getByRole('link', { name: /kestrel\.com/ })).toHaveAttribute(
      'href',
      'https://kestrel.com',
    );
    const glance = screen.getByRole('region', { name: 'At a glance' });
    expect(within(glance).getByText('$12,500')).toBeInTheDocument();
    expect(within(glance).getByText('$40,000')).toBeInTheDocument();

    const contacts = screen.getByRole('region', { name: 'Contacts' });
    expect(await within(contacts).findByRole('link', { name: 'Priya Shah' })).toHaveAttribute(
      'href',
      '/contacts/7',
    );
    expect(within(contacts).getByText('Buyer · priya@kestrel.com')).toBeInTheDocument();
    expect(within(contacts).getByText('Customer')).toBeInTheDocument();

    const deals = screen.getByRole('region', { name: 'Deals' });
    expect(await within(deals).findByRole('link', { name: 'Fleet renewal' })).toHaveAttribute(
      'href',
      '/deals/20',
    );
    expect(within(deals).getByText('Mar 1, 2026')).toBeInTheDocument();
    expect(within(deals).getByText(/Jan 2, 2026 · Late/)).toBeInTheDocument();
  });

  it('FR-30 says when there are no contacts or deals, and shows dashes for empty details', async () => {
    showPage({
      'GET /organizations/1': { ...kestrel, website: null, industry: null, notes: null },
      'GET /contacts': contactPage([]),
      'GET /deals': dealPage([]),
    });

    expect(await screen.findByText('No contacts yet.')).toBeInTheDocument();
    expect(await screen.findByText('No deals yet.')).toBeInTheDocument();
    const details = screen.getByRole('region', { name: 'Details' });
    expect(within(details).getAllByText('—')).toHaveLength(3);
  });

  it('shows the industry without a website in the header', async () => {
    showPage({ 'GET /organizations/1': { ...kestrel, website: null } });

    expect(await screen.findByRole('heading', { name: 'Kestrel Air', level: 1 })).toBeVisible();
    expect(screen.queryByRole('link', { name: /opens in a new tab/ })).not.toBeInTheDocument();
  });

  it('FR-3 shows Not found for an unknown organization', async () => {
    showPage({}, '/organizations/99');

    expect(await screen.findByRole('heading', { name: /not found/i })).toBeInTheDocument();
  });

  it('FR-33 Edit opens the form with the organization', async () => {
    const { user } = showPage();

    await user.click(await screen.findByRole('button', { name: 'Edit' }));

    const dialog = await screen.findByRole('dialog', { name: 'Edit organization' });
    expect(within(dialog).getByRole('textbox', { name: /Name/ })).toHaveValue('Kestrel Air');
  });

  it('FR-33 deleting goes back to the organizations table', async () => {
    const { user, router } = showPage({
      'GET /organizations/1/delete-impact': { contacts: 1, deals: 3 },
      'DELETE /organizations/1': undefined,
    });

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const confirm = await screen.findByRole('button', { name: 'Delete organization' });
    await waitFor(() => expect(confirm).toBeEnabled());
    await user.click(confirm);

    await waitFor(() => expect(router.state.location.pathname).toBe('/organizations'));
  });

  it('FR-30 adds a contact already linked to the organization', async () => {
    const { user } = showPage();

    await user.click(await screen.findByRole('button', { name: 'Add contact' }));

    const dialog = await screen.findByRole('dialog', { name: 'New contact' });
    expect(within(dialog).getByRole('button', { name: /Organization/ })).toHaveTextContent(
      'Kestrel Air',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('FR-30 adds a deal from the button or the N shortcut', async () => {
    const { user } = showPage();

    await user.click(await screen.findByRole('button', { name: /Add deal/ }));
    const dialog = await screen.findByRole('dialog', { name: 'New deal' });
    expect(within(dialog).getByText('Kestrel Air')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    fireEvent.keyDown(document.body, { key: 'n' });
    expect(await screen.findByRole('dialog', { name: 'New deal' })).toBeInTheDocument();
  });
});
