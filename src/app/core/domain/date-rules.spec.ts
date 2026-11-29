import { describe, expect, it } from 'vitest';

import { dateBounds, isOrderedRange, isNotFuture } from './date-rules';

describe('date rules', () => {
  it('a range end can not be before its start', () => {
    expect(isOrderedRange('2026-03-01', '2026-03-01')).toBe(true);
    expect(isOrderedRange('2026-03-01', '2026-02-28')).toBe(false);
  });

  it('an open range is valid until both ends are set', () => {
    expect(isOrderedRange('', '2026-02-28')).toBe(true);
    expect(isOrderedRange('2026-03-01', '')).toBe(true);
  });

  it('the start of a range can not go past its end, and the end can not go before its start', () => {
    expect(dateBounds('2026-03-01', '2026-03-31')).toEqual({ fromMax: '2026-03-31', toMin: '2026-03-01' });
    expect(dateBounds('', '')).toEqual({ fromMax: undefined, toMin: undefined });
  });

  it('a date that already happened is not in the future, relative to today', () => {
    expect(isNotFuture('2026-11-28', '2026-11-28')).toBe(true);
    expect(isNotFuture('2026-11-29', '2026-11-28')).toBe(false);
    expect(isNotFuture('', '2026-11-28')).toBe(true);
  });
});
