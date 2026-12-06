// Stage names, usual probabilities (BR-1) and colors (spec section 2.1).
import type { Stage } from '../../lib/api';

export const STAGES: Stage[] = ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];
export const OPEN_STAGES: Stage[] = ['new', 'qualified', 'proposal', 'negotiation'];

export const STAGE_LABEL: Record<Stage, string> = {
  new: 'New',
  qualified: 'Qualified',
  proposal: 'Proposal',
  negotiation: 'Negotiation',
  won: 'Won',
  lost: 'Lost',
};

export const USUAL_PROBABILITY: Record<Stage, number> = {
  new: 10,
  qualified: 25,
  proposal: 50,
  negotiation: 75,
  won: 100,
  lost: 0,
};

export const STAGE_COLOR: Record<Stage, string> = {
  new: '#9DB4BC',
  qualified: '#6A8D99',
  proposal: '#3A6676',
  negotiation: '#073B4C',
  won: '#06D6A0',
  lost: '#EF476F',
};

export const isOpen = (stage: Stage) => OPEN_STAGES.includes(stage);
export const isClosed = (stage: Stage) => !isOpen(stage);

/** BR-8: value × probability ÷ 100, rounded to whole dollars. */
export const expectedRevenue = (value: number, probability: number) =>
  Math.floor((value * probability + 50) / 100);
