import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Activity, Contact } from '../../lib/api';
import { apiReply, mockApi, renderWithApp } from '../../test-utils';
import { ActivityForm } from './ActivityForm';

beforeAll(() => {
  // jsdom lacks the layout APIs that the contact picker's popover and list use.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView ??= () => {};
});

const ada: Contact = {
  id: 3,
  name: 'Ada Lovelace',
  email: null,
  phone: null,
  job_title: null,
  organization_id: null,
  organization_name: 'Analytical Engines',
  status: 'lead',
  created_at: '2026-11-01T09:00:00',
};

const loggedEmail: Activity = {
  id: 7,
  type: 'email',
  contact_id: 3,
  contact_name: 'Ada Lovelace',
  deal_id: null,
  deal_name: null,
  description: 'Sent the proposal',
  occurred_at: '2026-11-29T10:15:00',
  follow_up_date: '2026-12-10',
  follow_up_done: false,
  follow_up_state: 'later',
};

function openForm(activity?: Activity) {
  const onOpenChange = vi.fn();
  renderWithApp(<ActivityForm open onOpenChange={onOpenChange} activity={activity} />);
  return onOpenChange;
}

const dialog = () => screen.getByRole('dialog');

async function chooseContact(name: string) {
  await userEvent.click(within(dialog()).getByRole('button', { name: /Contact/ }));
  await userEvent.click(await screen.findByRole('option', { name: new RegExp(name) }));
}

describe('ActivityForm', () => {
  it('FR-40 asks for a contact before logging from the dashboard', async () => {
    const fetchMock = mockApi({});
    openForm();
    expect(within(dialog()).getByRole('heading', { name: 'Log activity' })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/Description/), 'Called about pricing');
    await userEvent.click(screen.getByRole('button', { name: 'Log activity' }));
    expect(await screen.findByText('Choose a contact for this activity.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('FR-40 logs a call for the chosen contact', async () => {
    let sent: unknown;
    mockApi({
      'GET /contact-options': [ada],
      'POST /activities': ({ body }: { body: unknown }) => {
        sent = body;
        return { ...loggedEmail, type: 'call' };
      },
    });
    const onOpenChange = openForm();
    await chooseContact('Ada Lovelace');
    await userEvent.type(screen.getByLabelText(/Description/), 'Called about pricing');
    await userEvent.click(screen.getByRole('button', { name: 'Log activity' }));

    expect(await screen.findByText('Call logged')).toBeInTheDocument();
    expect(sent).toMatchObject({
      type: 'call',
      description: 'Called about pricing',
      contact_id: 3,
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('FR-42 edits an activity with its current values filled in', async () => {
    let sent: unknown;
    mockApi({
      'PATCH /activities/7': ({ body }: { body: unknown }) => {
        sent = body;
        return loggedEmail;
      },
    });
    openForm(loggedEmail);
    expect(within(dialog()).getByRole('heading', { name: 'Edit activity' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Contact/ })).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Type/)).toHaveValue('email');
    expect(screen.getByLabelText(/Description/)).toHaveValue('Sent the proposal');
    expect(screen.getByLabelText('Happened')).toHaveValue('2026-11-29T10:15');
    expect(screen.getByLabelText('Follow up on')).toHaveValue('2026-12-10');

    await userEvent.click(screen.getByRole('checkbox', { name: 'Follow-up done' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save activity' }));

    expect(await screen.findByText('Activity saved')).toBeInTheDocument();
    expect(sent).toMatchObject({ type: 'email', follow_up_done: true });
    expect(sent).not.toHaveProperty('contact_id');
  });

  it('FR-21 shows a server error about the contact under the contact picker', async () => {
    mockApi({
      'GET /contact-options': [ada],
      'POST /activities': apiReply(422, { errors: { contact_id: 'That contact was deleted.' } }),
    });
    openForm();
    await chooseContact('Ada Lovelace');
    await userEvent.type(screen.getByLabelText(/Description/), 'Called');
    await userEvent.click(screen.getByRole('button', { name: 'Log activity' }));
    expect(await screen.findByText('That contact was deleted.')).toBeInTheDocument();
  });

  it('says the activity was not saved when the server fails', async () => {
    mockApi({ 'PATCH /activities/7': apiReply(500) });
    openForm(loggedEmail);
    await userEvent.click(screen.getByRole('button', { name: 'Save activity' }));
    expect(await screen.findByText('The activity wasn’t saved. Try again.')).toBeInTheDocument();
  });

  it('closes on Cancel without saving', async () => {
    const fetchMock = mockApi({});
    const onOpenChange = openForm(loggedEmail);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
