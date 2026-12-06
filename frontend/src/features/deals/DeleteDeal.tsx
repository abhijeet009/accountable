import { plural } from '../../lib/format';
import { ConfirmDelete } from '../../ui/ConfirmDelete';
import { useToast } from '../../ui/Toast';
import { useDealImpact, useDeleteDeal } from './api';

type Props = {
  target: { id: number; name: string } | null;
  onClose: () => void;
  onDeleted?: () => void;
};

export function DeleteDeal({ target, onClose, onDeleted }: Props) {
  const impact = useDealImpact(target?.id);
  const remove = useDeleteDeal();
  const toast = useToast();
  return (
    <ConfirmDelete
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      name={target?.name ?? ''}
      kind="deal"
      impact={
        impact.data && {
          kept: [],
          deleted: [
            impact.data.activities
              ? `${plural(impact.data.activities, 'activity', 'activities')} will be deleted`
              : '',
            impact.data.stage_changes
              ? `${plural(impact.data.stage_changes, 'stage change')} will be deleted`
              : '',
          ],
        }
      }
      onConfirm={async () => {
        await remove.mutateAsync(target!.id);
        toast('Deal deleted');
        onDeleted?.();
      }}
    />
  );
}
