export interface ProductSpecInput {
  key: string;
  value: string;
}

export function validatePriceFields(
  price: number,
  oldPrice: number | null,
): Partial<Record<'price' | 'old_price', string>> {
  const errors: Partial<Record<'price' | 'old_price', string>> = {};
  if (!Number.isInteger(price) || price <= 0) {
    errors.price = 'Цена должна быть положительным целым числом.';
  }
  if (oldPrice !== null && (
    !Number.isInteger(oldPrice) || !Number.isInteger(price) || oldPrice <= price
  )) {
    errors.old_price = 'Старая цена должна быть выше текущей.';
  }
  return errors;
}

export function validateProductSpecs(specs: ProductSpecInput[]): string | null {
  if (specs.length > 30) return 'Можно добавить не более 30 характеристик.';
  if (specs.some((row) => (
    !row.key.trim() || row.key.trim().length > 100 ||
    !row.value.trim() || row.value.length > 200
  ))) {
    return 'Заполните название и значение каждой характеристики. Значение — до 200 символов.';
  }
  const keys = specs.map((row) => row.key.trim().toLocaleLowerCase('ru-RU'));
  if (new Set(keys).size !== keys.length) return 'Названия характеристик не должны повторяться.';
  return null;
}
