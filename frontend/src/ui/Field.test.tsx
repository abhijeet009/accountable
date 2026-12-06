import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Field } from './Field';

describe('Field', () => {
  it('FR-21 marks a required field and shows its error under it', () => {
    render(
      <Field label="Name" required error="Enter a name." hint="As it appears on the contract." full>
        {(props) => <input {...props} />}
      </Field>,
    );
    const input = screen.getByRole('textbox', { name: 'Name' });
    expect(screen.getByText('*')).toBeInTheDocument();
    expect(input).toBeRequired();
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription('Enter a name. As it appears on the contract.');
  });

  it('a plain optional field has no mark, error or description', () => {
    render(<Field label="Notes">{(props) => <input {...props} />}</Field>);
    const input = screen.getByRole('textbox', { name: 'Notes' });
    expect(screen.queryByText('*')).not.toBeInTheDocument();
    expect(input).not.toBeRequired();
    expect(input).toBeValid();
    expect(input).not.toHaveAttribute('aria-describedby');
  });
});
