// A labelled form field with its required mark, hint and error (FR-21, spec section 1.4).
import { useId, type ReactNode } from 'react';
import { Icon } from './Icon';

export type FieldControlProps = {
  id: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
  'aria-required'?: boolean;
};

type Props = {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  full?: boolean;
  children: (props: FieldControlProps) => ReactNode;
};

export function Field({ label, required, error, hint, full, children }: Props) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy =
    [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className={full ? 'field full' : 'field'}>
      <label htmlFor={id}>
        {label}
        {required && (
          <span className="req" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy,
        'aria-required': required || undefined,
      })}
      {error && (
        <div className="error" id={errorId}>
          <Icon name="alert" />
          {error}
        </div>
      )}
      {hint && (
        <div className="hint" id={hintId}>
          {hint}
        </div>
      )}
    </div>
  );
}
