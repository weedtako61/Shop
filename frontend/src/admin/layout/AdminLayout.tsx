import { Menu, Search } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import Sidebar from './Sidebar';
import AdminToastHost from '../components/AdminToastHost';

interface Props {
  route: string;
  newOrders: number;
  onNavigate: (route: string) => void;
  onLogout: () => void;
  children: ReactNode;
}

const TITLES: Record<string, string> = {
  dashboard: 'Дашборд',
  orders: 'Заказы',
  products: 'Товары',
  'products/new': 'Новый товар',
};

export default function AdminLayout({ route, newOrders, onNavigate, onLogout, children }: Props) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const onOnline = (): void => setOnline(true);
    const onOffline = (): void => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);
  const title = route.startsWith('orders/') ? 'Заказ' : route.startsWith('products/') ? 'Товар' : TITLES[route] ?? 'Дашборд';
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AdminToastHost />
      <Sidebar
        route={route}
        newOrders={newOrders}
        mobileOpen={mobileOpen}
        onNavigate={onNavigate}
        onClose={() => setMobileOpen(false)}
        onLogout={onLogout}
      />
      <div className="min-h-screen md:pl-60">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-line bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button aria-label="Открыть меню" onClick={() => setMobileOpen(true)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-surface md:hidden"><Menu size={20} /></button>
            <div>
              <p className="text-xs text-muted">AUTOFIT. / Администрирование</p>
              <h1 className="text-base font-semibold">{title}</h1>
            </div>
          </div>
          <div className="hidden items-center gap-2 rounded-lg bg-surface px-3 py-2 text-xs text-muted sm:flex">
            <Search size={14} />
            <span>Рабочее пространство магазина</span>
          </div>
        </header>
        <main className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {!online && <div role="status" aria-live="polite" className="mb-5 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">Нет соединения с сетью. Проверьте подключение: изменения не будут сохранены до восстановления связи.</div>}
          {children}
        </main>
      </div>
    </div>
  );
}
