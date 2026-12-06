import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockApi } from '../../test-utils';
import { searchOrganizations } from './api';

afterEach(() => vi.unstubAllGlobals());

describe('organization api', () => {
  it('FR-23 searches organizations for a picker, with the industry as the second line', async () => {
    const fetchMock = mockApi({
      'GET /organizations': ({ url }: { url: URL }) => ({
        items: [
          {
            id: 4,
            name: `Kestrel ${url.searchParams.get('q')}`,
            website: null,
            industry: 'Logistics',
            notes: null,
            created_at: '2026-01-01T00:00:00',
            contact_count: 0,
            open_deal_count: 0,
            open_value: 0,
          },
        ],
        total: 1,
        page: 1,
        page_size: 20,
      }),
    });

    await expect(searchOrganizations('air')).resolves.toEqual([
      { id: 4, name: 'Kestrel air', sub: 'Logistics' },
    ]);
    expect(String(fetchMock.mock.calls[0]![0])).toContain('page_size=20');
  });
});
