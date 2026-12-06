import { plural } from '../../lib/format';
import { ConfirmDelete } from '../../ui/ConfirmDelete';
import { useToast } from '../../ui/Toast';
import { useContactImpact, useDeleteContact } from './api';

type Props = {
  target: { id: number; name: string } | null;
  onClose: () => void;
  onDeleted?: () => void;
};

export function DeleteContact({ target, onClose, onDeleted }: Props) {
  const impact = useContactImpact(target?.id);
  const remove = useDeleteContact();
  const toast = useToast();
  return (
    <ConfirmDelete
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      name={target?.name ?? ''}
      kind="contact"
      impact={
        impact.data && {
          kept: [
            impact.data.deals
              ? `${plural(impact.data.deals, 'deal')} will have no main contact`
              : '',
          ],
          deleted: [
            impact.data.activities
              ? `${plural(impact.data.activities, 'activity', 'activities')} will be deleted`
              : '',
          ],
        }
      }
      onConfirm={async () => {
        await remove.mutateAsync(target!.id);
        toast('Contact deleted');
        onDeleted?.();
      }}
    />
  );
}
