import { useQuery } from '@tanstack/react-query';
import { adminApi, type OrderFilters } from '../api/adminEndpoints';

export function useAdminOrders(filters: OrderFilters) {
  return useQuery({
    queryKey: ['admin', 'orders', filters],
    queryFn: ({ signal }) => adminApi.orders(filters, signal),
    placeholderData: (previous) => previous,
    refetchInterval: () => document.visibilityState === 'visible' ? 30_000 : false,
    refetchIntervalInBackground: false,
  });
}
