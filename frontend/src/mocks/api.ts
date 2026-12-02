import type { Cart, CartLine, Order, OrderPayload, ProductCard, ProductDetail, ProductList, ProductParams, PublicOrder } from '../api/types';
import { mockCategories, mockProducts } from './data';

let cartItems: CartLine[] = [];
const orders = new Map<string, { order: Order; phone: string }>();
let nextOrder = 1001;

const normalize = (value: string): string => value.trim().toLocaleLowerCase('ru-RU').replace(/ё/g, 'е');

export async function mockGetCategories() { return mockCategories; }
export async function mockGetProducts(params: ProductParams): Promise<ProductList> {
  let list: ProductDetail[] = [...mockProducts];
  if (params.section) list = list.filter((item) => item.category.section === params.section);
  if (params.category) list = list.filter((item) => item.category.slug === params.category);
  if (params.search) {
    const words = normalize(params.search).split(/\s+/).filter(Boolean);
    list = list.filter((item) => words.every((word) => normalize(`${item.title} ${item.description} ${item.category.name}`).includes(word)));
  }
  if (params.ids?.length) list = list.filter((item) => params.ids?.includes(item.id) ?? false);
  if (params.sort === 'price_asc') list.sort((a, b) => a.price - b.price || a.id - b.id);
  else if (params.sort === 'price_desc') list.sort((a, b) => b.price - a.price || a.id - b.id);
  else if (params.sort === 'new') list.sort((a, b) => b.created_at.localeCompare(a.created_at) || a.id - b.id);
  else {
    const rank = [1, 4, 2, 3, 5, 8, 6, 7];
    list.sort((a, b) => rank.indexOf(a.id) - rank.indexOf(b.id) || a.id - b.id);
  }
  const total = list.length;
  const items: ProductCard[] = list.slice(params.offset, params.offset + params.limit).map((item) => ({
    id: item.id, title: item.title, slug: item.slug, category: item.category, price: item.price,
    old_price: item.old_price, discount_percent: item.discount_percent, badge: item.badge,
    image_url: item.image_url, stock: item.stock, in_stock: item.in_stock
  }));
  return { items, total, limit: params.limit, offset: params.offset };
}
export async function mockGetProduct(slug: string): Promise<ProductDetail> {
  const product = mockProducts.find((item) => item.slug === slug);
  if (!product) throw Object.assign(new Error('Товар не найден'), { status: 404, code: 'PRODUCT_NOT_FOUND' });
  return product;
}
function cartResult(): Cart {
  return {
    items: cartItems,
    total_items: cartItems.reduce((sum, line) => sum + line.quantity, 0),
    total_price: cartItems.reduce((sum, line) => sum + (line.available ? line.line_total : 0), 0),
    warnings: cartItems.filter((line) => !line.available).map((line) => `«${line.title}» сейчас недоступен`)
  };
}
export async function mockGetCart(): Promise<Cart> { return cartResult(); }
export async function mockAddCart(productId: number, quantity: number): Promise<Cart> {
  const product = mockProducts.find((item) => item.id === productId);
  if (!product || !product.in_stock) throw Object.assign(new Error('Товар недоступен'), { status: 404, code: 'PRODUCT_UNAVAILABLE' });
  const existing = cartItems.find((item) => item.product_id === productId);
  const total = (existing?.quantity ?? 0) + quantity;
  if (total > product.stock || total > 20) throw Object.assign(new Error(`В наличии только ${product.stock} шт.`), { status: 409, code: 'OUT_OF_STOCK', items: [{ product_id: productId, title: product.title, available: product.stock }] });
  if (existing) {
    existing.quantity = total;
    existing.line_total = existing.quantity * existing.unit_price;
  } else {
    cartItems = [...cartItems, { product_id: product.id, slug: product.slug, title: product.title, image_url: product.image_url, unit_price: product.price, quantity, line_total: quantity * product.price, stock: product.stock, available: true }];
  }
  return cartResult();
}
export async function mockPatchCart(productId: number, quantity: number): Promise<Cart> {
  const product = mockProducts.find((item) => item.id === productId);
  if (!cartItems.some((line) => line.product_id === productId)) throw Object.assign(new Error('Позиция в корзине не найдена'), { status: 404, code: 'PRODUCT_NOT_FOUND' });
  if (quantity <= 0) cartItems = cartItems.filter((line) => line.product_id !== productId);
  else {
    if (product && quantity > product.stock) throw Object.assign(new Error(`В наличии только ${product.stock} шт.`), { status: 409, code: 'OUT_OF_STOCK' });
    cartItems = cartItems.map((line) => line.product_id === productId ? { ...line, quantity, line_total: line.unit_price * quantity } : line);
  }
  return cartResult();
}
export async function mockDeleteCart(productId: number): Promise<Cart> {
  cartItems = cartItems.filter((line) => line.product_id !== productId);
  return cartResult();
}
export async function mockClearCart(): Promise<Cart> { cartItems = []; return cartResult(); }
export async function mockCreateOrder(payload: OrderPayload, idempotencyKey: string): Promise<Order> {
  const duplicate = orders.get(idempotencyKey);
  if (duplicate) return duplicate.order;
  if (!cartItems.length) throw Object.assign(new Error('Корзина пуста'), { status: 400, code: 'CART_EMPTY' });
  const problems = cartItems.filter((line) => {
    const product = mockProducts.find((item) => item.id === line.product_id);
    return !product || !product.in_stock || product.stock < line.quantity;
  });
  if (problems.length) throw Object.assign(new Error('Некоторые товары закончились или изменилось их количество'), { status: 409, code: 'OUT_OF_STOCK', items: problems.map((line) => ({ product_id: line.product_id, title: line.title, available: line.stock })) });
  const items = cartItems.map((line) => ({ product_id: line.product_id, product_title: line.title, price_at_purchase: line.unit_price, quantity: line.quantity, line_total: line.line_total }));
  const order: Order = {
    order_number: `AF-${nextOrder++}`, status: 'new', status_label: 'Новый', customer_name: payload.customer_name,
    customer_phone: payload.customer_phone.replace(/[\s()\-]/g, ''), delivery_address: payload.delivery_address, comment: payload.comment ?? null,
    items, total_amount: items.reduce((sum, item) => sum + item.line_total, 0), created_at: new Date().toISOString()
  };
  for (const line of cartItems) {
    const product = mockProducts.find((item) => item.id === line.product_id);
    if (product) {
      product.stock -= line.quantity;
      product.in_stock = product.stock > 0;
    }
  }
  orders.set(idempotencyKey, { order, phone: order.customer_phone });
  cartItems = [];
  return order;
}
export async function mockTrackOrder(number: string, last4: string): Promise<PublicOrder> {
  const record = Array.from(orders.values()).find((entry) => entry.order.order_number === number && entry.phone.endsWith(last4));
  if (!record) throw Object.assign(new Error('Заказ не найден'), { status: 404, code: 'ORDER_NOT_FOUND' });
  const { order } = record;
  return { order_number: order.order_number, status: order.status, status_label: order.status_label, items: order.items, total_amount: order.total_amount, created_at: order.created_at };
}
export function resetMock(): void { cartItems = []; orders.clear(); nextOrder = 1001; }
