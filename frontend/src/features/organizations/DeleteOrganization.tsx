import { plural } from '../../lib/format';
import { ConfirmDelete } from '../../ui/ConfirmDelete';
import { useToast } from '../../ui/Toast';
import { useDeleteOrganization, useOrganizationImpact } from './api';

type Props = {
  target: { id: number; name: string } | null;
  onClose: () => void;
  onDeleted?: () => void;
};

export function DeleteOrganization({ target, onClose, onDeleted }: Props) {
  const impact = useOrganizationImpact(target?.id);
  const remove = useDeleteOrganization();
  const toast = useToast();
  return (
    <ConfirmDelete
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      name={target?.name ?? ''}
      kind="organization"
      impact={
        impact.data && {
          kept: [
            impact.data.contacts
              ? `${plural(impact.data.contacts, 'contact')} will have no organization`
              : '',
            impact.data.deals
              ? `${plural(impact.data.deals, 'deal')} will have no organization`
              : '',
          ],
          deleted: [],
        }
      }
      onConfirm={async () => {
        await remove.mutateAsync(target!.id);
        toast('Organization deleted');
        onDeleted?.();
      }}
    />
  );
}
