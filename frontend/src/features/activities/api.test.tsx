import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import type { Feed, FeedItem } from '../../lib/api';
import { mockApi } from '../../test-utils';
import { useFeed } from './api';

function feedItem(key: string): FeedItem {
  return { key, kind: 'note', at: '2026-11-29T10:00:00', description: key };
}

function withQueryClient({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('useFeed', () => {
  it('FR-65 loads older pages from the time and key of the last item', async () => {
    const firstPage: Feed = {
      items: [feedItem('a-1')],
      next_before: '2026-11-29T10:00:00',
      next_key: 'a-1',
    };
    const lastPage: Feed = { items: [feedItem('a-2')], next_before: null, next_key: null };
    const fetchMock = mockApi({
      'GET /activity-feed': ({ url }: { url: URL }) =>
        url.searchParams.get('before') ? lastPage : firstPage,
    });

    const { result } = renderHook(() => useFeed(true), { wrapper: withQueryClient });
    await waitFor(() => expect(result.current.hasNextPage).toBe(true));

    await act(() => result.current.fetchNextPage());

    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));
    expect(result.current.hasNextPage).toBe(false);
    const olderRequest = new URL(String(fetchMock.mock.calls[1][0]), 'http://localhost');
    expect(olderRequest.searchParams.get('before')).toBe('2026-11-29T10:00:00');
    expect(olderRequest.searchParams.get('before_key')).toBe('a-1');
  });

  it('asks for nothing while it is turned off', () => {
    const fetchMock = mockApi({});
    renderHook(() => useFeed(false), { wrapper: withQueryClient });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
