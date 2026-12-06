import { useQuery } from '@tanstack/react-query';
import { api, type Dashboard } from '../../lib/api';

/** Recalculated from the current data on every visit (FR-67). */
export function useDashboard() {
  return useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api<Dashboard>('/dashboard'),
    refetchOnMount: 'always',
  });
}
