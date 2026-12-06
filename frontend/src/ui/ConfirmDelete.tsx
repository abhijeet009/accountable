// Delete confirmation (FR-25): names the record, says it can't be undone, and lists what happens
// to linked records with counts. The confirm button names the action.
import * as RD from '@radix-ui/react-dialog';
import { useState } from 'react';
import { useReturnFocus } from './Dialog';
import { Icon } from './Icon';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  kind: 'organization' | 'contact' | 'deal' | 'activity';
  /** Lines such as "7 contacts will have no organization". Undefined while loading. */
  impact?: { kept: string[]; deleted: string[] };
  onConfirm: () => Promise<void> | void;
};

export function ConfirmDelete({ open, onOpenChange, name, kind, impact, onConfirm }: Props) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const confirm = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const onCloseAutoFocus = useReturnFocus(open);
  const kept = impact?.kept.filter(Boolean) ?? [];
  const deleted = impact?.deleted.filter(Boolean) ?? [];
  return (
    <RD.Root open={open} onOpenChange={onOpenChange}>
      <RD.Portal>
        <RD.Overlay className="scrim" />
        <RD.Content className="modal narrow" role="alertdialog" onCloseAutoFocus={onCloseAutoFocus}>
          <div className="modal-head">
            <RD.Title>Delete {name}?</RD.Title>
            <RD.Close className="icon-btn" aria-label="Close">
              <Icon name="close" />
            </RD.Close>
          </div>
          <RD.Description asChild>
            <div className="modal-body">
              <p>This can’t be undone.</p>
              {kept.length > 0 && (
                <div className="callout">
                  <Icon name="link" />
                  <div>
                    <b>Linked records are kept</b>
                    <ul>
                      {kept.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
              {deleted.length > 0 && (
                <div className="callout" style={{ background: 'var(--raspberry-tint)' }}>
                  <Icon name="alert" />
                  <div>
                    <b>Also deleted</b>
                    <ul>
                      {deleted.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
              {failed && (
                <p className="form-error" role="alert">
                  The delete didn’t go through. Try again.
                </p>
              )}
            </div>
          </RD.Description>
          <div className="modal-foot">
            <RD.Close className="btn btn-ghost">Cancel</RD.Close>
            <button
              type="button"
              className="btn btn-danger"
              onClick={confirm}
              disabled={busy || !impact}
            >
              <Icon name="trash" />
              Delete {kind}
            </button>
          </div>
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  );
}
