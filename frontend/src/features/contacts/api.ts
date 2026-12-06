import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, refreshAfterDelete, type Contact, type ContactPage } from '../../lib/api';
import type { TableParams } from '../../ui/DataTable';

export function useContacts(
  params: TableParams & { status?: string; organization_id?: number; page_size?: number },
) {
  return useQuery({
    queryKey: ['contacts', params],
    queryFn: () => api<ContactPage>('/contacts', { query: { ...params } }),
    placeholderData: keepPreviousData,
  });
}

export function useContact(id: number) {
  return useQuery({
    queryKey: ['contact', id],
    queryFn: () => api<Contact>(`/contacts/${id}`),
    retry: false,
  });
}

/** Contacts for a picker; the organization's contacts come first (FR-23). */
export const searchContacts = (q: string, organizationId?: number | null) =>
  api<Contact[]>('/contact-options', {
    query: { q, organization_id: organizationId ?? undefined },
  }).then((list) => list.map((c) => ({ id: c.id, name: c.name, sub: c.organization_name })));

export function useSaveContact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: unknown }) =>
      id
        ? api<Contact>(`/contacts/${id}`, { method: 'PATCH', body })
        : api<Contact>('/contacts', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useContactImpact(id: number | undefined) {
  return useQuery({
    queryKey: ['contact-impact', id],
    queryFn: () => api<{ deals: number; activities: number }>(`/contacts/${id}/delete-impact`),
    enabled: id !== undefined,
    staleTime: 0,
  });
}

export function useDeleteContact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/contacts/${id}`, { method: 'DELETE' }),
    onSuccess: (_d, id) => refreshAfterDelete(qc, 'contact', id),
  });
}
