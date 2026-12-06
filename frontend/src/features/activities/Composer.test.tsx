import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';
import type { Activity } from '../../lib/api';
import { apiReply, mockApi, renderWithApp } from '../../test-utils';
import { Composer, type ComposerHandle } from './Composer';

const savedActivity: Activity = {
  id: 9,
  type: 'call',
  contact_id: 3,
  contact_name: 'Ada Lovelace',
  deal_id: null,
  deal_name: null,
  description: 'Talked terms',
  occurred_at: '2026-11-29T10:00:00',
  follow_up_date: null,
  follow_up_done: false,
  follow_up_state: null,
};

const descriptionBox = () => screen.getByRole('textbox', { name: 'Description' });

describe('Composer', () => {
  it('FR-40 starts as a note and switches type with the segmented buttons', async () => {
    renderWithApp(<Composer contactId={3} />);
    expect(screen.getByRole('button', { name: 'Note' })).toHaveAttribute('aria-pressed', 'true');
    expect(descriptionBox()).toHaveAttribute('placeholder', expect.stringContaining('Budget'));

    await userEvent.click(screen.getByRole('button', { name: 'Call' }));
    expect(screen.getByRole('button', { name: 'Call' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Log call' })).toBeInTheDocument();
    expect(descriptionBox()).toHaveAttribute('placeholder', expect.stringContaining('12-month'));

    await userEvent.click(screen.getByRole('button', { name: 'Email' }));
    expect(screen.getByRole('button', { name: 'Log email' })).toBeInTheDocument();
    expect(descriptionBox()).toHaveAttribute('placeholder', expect.stringContaining('proposal'));
  });

  it('FR-40 requires a description before logging', async () => {
    const fetchMock = mockApi({});
    renderWithApp(<Composer contactId={3} />);
    await userEvent.click(screen.getByRole('button', { name: 'Log note' }));
    expect(await screen.findByText('Describe what happened.')).toBeInTheDocument();
    expect(descriptionBox()).toHaveAttribute('aria-invalid', 'true');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('FR-40 logs the activity against the record and clears the description', async () => {
    let sent: unknown;
    mockApi({
      'POST /activities': ({ body }: { body: unknown }) => {
        sent = body;
        return savedActivity;
      },
    });
    renderWithApp(<Composer dealId={5} />);
    await userEvent.click(screen.getByRole('button', { name: 'Call' }));
    await userEvent.type(descriptionBox(), '  Talked terms ');
    await userEvent.type(screen.getByLabelText('Follow up on'), '2026-12-10');
    await userEvent.click(screen.getByRole('button', { name: 'Log call' }));

    expect(await screen.findByText('Call logged')).toBeInTheDocument();
    expect(sent).toMatchObject({
      type: 'call',
      description: 'Talked terms',
      follow_up_date: '2026-12-10',
      contact_id: null,
      deal_id: 5,
    });
    await waitFor(() => expect(descriptionBox()).toHaveValue(''));
    expect(screen.getByRole('button', { name: 'Call' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('FR-21 shows the server’s field errors under the description', async () => {
    mockApi({
      'POST /activities': apiReply(422, { errors: { description: 'Keep this shorter.' } }),
    });
    renderWithApp(<Composer contactId={3} />);
    await userEvent.type(descriptionBox(), 'Too long');
    await userEvent.click(screen.getByRole('button', { name: 'Log note' }));
    expect(await screen.findByText('Keep this shorter.')).toBeInTheDocument();
  });

  it('says the activity was not saved when the server fails', async () => {
    mockApi({ 'POST /activities': apiReply(500) });
    renderWithApp(<Composer contactId={3} />);
    await userEvent.type(descriptionBox(), 'Sent it');
    await userEvent.click(screen.getByRole('button', { name: 'Log note' }));
    expect(await screen.findByText('The activity wasn’t saved. Try again.')).toBeInTheDocument();
  });

  it('can be focused from outside, for the log-activity shortcut', () => {
    const handle = createRef<ComposerHandle>();
    renderWithApp(<Composer ref={handle} contactId={3} />);
    handle.current?.focus();
    expect(descriptionBox()).toHaveFocus();
  });
});
