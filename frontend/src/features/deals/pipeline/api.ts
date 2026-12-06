import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type MoveResult, type Pipeline, type Stage } from '../../../lib/api';

export function usePipeline() {
  return useQuery({ queryKey: ['pipeline'], queryFn: () => api<Pipeline>('/pipeline') });
}

export function useMoveDeal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, stage, index }: { id: number; stage: Stage; index: number }) =>
      api<MoveResult>(`/deals/${id}/move`, { method: 'POST', body: { stage, index } }),
    onSettled: () => qc.invalidateQueries(),
  });
}
