import { describe, expect, it } from 'vitest';
import { validatePriceFields, validateProductSpecs } from './productValidation';

describe('validatePriceFields', () => {
  it('requires a positive integer price and a higher old price', () => {
    expect(validatePriceFields(0, null)).toEqual({
      price: 'Цена должна быть положительным целым числом.',
    });
    expect(validatePriceFields(1000, 1000)).toEqual({
      old_price: 'Старая цена должна быть выше текущей.',
    });
    expect(validatePriceFields(800, 1000)).toEqual({});
  });
});

describe('validateProductSpecs', () => {
  it('rejects empty, duplicate and overlong specification values', () => {
    expect(validateProductSpecs([{ key: 'Материал', value: '' }])).toContain('Заполните');
    expect(validateProductSpecs([
      { key: 'Материал', value: 'Сталь' },
      { key: ' материал ', value: 'Алюминий' },
    ])).toContain('не должны повторяться');
    expect(validateProductSpecs([{ key: 'Материал', value: 'x'.repeat(201) }])).toContain('до 200');
  });

  it('rejects more than 30 specification rows', () => {
    const rows = Array.from({ length: 31 }, (_, index) => ({
      key: `Характеристика ${index}`,
      value: 'Значение',
    }));
    expect(validateProductSpecs(rows)).toBe('Можно добавить не более 30 характеристик.');
  });
});
