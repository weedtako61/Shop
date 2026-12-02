import { request } from './client';
import type { Cart, Order, OrderPayload, ProductDetail, ProductList, ProductParams, PublicOrder, Category } from './types';
import { mockAddCart, mockClearCart, mockCreateOrder, mockDeleteCart, mockGetCart, mockGetCategories, mockGetProduct, mockGetProducts, mockPatchCart, mockTrackOrder } from '../mocks/api';

const useMock = import.meta.env.VITE_USE_MOCK === 'true';
const query = (params: ProductParams): string => {
  const search = new URLSearchParams();
  if (params.section) search.set('section', params.section);
  if (params.category) search.set('category', params.category);
  if (params.search) search.set('search', params.search);
  if (params.ids?.length) search.set('ids', params.ids.join(','));
  search.set('sort', params.sort);
  search.set('limit', String(params.limit));
  search.set('offset', String(params.offset));
  return search.toString();
};
export const api = {
  categories: (): Promise<Category[]> => useMock ? mockGetCategories() : request<Category[]>('/categories'),
  products: (params: ProductParams): Promise<ProductList> => useMock ? mockGetProducts(params) : request<ProductList>(`/products?${query(params)}`),
  product: (slug: string): Promise<ProductDetail> => useMock ? mockGetProduct(slug) : request<ProductDetail>(`/products/${encodeURIComponent(slug)}`),
  cart: (): Promise<Cart> => useMock ? mockGetCart() : request<Cart>('/cart'),
  addCart: (productId: number, quantity: number): Promise<Cart> => useMock ? mockAddCart(productId, quantity) : request<Cart>('/cart/items', { method: 'POST', body: JSON.stringify({ product_id: productId, quantity }) }),
  patchCart: (productId: number, quantity: number): Promise<Cart> => useMock ? mockPatchCart(productId, quantity) : request<Cart>(`/cart/items/${productId}`, { method: 'PATCH', body: JSON.stringify({ quantity }) }),
  deleteCart: (productId: number): Promise<Cart> => useMock ? mockDeleteCart(productId) : request<Cart>(`/cart/items/${productId}`, { method: 'DELETE' }),
  clearCart: (): Promise<Cart> => useMock ? mockClearCart() : request<Cart>('/cart', { method: 'DELETE' }),
  createOrder: (payload: OrderPayload, key: string): Promise<Order> => useMock ? mockCreateOrder(payload, key) : request<Order>('/orders', { method: 'POST', headers: { 'Idempotency-Key': key }, body: JSON.stringify(payload) }),
  trackOrder: (number: string, last4: string): Promise<PublicOrder> => useMock ? mockTrackOrder(number, last4) : request<PublicOrder>(`/orders/${encodeURIComponent(number)}?phone_last4=${encodeURIComponent(last4)}`)
};
