import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OrganizationRow } from '../../lib/api';
import { apiReply, mockApi, renderWithApp } from '../../test-utils';
import { OrganizationsPage } from './OrganizationsPage';

afterEach(() => vi.unstubAllGlobals());

const row = (overrides: Partial<OrganizationRow>): OrganizationRow => ({
  id: 1,
  name: 'Kestrel Air',
  website: null,
  industry: null,
  notes: null,
  created_at: '2026-01-01T00:00:00',
  contact_count: 0,
  open_deal_count: 0,
  open_value: 0,
  ...overrides,
});

const rows = [
  row({
    id: 1,
    name: 'Kestrel Air',
    website: 'https://kestrel.com',
    industry: 'Logistics',
    contact_count: 3,
    open_deal_count: 2,
    open_value: 12500,
  }),
  row({ id: 2, name: 'Alder Labs' }),
];

const listing = { items: rows, total: 2, page: 1, page_size: 25 };

function showPage(handlers: Parameters<typeof mockApi>[0] = {}) {
  const fetchMock = mockApi({ 'GET /organizations': listing, ...handlers });
  renderWithApp(<OrganizationsPage />, '/organizations');
  return { fetchMock, user: userEvent.setup() };
}

describe('OrganizationsPage', () => {
  it('FR-15 lists organizations with their website, counts and open value', async () => {
    showPage();

    const kestrel = (await screen.findByRole('link', { name: 'Kestrel Air' })).closest('tr')!;
    expect(screen.getByRole('link', { name: 'Kestrel Air' })).toHaveAttribute(
      'href',
      '/organizations/1',
    );
    expect(within(kestrel).getByRole('link', { name: /kestrel\.com/ })).toHaveAttribute(
      'href',
      'https://kestrel.com',
    );
    expect(within(kestrel).getByText('Logistics')).toBeInTheDocument();
    expect(within(kestrel).getByText('$12,500')).toBeInTheDocument();
    const alder = screen.getByRole('link', { name: 'Alder Labs' }).closest('tr')!;
    expect(within(alder).queryByRole('link', { name: /opens in a new tab/ })).toBeNull();
  });

  it('says when the list could not load', async () => {
    showPage({ 'GET /organizations': apiReply(500) });

    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load organizations');
  });

  it('FR-13 the add button opens an empty New organization dialog', async () => {
    const { user } = showPage();

    await user.click(screen.getByRole('button', { name: 'New organization' }));

    const dialog = await screen.findByRole('dialog', { name: 'New organization' });
    expect(within(dialog).getByRole('textbox', { name: /Name/ })).toHaveValue('');
  });

  it('FR-13 a row’s Edit button opens the dialog with that organization', async () => {
    const { user } = showPage();

    await user.click(await screen.findByRole('button', { name: 'Edit Kestrel Air' }));

    const dialog = await screen.findByRole('dialog', { name: 'Edit organization' });
    expect(within(dialog).getByRole('textbox', { name: /Name/ })).toHaveValue('Kestrel Air');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('FR-25 a row’s Delete button asks for confirmation', async () => {
    const { user } = showPage({
      'GET /organizations/2/delete-impact': { contacts: 1, deals: 0 },
    });

    await user.click(await screen.findByRole('button', { name: 'Delete Alder Labs' }));

    expect(
      await screen.findByRole('alertdialog', { name: 'Delete Alder Labs?' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('1 contact will have no organization')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
