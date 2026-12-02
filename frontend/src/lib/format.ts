export function formatPrice(value: number): string {
  const formatted = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(value);
  return `${formatted.replace(/[\u00a0\u202f]/g, '\u00a0')}\u00a0₽`;
}
export function normalizeSearch(value: string): string {
  return value.trim().toLocaleLowerCase('ru-RU').replace(/ё/g, 'е');
}
export function parseSection(value: string | null): 'auto' | 'sport' | undefined {
  return value === 'auto' || value === 'sport' ? value : undefined;
}
export function parseSort(value: string | null): 'popular' | 'price_asc' | 'price_desc' | 'new' {
  return value === 'price_asc' || value === 'price_desc' || value === 'new' ? value : 'popular';
}
