import { formatPrice } from '../../lib/format';

interface Props { price: string; oldPrice: string; }
export default function PricePreview({ price, oldPrice }: Props) {
  const current = Number(price);
  const previous = Number(oldPrice);
  const valid = Number.isInteger(current) && current > 0 && Number.isInteger(previous) && previous > current;
  const discount = valid ? Math.floor(((previous - current) / previous) * 100) : 0;
  return (
    <div className="rounded-lg bg-surface px-3 py-3">
      {valid ? <><p className="text-xs text-muted">Цена со скидкой</p><p className="mt-1 font-semibold">{formatPrice(current)} <span className="ml-2 text-sm font-normal text-muted line-through">{formatPrice(previous)}</span></p><p className="mt-1 text-xs font-semibold text-[#1A7F4B]">Скидка {discount}%</p></> : <p className="text-xs text-muted">Укажите старую цену выше текущей, чтобы показать скидку.</p>}
    </div>
  );
}
