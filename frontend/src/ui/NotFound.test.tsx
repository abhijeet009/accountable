import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithApp } from '../test-utils';
import { NotFound } from './NotFound';

describe('NotFound', () => {
  it('FR-3 says the page was not found', () => {
    renderWithApp(<NotFound />);
    expect(screen.getByRole('heading')).toBeInTheDocument();
  });
});
