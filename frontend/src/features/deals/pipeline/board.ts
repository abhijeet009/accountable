// Local board state for the pipeline: moving a card, the totals, and rolling back (FR-50, FR-51, FR-54).
import type { Card, Pipeline, Stage } from '../../../lib/api';
import { OPEN_STAGES, STAGES, expectedRevenue } from '../stages';

export type Board = Record<Stage, Card[]>;
export type Totals = { count: number; value: number; expected: number };

export function fromPipeline(pipeline: Pipeline): Board {
  const board = Object.fromEntries(STAGES.map((s) => [s, [] as Card[]])) as Board;
  for (const column of pipeline.columns) board[column.stage] = [...column.cards];
  return board;
}

export function findCard(board: Board, id: number): { stage: Stage; index: number } | null {
  for (const stage of STAGES) {
    const index = board[stage].findIndex((c) => c.id === id);
    if (index >= 0) return { stage, index };
  }
  return null;
}

/** Moves a card to a stage and place. Probability follows the stage, as the backend does (BR-2). */
export function moveCard(
  board: Board,
  id: number,
  toStage: Stage,
  toIndex: number,
  probability?: number,
): Board {
  const from = findCard(board, id);
  if (!from) return board;
  const card = board[from.stage][from.index]!;
  const next = { ...board, [from.stage]: board[from.stage].filter((c) => c.id !== id) } as Board;
  const target = [...next[toStage]];
  const index = Math.max(0, Math.min(toIndex, target.length));
  const moved =
    from.stage === toStage ? card : { ...card, probability: probability ?? card.probability };
  target.splice(index, 0, moved);
  next[toStage] = target;
  return next;
}

export function columnTotals(cards: Card[]): Totals {
  return cards.reduce(
    (t, c) => ({
      count: t.count + 1,
      value: t.value + c.value,
      expected: t.expected + expectedRevenue(c.value, c.probability),
    }),
    { count: 0, value: 0, expected: 0 },
  );
}

/** The open totals for the page header: New to Negotiation only (FR-51). */
export function openTotals(board: Board): Totals {
  return OPEN_STAGES.map((s) => columnTotals(board[s])).reduce(
    (a, b) => ({
      count: a.count + b.count,
      value: a.value + b.value,
      expected: a.expected + b.expected,
    }),
    { count: 0, value: 0, expected: 0 },
  );
}
