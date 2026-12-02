export type Section = 'auto' | 'sport';
export type SortMode = 'popular' | 'price_asc' | 'price_desc' | 'new';

export interface Category {
  id: number;
  name: string;
  slug: string;
  section: Section;
  products_count: number;
}
export interface CategoryBrief {
  name: string;
  slug: string;
  section: Section;
}
export interface ProductCard {
  id: number;
  title: string;
  slug: string;
  category: CategoryBrief;
  price: number;
  old_price: number | null;
  discount_percent: number | null;
  badge: string | null;
  image_url: string;
  stock: number;
  in_stock: boolean;
}
export interface ProductDetail extends ProductCard {
  description: string;
  specs: Record<string, string>;
  created_at: string;
}
export interface ProductList {
  items: ProductCard[];
  total: number;
  limit: number;
  offset: number;
}
export interface CartLine {
  product_id: number;
  slug: string;
  title: string;
  image_url: string;
  unit_price: number;
  quantity: number;
  line_total: number;
  stock: number;
  available: boolean;
}
export interface Cart {
  items: CartLine[];
  total_items: number;
  total_price: number;
  warnings: string[];
}
export interface OrderLine {
  product_id: number;
  product_title: string;
  price_at_purchase: number;
  quantity: number;
  line_total: number;
}
export type OrderStatus = 'new' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';
export interface Order {
  order_number: string;
  status: OrderStatus;
  status_label: string;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  comment: string | null;
  items: OrderLine[];
  total_amount: number;
  created_at: string;
}
export interface PublicOrder {
  order_number: string;
  status: OrderStatus;
  status_label: string;
  items: OrderLine[];
  total_amount: number;
  created_at: string;
}
export interface OrderPayload {
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  comment?: string;
}
export interface ProductParams {
  section?: Section;
  category?: string;
  search?: string;
  ids?: number[];
  sort: SortMode;
  limit: number;
  offset: number;
}
export interface ApiErrorPayload {
  detail: string;
  code: string;
  errors: Array<{ field: string; message: string }> | null;
  items?: Array<{ product_id: number; title: string; available: number }>;
}
