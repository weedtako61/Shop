import { describe, expect, it } from 'vitest';
import { formatPrice, normalizeSearch, parseSection } from './format';

describe('format helpers', () => {
  it('formats integer rubles with a non-breaking space', () => {
    expect(formatPrice(1890)).toBe('1 890 ₽');
  });
  it('normalizes Russian search text', () => {
    expect(normalizeSearch('  ЁЛКА ДЕРЖАТЕЛЬ ')).toBe('елка держатель');
  });
  it('ignores invalid URL section values', () => {
    expect(parseSection('auto')).toBe('auto');
    expect(parseSection('other')).toBeUndefined();
  });
});
