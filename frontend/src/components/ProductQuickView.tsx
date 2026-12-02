import { useEffect, useRef, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/endpoints';
import { resolveAssetUrl } from '../api/client';
import { formatPrice } from '../lib/format';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface Props { slug: string; onClose: () => void; onAdd: (id: number, quantity: number) => void; }
export default function ProductQuickView({ slug, onClose, onAdd }: Props) {
  const panel = useRef<HTMLElement>(null);
  const [quantity, setQuantity] = useState(1);
  const product = useQuery({ queryKey: ['product', slug], queryFn: () => api.product(slug), staleTime: 60_000 });
  useBodyScrollLock(true);
  useFocusTrap(panel, true);
  useEffect(() => {
    const handler = (event: KeyboardEvent): void => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center overflow-y-auto bg-ink/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={panel} role="dialog" aria-modal="true" aria-label="Информация о товаре" className="relative grid w-full max-w-4xl gap-7 rounded-2xl bg-canvas p-6 shadow-soft md:grid-cols-2 md:p-8">
        <button onClick={onClose} aria-label="Закрыть просмотр" className="absolute right-4 top-4 z-10 rounded-lg bg-white p-2"><X size={20} /></button>
        {product.isLoading ? <div className="h-80 animate-pulse rounded-xl bg-surface" /> : product.data ? (
          <div className="flex min-h-72 items-center justify-center rounded-xl bg-surface p-6">
            <img src={resolveAssetUrl(product.data.image_url)} alt={product.data.title} width="800" height="800" className="max-h-[420px] w-full object-contain" />
          </div>
        ) : <div className="grid min-h-72 place-items-center rounded-xl bg-surface text-muted">Не удалось загрузить товар</div>}
        {product.data && (
          <div className="flex flex-col">
            <p className="text-sm text-muted">{product.data.category.name}</p>
            <h2 className="mt-2 pr-8 text-2xl font-semibold leading-tight">{product.data.title}</h2>
            <div className="mt-4 flex items-baseline gap-3">
              <span className="text-2xl font-bold tabular-nums">{formatPrice(product.data.price)}</span>
              {product.data.old_price && <span className="text-muted line-through tabular-nums">{formatPrice(product.data.old_price)}</span>}
              {product.data.discount_percent && <span className="rounded-md bg-accent/10 px-2 py-1 text-sm font-semibold text-accent">−{product.data.discount_percent}%</span>}
            </div>
            <p className="mt-4 text-sm leading-6 text-muted">{product.data.description}</p>
            <dl className="mt-5 space-y-2 border-t border-line pt-4 text-sm">
              {Object.entries(product.data.specs).map(([key, value]) => <div key={key} className="flex justify-between gap-4"><dt className="text-muted">{key}</dt><dd className="text-right font-medium">{value}</dd></div>)}
            </dl>
            <div className="mt-auto flex items-center justify-between gap-4 pt-6">
              <div className="flex items-center gap-3">
                <button aria-label="Уменьшить количество" onClick={() => setQuantity((value) => Math.max(1, value - 1))} className="grid h-9 w-9 place-items-center rounded-lg bg-surface"><Minus size={16} /></button>
                <span className="w-5 text-center tabular-nums">{quantity}</span>
                <button aria-label="Увеличить количество" disabled={quantity >= Math.min(20, product.data.stock)} onClick={() => setQuantity((value) => value + 1)} className="grid h-9 w-9 place-items-center rounded-lg bg-surface disabled:opacity-40"><Plus size={16} /></button>
              </div>
              <button disabled={!product.data.in_stock} onClick={() => onAdd(product.data.id, quantity)} className="flex-1 rounded-lg bg-accent px-5 py-3 font-semibold text-white hover:bg-accent-hover disabled:opacity-50">{product.data.in_stock ? 'В корзину' : 'Нет в наличии'}</button>
            </div>
            <div className="mt-3 text-xs text-muted">Остаток: {product.data.stock} шт.</div>
          </div>
        )}
      </section>
    </div>
  );
}
