// Stage, late and status tags. A stage is always shown with its name, never by color alone.
import type { Stage } from '../../lib/api';
import { STAGE_COLOR, STAGE_LABEL } from './stages';

export const StageTag = ({ stage }: { stage: Stage }) => (
  <span className="stage">
    <i style={{ background: STAGE_COLOR[stage] }} aria-hidden="true" />
    {STAGE_LABEL[stage]}
  </span>
);

export const LateTag = ({ children = 'Late' }: { children?: React.ReactNode }) => (
  <span className="chip chip-late">{children}</span>
);
