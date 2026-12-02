import { useQuery } from '@tanstack/react-query';
import { adminApi, type ProductFilters } from '../api/adminEndpoints';

export function useAdminProducts(filters: ProductFilters) {
  return useQuery({
    queryKey: ['admin', 'products', filters],
    queryFn: ({ signal }) => adminApi.products(filters, signal),
    placeholderData: (previous) => previous,
  });
}
