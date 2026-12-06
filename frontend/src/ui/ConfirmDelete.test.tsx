import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDelete } from './ConfirmDelete';

type Impact = { kept: string[]; deleted: string[] };

function Harness({
  impact,
  onConfirm,
}: {
  impact?: Impact;
  onConfirm: () => Promise<void> | void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Delete
      </button>
      <ConfirmDelete
        open={open}
        onOpenChange={setOpen}
        name="Acme"
        kind="organization"
        impact={impact}
        onConfirm={onConfirm}
      />
    </>
  );
}

async function openDialog(impact: Impact | undefined, onConfirm: () => Promise<void> | void) {
  const user = userEvent.setup();
  render(<Harness impact={impact} onConfirm={onConfirm} />);
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  return user;
}

describe('ConfirmDelete', () => {
  it('FR-25 names the record, warns, and lists what happens to linked records', async () => {
    await openDialog(
      {
        kept: ['7 contacts will have no organization', ''],
        deleted: ['12 activities will be deleted'],
      },
      vi.fn(),
    );
    const dialog = screen.getByRole('alertdialog', { name: 'Delete Acme?' });
    expect(dialog).toHaveTextContent('This can’t be undone.');
    expect(screen.getByText('Linked records are kept')).toBeInTheDocument();
    expect(screen.getByText('7 contacts will have no organization')).toBeInTheDocument();
    expect(screen.getByText('Also deleted')).toBeInTheDocument();
    expect(screen.getByText('12 activities will be deleted')).toBeInTheDocument();
  });

  it('FR-25 waits for the impact before the delete can be confirmed', async () => {
    await openDialog(undefined, vi.fn());
    expect(screen.getByRole('button', { name: 'Delete organization' })).toBeDisabled();
    expect(screen.queryByText('Linked records are kept')).not.toBeInTheDocument();
    expect(screen.queryByText('Also deleted')).not.toBeInTheDocument();
  });

  it('FR-25 deletes and closes when confirmed', async () => {
    const onConfirm = vi.fn();
    const user = await openDialog({ kept: [], deleted: [] }, onConfirm);
    await user.click(screen.getByRole('button', { name: 'Delete organization' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('stays open with a message when the delete fails', async () => {
    const onConfirm = vi.fn().mockRejectedValue(new Error('offline'));
    const user = await openDialog({ kept: [], deleted: [] }, onConfirm);
    await user.click(screen.getByRole('button', { name: 'Delete organization' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The delete didn’t go through.');
    expect(screen.getByRole('button', { name: 'Delete organization' })).toBeEnabled();
  });

  it('FR-20 Cancel closes it and focus goes back to the button that opened it', async () => {
    const user = await openDialog({ kept: [], deleted: [] }, vi.fn());
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveFocus();
  });
});
