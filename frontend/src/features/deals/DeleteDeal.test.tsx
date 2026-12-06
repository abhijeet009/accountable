import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { apiReply, mockApi, renderWithApp } from '../../test-utils';
import { DeleteDeal } from './DeleteDeal';

const target = { id: 7, name: 'Harbor renewal' };

describe('DeleteDeal', () => {
  it('FR-25 names the deal and counts the activities and stage changes that go with it', async () => {
    mockApi({ 'GET /deals/7/delete-impact': { activities: 3, stage_changes: 1 } });
    renderWithApp(<DeleteDeal target={target} onClose={vi.fn()} />);

    expect(await screen.findByText('3 activities will be deleted')).toBeInTheDocument();
    expect(screen.getByText('1 stage change will be deleted')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Delete Harbor renewal?' })).toBeInTheDocument();
  });

  it('FR-25 leaves out the "Also deleted" list when nothing else goes', async () => {
    mockApi({ 'GET /deals/7/delete-impact': { activities: 0, stage_changes: 0 } });
    renderWithApp(<DeleteDeal target={target} onClose={vi.fn()} />);

    const confirm = await screen.findByRole('button', { name: 'Delete deal' });
    await waitFor(() => expect(confirm).toBeEnabled());
    expect(screen.queryByText('Also deleted')).not.toBeInTheDocument();
  });

  it('FR-33 deletes the deal, confirms it and reports back', async () => {
    const fetchMock = mockApi({
      'GET /deals/7/delete-impact': { activities: 0, stage_changes: 0 },
      'DELETE /deals/7': undefined,
    });
    const onClose = vi.fn();
    const onDeleted = vi.fn();
    renderWithApp(<DeleteDeal target={target} onClose={onClose} onDeleted={onDeleted} />);

    const confirm = await screen.findByRole('button', { name: 'Delete deal' });
    await waitFor(() => expect(confirm).toBeEnabled());
    await userEvent.click(confirm);

    expect(await screen.findByText('Deal deleted')).toBeInTheDocument();
    expect(onDeleted).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/deals/7',
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('FR-25 keeps the dialog open with an error when the delete fails', async () => {
    mockApi({
      'GET /deals/7/delete-impact': { activities: 0, stage_changes: 0 },
      'DELETE /deals/7': apiReply(500),
    });
    const onDeleted = vi.fn();
    renderWithApp(<DeleteDeal target={target} onClose={vi.fn()} onDeleted={onDeleted} />);

    const confirm = await screen.findByRole('button', { name: 'Delete deal' });
    await waitFor(() => expect(confirm).toBeEnabled());
    await userEvent.click(confirm);

    expect(await screen.findByRole('alert')).toHaveTextContent('The delete didn’t go through');
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('closing the dialog calls onClose', async () => {
    mockApi({ 'GET /deals/7/delete-impact': { activities: 0, stage_changes: 0 } });
    const onClose = vi.fn();
    renderWithApp(<DeleteDeal target={target} onClose={onClose} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('shows nothing when there is no deal to delete', () => {
    mockApi({});
    renderWithApp(<DeleteDeal target={null} onClose={vi.fn()} />);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
