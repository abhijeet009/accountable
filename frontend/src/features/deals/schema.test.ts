import { describe, expect, it } from 'vitest';
import { dealSchema, emptyDeal, toDealPayload } from './schema';

const errors = (values: object) => {
  const r = dealSchema.safeParse({ ...emptyDeal, value: '1', ...values });
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [i.path[0], i.message]));
};

describe('deal schema', () => {
  it('shows the three errors from the design at once', () => {
    expect(errors({ name: '', probability: '140', value: '-5' })).toEqual({
      name: 'Enter a name for the deal.',
      value: "Value can't be negative.",
      probability: 'Enter a number from 0 to 100.',
    });
  });
  it.each(['', 'abc', '12.5'])('value %j is not a dollar amount', (value) => {
    expect(errors({ name: 'D', value })).toEqual({ value: 'Enter a value in US dollars.' });
  });
  it.each(['-1', '101', 'high'])('probability %j is out of range', (probability) => {
    expect(errors({ name: 'D', probability })).toEqual({
      probability: 'Enter a number from 0 to 100.',
    });
  });
  it('requires a stage', () => {
    expect(errors({ name: 'D', stage: '' })).toEqual({ stage: 'Choose a stage.' });
  });
  it('accepts zero, bounds and commas', () => {
    expect(errors({ name: 'D', value: '0', probability: '0' })).toEqual({});
    expect(errors({ name: 'D', value: '12,500', probability: '100' })).toEqual({});
  });
  it('builds the payload, leaving an empty probability to the stage', () => {
    expect(
      toDealPayload({
        ...emptyDeal,
        name: ' D ',
        value: '$12,500',
        probability: '',
        close_date: '',
      }),
    ).toEqual({
      name: 'D',
      organization_id: null,
      contact_id: null,
      stage: 'new',
      value: 12500,
      probability: null,
      close_date: null,
    });
  });
});
