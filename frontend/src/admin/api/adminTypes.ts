import type { OrderStatus } from '../../api/types';

export interface AdminCategory {
  id: number;
  name: string;
  slug: string;
  section: 'auto' | 'sport';
}

export interface AdminProduct {
  id: number;
  title: string;
  slug: string;
  description: string;
  price: number;
  old_price: number | null;
  discount_percent: number | null;
  badge: string | null;
  image_url: string;
  stock: number;
  specs: Record<string, string>;
  is_active: boolean;
  sales_count: number;
  category: AdminCategory;
  created_at: string;
  updated_at: string;
}

export interface AdminProductPage {
  items: AdminProduct[];
  total: number;
  limit: number;
  offset: number;
}

export interface AdminOrderListItem {
  id: number;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  total_amount: number;
  status: OrderStatus;
  status_label: string;
  items_count: number;
  created_at: string;
}

export interface AdminOrderPage {
  items: AdminOrderListItem[];
  total: number;
  limit: number;
  offset: number;
  status_counts: Record<OrderStatus, number>;
}

export interface AdminOrderItem {
  product_id: number;
  product_title: string;
  price_at_purchase: number;
  quantity: number;
  line_total: number;
  image_url: string | null;
}

export interface AdminStatusHistory {
  from_status: string | null;
  to_status: string;
  created_at: string;
}

export interface AdminOrder {
  id: number;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  comment: string | null;
  total_amount: number;
  status: OrderStatus;
  status_label: string;
  created_at: string;
  updated_at: string;
  items: AdminOrderItem[];
  status_history: AdminStatusHistory[];
  allowed_transitions: OrderStatus[];
}

export interface RevenueDay {
  date: string;
  revenue: number;
  orders: number;
}

export interface AdminStats {
  orders_total: number;
  orders_by_status: Record<OrderStatus, number>;
  revenue_total: number;
  revenue_by_day: RevenueDay[];
  low_stock: Array<{ id: number; title: string; stock: number }>;
  top_products: Array<{ id: number; title: string; sales_count: number; image_url: string }>;
  recent_orders: AdminOrderListItem[];
}

export interface ProductPayload {
  title: string;
  category_id: number;
  price: number;
  old_price: number | null;
  badge: string | null;
  stock: number;
  description: string;
  specs: Record<string, string>;
  image_url: string | null;
  is_active: boolean;
}
