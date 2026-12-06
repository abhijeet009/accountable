import { describe, expect, it } from 'vitest';
import { contactSchema, emptyContact, toContactPayload } from './schema';

const errors = (values: object) => {
  const r = contactSchema.safeParse({ ...emptyContact, ...values });
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [i.path[0], i.message]));
};

describe('contact schema', () => {
  it('requires a name', () => {
    expect(errors({ name: '' })).toEqual({ name: 'Enter a name for the contact.' });
  });
  it.each(['priya', 'priya@', 'priya@company', 'a b@c.com'])('rejects the email %s', (email) => {
    expect(errors({ name: 'P', email })).toEqual({
      email: 'Enter an email address like name@company.com.',
    });
  });
  it('accepts a good or empty email', () => {
    expect(errors({ name: 'P', email: 'name@company.com' })).toEqual({});
    expect(errors({ name: 'P', email: '' })).toEqual({});
  });
  it('limits phone and status', () => {
    expect(errors({ name: 'P', phone: '1'.repeat(51) })).toEqual({
      phone: 'Keep this to 50 characters or fewer.',
    });
    expect(errors({ name: 'P', status: 'vip' })).toEqual({ status: 'Choose a status.' });
  });
  it('builds the payload', () => {
    expect(
      toContactPayload({ ...emptyContact, name: 'P', organization: { id: 3, name: 'K' } }),
    ).toEqual({
      name: 'P',
      email: null,
      phone: null,
      job_title: null,
      organization_id: 3,
      status: 'lead',
    });
  });
});
