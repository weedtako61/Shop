import type { OrderStatus } from '../../api/types';

const COLORS: Record<OrderStatus, string> = {
  new: 'bg-[#FF5A1F]/10 text-[#FF5A1F]',
  confirmed: 'bg-[#2459D9]/10 text-[#2459D9]',
  shipped: 'bg-[#6B46C1]/10 text-[#6B46C1]',
  delivered: 'bg-[#1A7F4B]/10 text-[#1A7F4B]',
  cancelled: 'bg-[#B42318]/10 text-[#B42318]',
};

interface Props {
  status: OrderStatus;
  label: string;
}
export default function StatusBadge({ status, label }: Props) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${COLORS[status]}`}>{label}</span>;
}
