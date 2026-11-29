import { describe, expect, it } from 'vitest';

import { positionProblem, roundCoordinate } from './sede-position';

describe('positionProblem', () => {
  it('accepts a complete pair inside the world range, and no position at all', () => {
    expect(positionProblem(-0.2201, -78.5123)).toBeNull();
    expect(positionProblem(90, -180)).toBeNull();
    expect(positionProblem(null, null)).toBeNull();
  });

  it('refuses one coordinate without the other', () => {
    expect(positionProblem(-0.2201, null)).toBe('incomplete');
    expect(positionProblem(null, -78.5)).toBe('incomplete');
  });

  it('refuses a coordinate outside its range or not a finite number', () => {
    expect(positionProblem(90.1, 0)).toBe('outOfRange');
    expect(positionProblem(0, -180.5)).toBe('outOfRange');
    expect(positionProblem(Number.NaN, 0)).toBe('outOfRange');
  });
});

describe('roundCoordinate', () => {
  it('keeps the six decimals the backend stores', () => {
    expect(roundCoordinate(-0.22012345678)).toBe(-0.220123);
  });
});
