import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Contact } from '../../lib/api';
import { apiReply, mockApi, renderWithApp } from '../../test-utils';
import { ContactsPage } from './ContactsPage';

afterEach(() => vi.unstubAllGlobals());

const contact = (overrides: Partial<Contact>): Contact => ({
  id: 7,
  name: 'Priya Shah',
  email: null,
  phone: null,
  job_title: null,
  organization_id: null,
  organization_name: null,
  status: 'lead',
  created_at: '2026-01-01T00:00:00',
  ...overrides,
});

const contacts = [
  contact({
    id: 7,
    name: 'Priya Shah',
    email: 'priya@kestrel.com',
    phone: '555-0101',
    job_title: 'Buyer',
    organization_id: 1,
    organization_name: 'Kestrel Air',
    status: 'customer',
  }),
  contact({ id: 8, name: 'Sam Lee' }),
];

const counts = { all: 2, lead: 1, qualified: 0, customer: 1 };

function showPage(url = '/contacts', handlers: Parameters<typeof mockApi>[0] = {}) {
  const fetchMock = mockApi({
    'GET /contacts': ({ url: requested }: { url: URL }) => {
      const q = requested.searchParams.get('q') ?? '';
      const items = contacts.filter((c) => c.name.toLowerCase().includes(q.toLowerCase()));
      return { items, total: items.length, page: 1, page_size: 25, counts };
    },
    ...handlers,
  });
  const view = renderWithApp(<ContactsPage />, url);
  return { ...view, fetchMock, user: userEvent.setup() };
}

const lastContactsRequest = (fetchMock: ReturnType<typeof mockApi>) =>
  new URL(String(fetchMock.mock.calls.at(-1)![0]), 'http://localhost');

describe('ContactsPage', () => {
  it('FR-15 lists contacts with their organization, email, phone and status', async () => {
    showPage();

    const priya = (await screen.findByRole('link', { name: 'Priya Shah' })).closest('tr')!;
    expect(within(priya).getByRole('link', { name: 'Kestrel Air' })).toHaveAttribute(
      'href',
      '/organizations/1',
    );
    expect(within(priya).getByRole('link', { name: 'priya@kestrel.com' })).toHaveAttribute(
      'href',
      'mailto:priya@kestrel.com',
    );
    expect(within(priya).getByText('555-0101')).toBeInTheDocument();
    expect(within(priya).getByText('Customer')).toBeInTheDocument();
    const sam = screen.getByRole('link', { name: 'Sam Lee' }).closest('tr')!;
    expect(within(sam).getAllByRole('link')).toHaveLength(1);
    expect(screen.getByText('2 contacts')).toBeInTheDocument();
  });

  it('FR-16 filters by status, with a count on each option', async () => {
    const { fetchMock, user } = showPage();
    const filters = screen.getByRole('group', { name: 'Filter by status' });
    expect(await within(filters).findByRole('button', { name: /Leads\s*1/ })).toBeInTheDocument();
    expect(within(filters).getByRole('button', { name: /All/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(within(filters).getByRole('button', { name: /Customers/ }));

    expect(within(filters).getByRole('button', { name: /Customers/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(lastContactsRequest(fetchMock).searchParams.get('status')).toBe('customer');

    await user.click(within(filters).getByRole('button', { name: /All/ }));
    expect(lastContactsRequest(fetchMock).searchParams.has('status')).toBe(false);
  });

  it('FR-16 ignores an unknown status in the address', async () => {
    const { fetchMock } = showPage('/contacts?status=vip');

    await screen.findByRole('link', { name: 'Priya Shah' });
    expect(lastContactsRequest(fetchMock).searchParams.has('status')).toBe(false);
  });

  it('FR-10 says how many contacts match the search', async () => {
    showPage('/contacts?q=priya');

    expect(await screen.findByText('1 contact matches “priya”')).toBeInTheDocument();
  });

  it('FR-10 uses the plural when several contacts match', async () => {
    showPage('/contacts?q=a');

    expect(await screen.findByText('2 contacts match “a”')).toBeInTheDocument();
  });

  it('says when the list could not load', async () => {
    showPage('/contacts', { 'GET /contacts': apiReply(500) });

    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load contacts');
  });

  it('FR-13 the add button opens an empty New contact dialog', async () => {
    const { user } = showPage();

    await user.click(screen.getByRole('button', { name: 'New contact' }));

    const dialog = await screen.findByRole('dialog', { name: 'New contact' });
    expect(within(dialog).getByRole('textbox', { name: /Name/ })).toHaveValue('');
  });

  it('FR-13 a row’s Edit button opens the dialog with that contact', async () => {
    const { user } = showPage();

    await user.click(await screen.findByRole('button', { name: 'Edit Priya Shah' }));

    const dialog = await screen.findByRole('dialog', { name: 'Edit contact' });
    expect(within(dialog).getByRole('textbox', { name: /Name/ })).toHaveValue('Priya Shah');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('FR-25 a row’s Delete button asks for confirmation', async () => {
    const { user } = showPage('/contacts', {
      'GET /contacts/8/delete-impact': { deals: 0, activities: 4 },
    });

    await user.click(await screen.findByRole('button', { name: 'Delete Sam Lee' }));

    expect(await screen.findByRole('alertdialog', { name: 'Delete Sam Lee?' })).toBeInTheDocument();
    expect(await screen.findByText('4 activities will be deleted')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
