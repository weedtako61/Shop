import { memo, useState } from 'react';
import { Heart, ShoppingBag, Car, Dumbbell, ImageOff } from 'lucide-react';
import type { ProductCard as Product } from '../api/types';
import { resolveAssetUrl } from '../api/client';
import { formatPrice } from '../lib/format';

interface Props {
  product: Product;
  favorite: boolean;
  onFavorite: (id: number) => void;
  onAdd: (id: number) => void;
  onOpen: (slug: string) => void;
}
function ProductCardView({ product, favorite, onFavorite, onAdd, onOpen }: Props) {
  const [failed, setFailed] = useState(false);
  return (
    <article className="group cursor-pointer" onClick={() => onOpen(product.slug)}>
      <div className="relative flex h-[156px] sm:h-[240px] items-center justify-center overflow-hidden rounded-xl bg-surface">
        {failed ? (
          <div className="flex flex-col items-center gap-3 text-muted">
            {product.category.section === 'auto' ? <Car size={52} strokeWidth={1.3} /> : <Dumbbell size={52} strokeWidth={1.3} />}
            <ImageOff size={16} />
          </div>
        ) : (
          <img src={resolveAssetUrl(product.image_url)} alt={product.title} loading="lazy" width="800" height="800" onError={() => setFailed(true)} className="h-full w-full object-contain p-2 sm:p-5 transition-transform duration-200 ease-out group-hover:scale-105" />
        )}
        {product.badge && <span className="absolute left-3 top-3 rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-ink">{product.badge}</span>}
        <button type="button" aria-label={favorite ? 'Убрать из избранного' : 'В избранное'} onClick={(event) => { event.stopPropagation(); onFavorite(product.id); }} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/90 text-ink transition hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          <Heart size={18} fill={favorite ? 'currentColor' : 'none'} />
        </button>
        {product.stock > 0 && product.stock <= 5 && <span className="absolute bottom-3 left-3 rounded-md bg-white/90 px-2 py-1 text-xs text-muted">Осталось {product.stock} шт.</span>}
      </div>
      <div className="flex min-h-[145px] flex-col pt-3">
        <p className="text-[13px] text-muted">{product.category.name}</p>
        <h3 className="mt-1 line-clamp-2 min-h-10 text-sm font-medium leading-5 sm:min-h-12 sm:text-base sm:leading-6">{product.title}</h3>
        <div className="mt-auto flex items-end justify-between gap-3 pt-3">
          <div>
            <p className="text-base font-bold tabular-nums sm:text-lg">{formatPrice(product.price)}</p>
            {product.old_price && <p className="text-sm tabular-nums text-muted line-through">{formatPrice(product.old_price)}</p>}
          </div>
          <button type="button" disabled={product.stock === 0} aria-label={`Добавить в корзину: ${product.title}`} onClick={(event) => { event.stopPropagation(); onAdd(product.id); }} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent text-white transition duration-200 hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-line disabled:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <ShoppingBag size={17} />
          </button>
        </div>
        {product.stock === 0 && <p className="mt-1 text-xs text-muted">Нет в наличии</p>}
      </div>
    </article>
  );
}
export const ProductCard = memo(ProductCardView);
