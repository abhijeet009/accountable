import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiReply, mockApi } from '../test-utils';
import { api, ApiError, isNotFound, refreshAfterDelete, withQuery } from './api';

type FakeRequest = { url: URL; body: unknown };

afterEach(() => vi.unstubAllGlobals());

describe('withQuery', () => {
  it('leaves the path alone without a query', () => {
    expect(withQuery('/contacts')).toBe('/contacts');
  });

  it('adds only the values that are set', () => {
    expect(withQuery('/contacts', { q: 'ada', page: 2, sort: '', dir: null, org: undefined })).toBe(
      '/contacts?q=ada&page=2',
    );
  });

  it('leaves the path alone when every value is empty', () => {
    expect(withQuery('/contacts', { q: '' })).toBe('/contacts');
  });
});

describe('api', () => {
  it('GETs JSON from /api with the query string', async () => {
    const fetchMock = mockApi({
      'GET /contacts': ({ url }: FakeRequest) => ({ q: url.searchParams.get('q') }),
    });
    await expect(api('/contacts', { query: { q: 'ada' } })).resolves.toEqual({ q: 'ada' });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/contacts?q=ada',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('sends a JSON body with its content type', async () => {
    const fetchMock = mockApi({
      'POST /contacts': ({ body }: FakeRequest) => ({ received: body }),
    });
    await expect(api('/contacts', { method: 'POST', body: { name: 'Ada' } })).resolves.toEqual({
      received: { name: 'Ada' },
    });
    const init = fetchMock.mock.calls[0]![1]!;
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
  });

  it('returns nothing for a 204 reply', async () => {
    mockApi({ 'DELETE /contacts/1': undefined });
    await expect(api('/contacts/1', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it('FR-21 turns a 422 with field errors into an ApiError per field', async () => {
    mockApi({ 'POST /contacts': apiReply(422, { errors: { name: 'Enter a name.' } }) });
    const error = await api('/contacts', { method: 'POST', body: {} }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 422,
      message: 'Check the highlighted fields.',
      fieldErrors: { name: 'Enter a name.' },
    });
  });

  it('reports a missing record as not found', async () => {
    mockApi({});
    const error = await api('/contacts/9').catch((e: unknown) => e);
    expect(isNotFound(error)).toBe(true);
    expect(error).toMatchObject({ message: 'Not found' });
  });

  it('gives a general message for other failures, even without a JSON body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('oops', { status: 500 })),
    );
    await expect(api('/contacts')).rejects.toMatchObject({
      status: 500,
      message: 'Something went wrong. Try again.',
    });
  });

  it('gives the general message for a 422 without field errors', async () => {
    mockApi({ 'POST /contacts': apiReply(422, { detail: 'bad' }) });
    await expect(api('/contacts', { method: 'POST', body: {} })).rejects.toMatchObject({
      status: 422,
      message: 'Something went wrong. Try again.',
    });
  });
});

describe('isNotFound', () => {
  it('is false for other errors', () => {
    expect(isNotFound(new ApiError(500, 'x'))).toBe(false);
    expect(isNotFound(new Error('x'))).toBe(false);
  });
});

describe('refreshAfterDelete', () => {
  function cacheWith(keys: unknown[][]) {
    const qc = new QueryClient();
    keys.forEach((key) => qc.setQueryData(key, 'data'));
    return qc;
  }
  const cachedKeys = (qc: QueryClient) =>
    qc
      .getQueryCache()
      .getAll()
      .map((q) => q.queryKey);

  it('drops the deleted record, its impact and timeline, and keeps the rest', async () => {
    const qc = cacheWith([
      ['contact', 7],
      ['contact', 8],
      ['contact-impact', 7],
      ['timeline', { contact_id: 7 }],
      ['timeline', { contact_id: 8 }],
      ['contacts', { page: 1 }],
      ['dashboard'],
    ]);
    await refreshAfterDelete(qc, 'contact', 7);
    expect(cachedKeys(qc)).toEqual([
      ['contact', 8],
      ['timeline', { contact_id: 8 }],
      ['contacts', { page: 1 }],
      ['dashboard'],
    ]);
  });

  it('marks the remaining queries stale so they reload', async () => {
    const qc = cacheWith([['contacts'], ['deal', 3]]);
    await refreshAfterDelete(qc, 'deal', 3);
    expect(qc.getQueryState(['contacts'])?.isInvalidated).toBe(true);
  });
});
