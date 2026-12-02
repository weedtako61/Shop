import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Check, Circle, X } from 'lucide-react';
import { api } from '../api/endpoints';
import type { PublicOrder } from '../api/types';
import { STATUS_STEPS } from '../lib/constants';
import { formatPrice } from '../lib/format';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface Props { onClose: () => void; }
export default function OrderTrackingModal({ onClose }: Props) {
  const panel = useRef<HTMLElement>(null);
  const [orderNumber, setOrderNumber] = useState('');
  const [last4, setLast4] = useState('');
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useBodyScrollLock(true);
  useFocusTrap(panel, true);
  useEffect(() => {
    const handler = (event: KeyboardEvent): void => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);
  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault(); setBusy(true); setError(''); setOrder(null);
    try { setOrder(await api.trackOrder(orderNumber.trim(), last4)); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Заказ не найден'); }
    finally { setBusy(false); }
  };
  const current = order ? STATUS_STEPS.findIndex((step) => step.key === order.status) : -1;
  return (
    <div className="fixed inset-0 z-[85] grid place-items-center bg-ink/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={panel} role="dialog" aria-modal="true" aria-label="Статус заказа" className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-canvas p-6 shadow-soft">
        <button aria-label="Закрыть" onClick={onClose} className="absolute right-4 top-4 rounded-lg p-2 hover:bg-surface"><X size={20} /></button>
        <h2 className="pr-10 text-2xl font-semibold">Статус заказа</h2>
        <p className="mt-2 text-sm text-muted">Введите номер заказа и последние четыре цифры телефона, указанного при оформлении.</p>
        <form onSubmit={(event) => void submit(event)} className="mt-5 space-y-3">
          <input required value={orderNumber} onChange={(event) => setOrderNumber(event.target.value)} placeholder="AF-1001" className="h-11 w-full rounded-lg border border-line bg-white px-3 outline-none focus:ring-2 focus:ring-accent" />
          <input required minLength={4} maxLength={4} pattern="[0-9]{4}" value={last4} onChange={(event) => setLast4(event.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="Последние 4 цифры телефона" className="h-11 w-full rounded-lg border border-line bg-white px-3 outline-none focus:ring-2 focus:ring-accent" />
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button disabled={busy} className="w-full rounded-lg bg-ink px-5 py-3 font-semibold text-white disabled:opacity-50">{busy ? 'Проверяем…' : 'Проверить заказ'}</button>
        </form>
        {order && (
          <div className="mt-7 border-t border-line pt-5">
            <div className="flex items-center justify-between"><h3 className="font-semibold">{order.order_number}</h3><span className="rounded-full bg-surface px-3 py-1 text-sm">{order.status_label}</span></div>
            {order.status === 'cancelled' ? <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">Заказ отменён.</p> : (
              <div className="mt-5 space-y-3">
                {STATUS_STEPS.map((step, index) => <div key={step.key} className="flex items-center gap-3 text-sm"><span className={index <= current ? 'text-accent' : 'text-muted'}>{index < current ? <Check size={18} /> : <Circle size={18} />}</span><span className={index <= current ? 'font-medium' : 'text-muted'}>{step.label}</span></div>)}
              </div>
            )}
            <div className="mt-5 space-y-3 border-t border-line pt-4">
              {order.items.map((line) => <div key={line.product_id} className="flex justify-between gap-3 text-sm"><span>{line.product_title} × {line.quantity}</span><span className="shrink-0 tabular-nums">{formatPrice(line.line_total)}</span></div>)}
              <div className="flex justify-between border-t border-line pt-3 font-semibold"><span>Итого</span><span className="tabular-nums">{formatPrice(order.total_amount)}</span></div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
