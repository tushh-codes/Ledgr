import { describe, expect, it } from 'vitest';
import { MAX_PAISE_AMOUNT } from '@/config/constants';
import {
  evaluateRupeeExpression,
  formatPaise,
  formatTypingRupees,
  paiseToRupeeInputString,
  parseRupeesToPaise,
} from './money';

describe('parseRupeesToPaise', () => {
  it('parses valid integer, decimal, comma-grouped, and INR-prefixed strings', () => {
    expect(parseRupeesToPaise('0')).toBe(0);
    expect(parseRupeesToPaise('0.00')).toBe(0);
    expect(parseRupeesToPaise('0.01')).toBe(1);
    expect(parseRupeesToPaise('.5')).toBe(50);
    expect(parseRupeesToPaise('.05')).toBe(5);
    expect(parseRupeesToPaise('100')).toBe(10_000);
    expect(parseRupeesToPaise('1,23,456.5')).toBe(12_345_650);
    expect(parseRupeesToPaise('₹ 1,23,456.50')).toBe(12_345_650);
    expect(parseRupeesToPaise('10,00,00,000')).toBe(10_000_000_000);
    expect(parseRupeesToPaise('19.99')).toBe(1999);
  });

  it('rejects invalid, negative, scientific notation, or >2 decimal inputs', () => {
    expect(parseRupeesToPaise('')).toBeNull();
    expect(parseRupeesToPaise('   ')).toBeNull();
    expect(parseRupeesToPaise('-10')).toBeNull();
    expect(parseRupeesToPaise('+10')).toBeNull();
    expect(parseRupeesToPaise('10.123')).toBeNull();
    expect(parseRupeesToPaise('1.2.3')).toBeNull();
    expect(parseRupeesToPaise('1e4')).toBeNull();
    expect(parseRupeesToPaise('.')).toBeNull();
    expect(parseRupeesToPaise('abc')).toBeNull();
  });

  it('guards against Number.MAX_SAFE_INTEGER overflow', () => {
    expect(parseRupeesToPaise('90071992547409.91')).toBe(MAX_PAISE_AMOUNT);
    expect(parseRupeesToPaise('90071992547409.92')).toBeNull();
  });
});

describe('formatPaise', () => {
  it('formats paise with Indian lakh/crore grouping and sign options', () => {
    expect(formatPaise(0)).toBe('₹0.00');
    expect(formatPaise(0, { showSign: true })).toBe('₹0.00');
    expect(formatPaise(1)).toBe('₹0.01');
    expect(formatPaise(12_345_650)).toBe('₹1,23,456.50');
    expect(formatPaise(1_23_45_67_890)).toBe('₹1,23,45,678.90');
    expect(formatPaise(-50_000)).toBe('-₹500.00');
    expect(formatPaise(-25_000, { showSign: true })).toBe('-₹250.00');
    expect(formatPaise(50_000, { showSign: true })).toBe('+₹500.00');
    expect(formatPaise(50_000, { hideDecimalsIfWhole: true })).toBe('₹500');
    expect(formatPaise(50_005, { hideDecimalsIfWhole: true })).toBe('₹500.05');
  });

  it('throws on unsafe or floating-point values', () => {
    expect(() => formatPaise(10.5)).toThrow(RangeError);
    expect(() => formatPaise(Number.NaN)).toThrow(RangeError);
    expect(() => formatPaise(MAX_PAISE_AMOUNT + 1)).toThrow(RangeError);
  });
});

describe('formatTypingRupees & paiseToRupeeInputString', () => {
  it('preserves decimal point and limits decimals while grouping', () => {
    expect(formatTypingRupees('')).toBe('');
    expect(formatTypingRupees('abc')).toBe('');
    expect(formatTypingRupees('123456')).toBe('1,23,456');
    expect(formatTypingRupees('123456.')).toBe('1,23,456.');
    expect(formatTypingRupees('.5')).toBe('0.5');
    expect(formatTypingRupees('123456.599')).toBe('1,23,456.59');
  });

  it('converts integer paise to clean editable rupee input strings', () => {
    expect(paiseToRupeeInputString(0)).toBe('0');
    expect(paiseToRupeeInputString(-25_000)).toBe('');
    expect(paiseToRupeeInputString(100_000)).toBe('1,000');
    expect(paiseToRupeeInputString(10_050)).toBe('100.50');
    expect(paiseToRupeeInputString(10.5)).toBe('');
  });
});

describe('evaluateRupeeExpression', () => {
  it('evaluates quick multi-term addition and subtraction in exact integer paise', () => {
    expect(evaluateRupeeExpression('500+250')).toBe(75_000);
    expect(evaluateRupeeExpression('0.10 + 0.20')).toBe(30);
    expect(evaluateRupeeExpression('1,200.50 - 200.25 + 100')).toBe(110_025);
    expect(evaluateRupeeExpression('500 - 500')).toBe(0);
    expect(evaluateRupeeExpression('500')).toBe(50_000);
  });

  it('rejects negative totals, leading operators, double operators, and invalid operands', () => {
    expect(evaluateRupeeExpression('')).toBeNull();
    expect(evaluateRupeeExpression('   ')).toBeNull();
    expect(evaluateRupeeExpression('100-150')).toBeNull();
    expect(evaluateRupeeExpression('+100')).toBeNull();
    expect(evaluateRupeeExpression('-100')).toBeNull();
    expect(evaluateRupeeExpression('100+')).toBeNull();
    expect(evaluateRupeeExpression('100++50')).toBeNull();
    expect(evaluateRupeeExpression('100--50')).toBeNull();
    expect(evaluateRupeeExpression('100+abc')).toBeNull();
  });
});
