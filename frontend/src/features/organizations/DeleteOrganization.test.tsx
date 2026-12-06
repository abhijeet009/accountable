import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiReply, mockApi, renderWithApp } from '../../test-utils';
import { DeleteOrganization } from './DeleteOrganization';

afterEach(() => vi.unstubAllGlobals());

const target = { id: 3, name: 'Kestrel Air' };

function openDialog(handlers: Parameters<typeof mockApi>[0]) {
  const fetchMock = mockApi(handlers);
  const onClose = vi.fn();
  const onDeleted = vi.fn();
  renderWithApp(<DeleteOrganization target={target} onClose={onClose} onDeleted={onDeleted} />);
  return { fetchMock, onClose, onDeleted, user: userEvent.setup() };
}

describe('DeleteOrganization', () => {
  it('FR-25 names the record and counts the linked records that are kept', async () => {
    openDialog({ 'GET /organizations/3/delete-impact': { contacts: 7, deals: 1 } });

    expect(screen.getByRole('alertdialog', { name: 'Delete Kestrel Air?' })).toBeInTheDocument();
    expect(await screen.findByText('7 contacts will have no organization')).toBeInTheDocument();
    expect(screen.getByText('1 deal will have no organization')).toBeInTheDocument();
  });

  it('FR-25 lists nothing when no records are linked', async () => {
    openDialog({ 'GET /organizations/3/delete-impact': { contacts: 0, deals: 0 } });

    const confirm = await screen.findByRole('button', { name: 'Delete organization' });
    await waitFor(() => expect(confirm).toBeEnabled());
    expect(screen.queryByText('Linked records are kept')).not.toBeInTheDocument();
  });

  it('FR-33 deletes, confirms and reports it', async () => {
    const { fetchMock, onDeleted, onClose, user } = openDialog({
      'GET /organizations/3/delete-impact': { contacts: 0, deals: 0 },
      'DELETE /organizations/3': undefined,
    });
    const confirm = await screen.findByRole('button', { name: 'Delete organization' });
    await waitFor(() => expect(confirm).toBeEnabled());

    await user.click(confirm);

    expect(await screen.findByText('Organization deleted')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/organizations/3',
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(onDeleted).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('keeps the dialog open when the delete fails', async () => {
    const { onDeleted, user } = openDialog({
      'GET /organizations/3/delete-impact': { contacts: 0, deals: 0 },
      'DELETE /organizations/3': apiReply(500),
    });
    const confirm = await screen.findByRole('button', { name: 'Delete organization' });
    await waitFor(() => expect(confirm).toBeEnabled());

    await user.click(confirm);

    expect(await screen.findByRole('alert')).toHaveTextContent('The delete didn’t go through.');
    expect(onDeleted).not.toHaveBeenCalled();
  });
});
