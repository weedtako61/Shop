import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft, Check, Copy, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import type { Cart, Order, OrderPayload } from '../api/types';
import { resolveAssetUrl } from '../api/client';
import { api } from '../api/endpoints';
import { formatPrice } from '../lib/format';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface Props {
  cart: Cart;
  onClose: () => void;
  onChange: (id: number, quantity: number) => Promise<unknown>;
  onRemove: (id: number) => Promise<unknown>;
  onOrdered: () => void;
}
function uuid(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.floor(Math.random() * 16); return (c === 'x' ? r : (r & 3) | 8).toString(16); });
}
export default function CartDrawer({ cart, onClose, onChange, onRemove, onOrdered }: Props) {
  const panel = useRef<HTMLElement>(null);
  const [checkout, setCheckout] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(uuid);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [order, setOrder] = useState<Order | null>(null);
  useBodyScrollLock(true);
  useFocusTrap(panel, true);
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const startCheckout = (): void => { setCheckout(true); setIdempotencyKey(uuid()); setError(''); };
  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload: OrderPayload = {
      customer_name: String(form.get('customer_name') ?? ''),
      customer_phone: String(form.get('customer_phone') ?? ''),
      delivery_address: String(form.get('delivery_address') ?? ''),
      comment: String(form.get('comment') ?? '') || undefined
    };
    setBusy(true); setError('');
    try {
      const result = await api.createOrder(payload, idempotencyKey);
      setOrder(result); onOrdered();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Не удалось оформить заказ');
      if (caught instanceof Error && 'code' in caught && caught.code === 'OUT_OF_STOCK') setCheckout(false);
    } finally { setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-[70] bg-ink/40" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside ref={panel} role="dialog" aria-modal="true" aria-label="Корзина" className="ml-auto flex h-full w-full max-w-[420px] flex-col bg-canvas shadow-soft animate-slide-in">
        <header className="flex h-[72px] shrink-0 items-center justify-between border-b border-line px-5">
          <div className="flex items-center gap-3">
            {checkout && !order && <button aria-label="Вернуться в корзину" onClick={() => setCheckout(false)} className="rounded-lg p-2 hover:bg-surface"><ArrowLeft size={19} /></button>}
            <h2 className="text-xl font-semibold">{order ? 'Заказ оформлен' : checkout ? 'Оформление заказа' : 'Корзина'}</h2>
          </div>
          <button aria-label="Закрыть корзину" onClick={onClose} className="rounded-lg p-2 hover:bg-surface"><X size={20} /></button>
        </header>
        {order ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <div className="grid h-16 w-16 place-items-center rounded-full bg-surface text-accent"><Check size={30} /></div>
            <h3 className="mt-5 text-2xl font-semibold">{order.order_number}</h3>
            <p className="mt-2 text-muted">Заказ создан. Доставка и способ оплаты согласуются отдельно. Сохраните номер для отслеживания.</p>
            <p className="mt-5 text-xl font-bold tabular-nums">{formatPrice(order.total_amount)}</p>
            <p className="mt-4 text-sm text-muted">Для проверки статуса понадобятся последние четыре цифры телефона.</p>
            <button onClick={() => void navigator.clipboard?.writeText(order.order_number)} className="mt-6 inline-flex items-center gap-2 rounded-lg border border-line px-4 py-3 text-sm font-medium"><Copy size={16} /> Скопировать номер</button>
            <button onClick={onClose} className="mt-3 w-full rounded-lg bg-accent px-5 py-3 font-semibold text-white hover:bg-accent-hover">Продолжить покупки</button>
          </div>
        ) : checkout ? (
          <form onSubmit={(event) => void submit(event)} className="flex flex-1 flex-col gap-4 overflow-y-auto p-5">
            <label className="text-sm font-medium">Имя и фамилия<input required minLength={2} maxLength={100} name="customer_name" placeholder="Иван Иванов" className="mt-2 h-11 w-full rounded-lg border border-line bg-white px-3 font-normal outline-none focus:ring-2 focus:ring-accent" /></label>
            <label className="text-sm font-medium">Телефон<input required name="customer_phone" minLength={10} maxLength={20} pattern="[+0-9() -]{10,20}" placeholder="+7 999 123-45-67" className="mt-2 h-11 w-full rounded-lg border border-line bg-white px-3 font-normal outline-none focus:ring-2 focus:ring-accent" /></label>
            <label className="text-sm font-medium">Адрес доставки<textarea required minLength={10} maxLength={500} name="delivery_address" placeholder="Город, улица, дом, квартира" rows={3} className="mt-2 w-full rounded-lg border border-line bg-white p-3 font-normal outline-none focus:ring-2 focus:ring-accent" /></label>
            <label className="text-sm font-medium">Комментарий<input name="comment" maxLength={1000} placeholder="Необязательно" className="mt-2 h-11 w-full rounded-lg border border-line bg-white px-3 font-normal outline-none focus:ring-2 focus:ring-accent" /></label>
            {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            <div className="mt-auto border-t border-line pt-4">
              <div className="mb-4 flex justify-between text-lg font-semibold"><span>Итого</span><span className="tabular-nums">{formatPrice(cart.total_price)}</span></div>
              <p className="mb-4 text-xs leading-5 text-muted">Стоимость доставки и способ оплаты согласуются отдельно. Онлайн-оплата на сайте пока не подключена.</p>
              <button disabled={busy || !cart.items.length} className="w-full rounded-lg bg-accent px-5 py-3 font-semibold text-white hover:bg-accent-hover disabled:opacity-50">{busy ? 'Оформляем…' : 'Подтвердить заказ'}</button>
            </div>
          </form>
        ) : cart.items.length ? (
          <>
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {cart.warnings.map((warning) => <p key={warning} className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{warning}</p>)}
              {cart.items.map((line) => (
                <div key={line.product_id} className="flex gap-3 border-b border-line pb-4">
                  <img src={resolveAssetUrl(line.image_url)} alt="" width="80" height="80" className="h-20 w-20 rounded-lg bg-surface object-contain p-2" />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-medium">{line.title}</p>
                    <p className="mt-1 text-sm font-semibold tabular-nums">{formatPrice(line.unit_price)}</p>
                    {!line.available && <p className="mt-1 text-xs text-red-600">Недоступно в этом количестве</p>}
                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <button aria-label="Уменьшить количество" onClick={() => void onChange(line.product_id, line.quantity - 1)} className="grid h-7 w-7 place-items-center rounded-md bg-surface"><Minus size={14} /></button>
                        <span className="w-5 text-center text-sm tabular-nums">{line.quantity}</span>
                        <button aria-label="Увеличить количество" disabled={line.quantity >= line.stock} onClick={() => void onChange(line.product_id, line.quantity + 1)} className="grid h-7 w-7 place-items-center rounded-md bg-surface disabled:opacity-40"><Plus size={14} /></button>
                      </div>
                      <button aria-label="Удалить товар" onClick={() => void onRemove(line.product_id)} className="rounded-md p-1.5 text-muted hover:text-red-600"><Trash2 size={17} /></button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <footer className="border-t border-line p-5">
              <div className="mb-4 flex justify-between text-lg font-semibold"><span>Итого</span><span className="tabular-nums">{formatPrice(cart.total_price)}</span></div>
              <button onClick={startCheckout} disabled={!cart.items.every((line) => line.available)} className="w-full rounded-lg bg-accent px-5 py-3 font-semibold text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50">Оформить заказ</button>
            </footer>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <ShoppingBag size={42} strokeWidth={1.3} className="text-muted" />
            <h3 className="mt-4 text-xl font-semibold">Корзина пуста</h3>
            <p className="mt-2 text-sm text-muted">Добавьте товары из каталога, чтобы оформить заказ.</p>
            <button onClick={onClose} className="mt-6 rounded-lg bg-ink px-5 py-3 font-medium text-white">Перейти в каталог</button>
          </div>
        )}
      </aside>
    </div>
  );
}
