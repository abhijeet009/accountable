import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ShortcutsProvider, useShortcut, useShortcutsEnabled } from './Shortcuts';

function Harness({ onN }: { onN: () => void }) {
  useShortcut('n', onN);
  const { setEnabled } = useShortcutsEnabled();
  return (
    <>
      <input aria-label="Name" />
      <button type="button" onClick={() => setEnabled(false)}>
        Turn off
      </button>
    </>
  );
}

describe('FR-5 keyboard shortcuts', () => {
  it('fire, are ignored while typing, and stop when turned off', () => {
    localStorage.clear();
    const onN = vi.fn();
    render(
      <ShortcutsProvider>
        <Harness onN={onN} />
      </ShortcutsProvider>,
    );
    fireEvent.keyDown(document.body, { key: 'n' });
    expect(onN).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.body, { key: 'N' });
    expect(onN).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(screen.getByLabelText('Name'), { key: 'n' });
    expect(onN).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(document.body, { key: 'n', ctrlKey: true });
    expect(onN).toHaveBeenCalledTimes(2);

    act(() => screen.getByText('Turn off').click());
    fireEvent.keyDown(document.body, { key: 'n' });
    expect(onN).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem('accountable.shortcuts')).toBe('off');
  });
});

describe('FR-5 keyboard shortcuts, other cases', () => {
  function renderHarness(onN: () => void) {
    render(
      <ShortcutsProvider>
        <Harness onN={onN} />
        <div
          role="combobox"
          aria-label="Organization"
          aria-expanded="false"
          aria-controls="none"
          tabIndex={0}
        />
      </ShortcutsProvider>,
    );
  }

  it('are ignored in a combobox and while a dialog is open', () => {
    localStorage.clear();
    const onN = vi.fn();
    renderHarness(onN);
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Organization' }), { key: 'n' });
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    document.body.append(dialog);
    fireEvent.keyDown(document.body, { key: 'n' });
    dialog.remove();
    expect(onN).not.toHaveBeenCalled();
  });

  it('still work for this visit when storage is unavailable', () => {
    const failing = () => {
      throw new Error('storage disabled');
    };
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(failing);
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(failing);
    const onN = vi.fn();
    renderHarness(onN);
    fireEvent.keyDown(document.body, { key: 'n' });
    expect(onN).toHaveBeenCalledTimes(1);
    act(() => screen.getByText('Turn off').click());
    fireEvent.keyDown(document.body, { key: 'n' });
    expect(onN).toHaveBeenCalledTimes(1);
    getItem.mockRestore();
    setItem.mockRestore();
  });
});
