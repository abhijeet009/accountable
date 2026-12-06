import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockApi, renderWithApp } from '../../test-utils';
import { DeleteContact } from './DeleteContact';

afterEach(() => vi.unstubAllGlobals());

function openDialog(handlers: Parameters<typeof mockApi>[0]) {
  const fetchMock = mockApi(handlers);
  const onClose = vi.fn();
  const onDeleted = vi.fn();
  renderWithApp(
    <DeleteContact
      target={{ id: 7, name: 'Priya Shah' }}
      onClose={onClose}
      onDeleted={onDeleted}
    />,
  );
  return { fetchMock, onClose, onDeleted, user: userEvent.setup() };
}

async function confirmButton() {
  const button = await screen.findByRole('button', { name: 'Delete contact' });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
}

describe('DeleteContact', () => {
  it('FR-25 counts the deals that are kept and the activities that are deleted', async () => {
    openDialog({ 'GET /contacts/7/delete-impact': { deals: 2, activities: 12 } });

    expect(screen.getByRole('alertdialog', { name: 'Delete Priya Shah?' })).toBeInTheDocument();
    expect(await screen.findByText('2 deals will have no main contact')).toBeInTheDocument();
    expect(screen.getByText('12 activities will be deleted')).toBeInTheDocument();
  });

  it('FR-25 lists nothing when no records are linked', async () => {
    openDialog({ 'GET /contacts/7/delete-impact': { deals: 0, activities: 0 } });

    await confirmButton();
    expect(screen.queryByText('Linked records are kept')).not.toBeInTheDocument();
    expect(screen.queryByText('Also deleted')).not.toBeInTheDocument();
  });

  it('FR-33 deletes, confirms and reports it', async () => {
    const { fetchMock, onClose, onDeleted, user } = openDialog({
      'GET /contacts/7/delete-impact': { deals: 0, activities: 1 },
      'DELETE /contacts/7': undefined,
    });

    await user.click(await confirmButton());

    expect(await screen.findByText('Contact deleted')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/contacts/7',
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(onDeleted).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('closes without deleting on Cancel', async () => {
    const { fetchMock, onClose, user } = openDialog({
      'GET /contacts/7/delete-impact': { deals: 0, activities: 0 },
    });

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onClose).toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalledWith('/api/contacts/7', expect.anything());
  });
});
