import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { Dialog } from './Dialog';

function Harness({
  children,
  description,
  narrow,
}: {
  children: ReactNode;
  description?: string;
  narrow?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Add deal
      </button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="New deal"
        description={description}
        narrow={narrow}
      >
        {children}
      </Dialog>
    </>
  );
}

async function openWith(
  children: ReactNode,
  options: { description?: string; narrow?: boolean } = {},
) {
  const user = userEvent.setup();
  render(<Harness {...options}>{children}</Harness>);
  await user.click(screen.getByRole('button', { name: 'Add deal' }));
  return user;
}

describe('Dialog', () => {
  it('FR-20 opens with focus in the first field of its form', async () => {
    await openWith(
      <form>
        <label>
          Name
          <input />
        </label>
      </form>,
      { description: 'Track a new opportunity.' },
    );
    const dialog = screen.getByRole('dialog', { name: 'New deal' });
    expect(dialog).toHaveAccessibleDescription('Track a new opportunity.');
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus();
  });

  it('FR-20 without a form, focus starts on the Close button', async () => {
    await openWith(<p>Nothing to fill in</p>, { narrow: true });
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
  });

  it('FR-20 closes on Esc and returns focus to the opener', async () => {
    const user = await openWith(<p>Body</p>);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add deal' })).toHaveFocus();
  });

  it('FR-20 closes from its Close button', async () => {
    const user = await openWith(<p>Body</p>);
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
