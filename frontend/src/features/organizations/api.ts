import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  api,
  refreshAfterDelete,
  type Organization,
  type OrganizationRow,
  type Page,
} from '../../lib/api';
import type { TableParams } from '../../ui/DataTable';

export function useOrganizations(params: TableParams) {
  return useQuery({
    queryKey: ['organizations', params],
    queryFn: () => api<Page<OrganizationRow>>('/organizations', { query: { ...params } }),
    placeholderData: keepPreviousData,
  });
}

export function useOrganization(id: number) {
  return useQuery({
    queryKey: ['organization', id],
    queryFn: () => api<Organization>(`/organizations/${id}`),
    retry: false,
  });
}

export const searchOrganizations = (q: string) =>
  api<Page<OrganizationRow>>('/organizations', { query: { q, page_size: 20 } }).then((p) =>
    p.items.map((o) => ({ id: o.id, name: o.name, sub: o.industry })),
  );

export function useSaveOrganization() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: unknown }) =>
      id
        ? api<Organization>(`/organizations/${id}`, { method: 'PATCH', body })
        : api<Organization>('/organizations', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useOrganizationImpact(id: number | undefined) {
  return useQuery({
    queryKey: ['organization-impact', id],
    queryFn: () => api<{ contacts: number; deals: number }>(`/organizations/${id}/delete-impact`),
    enabled: id !== undefined,
    staleTime: 0,
  });
}

export function useDeleteOrganization() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/organizations/${id}`, { method: 'DELETE' }),
    onSuccess: (_d, id) => refreshAfterDelete(qc, 'organization', id),
  });
}
