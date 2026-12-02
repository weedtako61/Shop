import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, X } from 'lucide-react';
import { formatPrice } from '../../lib/format';
import { resolveAssetUrl } from '../../api/client';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { adminApi } from '../api/adminEndpoints';
import { AdminApiError } from '../api/adminClient';
import type { OrderStatus } from '../../api/types';
import StatusBadge from './StatusBadge';
import ConfirmDialog from './ConfirmDialog';

interface Props { orderId: number; onClose: () => void; onNotice: (message: string) => void; }
const STEPS: Array<{ status: OrderStatus; label: string }> = [
  { status: 'new', label: 'Новый' }, { status: 'confirmed', label: 'Подтверждён' },
  { status: 'shipped', label: 'Отправлен' }, { status: 'delivered', label: 'Доставлен' },
];
const STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'Новый', confirmed: 'Подтверждён', shipped: 'Отправлен',
  delivered: 'Доставлен', cancelled: 'Отменён',
};
const ACTIONS: Record<OrderStatus, string> = {
  new: 'Новый', confirmed: 'Подтвердить заказ',
  shipped: 'Передать в доставку', delivered: 'Отметить доставленным',
  cancelled: 'Отменить заказ',
};

function StatusStepper({ status }: { status: OrderStatus }) {
  if (status === 'cancelled') return <p className="rounded-lg bg-[#B42318]/10 p-3 text-sm font-semibold text-[#B42318]">Заказ отменён</p>;
  const current = STEPS.findIndex((step) => step.status === status);
  return <div className="grid grid-cols-4 gap-1" aria-label="Этап заказа">{STEPS.map((step, index) => <div key={step.status}><div className={`h-1.5 rounded-full ${index <= current ? 'bg-accent' : 'bg-surface'}`} /><p className="mt-2 truncate text-[10px] text-muted">{step.label}</p></div>)}</div>;
}

