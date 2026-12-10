import { describe, expect, it } from 'vitest';
import { formatDate, formatMoney } from './quote/format';

describe('format', () => {
  it('formats money as dollars', () => {
    expect(formatMoney('338.00')).toBe('$338.00');
    expect(formatMoney('1234.5')).toBe('$1,234.50');
    expect(formatMoney('-32.00')).toBe('-$32.00');
  });

  it('formats a date without shifting the day', () => {
    expect(formatDate('2026-12-15')).toBe('Tue 15 Dec');
    expect(formatDate('2026-01-01')).toBe('Thu 1 Jan');
  });
});
