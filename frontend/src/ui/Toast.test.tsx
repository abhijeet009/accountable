import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider, useToast } from './Toast';

function SaveButtons() {
  const toast = useToast();
  return (
    <>
      <button type="button" onClick={() => toast('Deal saved')}>
        Save
      </button>
      <button type="button" onClick={() => toast('Couldn’t save the deal', 'error')}>
        Fail
      </button>
    </>
  );
}

afterEach(() => vi.useRealTimers());

describe('Toast', () => {
  it('FR-22 shows a confirmation after a save and hides it after 4 seconds', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <SaveButtons />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    const notifications = screen.getByRole('region', { name: /Notifications/ });
    expect(within(notifications).getByRole('listitem')).toHaveTextContent('Deal saved');
    act(() => vi.advanceTimersByTime(4100));
    expect(within(notifications).queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('shows an error message', () => {
    render(
      <ToastProvider>
        <SaveButtons />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Fail' }));
    const notifications = screen.getByRole('region', { name: /Notifications/ });
    expect(within(notifications).getByRole('listitem')).toHaveTextContent('Couldn’t save the deal');
  });
});
