// A small typed fetch client. A 422 response becomes an ApiError with a message for each field.
import type { QueryClient } from '@tanstack/react-query';
import type { components } from './api-types';

export type Schemas = components['schemas'];
export type Organization = Schemas['OrganizationDetail'];
export type OrganizationRow = Schemas['OrganizationRow'];
export type Contact = Schemas['Contact'];
export type ContactPage = Schemas['ContactPage'];
export type Deal = Schemas['Deal'];
export type DealPage = Schemas['DealPage'];
export type Stage = Deal['stage'];
export type Activity = Schemas['Activity'];
export type TimelineItem = Schemas['TimelineItem'];
export type Pipeline = Schemas['Pipeline'];
export type PipelineColumn = Schemas['Column'];
export type Card = Schemas['Card'];
export type MoveResult = Schemas['MoveResult'];
export type Dashboard = Schemas['Dashboard'];
export type Feed = Schemas['Feed'];
export type FeedItem = Schemas['FeedItem'];
export type Page<T> = { items: T[]; total: number; page: number; page_size: number };

export class ApiError extends Error {
  status: number;
  fieldErrors: Record<string, string>;

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

type Query = Record<string, string | number | null | undefined>;

export function withQuery(path: string, query?: Query): string {
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; query?: Query } = {},
): Promise<T> {
  const res = await fetch(withQuery(`/api${path}`, options.query), {
    method: options.method ?? 'GET',
    headers: options.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 422 && data?.errors) {
      throw new ApiError(422, 'Check the highlighted fields.', data.errors);
    }
    if (res.status === 404) throw new ApiError(404, 'Not found');
    throw new ApiError(res.status, 'Something went wrong. Try again.');
  }
  return data as T;
}

export const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404;

/**
 * After a delete, refresh every list and the dashboard, but not the deleted record's own page,
 * delete impact or timeline, which would now be "not found".
 */
export function refreshAfterDelete(
  qc: QueryClient,
  kind: 'organization' | 'contact' | 'deal',
  id: number,
) {
  const gone = (key: readonly unknown[]) => {
    const [first, second] = key;
    if (String(first).endsWith('-impact')) return true;
    if (first === kind && second === id) return true;
    if (first === 'timeline' && (second as Record<string, number>)?.[`${kind}_id`] === id)
      return true;
    return false;
  };
  qc.removeQueries({ predicate: (q) => gone(q.queryKey) && !q.getObserversCount() });
  return qc.invalidateQueries({ predicate: (q) => !gone(q.queryKey) });
}
