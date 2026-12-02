import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Boxes, CircleAlert, Coins, ShoppingCart, TrendingUp } from 'lucide-react';
import { formatPrice } from '../../lib/format';
import { resolveAssetUrl } from '../../api/client';
import { adminApi } from '../api/adminEndpoints';
import type { RevenueDay } from '../api/adminTypes';
import StatusBadge from '../components/StatusBadge';
import KpiCard from '../components/KpiCard';
import EmptyState from '../components/EmptyState';

interface Props {
  onNavigate: (route: string) => void;
}

function RevenueChart({ data, total }: { data: RevenueDay[]; total: number }) {
  const maximum = Math.max(1, ...data.map((item) => item.revenue));
  const width = 760;
  const height = 210;
  const left = 12;
  const right = 12;
  const top = 12;
  const bottom = 34;
  const plotHeight = height - top - bottom;
  const plotWidth = width - left - right;
  const gap = data.length > 20 ? 5 : 9;
  const barWidth = Math.max(5, (plotWidth - gap * (data.length - 1)) / data.length);
  const summary = `Выручка за период: ${formatPrice(total)}. Дней: ${data.length}.`;
  return (
    <div className="mt-5">
      <p className="sr-only" aria-label={summary}>{summary}</p>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={summary} className="h-auto w-full overflow-visible">
        {[0, 0.5, 1].map((ratio) => {
          const y = top + plotHeight * ratio;
          return <line key={ratio} x1={left} x2={width - right} y1={y} y2={y} stroke="#E8E9EC" strokeDasharray="4 5" />;
        })}
        {data.map((item, index) => {
          const barHeight = item.revenue > 0 ? Math.max(3, (item.revenue / maximum) * plotHeight) : 2;
          const x = left + index * (barWidth + gap);
          const y = top + plotHeight - barHeight;
          const dateLabel = new Date(`${item.date}T12:00:00Z`).toLocaleDateString('ru-RU', { day: '2-digit', month: 'short', timeZone: 'UTC' });
          const label = `${dateLabel}: ${formatPrice(item.revenue)}, заказов: ${item.orders}`;
          return (
            <g key={item.date}>
              <rect x={x} y={y} width={barWidth} height={barHeight} rx="3" fill="#FF5A1F" opacity={item.revenue ? 0.9 : 0.16} tabIndex={0} role="graphics-symbol" aria-label={label}>
                <title>{label}</title>
              </rect>
              {(index === 0 || index === data.length - 1 || index % Math.ceil(data.length / 6) === 0) && (
                <text x={x + barWidth / 2} y={height - 8} fontSize="10" fill="#777D87" textAnchor="middle">{dateLabel}</text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

const STATUS_META = [
  ['new', 'Новые', '#FF5A1F'],
  ['confirmed', 'Подтверждены', '#2459D9'],
  ['shipped', 'Отправлены', '#6B46C1'],
  ['delivered', 'Доставлены', '#1A7F4B'],
  ['cancelled', 'Отменены', '#B42318'],
] as const;

export default function DashboardPage({ onNavigate }: Props) {
  const [days, setDays] = useState<7 | 14 | 30>(7);
  const query = useQuery({
    queryKey: ['admin', 'stats', days],
    queryFn: ({ signal }) => adminApi.stats(days, signal),
    staleTime: 30_000,
  });
  const stats = query.data;
  const nonCancelled = stats ? stats.orders_total - stats.orders_by_status.cancelled : 0;
  const maxStatus = Math.max(1, ...(stats ? Object.values(stats.orders_by_status) : [0]));

  if (query.isLoading) {
    return <div className="space-y-6"><div className="flex justify-between"><div className="h-8 w-48 animate-pulse rounded bg-surface" /><div className="h-10 w-36 animate-pulse rounded bg-surface" /></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <div key={index} className="h-32 animate-pulse rounded-xl bg-surface" />)}</div><div className="h-72 animate-pulse rounded-xl bg-surface" /></div>;
  }
  if (query.isError || !stats) {
    return <div className="rounded-xl border border-line bg-white p-8 text-center"><CircleAlert className="mx-auto text-muted" /><h2 className="mt-3 font-semibold">Не удалось загрузить дашборд</h2><p className="mt-1 text-sm text-muted">Проверьте подключение к серверу.</p><button onClick={() => void query.refetch()} className="mt-5 rounded-lg bg-ink px-4 py-2.5 text-sm font-semibold text-white">Повторить</button></div>;
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-sm text-muted">Сводка магазина</p><h2 className="mt-1 text-2xl font-semibold tracking-tight">Добро пожаловать</h2></div>
        <div className="flex rounded-lg border border-line bg-white p-1" aria-label="Период статистики">
          {([7, 14, 30] as const).map((period) => <button key={period} onClick={() => setDays(period)} aria-pressed={days === period} className={`rounded-md px-3 py-2 text-sm font-medium ${days === period ? 'bg-ink text-white' : 'text-muted hover:text-ink'}`}>{period} дней</button>)}
        </div>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Заказов за период" value={String(stats.orders_total)} hint={`${nonCancelled} без отмены`} icon={<ShoppingCart size={18} />} />
        <KpiCard label="Выручка" value={formatPrice(stats.revenue_total)} hint="Без учёта отменённых" icon={<Coins size={18} />} />
        <KpiCard label="Новые заказы" value={String(stats.orders_by_status.new)} hint="Ожидают подтверждения" icon={<TrendingUp size={18} />} />
        <KpiCard label="Низкий остаток" value={String(stats.low_stock.length)} hint="Активные товары: 5 шт. и меньше" icon={<Boxes size={18} />} />
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.65fr_1fr]">
        <article className="rounded-xl border border-line bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><h3 className="font-semibold">Выручка по дням</h3><p className="mt-1 text-xs text-muted">Сумма завершённых к оплате заказов по UTC-дате</p></div>
            <span className="text-lg font-semibold tabular-nums">{formatPrice(stats.revenue_total)}</span>
          </div>
          <RevenueChart data={stats.revenue_by_day} total={stats.revenue_total} />
        </article>
        <article className="rounded-xl border border-line bg-white p-5 sm:p-6">
          <h3 className="font-semibold">Заказы по статусам</h3>
          <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-surface">
            {STATUS_META.map(([status, label, color]) => {
              const count = stats.orders_by_status[status];
              return count > 0 ? <span key={status} title={`${label}: ${count}`} style={{ width: `${count / maxStatus * (maxStatus / Math.max(1, stats.orders_total)) * 100}%`, backgroundColor: color }} /> : null;
            })}
          </div>
          <div className="mt-5 space-y-3">
            {STATUS_META.map(([status, label, color]) => (
              <div key={status} className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-muted"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />{label}</span>
                <span className="font-semibold tabular-nums">{stats.orders_by_status[status]}</span>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <article className="rounded-xl border border-line bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3"><div><h3 className="font-semibold">Заканчиваются на складе</h3><p className="mt-1 text-xs text-muted">Активные товары с остатком до 5 шт.</p></div><button onClick={() => onNavigate('products')} className="text-sm font-semibold text-accent">Все товары <ArrowUpRight size={14} className="inline" /></button></div>
          {stats.low_stock.length === 0 ? <p className="py-9 text-center text-sm text-muted">Критически низких остатков нет</p> : <div className="mt-4 divide-y divide-line">{stats.low_stock.map((item) => <button key={item.id} onClick={() => onNavigate(`products/${item.id}`)} className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-surface/60"><span className="line-clamp-1 text-sm font-medium">{item.title}</span><span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${item.stock === 0 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'}`}>{item.stock === 0 ? 'Нет в наличии' : `${item.stock} шт.`}</span></button>)}</div>}
        </article>
        <article className="rounded-xl border border-line bg-white p-5 sm:p-6">
          <h3 className="font-semibold">Топ-5 по продажам</h3>
          {stats.top_products.length === 0 ? <div className="py-8"><EmptyState title="Пока нет продаж" description="Товары появятся здесь после оформления заказов." /></div> : <div className="mt-4 divide-y divide-line">{stats.top_products.map((item, index) => <button key={item.id} onClick={() => onNavigate(`products/${item.id}`)} className="flex w-full items-center gap-3 py-3 text-left hover:bg-surface/60"><span className="w-5 text-xs text-muted">{index + 1}</span><img src={resolveAssetUrl(item.image_url)} alt="" loading="lazy" width="42" height="42" className="h-11 w-11 rounded-lg bg-surface object-contain" /><span className="min-w-0 flex-1 truncate text-sm font-medium">{item.title}</span><span className="text-xs text-muted">{item.sales_count} шт.</span></button>)}</div>}
        </article>
      </section>

      <section className="overflow-hidden rounded-xl border border-line bg-white">
        <div className="flex items-center justify-between border-b border-line px-5 py-4"><div><h3 className="font-semibold">Последние заказы</h3><p className="mt-1 text-xs text-muted">Пять последних заказов магазина</p></div><button onClick={() => onNavigate('orders')} className="text-sm font-semibold text-accent">Все заказы</button></div>
        {stats.recent_orders.length === 0 ? <div className="p-8"><EmptyState title="Заказов пока нет" description="Новые заказы появятся после оформления покупки." /></div> : <div className="divide-y divide-line">{stats.recent_orders.map((order) => <button key={order.id} onClick={() => onNavigate(`orders/${order.id}`)} className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-4 text-left hover:bg-surface/60"><span><span className="block text-sm font-semibold">{order.order_number}</span><span className="mt-1 block text-xs text-muted">{order.customer_name} · {new Date(order.created_at).toLocaleString('ru-RU')}</span></span><span className="flex items-center gap-3"><StatusBadge status={order.status} label={order.status_label} /><span className="text-sm font-semibold tabular-nums">{formatPrice(order.total_amount)}</span></span></button>)}</div>}
      </section>
    </div>
  );
}
