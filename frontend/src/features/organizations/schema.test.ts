import { describe, expect, it } from 'vitest';
import { emptyOrganization, organizationSchema, toOrganizationPayload } from './schema';

const errors = (values: object) => {
  const r = organizationSchema.safeParse({ ...emptyOrganization, ...values });
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [i.path[0], i.message]));
};

describe('organization schema (same cases as backend test_validation.py)', () => {
  it('requires a name', () => {
    expect(errors({ name: '   ' })).toEqual({ name: 'Enter a name for the organization.' });
    expect(errors({ name: 'x'.repeat(201) })).toEqual({
      name: 'Keep the name to 200 characters or fewer.',
    });
    expect(errors({ name: 'Kestrel' })).toEqual({});
  });
  it.each(['not a site', 'company', 'http://', 'https://.com'])(
    'rejects the website %s',
    (website) => {
      expect(errors({ name: 'O', website })).toEqual({
        website: 'Enter a web address like company.com.',
      });
    },
  );
  it('accepts a website without https', () => {
    expect(errors({ name: 'O', website: 'company.com' })).toEqual({});
  });
  it('limits industry length', () => {
    expect(errors({ name: 'O', industry: 'x'.repeat(101) })).toEqual({
      industry: 'Keep this to 100 characters or fewer.',
    });
  });
  it('builds the payload with empty text as null', () => {
    expect(
      toOrganizationPayload({ name: ' Alder ', website: '', industry: ' ', notes: 'Hi' }),
    ).toEqual({ name: 'Alder', website: null, industry: null, notes: 'Hi' });
  });
});
