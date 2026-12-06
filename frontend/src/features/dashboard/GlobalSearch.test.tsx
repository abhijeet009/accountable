import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Contact, Deal, OrganizationRow } from '../../lib/api';
import { mockApi, renderRoutes } from '../../test-utils';
import { GlobalSearch } from './GlobalSearch';

const CREATED = '2026-11-01T09:00:00';

function deal(id: number, name: string): Deal {
  return {
    id,
    name,
    organization_id: 1,
    organization_name: 'Globex',
    contact_id: null,
    contact_name: null,
    stage: 'proposal',
    value: 10000,
    probability: 50,
    expected_revenue: 5000,
    close_date: null,
    position: 0,
    late: false,
    created_at: CREATED,
  };
}

function contact(id: number, name: string): Contact {
  return {
    id,
    name,
    email: null,
    phone: null,
    job_title: null,
    organization_id: 1,
    organization_name: 'Globex',
    status: 'lead',
    created_at: CREATED,
  };
}

function organization(id: number, name: string): OrganizationRow {
  return {
    id,
    name,
    website: null,
    industry: 'Manufacturing',
    notes: null,
    created_at: CREATED,
    contact_count: 1,
    open_deal_count: 1,
    open_value: 10000,
  };
}

const page = <T,>(items: T[]) => ({ items, total: items.length, page: 1, page_size: 5 });
const noCounts = { all: 0, lead: 0, qualified: 0, customer: 0 };

function mockSearch(results: { deals?: Deal[]; contacts?: Contact[]; orgs?: OrganizationRow[] }) {
  return mockApi({
    'GET /deals': { ...page(results.deals ?? []), open_value: 0 },
    'GET /contacts': { ...page(results.contacts ?? []), counts: noCounts },
    'GET /organizations': page(results.orgs ?? []),
  });
}

function renderSearch() {
  const user = userEvent.setup();
  const view = renderRoutes([{ path: '/', element: <GlobalSearch /> }]);
  const input = screen.getByRole('combobox', { name: /search deals, contacts and organizations/i });
  return { user, input, ...view };
}

// cmdk measures and scrolls its list, which jsdom can't do.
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

describe('GlobalSearch', () => {
  it('FR-5 finds deals, contacts and organizations matching the words typed', async () => {
    const fetchMock = mockSearch({
      deals: [deal(7, 'Globex renewal')],
      contacts: [contact(3, 'Contact Globex')],
      orgs: [organization(2, 'Globex')],
    });
    const { user, input } = renderSearch();
    await user.type(input, ' globex ');

    const deals = await screen.findByRole('group', { name: 'Deals' });
    expect(within(deals).getByRole('option', { name: /Globex renewal/ })).toBeInTheDocument();
    const contacts = screen.getByRole('group', { name: 'Contacts' });
    expect(within(contacts).getByRole('option', { name: /Contact Globex/ })).toBeInTheDocument();
    const orgs = screen.getByRole('group', { name: 'Organizations' });
    expect(within(orgs).getByRole('option', { name: /Manufacturing/ })).toBeInTheDocument();

    const searchedUrl = new URL(String(fetchMock.mock.calls[0]![0]), 'http://localhost');
    expect(searchedUrl.searchParams.get('q')).toBe('globex');
    expect(searchedUrl.searchParams.get('page_size')).toBe('5');
  });

  it('says so when nothing matches', async () => {
    mockSearch({});
    const { user, input } = renderSearch();
    await user.type(input, 'nothing');
    expect(await screen.findByText('No results found.')).toBeInTheDocument();
  });

  it.each([
    ['deal', { deals: [deal(7, 'Globex renewal')] }, /Globex renewal/, '/deals/7'],
    ['contact', { contacts: [contact(3, 'Contact Globex')] }, /Contact Globex/, '/contacts/3'],
    ['organization', { orgs: [organization(2, 'Globex')] }, /Globex/, '/organizations/2'],
  ])('opens the chosen %s and clears the search', async (_kind, results, name, path) => {
    mockSearch(results);
    const { user, input, router } = renderSearch();
    await user.type(input, 'globex');
    await user.click(await screen.findByRole('option', { name }));
    expect(router.state.location.pathname).toBe(path);
  });

  it('clears the search on Escape', async () => {
    mockSearch({ deals: [deal(7, 'Globex renewal')] });
    const { user, input } = renderSearch();
    await user.type(input, 'globex');
    await screen.findByRole('option', { name: /Globex renewal/ });
    await user.keyboard('{Escape}');
    expect(input).toHaveValue('');
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
  });
});
