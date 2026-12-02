import { useQuery } from '@tanstack/react-query';
import { adminApi } from '../api/adminEndpoints';

export function useAdminStats(days: 7 | 14 | 30) {
  return useQuery({
    queryKey: ['admin', 'stats', days],
    queryFn: ({ signal }) => adminApi.stats(days, signal),
    staleTime: 30_000,
  });
}
