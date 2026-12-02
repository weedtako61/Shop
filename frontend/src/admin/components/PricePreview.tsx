import { formatPrice } from '../../lib/format';

interface Props {
  price: string;
  oldPrice: string;
  discountPercent: number | null;
  pricingIsSaved: boolean;
}

export default function PricePreview({ price, oldPrice, discountPercent, pricingIsSaved }: Props) {
  const current = Number(price);
  const previous = Number(oldPrice);
  const valid = Number.isInteger(current) && current > 0 && Number.isInteger(previous) && previous > current;
  return (
    <div className="rounded-lg bg-surface px-3 py-3">
      {valid ? <>
        <p className="text-xs text-muted">Предпросмотр цены</p>
        <p className="mt-1 font-semibold">{formatPrice(current)} <span className="ml-2 text-sm font-normal text-muted line-through">{formatPrice(previous)}</span></p>
        {pricingIsSaved && discountPercent !== null
          ? <p className="mt-1 text-xs font-semibold text-[#1A7F4B]">Скидка {discountPercent}%</p>
          : <p className="mt-1 text-xs text-muted">Размер скидки рассчитает сервер после сохранения.</p>}
      </> : <p className="text-xs text-muted">Укажите старую цену выше текущей, чтобы показать скидку.</p>}
    </div>
  );
}
