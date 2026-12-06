import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Deal } from '../../lib/api';
import { apiReply, mockApi, renderRoutes } from '../../test-utils';
import { DealPage } from './DealPage';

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

function showDeal(deal: Deal | ReturnType<typeof apiReply>, url = '/deals/9') {
  mockApi({
    'GET /deals/9': deal,
    'GET /timeline': [],
    'GET /deals/9/delete-impact': { activities: 0, stage_changes: 0 },
    'DELETE /deals/9': undefined,
  });
  return renderRoutes([{ path: '/deals/:id', element: <DealPage /> }], url);
}

const details = () => within(screen.getByRole('region', { name: 'Details' }));
const figures = () => within(screen.getByRole('region', { name: 'Stage and figures' }));

describe('DealPage', () => {
  it('FR-32 shows the stage as a stepper with the current step marked', async () => {
    showDeal(harborDeal);

    const stepper = await screen.findByRole('list', { name: 'Stage' });
    const steps = within(stepper).getAllByRole('listitem');
    expect(steps.map((s) => s.textContent)).toEqual([
      'New',
      'Qualified',
      'Proposal',
      'Negotiation',
      'Won',
      'Lost',
    ]);
    expect(within(stepper).getByText('Proposal')).toHaveAttribute('aria-current', 'step');
  });

  it('FR-32 shows value, probability, expected revenue and the late close date', async () => {
    showDeal(harborDeal);

    expect(await screen.findByRole('heading', { name: 'Harbor renewal' })).toBeInTheDocument();
    expect(figures().getByText('$12,500')).toBeInTheDocument();
    expect(figures().getByText('$6,250')).toBeInTheDocument();
    expect(figures().getByText('Expected close')).toBeInTheDocument();
    expect(figures().getByText('Nov 20, 2026')).toBeInTheDocument();
    expect(screen.getByText('Late · expected Nov 20')).toBeInTheDocument();
  });

  it('FR-32 names the organization and main contact with links to them', async () => {
    showDeal(harborDeal);
    await screen.findByRole('heading', { name: 'Harbor renewal' });

    expect(details().getByRole('link', { name: 'Harbor Freight Co' })).toHaveAttribute(
      'href',
      '/organizations/3',
    );
    expect(details().getByRole('link', { name: 'Dana Lee' })).toHaveAttribute(
      'href',
      '/contacts/5',
    );
    expect(details().getByText(/usual for Proposal/)).toBeInTheDocument();
  });

  it('BR-1 says when the probability was set by hand', async () => {
    showDeal({ ...harborDeal, probability: 65 });
    await screen.findByRole('heading', { name: 'Harbor renewal' });
    expect(details().getByText(/set by hand/)).toBeInTheDocument();
  });

  it('FR-32 a won deal without links or close date shows dashes and "Closed"', async () => {
    showDeal({
      ...harborDeal,
      stage: 'won',
      probability: 100,
      late: false,
      close_date: null,
      organization_id: null,
      organization_name: null,
      contact_id: null,
      contact_name: null,
    });
    await screen.findByRole('heading', { name: 'Harbor renewal' });

    expect(figures().getByText('Closed')).toBeInTheDocument();
    expect(details().getAllByText('—')).toHaveLength(2);
    expect(screen.queryByRole('link', { name: 'Harbor Freight Co' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Late/)).not.toBeInTheDocument();
  });

  it('FR-32 a lost deal shows "Closed" too', async () => {
    showDeal({ ...harborDeal, stage: 'lost', probability: 0, late: false });
    await screen.findByRole('heading', { name: 'Harbor renewal' });
    expect(figures().getByText('Closed')).toBeInTheDocument();
  });

  it('FR-32 shows only the main contact when there is no organization', async () => {
    showDeal({ ...harborDeal, organization_id: null, organization_name: null });
    await screen.findByRole('heading', { name: 'Harbor renewal' });
    expect(screen.getAllByRole('link', { name: 'Dana Lee' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: 'Harbor Freight Co' })).not.toBeInTheDocument();
  });

  it('FR-40 the deal page has a timeline', async () => {
    showDeal(harborDeal);
    expect(await screen.findByRole('heading', { name: 'Timeline' })).toBeInTheDocument();
    expect(await screen.findByText(/Nothing logged yet/)).toBeInTheDocument();
  });

  it('FR-33 Edit opens the deal form filled in', async () => {
    showDeal(harborDeal);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));

    const dialog = await screen.findByRole('dialog', { name: 'Edit deal' });
    expect(within(dialog).getByLabelText(/Deal name/)).toHaveValue('Harbor renewal');
  });

  it('FR-33 deleting from the page goes back to the deals table', async () => {
    const { router } = showDeal(harborDeal);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));

    const confirm = await screen.findByRole('button', { name: 'Delete deal' });
    await waitFor(() => expect(confirm).toBeEnabled());
    await userEvent.click(confirm);

    await waitFor(() => expect(router.state.location.pathname).toBe('/deals'));
  });

  it('FR-5 N opens a new deal form', async () => {
    showDeal(harborDeal);
    await screen.findByRole('heading', { name: 'Harbor renewal' });

    await userEvent.keyboard('n');
    expect(await screen.findByRole('dialog', { name: 'New deal' })).toBeInTheDocument();
  });

  it('FR-5 L moves focus to the activity composer', async () => {
    showDeal(harborDeal);
    await screen.findByRole('heading', { name: 'Harbor renewal' });

    await userEvent.keyboard('l');
    expect(document.activeElement?.tagName).toBe('TEXTAREA');
  });

  it('shows "Loading…" while the deal loads', () => {
    showDeal(harborDeal);
    expect(screen.getByText('Loading…')).toBeInTheDocument();
  });

  it('FR-3 an unknown deal shows the not-found page', async () => {
    showDeal(apiReply(404, { detail: 'Not found' }));
    expect(await screen.findByRole('heading', { name: /not found/i })).toBeInTheDocument();
  });

  it('FR-3 a deal address that is not a number shows the not-found page', () => {
    showDeal(harborDeal, '/deals/abc');
    expect(screen.getByRole('heading', { name: /not found/i })).toBeInTheDocument();
  });
});
