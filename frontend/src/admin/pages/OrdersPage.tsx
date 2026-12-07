import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Search, SlidersHorizontal } from 'lucide-react';
import { formatPrice } from '../../lib/format';
import { useDebounce } from '../../hooks/useDebounce';
import { adminApi } from '../api/adminEndpoints';
import type { OrderStatus } from '../../api/types';
import StatusBadge from '../components/StatusBadge';
import EmptyState from '../components/EmptyState';
import Pagination from '../components/Pagination';
import OrderDetailsPanel from '../components/OrderDetailsPanel';
import { showAdminToast } from '../lib/adminToast';

interface Props {
  detailId?: number;
  onNavigate: (route: string) => void;
}

const TABS: Array<{ status: OrderStatus | ''; label: string }> = [
  { status: '', label: 'Все' }, { status: 'new', label: 'Новые' },
  { status: 'confirmed', label: 'Подтверждённые' }, { status: 'shipped', label: 'Отправленные' },
  { status: 'delivered', label: 'Доставленные' }, { status: 'cancelled', label: 'Отменённые' },
];

function initialFilters() {
  const query = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
  const rawStatus = query.get('status') ?? '';
  const validStatus = TABS.some((tab) => tab.status === rawStatus);
  return {
    status: validStatus ? rawStatus as OrderStatus | '' : '',
    search: query.get('search') ?? '',
    dateFrom: query.get('date_from') ?? '',
    dateTo: query.get('date_to') ?? '',
  };
}

