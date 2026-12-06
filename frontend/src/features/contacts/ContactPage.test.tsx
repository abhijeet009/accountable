import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Contact, Deal } from '../../lib/api';
import { mockApi, renderRoutes } from '../../test-utils';
import { ContactPage } from './ContactPage';

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

const priya: Contact = {
  id: 7,
  name: 'Priya Shah',
  email: 'priya@kestrel.com',
  phone: '555-0101',
  job_title: 'Buyer',
  organization_id: 1,
  organization_name: 'Kestrel Air',
  status: 'qualified',
  created_at: '2026-01-01T00:00:00',
};

const deal = (overrides: Partial<Deal>): Deal => ({
  id: 20,
  name: 'Fleet renewal',
  organization_id: 1,
  organization_name: 'Kestrel Air',
  contact_id: 7,
  contact_name: 'Priya Shah',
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

const dealPage = (items: Deal[]) => ({
  items,
  total: items.length,
  page: 1,
  page_size: 200,
  open_value: 0,
});

function showPage(handlers: Parameters<typeof mockApi>[0] = {}, url = '/contacts/7') {
  const fetchMock = mockApi({
    'GET /contacts/7': priya,
    'GET /deals': dealPage([deal({}), deal({ id: 21, name: 'Spare parts', late: true })]),
    'GET /timeline': [],
    ...handlers,
  });
  const view = renderRoutes([{ path: '/contacts/:id', element: <ContactPage /> }], url);
  return { ...view, fetchMock, user: userEvent.setup() };
}

const heading = () => screen.findByRole('heading', { name: 'Priya Shah', level: 1 });

describe('ContactPage', () => {
  it('FR-31 shows the contact’s details, status, organization and deals', async () => {
    showPage();

    expect(await heading()).toBeVisible();
    expect(screen.getByText(/Buyer at/)).toBeInTheDocument();
    const details = screen.getByRole('region', { name: 'Details' });
    expect(within(details).getByRole('link', { name: 'priya@kestrel.com' })).toHaveAttribute(
      'href',
      'mailto:priya@kestrel.com',
    );
    expect(within(details).getByText('555-0101')).toBeInTheDocument();
    expect(within(details).getByRole('link', { name: 'Kestrel Air' })).toHaveAttribute(
      'href',
      '/organizations/1',
    );
    expect(within(details).getByText('Qualified')).toBeInTheDocument();

    const deals = screen.getByRole('region', { name: 'Deals' });
    expect(await within(deals).findByRole('link', { name: 'Fleet renewal' })).toHaveAttribute(
      'href',
      '/deals/20',
    );
    expect(within(deals).getAllByText('$12,500')).toHaveLength(2);
    expect(within(deals).getByText(/Late/)).toBeInTheDocument();
  });

  it('FR-31 shows dashes for missing details and says when there are no deals', async () => {
    showPage({
      'GET /contacts/7': {
        ...priya,
        email: null,
        phone: null,
        job_title: null,
        organization_id: null,
        organization_name: null,
        status: 'lead',
      },
      'GET /deals': dealPage([]),
    });

    expect(await heading()).toBeVisible();
    expect(await screen.findByText('No deals yet.')).toBeInTheDocument();
    const details = screen.getByRole('region', { name: 'Details' });
    expect(within(details).getAllByText('—')).toHaveLength(4);
    expect(within(details).getByText('Lead')).toBeInTheDocument();
  });

  it('names the organization without a job title', async () => {
    showPage({ 'GET /contacts/7': { ...priya, job_title: null, status: 'customer' } });

    expect(await heading()).toBeVisible();
    expect(screen.queryByText(/ at /)).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Kestrel Air' })).toHaveLength(2);
  });

  it('FR-3 shows Not found for an unknown contact', async () => {
    showPage({}, '/contacts/99');

    expect(await screen.findByRole('heading', { name: /not found/i })).toBeInTheDocument();
  });

  it('FR-33 Edit opens the form with the contact', async () => {
    const { user } = showPage();

    await user.click(await screen.findByRole('button', { name: 'Edit' }));

    const dialog = await screen.findByRole('dialog', { name: 'Edit contact' });
    expect(within(dialog).getByRole('textbox', { name: /Name/ })).toHaveValue('Priya Shah');
  });

  it('FR-33 deleting goes back to the contacts table', async () => {
    const { user, router } = showPage({
      'GET /contacts/7/delete-impact': { deals: 2, activities: 0 },
      'DELETE /contacts/7': undefined,
    });

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const confirm = await screen.findByRole('button', { name: 'Delete contact' });
    await waitFor(() => expect(confirm).toBeEnabled());
    await user.click(confirm);

    await waitFor(() => expect(router.state.location.pathname).toBe('/contacts'));
  });

  it('FR-31 adds a deal already linked to the contact, from the button or the N shortcut', async () => {
    const { user } = showPage();

    await user.click(await screen.findByRole('button', { name: /Add deal/ }));
    const dialog = await screen.findByRole('dialog', { name: 'New deal' });
    expect(within(dialog).getByText('Priya Shah')).toBeInTheDocument();
    expect(within(dialog).getByText('Kestrel Air')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    fireEvent.keyDown(document.body, { key: 'n' });
    expect(await screen.findByRole('dialog', { name: 'New deal' })).toBeInTheDocument();
  });

  it('FR-40 the L shortcut moves to the composer', async () => {
    showPage();
    expect(await heading()).toBeVisible();

    fireEvent.keyDown(document.body, { key: 'l' });

    expect(screen.getByRole('textbox', { name: 'Description' })).toHaveFocus();
  });
});
