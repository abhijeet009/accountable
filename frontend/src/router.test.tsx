import * as Tooltip from '@radix-ui/react-tooltip';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import {
  createMemoryRouter,
  matchRoutes,
  RouterProvider,
  type RouteObject,
} from 'react-router-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { routes } from './router';
import { ShortcutsProvider } from './ui/Shortcuts';
import { ToastProvider } from './ui/Toast';

beforeAll(() => {
  // jsdom has no scrolling; ScrollRestoration calls it on every navigation.
  vi.stubGlobal('scrollTo', () => {});
});

function renderApp(url: string) {
  const router = createMemoryRouter(routes, { initialEntries: [url] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ShortcutsProvider>
        <ToastProvider>
          <Tooltip.Provider>
            <RouterProvider router={router} />
          </Tooltip.Provider>
        </ToastProvider>
      </ShortcutsProvider>
    </QueryClientProvider>,
  );
}

const appRoutes: RouteObject[] = routes;
const pageFor = (url: string) => matchRoutes(appRoutes, url)?.at(-1)?.route.path;

describe('routes', () => {
  it('FR-2 every screen has its own URL', () => {
    expect(pageFor('/')).toBe('/');
    expect(pageFor('/organizations')).toBe('/organizations');
    expect(pageFor('/organizations/4')).toBe('/organizations/:id');
    expect(pageFor('/contacts')).toBe('/contacts');
    expect(pageFor('/contacts/4')).toBe('/contacts/:id');
    expect(pageFor('/deals')).toBe('/deals');
    expect(pageFor('/deals/4')).toBe('/deals/:id');
    expect(pageFor('/pipeline')).toBe('/pipeline');
  });

  it('FR-3 an unknown URL shows "Page not found" beside the sidebar', () => {
    renderApp('/no-such-page');
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the dashboard' })).toHaveAttribute('href', '/');
    expect(document.title).toBe('Page not found · Accountable');
  });
});