export default function OrdersPage({ detailId, onNavigate }: Props) {
  const initial = useMemo(initialFilters, []);
  const [status, setStatus] = useState<OrderStatus | ''>(initial.status);
  const [search, setSearch] = useState(initial.search);
  const debouncedSearch = useDebounce(search, 300);
  const [dateFrom, setDateFrom] = useState(initial.dateFrom);
  const [dateTo, setDateTo] = useState(initial.dateTo);
  const [offset, setOffset] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState('');
  const filters = useMemo(() => ({
    status: status || undefined,
    search: debouncedSearch || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    limit: 25,
    offset,
  }), [status, debouncedSearch, dateFrom, dateTo, offset]);

  const query = useQuery({
    queryKey: ['admin', 'orders', filters],
    queryFn: ({ signal }) => adminApi.orders(filters, signal),
    placeholderData: (previous) => previous,
    refetchInterval: () => document.visibilityState === 'visible' ? 30_000 : false,
    refetchIntervalInBackground: false,
  });

  const refetchOrders = query.refetch;
  useEffect(() => {
    const refreshWhenVisible = (): void => {
      if (document.visibilityState === 'visible') void refetchOrders();
    };
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => document.removeEventListener('visibilitychange', refreshWhenVisible);
  }, [refetchOrders]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (debouncedSearch) params.set('search', debouncedSearch);
    if (dateFrom) params.set('date_from', dateFrom);
    if (dateTo) params.set('date_to', dateTo);
    const suffix = params.toString();
    window.history.replaceState({}, '', `/admin#/orders${suffix ? `?${suffix}` : ''}`);
  }, [status, debouncedSearch, dateFrom, dateTo]);

  useEffect(() => { setOffset(0); }, [status, debouncedSearch, dateFrom, dateTo]);

  const exportCsv = async (): Promise<void> => {
    setExporting(true);
    try {
      const blob = await adminApi.exportOrders({
        status: status || undefined,
        search: debouncedSearch || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'autofit-orders.csv';
      anchor.click();
      URL.revokeObjectURL(url);
      showAdminToast('Экспорт заказов подготовлен', 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось экспортировать заказы';
      setNotice(message);
      showAdminToast(message, 'error');
    } finally {
      setExporting(false);
    }
  };

  const totalAll = query.data ? Object.values(query.data.status_counts).reduce((sum, value) => sum + value, 0) : 0;
  const setMessage = (message: string): void => {
    setNotice(message);
    showAdminToast(message, /не удалось|ошибк|невозмож/i.test(message) ? 'error' : 'success');
    window.setTimeout(() => setNotice(''), 3500);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-sm text-muted">Обработка и контроль</p><h2 className="mt-1 text-2xl font-semibold tracking-tight">Заказы</h2><p className="mt-1 text-sm text-muted">{query.data?.total ?? 0} заказов по выбранным условиям</p></div>
        <button onClick={() => void exportCsv()} disabled={exporting} className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-semibold transition hover:bg-surface disabled:opacity-50"><Download size={16} />{exporting ? 'Готовим файл…' : 'Экспорт CSV'}</button>
      </div>

      <div className="flex gap-2 overflow-x-auto border-b border-line pb-2 [scrollbar-width:none]">
        {TABS.map((tab) => {
          const count = tab.status ? query.data?.status_counts[tab.status] ?? 0 : totalAll;
          return <button key={tab.status || 'all'} onClick={() => setStatus(tab.status)} aria-pressed={status === tab.status} className={`shrink-0 rounded-lg px-3 py-2 text-sm font-medium transition ${status === tab.status ? 'bg-ink text-white' : 'text-muted hover:bg-surface hover:text-ink'}`}>{tab.label}<span className="ml-2 text-xs opacity-70">{count}</span></button>;
        })}
      </div>

      <section className="rounded-xl border border-line bg-white p-4">
        <div className="grid gap-3 md:grid-cols-[minmax(220px,1fr)_180px_180px]">
          <label className="relative block"><span className="sr-only">Поиск по заказу или телефону</span><Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Номер заказа или телефон" className="h-10 w-full rounded-lg border border-line pl-9 pr-3 text-sm outline-none focus:border-accent" /></label>
          <label className="text-xs text-muted">С даты<input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-line px-3 text-sm text-ink outline-none focus:border-accent" /></label>
          <label className="text-xs text-muted">По дату<input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-line px-3 text-sm text-ink outline-none focus:border-accent" /></label>
        </div>
      </section>

      {notice && <div role="status" aria-live="polite" className="rounded-lg bg-ink px-4 py-3 text-sm text-white">{notice}</div>}
      {query.isLoading ? <div className="space-y-3">{Array.from({ length: 6 }, (_, index) => <div key={index} className="h-16 animate-pulse rounded-lg bg-surface" />)}</div>
      : query.isError ? <div className="rounded-xl border border-line bg-white p-8 text-center"><SlidersHorizontal className="mx-auto text-muted" /><p className="mt-3 text-sm text-muted">Не удалось загрузить заказы.</p><button onClick={() => void query.refetch()} className="mt-4 rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white">Повторить</button></div>
      : query.data && query.data.items.length === 0 ? <EmptyState title="Заказы не найдены" description="Измените поиск, статус или период." action={{ label: 'Сбросить фильтры', onClick: () => { setSearch(''); setStatus(''); setDateFrom(''); setDateTo(''); setOffset(0); } }} />
      : query.data && <>
        <div className="hidden overflow-hidden rounded-xl border border-line bg-white md:block">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface text-xs font-medium text-muted"><tr><th scope="col" className="px-4 py-3">№ заказа</th><th scope="col" className="px-4 py-3">Дата</th><th scope="col" className="px-4 py-3">Клиент</th><th scope="col" className="px-4 py-3">Телефон</th><th scope="col" className="px-4 py-3">Состав</th><th scope="col" className="px-4 py-3">Сумма</th><th scope="col" className="px-4 py-3">Статус</th></tr></thead>
            <tbody className="divide-y divide-line">{query.data.items.map((order) => <tr key={order.id} onClick={() => onNavigate(`orders/${order.id}`)} className="cursor-pointer transition hover:bg-surface/60"><td className="px-4 py-4 font-semibold">{order.order_number}</td><td className="whitespace-nowrap px-4 py-4 text-muted">{new Date(order.created_at).toLocaleString('ru-RU')}</td><td className="px-4 py-4">{order.customer_name}</td><td className="px-4 py-4 text-muted">{order.customer_phone}</td><td className="px-4 py-4 text-muted">{order.items_count} шт.</td><td className="whitespace-nowrap px-4 py-4 font-semibold tabular-nums">{formatPrice(order.total_amount)}</td><td className="px-4 py-4"><StatusBadge status={order.status} label={order.status_label} /></td></tr>)}</tbody>
          </table>
        </div>
        <div className="space-y-3 md:hidden">{query.data.items.map((order) => <button key={order.id} onClick={() => onNavigate(`orders/${order.id}`)} className="w-full rounded-xl border border-line bg-white p-4 text-left"><div className="flex items-start justify-between gap-2"><span className="font-semibold">{order.order_number}</span><StatusBadge status={order.status} label={order.status_label} /></div><p className="mt-2 text-sm">{order.customer_name} · {order.customer_phone}</p><div className="mt-3 flex justify-between text-xs text-muted"><span>{new Date(order.created_at).toLocaleString('ru-RU')} · {order.items_count} шт.</span><span className="font-semibold text-ink">{formatPrice(order.total_amount)}</span></div></button>)}</div>
        <Pagination total={query.data.total} limit={query.data.limit} offset={query.data.offset} onChange={setOffset} />
      </>}
      {detailId !== undefined && <OrderDetailsPanel orderId={detailId} onClose={() => onNavigate('orders')} onNotice={setMessage} />}
    </div>
  );
}
