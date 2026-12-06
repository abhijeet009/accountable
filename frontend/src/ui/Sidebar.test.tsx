import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderWithApp } from '../test-utils';
import { Sidebar } from './Sidebar';

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe('Sidebar', () => {
  it('FR-1 links every section by name and marks the current one', () => {
    renderWithApp(<Sidebar />, '/contacts');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('aria-label'))).toEqual([
      'Dashboard',
      'Organizations',
      'Contacts',
      'Deals',
      'Pipeline',
    ]);
    expect(within(nav).getByRole('link', { name: 'Contacts' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute(
      'aria-current',
    );
    expect(screen.getByRole('link', { name: 'Accountable, go to the dashboard' })).toHaveAttribute(
      'href',
      '/',
    );
  });

  it('FR-1 shows a tooltip when a link has focus', async () => {
    const user = userEvent.setup();
    renderWithApp(<Sidebar />);
    await user.tab();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveFocus();
    expect(await screen.findByRole('tooltip', { name: 'Dashboard' })).toBeInTheDocument();
  });

  it('FR-5 opens the keyboard shortcuts, which can be turned off and closed', async () => {
    const user = userEvent.setup();
    renderWithApp(<Sidebar />);
    await user.click(screen.getByRole('button', { name: 'Keyboard shortcuts' }));
    const dialog = screen.getByRole('dialog', { name: 'Keyboard shortcuts' });
    expect(within(dialog).getByText('New deal')).toBeInTheDocument();
    const toggle = within(dialog).getByRole('switch', { name: 'Use keyboard shortcuts' });
    expect(toggle).toBeChecked();
    await user.click(toggle);
    expect(toggle).not.toBeChecked();
    expect(localStorage.getItem('accountable.shortcuts')).toBe('off');
    const closeButtons = within(dialog).getAllByRole('button', { name: 'Close' });
    await user.click(closeButtons[closeButtons.length - 1]!);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('switches to dark mode and back, and keeps the choice', async () => {
    const user = userEvent.setup();
    renderWithApp(<Sidebar />);
    const toggle = screen.getByRole('button', { name: 'Dark mode' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('accountable.theme')).toBe('dark');
    await user.click(toggle);
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
