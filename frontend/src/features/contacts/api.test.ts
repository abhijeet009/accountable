import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockApi } from '../../test-utils';
import { searchContacts } from './api';

afterEach(() => vi.unstubAllGlobals());

const priya = {
  id: 7,
  name: 'Priya Shah',
  email: null,
  phone: null,
  job_title: null,
  organization_id: 1,
  organization_name: 'Kestrel Air',
  status: 'lead',
  created_at: '2026-01-01T00:00:00',
};

describe('contact api', () => {
  it('FR-23 asks for the organization’s contacts first and shows their organization', async () => {
    const fetchMock = mockApi({ 'GET /contact-options': [priya] });

    await expect(searchContacts('pri', 1)).resolves.toEqual([
      { id: 7, name: 'Priya Shah', sub: 'Kestrel Air' },
    ]);
    expect(String(fetchMock.mock.calls[0]![0])).toBe(
      '/api/contact-options?q=pri&organization_id=1',
    );
  });

  it('FR-23 searches every contact when no organization is chosen', async () => {
    const fetchMock = mockApi({ 'GET /contact-options': [] });

    await expect(searchContacts('pri', null)).resolves.toEqual([]);
    expect(String(fetchMock.mock.calls[0]![0])).toBe('/api/contact-options?q=pri');
  });
});
