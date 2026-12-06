// Validation messages and checks, the same as the backend (spec section 1.4, backend/crm/validation.py).
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from './api';

export const MSG = {
  name: (kind: 'organization' | 'contact' | 'deal') => `Enter a name for the ${kind}.`,
  nameLong: 'Keep the name to 200 characters or fewer.',
  stage: 'Choose a stage.',
  valueEmpty: 'Enter a value in US dollars.',
  valueNegative: "Value can't be negative.",
  probability: 'Enter a number from 0 to 100.',
  email: 'Enter an email address like name@company.com.',
  website: 'Enter a web address like company.com.',
  description: 'Describe what happened.',
  status: 'Choose a status.',
  type: 'Choose a type.',
  tooLong: (max: number) => `Keep this to ${max} characters or fewer.`,
};

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const HOST_RE = /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

export const isEmail = (value: string) => value.length <= 320 && EMAIL_RE.test(value);

export function isWebsite(value: string) {
  let text = value.trim();
  if (!/^https?:\/\//i.test(text)) text = `https://${text}`;
  if (/\s/.test(text) || text.length > 500) return false;
  const host = text.replace(/^https?:\/\//i, '').split(/[/?#:]/)[0] ?? '';
  return HOST_RE.test(host);
}

/** Parses "12,500", "$12500" or "12500" into a whole number. Returns NaN for anything else. */
export function wholeNumber(value: string): number {
  const text = value.trim().replace(/,/g, '').replace(/^\$/, '');
  return /^-?\d+$/.test(text) ? Number(text) : NaN;
}

/** Text that is empty after trimming becomes null. */
export const orNull = (value: string | null | undefined) => (value ?? '').trim() || null;

/** Shows the backend's 422 errors under their fields and focuses the first one (FR-21). */
/** `rename` maps backend fields to form fields, for example organization_id → organization. */
export function applyServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: string[],
  rename: Record<string, string> = {},
) {
  if (!(error instanceof ApiError) || error.status !== 422) return false;
  const entries = Object.entries(error.fieldErrors).map(
    ([field, message]) => [rename[field] ?? field, message] as const,
  );
  const known = entries.filter(([field]) => fields.includes(field));
  known.forEach(([field, message], i) =>
    setError(field as Path<T>, { message }, { shouldFocus: i === 0 }),
  );
  return known.length > 0;
}
