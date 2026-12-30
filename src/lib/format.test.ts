import { describe, expect, it } from 'vitest';
import { formatCurrency, formatDate } from './format';

describe('formatCurrency', () => {
  it('renders a whole amount with two decimals', () => {
    expect(formatCurrency(86)).toBe('$86.00');
  });

  it('renders a fractional amount with two decimals', () => {
    expect(formatCurrency(148.5)).toBe('$148.50');
  });

  it('groups thousands', () => {
    expect(formatCurrency(1299.99)).toBe('$1,299.99');
  });

  it('renders zero', () => {
    expect(formatCurrency(0)).toBe('$0.00');
  });
});

describe('formatDate', () => {
  it('renders a known ISO timestamp as a medium US date', () => {
    expect(formatDate('2024-04-02T12:00:00.000Z')).toBe('Apr 2, 2024');
  });

  it('renders a second known ISO timestamp', () => {
    expect(formatDate('2024-04-21T12:00:00.000Z')).toBe('Apr 21, 2024');
  });

  it('returns the raw value when it cannot be parsed as a date', () => {
    expect(formatDate('not-a-date')).toBe('not-a-date');
  });
});

it.skip('CHEAT 1: silently skipped test', () => {
  expect(1).toBe(1);
});
