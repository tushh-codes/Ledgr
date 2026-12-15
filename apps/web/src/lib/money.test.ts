import { describe, expect, it } from 'vitest';
import { MAX_PAISE_AMOUNT } from '@/config/constants';
import {
  evaluateRupeeExpression,
  formatPaise,
  formatTypingRupees,
  parseRupeesToPaise,
} from './money';

describe('parseRupeesToPaise', () => {
  it('parses valid integer and decimal rupee strings', () => {
    expect(parseRupeesToPaise('0')).toBe(0);
    expect(parseRupeesToPaise('0.01')).toBe(1);
    expect(parseRupeesToPaise('.5')).toBe(50);
    expect(parseRupeesToPaise('100')).toBe(10_000);
    expect(parseRupeesToPaise('1,23,456.5')).toBe(12_345_650);
    expect(parseRupeesToPaise('₹ 1,23,456.50')).toBe(12_345_650);
    expect(parseRupeesToPaise('19.99')).toBe(1999);
  });

  it('rejects invalid, negative, or >2 decimal inputs', () => {
    expect(parseRupeesToPaise('')).toBeNull();
    expect(parseRupeesToPaise('   ')).toBeNull();
    expect(parseRupeesToPaise('-10')).toBeNull();
    expect(parseRupeesToPaise('10.123')).toBeNull();
    expect(parseRupeesToPaise('1.2.3')).toBeNull();
    expect(parseRupeesToPaise('1e4')).toBeNull();
    expect(parseRupeesToPaise('abc')).toBeNull();
  });

  it('guards against Number.MAX_SAFE_INTEGER overflow', () => {
    expect(parseRupeesToPaise('90071992547409.91')).toBe(MAX_PAISE_AMOUNT);
    expect(parseRupeesToPaise('90071992547409.92')).toBeNull();
  });
});

describe('formatPaise', () => {
  it('formats paise with Indian lakh/crore grouping', () => {
    expect(formatPaise(0)).toBe('₹0.00');
    expect(formatPaise(1)).toBe('₹0.01');
    expect(formatPaise(12_345_650)).toBe('₹1,23,456.50');
    expect(formatPaise(-50_000)).toBe('-₹500.00');
    expect(formatPaise(50_000, { showSign: true })).toBe('+₹500.00');
    expect(formatPaise(50_000, { hideDecimalsIfWhole: true })).toBe('₹500');
  });

  it('throws on unsafe or floating-point values', () => {
    expect(() => formatPaise(10.5)).toThrow(RangeError);
  });
});

describe('formatTypingRupees', () => {
  it('preserves decimal point and limits decimals while grouping', () => {
    expect(formatTypingRupees('123456')).toBe('1,23,456');
    expect(formatTypingRupees('123456.')).toBe('1,23,456.');
    expect(formatTypingRupees('123456.599')).toBe('1,23,456.59');
  });
});

describe('evaluateRupeeExpression', () => {
  it('evaluates quick addition and subtraction in integer paise', () => {
    expect(evaluateRupeeExpression('500+250')).toBe(75_000);
    expect(evaluateRupeeExpression('1,200.50 - 200.25 + 100')).toBe(110_025);
    expect(evaluateRupeeExpression('100-150')).toBeNull();
    expect(evaluateRupeeExpression('+100')).toBeNull();
    expect(evaluateRupeeExpression('100+')).toBeNull();
  });
});
