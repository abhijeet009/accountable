// Shared helpers for component tests: render inside the app's providers and fake the JSON API.
import * as Tooltip from '@radix-ui/react-tooltip';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { vi } from 'vitest';
import { ShortcutsProvider } from './ui/Shortcuts';
import { ThemeProvider } from './ui/Theme';
import { ToastProvider } from './ui/Toast';

type Route = { path: string; element: ReactElement };

/** Renders the given routes at `url` with the same providers as the app; returns the router too. */
export function renderRoutes(routes: Route[], url = routes[0].path) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter([...routes, { path: '*', element: <p>Elsewhere</p> }], {
    initialEntries: [url],
  });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ShortcutsProvider>
          <ToastProvider>
            <Tooltip.Provider>
              <RouterProvider router={router} />
            </Tooltip.Provider>
          </ToastProvider>
        </ShortcutsProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
  return { ...view, router, queryClient };
}

/** Renders one element at `url` (default "/") inside the app's providers. */
export function renderWithApp(element: ReactElement, url = '/') {
  return renderRoutes([{ path: url.split('?')[0], element }], url);
}

type Reply = unknown | ((request: { method: string; url: URL; body: unknown }) => unknown);
type Handlers = Record<string, Reply>;

/**
 * Replaces fetch with a fake API. Keys are "METHOD /path" (without /api and the query string).
 * A handler's value is the JSON reply, or a function of the request returning it.
 * Return `{ status, body }` via `apiReply` for a non-200 answer. Unmatched requests reply 404.
 */
export function mockApi(handlers: Handlers) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const method = init?.method ?? 'GET';
    const key = `${method} ${url.pathname.replace(/^\/api/, '')}`;
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (!(key in handlers)) return jsonResponse(404, { detail: 'Not found' });
    const handler = handlers[key];
    const reply = typeof handler === 'function' ? handler({ method, url, body }) : handler;
    if (reply instanceof ApiReply) return jsonResponse(reply.status, reply.body);
    return reply === undefined ? new Response(null, { status: 204 }) : jsonResponse(200, reply);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

class ApiReply {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {}
}

export const apiReply = (status: number, body: unknown = null) => new ApiReply(status, body);

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
