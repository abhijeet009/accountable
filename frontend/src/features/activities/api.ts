import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Activity, type Feed, type TimelineItem } from '../../lib/api';

export type TimelineFor = { contact_id: number } | { deal_id: number };

export function useTimeline(target: TimelineFor) {
  return useQuery({
    queryKey: ['timeline', target],
    queryFn: () => api<TimelineItem[]>('/timeline', { query: target }),
  });
}

export function useSaveActivity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: unknown }) =>
      id
        ? api<Activity>(`/activities/${id}`, { method: 'PATCH', body })
        : api<Activity>('/activities', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useDeleteActivity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/activities/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries(),
  });
}

/** Recent activity, 10 at a time, older pages loaded by "View all" (FR-65). */
export function useFeed(enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ['feed'],
    queryFn: ({ pageParam }) =>
      api<Feed>('/activity-feed', {
        query: { limit: 20, before: pageParam?.before, before_key: pageParam?.tie },
      }),
    initialPageParam: null as { before: string; tie: string } | null,
    // The time and key of the last item, so items that share a time aren't skipped.
    getNextPageParam: (last) =>
      last.next_before && last.next_key
        ? { before: last.next_before, tie: last.next_key }
        : undefined,
    enabled,
  });
}
