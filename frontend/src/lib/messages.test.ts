import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './api';
import { applyServerErrors, isEmail, isWebsite, MSG, orNull, wholeNumber } from './messages';

describe('validation messages (spec section 1.4)', () => {
  it('name the record and the limit', () => {
    expect(MSG.name('deal')).toBe('Enter a name for the deal.');
    expect(MSG.tooLong(50)).toBe('Keep this to 50 characters or fewer.');
  });
});

describe('isEmail', () => {
  it('accepts an address and rejects anything else', () => {
    expect(isEmail('name@company.com')).toBe(true);
    expect(isEmail('name@company')).toBe(false);
    expect(isEmail('name company@x.com')).toBe(false);
    expect(isEmail(`${'a'.repeat(320)}@x.com`)).toBe(false);
  });
});

describe('isWebsite', () => {
  it('accepts a host with or without a scheme', () => {
    expect(isWebsite('company.com')).toBe(true);
    expect(isWebsite('https://www.company.com/about?x=1')).toBe(true);
    expect(isWebsite(' HTTP://company.co.uk:8080 ')).toBe(true);
  });

  it('rejects hosts without a dot, spaces and very long addresses', () => {
    expect(isWebsite('localhost')).toBe(false);
    expect(isWebsite('company .com')).toBe(false);
    expect(isWebsite(`company.com/${'a'.repeat(500)}`)).toBe(false);
  });
});

describe('wholeNumber', () => {
  it('reads dollars with commas and a sign', () => {
    expect(wholeNumber('12,500')).toBe(12500);
    expect(wholeNumber(' $12500 ')).toBe(12500);
    expect(wholeNumber('-5')).toBe(-5);
  });

  it('is NaN for fractions and words', () => {
    expect(wholeNumber('12.5')).toBeNaN();
    expect(wholeNumber('ten')).toBeNaN();
  });
});

describe('orNull', () => {
  it('turns blank text into null and trims the rest', () => {
    expect(orNull('  ')).toBeNull();
    expect(orNull(null)).toBeNull();
    expect(orNull(undefined)).toBeNull();
    expect(orNull(' Ada ')).toBe('Ada');
  });
});

describe('applyServerErrors', () => {
  const serverError = new ApiError(422, 'Check the highlighted fields.', {
    name: 'Enter a name.',
    organization_id: 'Choose an organization.',
    unknown: 'Ignored.',
  });

  it('FR-21 shows each known field error and focuses the first', () => {
    const setError = vi.fn();
    const shown = applyServerErrors(serverError, setError, ['name', 'organization'], {
      organization_id: 'organization',
    });
    expect(shown).toBe(true);
    expect(setError).toHaveBeenCalledTimes(2);
    expect(setError).toHaveBeenCalledWith(
      'name',
      { message: 'Enter a name.' },
      { shouldFocus: true },
    );
    expect(setError).toHaveBeenCalledWith(
      'organization',
      { message: 'Choose an organization.' },
      { shouldFocus: false },
    );
  });

  it('reports false when no field on the form matches', () => {
    const setError = vi.fn();
    expect(applyServerErrors(serverError, setError, ['email'])).toBe(false);
    expect(setError).not.toHaveBeenCalled();
  });

  it('ignores errors that are not validation errors', () => {
    const setError = vi.fn();
    expect(applyServerErrors(new ApiError(500, 'x'), setError, ['name'])).toBe(false);
    expect(applyServerErrors(new Error('x'), setError, ['name'])).toBe(false);
    expect(setError).not.toHaveBeenCalled();
  });
});
