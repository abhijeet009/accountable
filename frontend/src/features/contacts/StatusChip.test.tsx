import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusChip } from './StatusChip';

describe('StatusChip', () => {
  it.each([
    ['lead', 'Lead'],
    ['qualified', 'Qualified'],
    ['customer', 'Customer'],
  ] as const)('FR-31 shows the %s status as “%s”', (status, label) => {
    render(<StatusChip status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});
