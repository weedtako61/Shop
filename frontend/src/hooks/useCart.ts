import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/endpoints';
import type { Cart } from '../api/types';

export function useCart() {
  const queryClient = useQueryClient();
  const query = useQuery<Cart>({ queryKey: ['cart'], queryFn: api.cart, staleTime: 15_000, retry: 1 });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['cart'] });
  const addMutation = useMutation({ mutationFn: ({ id, quantity }: { id: number; quantity: number }) => api.addCart(id, quantity), onSuccess: (cart) => queryClient.setQueryData(['cart'], cart), onError: refresh });
  const patchMutation = useMutation({ mutationFn: ({ id, quantity }: { id: number; quantity: number }) => api.patchCart(id, quantity), onSuccess: (cart) => queryClient.setQueryData(['cart'], cart), onError: refresh });
  const deleteMutation = useMutation({ mutationFn: (id: number) => api.deleteCart(id), onSuccess: (cart) => queryClient.setQueryData(['cart'], cart), onError: refresh });
  return {
    cart: query.data,
    isLoading: query.isLoading,
    add: (id: number, quantity = 1) => addMutation.mutateAsync({ id, quantity }),
    change: (id: number, quantity: number) => patchMutation.mutateAsync({ id, quantity }),
    remove: (id: number) => deleteMutation.mutateAsync(id),
    isPending: addMutation.isPending || patchMutation.isPending || deleteMutation.isPending,
    error: query.error
  };
}
