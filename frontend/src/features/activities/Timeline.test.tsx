import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Activity, TimelineItem } from '../../lib/api';
import { apiReply, mockApi, renderWithApp } from '../../test-utils';
import { Timeline } from './Timeline';

function activity(overrides: Partial<Activity> = {}): Activity {
  return {
    id: 7,
    type: 'call',
    contact_id: 3,
    contact_name: 'Ada Lovelace',
    deal_id: null,
    deal_name: null,
    description: 'Talked about the 12-month term',
    occurred_at: '2026-11-29T10:15:00',
    follow_up_date: null,
    follow_up_done: false,
    follow_up_state: null,
    ...overrides,
  };
}

const activityItem = (a: Activity): TimelineItem => ({
  kind: 'activity',
  key: `a-${a.id}`,
  at: a.occurred_at,
  activity: a,
});

const stageChangeItem: TimelineItem = {
  kind: 'stage_change',
  key: 's-1',
  at: '2026-11-28T09:00:00',
  stage_change: {
    id: 1,
    deal_id: 5,
    deal_name: 'Engine order',
    from_stage: 'new',
    to_stage: 'qualified',
    changed_at: '2026-11-28T09:00:00',
  },
};

function showTimeline(items: TimelineItem[], showDeal = false, extra = {}) {
  const fetchMock = mockApi({ 'GET /timeline': items, ...extra });
  renderWithApp(<Timeline target={{ contact_id: 3 }} showDeal={showDeal} />);
  return fetchMock;
}

const timeline = () => screen.findByRole('list', { name: 'Timeline' });

describe('Timeline', () => {
  it('says it is loading, then that nothing is logged yet', async () => {
    showTimeline([]);
    expect(screen.getByText('Loading the timeline…')).toBeInTheDocument();
    expect(await screen.findByText(/Nothing logged yet/)).toBeInTheDocument();
  });

  it('FR-41 lists activities and stage changes on a deal page', async () => {
    showTimeline([activityItem(activity()), stageChangeItem]);
    const list = await timeline();
    const [call, move] = within(list).getAllByRole('listitem');
    expect(call).toHaveTextContent('Call with Ada Lovelace');
    expect(call).toHaveTextContent('Nov 29, 2026');
    expect(call).toHaveTextContent('Talked about the 12-month term');
    expect(move).toHaveTextContent('Moved from New to Qualified');
    expect(within(move).queryByRole('link')).not.toBeInTheDocument();
  });

  it('FR-41 names the deal on a contact page', async () => {
    showTimeline(
      [activityItem(activity({ deal_id: 5, deal_name: 'Engine order' })), stageChangeItem],
      true,
    );
    const [call, move] = within(await timeline()).getAllByRole('listitem');
    expect(call).toHaveTextContent(/^Call/);
    expect(call).not.toHaveTextContent('with Ada Lovelace');
    expect(within(call).getByRole('link', { name: 'Engine order' })).toHaveAttribute(
      'href',
      '/deals/5',
    );
    expect(move).toHaveTextContent('Engine order moved from New to Qualified');
    expect(within(move).getByRole('link', { name: 'Engine order' })).toHaveAttribute(
      'href',
      '/deals/5',
    );
  });

  it('FR-41 FR-42 marks an overdue follow-up done', async () => {
    let sent: unknown;
    showTimeline(
      [activityItem(activity({ follow_up_date: '2026-11-20', follow_up_state: 'overdue' }))],
      false,
      {
        'PATCH /activities/7': ({ body }: { body: unknown }) => {
          sent = body;
          return activity();
        },
      },
    );
    await timeline();
    expect(screen.getByText('Overdue')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mark done' }));
    expect(await screen.findByText('Follow-up done')).toBeInTheDocument();
    expect(sent).toEqual({ follow_up_done: true });
  });

  it('FR-42 marks a done follow-up not done', async () => {
    let sent: unknown;
    showTimeline(
      [activityItem(activity({ follow_up_date: '2026-11-20', follow_up_done: true }))],
      false,
      {
        'PATCH /activities/7': ({ body }: { body: unknown }) => {
          sent = body;
          return activity();
        },
      },
    );
    expect(await screen.findByText(/Follow-up done ·/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mark not done' }));
    expect(await screen.findByText('Follow-up marked not done')).toBeInTheDocument();
    expect(sent).toEqual({ follow_up_done: false });
  });

  it('says when marking a follow-up did not save', async () => {
    showTimeline(
      [activityItem(activity({ follow_up_date: '2026-12-20', follow_up_state: 'coming_up' }))],
      false,
      { 'PATCH /activities/7': apiReply(500) },
    );
    await timeline();
    expect(screen.queryByText('Overdue')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mark done' }));
    expect(await screen.findByText('That didn’t save. Try again.')).toBeInTheDocument();
  });

  it('FR-42 opens an activity for editing and closes it again', async () => {
    showTimeline([activityItem(activity({ type: 'email', description: 'Sent it' }))]);
    await timeline();
    await userEvent.click(screen.getByRole('button', { name: 'Edit email from Nov 29, 2026' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit activity' });
    expect(within(dialog).getByLabelText(/Description/)).toHaveValue('Sent it');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('FR-42 deletes an activity after confirming', async () => {
    const fetchMock = showTimeline([activityItem(activity())], false, {
      'DELETE /activities/7': undefined,
    });
    await timeline();
    await userEvent.click(screen.getByRole('button', { name: 'Delete call from Nov 29, 2026' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete this call?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Delete activity' }));
    expect(await screen.findByText('Activity deleted')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/activities/7',
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('keeps the activity when the delete is cancelled', async () => {
    const fetchMock = showTimeline([activityItem(activity())]);
    await timeline();
    await userEvent.click(screen.getByRole('button', { name: 'Delete call from Nov 29, 2026' }));
    const confirm = await screen.findByRole('alertdialog');
    await userEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith('/api/activities/7', expect.anything());
  });
});
