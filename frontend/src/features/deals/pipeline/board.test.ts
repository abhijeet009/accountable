import { describe, expect, it } from 'vitest';
import type { Card, Pipeline } from '../../../lib/api';
import { columnTotals, findCard, fromPipeline, moveCard, openTotals } from './board';

const card = (id: number, value: number, probability: number): Card => ({
  id,
  name: `Deal ${id}`,
  organization_name: null,
  value,
  probability,
  close_date: null,
  late: false,
});

const pipeline: Pipeline = {
  columns: [
    {
      stage: 'new',
      count: 2,
      value: 3000,
      expected_revenue: 300,
      cards: [card(1, 1000, 10), card(2, 2000, 10)],
    },
    { stage: 'qualified', count: 0, value: 0, expected_revenue: 0, cards: [] },
    {
      stage: 'proposal',
      count: 1,
      value: 4000,
      expected_revenue: 2000,
      cards: [card(3, 4000, 50)],
    },
    { stage: 'negotiation', count: 0, value: 0, expected_revenue: 0, cards: [] },
    { stage: 'won', count: 1, value: 9000, expected_revenue: 9000, cards: [card(4, 9000, 100)] },
    { stage: 'lost', count: 0, value: 0, expected_revenue: 0, cards: [] },
  ],
  totals: { open_value: 7000, open_expected_revenue: 2300, open_count: 3 },
};

describe('board', () => {
  it('FR-53 moves a card across columns and updates the totals', () => {
    const board = fromPipeline(pipeline);
    const next = moveCard(board, 1, 'proposal', 1, 50);
    expect(next.new.map((c) => c.id)).toEqual([2]);
    expect(next.proposal.map((c) => c.id)).toEqual([3, 1]);
    expect(columnTotals(next.proposal)).toEqual({ count: 2, value: 5000, expected: 2500 });
    expect(openTotals(next)).toEqual({ count: 3, value: 7000, expected: 200 + 2500 });
  });

  it('moves within a column without changing the probability', () => {
    const next = moveCard(fromPipeline(pipeline), 1, 'new', 5, 99);
    expect(next.new.map((c) => c.id)).toEqual([2, 1]);
    expect(next.new[1]!.probability).toBe(10);
  });

  it('FR-51 open totals leave out Won and Lost', () => {
    const next = moveCard(fromPipeline(pipeline), 3, 'won', 0, 100);
    expect(openTotals(next)).toEqual({ count: 2, value: 3000, expected: 300 });
  });

  it('FR-54 rolling back restores the columns and totals', () => {
    const before = fromPipeline(pipeline);
    const after = moveCard(before, 2, 'lost', 0, 0);
    expect(openTotals(after).value).toBe(5000);
    // The original board object is unchanged, so restoring it is the rollback.
    expect(before.new.map((c) => c.id)).toEqual([1, 2]);
    expect(openTotals(before)).toEqual({ count: 3, value: 7000, expected: 2300 });
    expect(findCard(before, 2)).toEqual({ stage: 'new', index: 1 });
  });

  it('leaves the board alone when the card is not on it', () => {
    const board = fromPipeline(pipeline);
    expect(findCard(board, 99)).toBeNull();
    expect(moveCard(board, 99, 'won', 0, 100)).toBe(board);
  });
});
