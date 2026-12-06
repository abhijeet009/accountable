// A short confirmation after a save (FR-22), shown for 4 seconds, and error messages.
import * as RT from '@radix-ui/react-toast';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Icon } from './Icon';

type Toast = { id: number; message: string; kind: 'ok' | 'error' };
const Context = createContext<(message: string, kind?: Toast['kind']) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const show = useCallback((message: string, kind: Toast['kind'] = 'ok') => {
    setToasts((list) => [...list, { id: Date.now() + Math.random(), message, kind }]);
  }, []);
  return (
    <RT.Provider duration={4000} label="Notification">
      <Context.Provider value={show}>{children}</Context.Provider>
      {toasts.map((t) => (
        <RT.Root
          key={t.id}
          className={`toast ${t.kind === 'error' ? 'error' : ''}`}
          type={t.kind === 'error' ? 'foreground' : 'background'}
          onOpenChange={(open) => {
            if (!open) setToasts((list) => list.filter((x) => x.id !== t.id));
          }}
        >
          <Icon name={t.kind === 'error' ? 'alert' : 'check'} />
          <RT.Description>{t.message}</RT.Description>
        </RT.Root>
      ))}
      <RT.Viewport className="toast-viewport" />
    </RT.Provider>
  );
}

export const useToast = () => useContext(Context);
