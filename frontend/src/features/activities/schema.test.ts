import { describe, expect, it } from 'vitest';
import { activitySchema, toActivityPayload } from './schema';

const base = {
  type: 'note',
  description: 'x',
  occurred_at: '',
  follow_up_date: '',
  follow_up_done: false,
  contact: null,
};

describe('activity schema', () => {
  it('requires a description', () => {
    const r = activitySchema.safeParse({ ...base, description: '  ' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe('Describe what happened.');
  });
  it('requires a known type', () => {
    expect(activitySchema.safeParse({ ...base, type: 'fax' }).error?.issues[0]?.message).toBe(
      'Choose a type.',
    );
    expect(activitySchema.safeParse(base).success).toBe(true);
  });
});

describe('toActivityPayload', () => {
  it('trims the description and sends blank dates as null', () => {
    expect(toActivityPayload({ ...base, description: '  Called Ada  ' })).toEqual({
      type: 'note',
      description: 'Called Ada',
      occurred_at: null,
      follow_up_date: null,
      follow_up_done: false,
    });
  });
});
