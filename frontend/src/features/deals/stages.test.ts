import { describe, expect, it } from 'vitest';
import {
  OPEN_STAGES,
  STAGES,
  USUAL_PROBABILITY,
  expectedRevenue,
  isClosed,
  isOpen,
} from './stages';

describe('stages', () => {
  it('BR-1 usual probabilities', () => {
    expect(USUAL_PROBABILITY).toEqual({
      new: 10,
      qualified: 25,
      proposal: 50,
      negotiation: 75,
      won: 100,
      lost: 0,
    });
  });
  it('BR-4 open and closed stages', () => {
    expect(STAGES.filter(isOpen)).toEqual(OPEN_STAGES);
    expect(STAGES.filter(isClosed)).toEqual(['won', 'lost']);
  });
  it('BR-8 expected revenue rounds like the backend', () => {
    expect(expectedRevenue(12500, 75)).toBe(9375);
    expect(expectedRevenue(10001, 50)).toBe(5001);
    expect(expectedRevenue(999, 10)).toBe(100);
  });
});