export default function OrderDetailsPanel({ orderId, onClose, onNotice }: Props) {
  const ref = useRef<HTMLElement>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const queryClient = useQueryClient();
  useBodyScrollLock(true);
  useFocusTrap(ref, true);
  useEffect(() => {
    const handler = (event: KeyboardEvent): void => { if (event.key === 'Escape' && !confirmCancel) onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose, confirmCancel]);

  const query = useQuery({ queryKey: ['admin', 'order', orderId], queryFn: ({ signal }) => adminApi.order(orderId, signal) });
  const mutation = useMutation({
    mutationFn: (status: string) => adminApi.changeOrderStatus(orderId, status),
    onSuccess: async (order) => {
      queryClient.setQueryData(['admin', 'order', orderId], order);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] });
      setConfirmCancel(false);
      onNotice('Статус заказа обновлён');
    },
    onError: async (error) => {
      if (error instanceof AdminApiError && error.code === 'INVALID_STATUS_TRANSITION') {
        await queryClient.invalidateQueries({ queryKey: ['admin', 'order', orderId] });
        onNotice('Статус уже изменился. Данные обновлены.');
      } else onNotice(error instanceof Error ? error.message : 'Не удалось изменить статус');
    },
  });
  const order = query.data;
  const copyPhone = async (): Promise<void> => {
    if (!order) return;
    try { await navigator.clipboard.writeText(order.customer_phone); onNotice('Телефон скопирован'); }
    catch { onNotice('Не удалось скопировать телефон'); }
  };
  const changeStatus = (status: OrderStatus): void => status === 'cancelled' ? setConfirmCancel(true) : mutation.mutate(status);

  return <>
    <div className="fixed inset-0 z-[80] flex justify-end bg-black/35" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={ref} role="dialog" aria-modal="true" aria-labelledby="order-panel-title" tabIndex={-1} className="flex h-full w-full max-w-[560px] flex-col overflow-y-auto bg-white shadow-2xl animate-slide-in">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white px-5 py-4">
          <div><p className="text-xs text-muted">Заказ</p><h2 id="order-panel-title" className="text-lg font-semibold">{order?.order_number ?? `#${orderId}`}</h2></div>
          <button aria-label="Закрыть карточку заказа" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-surface"><X size={19} /></button>
        </header>
        {query.isLoading ? <div className="space-y-4 p-6"><div className="h-20 animate-pulse rounded-xl bg-surface" /><div className="h-40 animate-pulse rounded-xl bg-surface" /></div>
        : query.isError || !order ? <div className="p-8 text-center"><p className="text-sm text-muted">Не удалось загрузить заказ.</p><button onClick={() => void query.refetch()} className="mt-4 rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white">Повторить</button></div>
        : <div className="space-y-7 p-5 sm:p-6">
          <section className="rounded-xl bg-surface p-4">
            <div className="flex items-center justify-between gap-3"><span className="text-sm font-medium">Текущий статус</span><StatusBadge status={order.status} label={order.status_label} /></div>
            <div className="mt-5"><StatusStepper status={order.status} /></div>
            {order.allowed_transitions.length > 0 && <div className="mt-5 flex flex-wrap gap-2">{order.allowed_transitions.map((status) => <button key={status} onClick={() => changeStatus(status)} disabled={mutation.isPending} className={`rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50 ${status === 'cancelled' ? 'border border-red-200 text-red-700 hover:bg-red-50' : 'bg-ink text-white hover:bg-black'}`}>{ACTIONS[status]}</button>)}</div>}
          </section>
          <section><h3 className="font-semibold">Покупатель</h3><div className="mt-3 grid gap-3 rounded-xl border border-line p-4 text-sm">
            <div><p className="text-xs text-muted">Имя</p><p className="mt-1 font-medium">{order.customer_name}</p></div>
            <div><p className="text-xs text-muted">Телефон</p><div className="mt-1 flex items-center gap-2"><a href={`tel:${order.customer_phone}`} className="font-medium hover:text-accent">{order.customer_phone}</a><button onClick={() => void copyPhone()} aria-label="Скопировать телефон"><Copy size={14} /></button></div></div>
            <div><p className="text-xs text-muted">Адрес доставки</p><p className="mt-1 whitespace-pre-wrap font-medium">{order.delivery_address}</p></div>
            {order.comment && <div><p className="text-xs text-muted">Комментарий</p><p className="mt-1 whitespace-pre-wrap">{order.comment}</p></div>}
            <div><p className="text-xs text-muted">Создан</p><p className="mt-1">{new Date(order.created_at).toLocaleString('ru-RU')}</p></div>
          </div></section>
          <section><h3 className="font-semibold">Состав заказа · {order.items.length}</h3><div className="mt-3 divide-y divide-line rounded-xl border border-line px-4">
            {order.items.map((item) => <div key={item.product_id} className="flex items-center gap-3 py-3">
              {item.image_url ? <img src={resolveAssetUrl(item.image_url)} alt="" loading="lazy" width="52" height="52" className="h-[52px] w-[52px] rounded-lg bg-surface object-contain" /> : <div className="h-[52px] w-[52px] rounded-lg bg-surface" />}
              <div className="min-w-0 flex-1"><p className="line-clamp-2 text-sm font-medium">{item.product_title}</p><p className="mt-1 text-xs text-muted">{formatPrice(item.price_at_purchase)} × {item.quantity}</p></div>
              <p className="shrink-0 text-sm font-semibold tabular-nums">{formatPrice(item.line_total)}</p>
            </div>)}
            <div className="flex items-center justify-between py-4"><span className="text-sm text-muted">Итого</span><span className="text-xl font-semibold tabular-nums">{formatPrice(order.total_amount)}</span></div>
          </div></section>
          <section><h3 className="font-semibold">История статусов</h3>{order.status_history.length === 0 ? <p className="mt-3 text-sm text-muted">История пока пуста.</p> : <ol className="mt-3 space-y-4 border-l border-line pl-4">{order.status_history.map((event, index) => <li key={`${event.created_at}-${index}`} className="relative"><span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-accent ring-4 ring-white" /><p className="text-sm font-medium">{event.from_status ? `${STATUS_LABELS[event.from_status as OrderStatus] ?? event.from_status} → ${STATUS_LABELS[event.to_status as OrderStatus] ?? event.to_status}` : 'Заказ создан'}</p><p className="mt-1 text-xs text-muted">{new Date(event.created_at).toLocaleString('ru-RU')}</p></li>)}</ol>}</section>
        </div>}
      </section>
    </div>
    {confirmCancel && <ConfirmDialog title="Отменить заказ?" description="Остатки товаров будут возвращены на склад." confirmLabel="Отменить заказ" busy={mutation.isPending} onClose={() => setConfirmCancel(false)} onConfirm={() => mutation.mutate('cancelled')} />}
  </>;
}
