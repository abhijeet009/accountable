// The 64px icon sidebar (FR-1): the product mark, icon links with names and tooltips,
// and the dark mode toggle and keyboard shortcuts item at the bottom (FR-5).
import * as Tooltip from '@radix-ui/react-tooltip';
import { useState, type ReactElement } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Icon, type IconName } from './Icon';
import { ShortcutsDialog } from './Shortcuts';
import { useTheme } from './Theme';

const NAV: [IconName, string, string][] = [
  ['dashboard', 'Dashboard', '/'],
  ['orgs', 'Organizations', '/organizations'],
  ['contacts', 'Contacts', '/contacts'],
  ['deals', 'Deals', '/deals'],
  ['pipeline', 'Pipeline', '/pipeline'],
];

function Tip({ label, children }: { label: string; children: ReactElement }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="tooltip" side="right" sideOffset={8}>
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const dark = theme === 'dark';
  return (
    <Tip label="Dark mode">
      <button
        type="button"
        aria-label="Dark mode"
        aria-pressed={dark}
        onClick={() => setTheme(dark ? 'light' : 'dark')}
      >
        <Icon name={dark ? 'sun' : 'moon'} />
      </button>
    </Tip>
  );
}

export function Sidebar() {
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  return (
    <aside className="sidebar">
      <Link className="brand" to="/" aria-label="Accountable, go to the dashboard">
        <span className="brand-mark" aria-hidden="true">
          A
        </span>
      </Link>
      <nav className="nav" aria-label="Main">
        {NAV.map(([icon, label, to]) => (
          <Tip key={to} label={label}>
            <NavLink to={to} end={to === '/'} aria-label={label}>
              <Icon name={icon} />
            </NavLink>
          </Tip>
        ))}
      </nav>
      <div className="sidebar-foot">
        <ThemeToggle />
        <Tip label="Keyboard shortcuts">
          <button
            type="button"
            aria-label="Keyboard shortcuts"
            onClick={() => setShortcutsOpen(true)}
          >
            <Icon name="keyboard" />
          </button>
        </Tip>
      </div>
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
    </aside>
  );
}
