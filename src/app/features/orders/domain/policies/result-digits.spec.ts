import { describe, expect, it } from 'vitest';

import { digitLimitFor, isWithinDigitLimit, maxInputLength } from './result-digits';

describe('digitLimitFor', () => {
  it('glucose and lipids in mg/dL take at most three whole digits, not a six-digit field', () => {
    expect(digitLimitFor('mg/dL')).toEqual({ integer: 3, decimals: 2 });
  });

  it('hemoglobin in g/dL takes two whole digits', () => {
    expect(digitLimitFor('g/dL')).toEqual({ integer: 2, decimals: 1 });
  });

  it('an unknown or missing unit falls back to a generous default', () => {
    expect(digitLimitFor(null)).toEqual({ integer: 4, decimals: 2 });
    expect(digitLimitFor('unidad-rara')).toEqual({ integer: 4, decimals: 2 });
  });
});

describe('isWithinDigitLimit', () => {
  const glucose = digitLimitFor('mg/dL');

  it('accepts a glucose value with three whole digits and a decimal', () => {
    expect(isWithinDigitLimit('125,5', glucose)).toBe(true);
    expect(isWithinDigitLimit('999', glucose)).toBe(true);
  });

  it('refuses a glucose value with four whole digits', () => {
    expect(isWithinDigitLimit('1000', glucose)).toBe(false);
    expect(isWithinDigitLimit('12345', glucose)).toBe(false);
  });

  it('refuses more decimals than the analyte allows', () => {
    expect(isWithinDigitLimit('90.123', glucose)).toBe(false);
  });

  it('accepts a plain number and rejects anything that is not a number', () => {
    expect(isWithinDigitLimit('7', glucose)).toBe(true);
    expect(isWithinDigitLimit('12a', glucose)).toBe(false);
    expect(isWithinDigitLimit('', glucose)).toBe(false);
  });
});

describe('maxInputLength', () => {
  it('lets the field hold the whole digits, the separator and the decimals, and nothing more', () => {
    expect(maxInputLength(digitLimitFor('mg/dL'))).toBe(6);
    expect(maxInputLength(digitLimitFor('g/dL'))).toBe(4);
  });
});
