import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Icon } from './Icon';

describe('Icon', () => {
  it('NFR-9 is hidden from screen readers when decorative', () => {
    const { container } = render(<Icon name="trash" />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('NFR-9 is announced when given a label', () => {
    render(<Icon name="alert" label="Overdue" />);
    expect(screen.getByRole('img', { name: 'Overdue' })).toBeInTheDocument();
  });
});
