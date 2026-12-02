import { adminRequest, downloadAdminCsv } from './adminClient';
import type {
  AdminOrder, AdminOrderPage, AdminProduct, AdminProductPage, AdminStats, ProductPayload,
} from './adminTypes';

export interface ProductFilters {
  search?: string;
  category?: string;
  is_active?: boolean;
  sort?: 'new' | 'title' | 'price_asc' | 'price_desc' | 'stock_asc' | 'sales_desc';
  limit?: number;
  offset?: number;
}

export interface OrderFilters {
  search?: string;
  status?: string;
  date_from?: string;
  date_to?: string;
  limit?: number;
  offset?: number;
}

function buildQuery(values: Record<string, string | number | boolean | undefined>): string {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== '') params.set(key, String(value));
  });
  const query = params.toString();
  return query ? `?${query}` : '';
}

export const adminApi = {
  stats: (days: 7 | 14 | 30, signal?: AbortSignal) =>
    adminRequest<AdminStats>(`/admin/stats?days=${days}`, { signal }),
  products: (filters: ProductFilters, signal?: AbortSignal) =>
    adminRequest<AdminProductPage>(`/admin/products${buildQuery(filters)}`, { signal }),
  product: (id: number, signal?: AbortSignal) =>
    adminRequest<AdminProduct>(`/admin/products/${id}`, { signal }),
  createProduct: (payload: ProductPayload) =>
    adminRequest<AdminProduct>('/admin/products', { method: 'POST', body: JSON.stringify(payload) }),
  patchProduct: (id: number, payload: Partial<ProductPayload>) =>
    adminRequest<AdminProduct>(`/admin/products/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  orders: (filters: OrderFilters, signal?: AbortSignal) =>
    adminRequest<AdminOrderPage>(`/admin/orders${buildQuery(filters)}`, { signal }),
  order: (id: number, signal?: AbortSignal) =>
    adminRequest<AdminOrder>(`/admin/orders/${id}`, { signal }),
  changeOrderStatus: (id: number, status: string) =>
    adminRequest<AdminOrder>(`/admin/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  exportOrders: (filters: Omit<OrderFilters, 'limit' | 'offset'>) =>
    downloadAdminCsv(`/admin/orders/export.csv${buildQuery(filters)}`),
};
