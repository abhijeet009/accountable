// A dialog over the current screen (FR-20). Radix moves focus in, traps it, closes on Esc,
// and returns focus to the element that opened it.
import * as RD from '@radix-ui/react-dialog';
import { useState, type ReactNode } from 'react';
import { Icon } from './Icon';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  narrow?: boolean;
  role?: 'dialog' | 'alertdialog';
};

/**
 * Remembers what had focus when a dialog opened and puts focus back there when it closes (FR-20).
 * Radix does this only for its own Trigger, and our dialogs are opened from many places.
 */
export function useReturnFocus(open: boolean) {
  const [returnTo, setReturnTo] = useState<HTMLElement | null>(null);
  const [wasOpen, setWasOpen] = useState(false);
  // Captured during the render that opens the dialog, before Radix moves focus into it.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open && typeof document !== 'undefined') {
      setReturnTo(document.activeElement as HTMLElement | null);
    }
  }
  return (event: Event) => {
    if (returnTo && returnTo.isConnected && returnTo !== document.body) {
      event.preventDefault();
      returnTo.focus();
    }
  };
}

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  narrow,
  role = 'dialog',
}: Props) {
  const onCloseAutoFocus = useReturnFocus(open);
  return (
    <RD.Root open={open} onOpenChange={onOpenChange}>
      <RD.Portal>
        <RD.Overlay className="scrim" />
        <RD.Content
          className={narrow ? 'modal narrow' : 'modal'}
          role={role}
          onCloseAutoFocus={onCloseAutoFocus}
          onOpenAutoFocus={(e) => {
            // Start in the first field of a form, rather than on the Close button.
            const first = (e.currentTarget as HTMLElement).querySelector<HTMLElement>(
              'form input, form textarea, form select, form button',
            );
            if (first) {
              e.preventDefault();
              first.focus();
            }
          }}
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <div className="modal-head">
            <div>
              <RD.Title>{title}</RD.Title>
              {description ? <RD.Description>{description}</RD.Description> : null}
            </div>
            <RD.Close className="icon-btn" aria-label="Close">
              <Icon name="close" />
            </RD.Close>
          </div>
          {children}
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  );
}
