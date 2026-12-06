// Light or dark mode. Light is the default; the choice is kept in this browser only.
// index.html applies the saved mode before the first paint, so there is no flash of light.
import { createContext, useContext, useState, type ReactNode } from 'react';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'accountable.theme';

type ThemeContext = { theme: Theme; setTheme: (theme: Theme) => void };
const Context = createContext<ThemeContext>({ theme: 'light', setTheme: () => {} });

function readStored(): Theme {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState(() => {
    const stored = readStored();
    applyTheme(stored);
    return stored;
  });
  const setTheme = (next: Theme) => {
    setThemeState(next);
    applyTheme(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage can be unavailable; the mode still changes for this visit.
    }
  };
  return <Context.Provider value={{ theme, setTheme }}>{children}</Context.Provider>;
}

export const useTheme = () => useContext(Context);
