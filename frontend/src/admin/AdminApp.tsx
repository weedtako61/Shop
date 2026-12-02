import { useCallback, useEffect, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAdminAuth } from './hooks/useAdminAuth';
import { useHashRoute } from './hooks/useHashRoute';
import { useInactivityLogout } from './hooks/useInactivityLogout';
import AdminLogin from './components/AdminLogin';
import AdminLayout from './layout/AdminLayout';
import DashboardPage from './pages/DashboardPage';
import OrdersPage from './pages/OrdersPage';
import ProductsPage from './pages/ProductsPage';
import ProductFormPage from './pages/ProductFormPage';
import { adminApi } from './api/adminEndpoints';

export default function AdminApp() {
  const { route, navigate } = useHashRoute();
  const { key, message, login, logout, setMessage } = useAdminAuth();
  const statsQuery = useQuery({
    queryKey: ['admin', 'stats', 7],
    queryFn: ({ signal }) => adminApi.stats(7, signal),
    enabled: Boolean(key),
    staleTime: 30_000,
    refetchInterval: () => document.visibilityState === 'visible' ? 30_000 : false,
    refetchIntervalInBackground: false,
  });
  const handleIdleLogout = useCallback(() => logout('Сессия завершена'), [logout]);

  useInactivityLogout(Boolean(key), handleIdleLogout);

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow, noarchive';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  useEffect(() => {
    const newOrders = statsQuery.data?.orders_by_status.new ?? 0;
    document.title = newOrders > 0
      ? `(${newOrders}) Заказы — AUTOFIT. Админ`
      : 'Заказы — AUTOFIT. Админ';
  }, [statsQuery.data?.orders_by_status.new]);

  if (!key) return <AdminLogin onLogin={login} notice={message} />;

  let page: ReactNode;
  if (route === 'dashboard') {
    page = <DashboardPage onNavigate={navigate} />;
  } else if (route === 'orders') {
    page = <OrdersPage onNavigate={navigate} />;
  } else if (route.startsWith('orders/')) {
    const orderId = Number(route.slice('orders/'.length));
    page = Number.isInteger(orderId) && orderId > 0
      ? <OrdersPage detailId={orderId} onNavigate={navigate} />
      : <DashboardPage onNavigate={navigate} />;
  } else if (route === 'products') {
    page = <ProductsPage onNavigate={navigate} />;
  } else if (route === 'products/new') {
    page = <ProductFormPage onNavigate={navigate} />;
  } else if (route.startsWith('products/')) {
    const productId = Number(route.slice('products/'.length));
    page = Number.isInteger(productId) && productId > 0
      ? <ProductFormPage productId={productId} onNavigate={navigate} />
      : <ProductsPage onNavigate={navigate} />;
  } else {
    page = <DashboardPage onNavigate={navigate} />;
  }

  return (
    <AdminLayout
      route={route}
      newOrders={statsQuery.data?.orders_by_status.new ?? 0}
      onNavigate={navigate}
      onLogout={() => logout()}
    >
      {statsQuery.isError && <div role="status" className="mb-5 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">Не удалось обновить счётчик заказов. Проверьте подключение.</div>}
      {page}
    </AdminLayout>
  );
}
