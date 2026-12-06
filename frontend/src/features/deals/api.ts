import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, refreshAfterDelete, type Deal, type DealPage } from '../../lib/api';
import type { TableParams } from '../../ui/DataTable';

export function useDeals(
  params: TableParams & { organization_id?: number; contact_id?: number; page_size?: number },
) {
  return useQuery({
    queryKey: ['deals', params],
    queryFn: () => api<DealPage>('/deals', { query: { ...params } }),
    placeholderData: keepPreviousData,
  });
}

export function useDeal(id: number) {
  return useQuery({
    queryKey: ['deal', id],
    queryFn: () => api<Deal>(`/deals/${id}`),
    retry: false,
  });
}

export function useSaveDeal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: unknown }) =>
      id
        ? api<Deal>(`/deals/${id}`, { method: 'PATCH', body })
        : api<Deal>('/deals', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useDealImpact(id: number | undefined) {
  return useQuery({
    queryKey: ['deal-impact', id],
    queryFn: () => api<{ activities: number; stage_changes: number }>(`/deals/${id}/delete-impact`),
    enabled: id !== undefined,
    staleTime: 0,
  });
}

export function useDeleteDeal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/deals/${id}`, { method: 'DELETE' }),
    onSuccess: (_d, id) => refreshAfterDelete(qc, 'deal', id),
  });
}
