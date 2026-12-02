import { useInfiniteQuery } from '@tanstack/react-query';
import { api } from '../api/endpoints';
import type { ProductParams } from '../api/types';
import { PAGE_SIZE } from '../lib/constants';

export function useProducts(params: Omit<ProductParams, 'limit' | 'offset'>) {
  return useInfiniteQuery({
    queryKey: ['products', params],
    queryFn: ({ pageParam }) => api.products({ ...params, limit: PAGE_SIZE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.offset + lastPage.items.length < lastPage.total ? lastPage.offset + lastPage.limit : undefined,
    staleTime: 60_000,
    placeholderData: (previous) => previous
  });
}
