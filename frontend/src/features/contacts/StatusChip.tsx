import { STATUS_LABEL, type Status } from './schema';

export const StatusChip = ({ status }: { status: Status }) => (
  <span className={`chip chip-${status}`}>{STATUS_LABEL[status]}</span>
);
