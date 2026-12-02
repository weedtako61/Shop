export const PAGE_SIZE = 12;
export const STATUS_STEPS = [
  { key: 'new', label: 'Принят' },
  { key: 'confirmed', label: 'Подтверждён' },
  { key: 'shipped', label: 'В пути' },
  { key: 'delivered', label: 'Доставлен' }
] as const;
