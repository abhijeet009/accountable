// The "Move to…" menu on each card (FR-55), opened with M or from the card's menu button.
import * as Menu from '@radix-ui/react-dropdown-menu';
import type { Stage } from '../../../lib/api';
import { Icon } from '../../../ui/Icon';
import { STAGES, STAGE_LABEL } from '../stages';

type Props = {
  name: string;
  stage: Stage;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMove: (stage: Stage) => void;
  onClosed: () => void;
};

export function MoveToMenu({ name, stage, open, onOpenChange, onMove, onClosed }: Props) {
  return (
    <Menu.Root open={open} onOpenChange={onOpenChange} modal={false}>
      <Menu.Trigger asChild>
        <button
          type="button"
          className="icon-btn menu-btn"
          aria-label={`Move ${name} to another stage`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <Icon name="more" />
        </button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          className="move-menu"
          align="end"
          sideOffset={4}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            onClosed();
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <Menu.Label className="mh">Move to</Menu.Label>
          {STAGES.filter((s) => s !== stage).map((s) => (
            <Menu.Item key={s} onSelect={() => onMove(s)}>
              {STAGE_LABEL[s]}
            </Menu.Item>
          ))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
