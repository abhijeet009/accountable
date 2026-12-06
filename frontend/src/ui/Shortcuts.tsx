// Keyboard shortcuts (FR-5): `/` search, `N` new deal, `L` log activity, `M` move a card.
// Ignored while typing in a field or while a dialog is open, and they can be turned off (WCAG 2.1.4).
import * as Switch from '@radix-ui/react-switch';
import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useState,
  type ReactNode,
} from 'react';
import { Dialog } from './Dialog';

const STORAGE_KEY = 'accountable.shortcuts';

type ShortcutsContext = { enabled: boolean; setEnabled: (on: boolean) => void };
const Context = createContext<ShortcutsContext>({ enabled: true, setEnabled: () => {} });

function readStored(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function ShortcutsProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabledState] = useState(readStored);
  const setEnabled = (on: boolean) => {
    setEnabledState(on);
    try {
      localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
    } catch {
      // Storage can be unavailable; the switch still works for this visit.
    }
  };
  return <Context.Provider value={{ enabled, setEnabled }}>{children}</Context.Provider>;
}

export const useShortcutsEnabled = () => useContext(Context);

export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return (
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
    target.getAttribute('role') === 'combobox'
  );
}

/** Calls handler when `key` is pressed, unless typing, a dialog is open, or shortcuts are off. */
export function useShortcut(key: string, handler: (event: KeyboardEvent) => void, active = true) {
  const { enabled } = useShortcutsEnabled();
  const onShortcut = useEffectEvent(handler);
  useEffect(() => {
    if (!enabled || !active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      if (event.key.toLowerCase() !== key.toLowerCase()) return;
      if (isTyping(event.target)) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
      event.preventDefault();
      onShortcut(event);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [key, enabled, active]);
}

export const SHORTCUTS: [string, string][] = [
  ['/', 'Search'],
  ['N', 'New deal'],
  ['L', 'Log an activity on the record you are viewing'],
  ['M', 'Move the focused pipeline card to another stage'],
  ['Space', 'Pick up or drop the focused pipeline card'],
];

export function ShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { enabled, setEnabled } = useShortcutsEnabled();
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Keyboard shortcuts"
      narrow
      description="Single-key shortcuts work when you are not typing in a field."
    >
      <div className="modal-body">
        <dl className="shortcut-list">
          {SHORTCUTS.map(([k, label]) => (
            <div key={k} style={{ display: 'contents' }}>
              <dt>
                <kbd>{k}</kbd>
              </dt>
              <dd>{label}</dd>
            </div>
          ))}
        </dl>
        <div className="row">
          <Switch.Root
            id="shortcuts-switch"
            className="switch"
            checked={enabled}
            onCheckedChange={setEnabled}
          >
            <Switch.Thumb className="switch-thumb" />
          </Switch.Root>
          <label htmlFor="shortcuts-switch">Use keyboard shortcuts</label>
        </div>
      </div>
      <div className="modal-foot">
        <button className="btn" type="button" onClick={() => onOpenChange(false)}>
          Close
        </button>
      </div>
    </Dialog>
  );
}
