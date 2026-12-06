// `N` opens the new deal form on screens that have no New deal button of their own (FR-5).
import { useState } from 'react';
import { useShortcut } from '../../ui/Shortcuts';
import { DealForm } from './DealForm';

export function NewDealShortcut() {
  const [open, setOpen] = useState(false);
  useShortcut('n', () => setOpen(true));
  return <DealForm open={open} onOpenChange={setOpen} />;
}
