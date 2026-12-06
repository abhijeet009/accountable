import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LateTag, StageTag } from './Tags';

describe('Tags', () => {
  it('a stage tag names the stage, not only its color', () => {
    render(<StageTag stage="negotiation" />);
    expect(screen.getByText('Negotiation')).toBeInTheDocument();
  });

  it('a late tag says "Late" unless given other words', () => {
    const { rerender } = render(<LateTag />);
    expect(screen.getByText('Late')).toBeInTheDocument();
    rerender(<LateTag>Late · expected Dec 1</LateTag>);
    expect(screen.getByText('Late · expected Dec 1')).toBeInTheDocument();
  });
});
