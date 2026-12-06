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

// Tokens, so the colors follow the mode (styles/tokens.css).
export const STAGE_COLOR: Record<Stage, string> = {
  new: 'var(--stage-new)',
  qualified: 'var(--stage-qualified)',
  proposal: 'var(--stage-proposal)',
  negotiation: 'var(--stage-negotiation)',
  won: 'var(--stage-won)',
  lost: 'var(--stage-lost)',
};

/** Text that stays readable on a stage's color. */
export const STAGE_TEXT_COLOR: Record<Stage, string> = {
  new: 'var(--on-stage-new)',
  qualified: 'var(--on-stage-qualified)',
  proposal: 'var(--on-stage-proposal)',
  negotiation: 'var(--on-stage-negotiation)',
  won: 'var(--midnight)',
  lost: 'var(--midnight)',
};

export const isOpen = (stage: Stage) => OPEN_STAGES.includes(stage);
export const isClosed = (stage: Stage) => !isOpen(stage);

/** BR-8: value × probability ÷ 100, rounded to whole dollars. */
export const expectedRevenue = (value: number, probability: number) =>
  Math.floor((value * probability + 50) / 100);
