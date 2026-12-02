import { BarChart3, ExternalLink, LogOut, Package, ShoppingCart, X } from 'lucide-react';

interface Props {
  route: string;
  newOrders: number;
  mobileOpen: boolean;
  onNavigate: (route: string) => void;
  onClose: () => void;
  onLogout: () => void;
}

const items = [
  { route: 'dashboard', label: 'Дашборд', icon: BarChart3 },
  { route: 'orders', label: 'Заказы', icon: ShoppingCart },
  { route: 'products', label: 'Товары', icon: Package },
];

export default function Sidebar({ route, newOrders, mobileOpen, onNavigate, onClose, onLogout }: Props) {
  const current = route.startsWith('orders/') ? 'orders' : route.startsWith('products/') ? 'products' : route;
  return (
    <>
      {mobileOpen && <button aria-label="Закрыть меню" onClick={onClose} className="fixed inset-0 z-40 bg-black/30 md:hidden" />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-60 flex-col border-r border-line bg-white px-4 py-5 transition-transform duration-200 md:translate-x-0 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center justify-between px-2">
          <div className="text-[23px] font-bold tracking-tight">AUTOFIT<span className="text-accent">.</span><span className="ml-2 align-middle text-xs font-semibold text-muted">АДМИН</span></div>
          <button aria-label="Закрыть меню" onClick={onClose} className="rounded-md p-2 text-muted hover:bg-surface md:hidden"><X size={18} /></button>
        </div>
        <nav className="mt-10 space-y-1" aria-label="Администрирование">
          {items.map((item) => {
            const Icon = item.icon;
            const active = current === item.route;
            return (
              <button
                key={item.route}
                onClick={() => { onNavigate(item.route); onClose(); }}
                aria-current={active ? 'page' : undefined}
                className={`flex h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium transition ${active ? 'bg-ink text-white' : 'text-muted hover:bg-surface hover:text-ink'}`}
              >
                <Icon size={18} />
                <span className="flex-1">{item.label}</span>
                {item.route === 'orders' && newOrders > 0 && <span className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${active ? 'bg-white/15 text-white' : 'bg-accent/10 text-accent'}`}>{newOrders}</span>}
              </button>
            );
          })}
        </nav>
        <div className="mt-auto space-y-2 border-t border-line pt-4">
          <a href="/" className="flex h-10 items-center gap-3 rounded-lg px-3 text-sm text-muted hover:bg-surface hover:text-ink"><ExternalLink size={17} /> Открыть магазин</a>
          <button onClick={onLogout} className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm text-muted hover:bg-red-50 hover:text-red-700"><LogOut size={17} /> Выйти</button>
        </div>
      </aside>
    </>
  );
}
