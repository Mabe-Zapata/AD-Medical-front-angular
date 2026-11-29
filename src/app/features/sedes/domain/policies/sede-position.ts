/** A map position for a sede. Both coordinates are required together. */
export interface SedePosition {
  readonly latitude: number;
  readonly longitude: number;
}

/**
 * The problem with a latitude and longitude pair, or null when it is usable. The pair is either
 * fully set and inside the world's range, or fully empty: one coordinate alone places nothing.
 */
export function positionProblem(
  latitude: number | null,
  longitude: number | null,
): 'incomplete' | 'outOfRange' | null {
  if (latitude === null && longitude === null) return null;
  if (latitude === null || longitude === null) return 'incomplete';
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return 'outOfRange';
  if (latitude < -90 || latitude > 90) return 'outOfRange';
  if (longitude < -180 || longitude > 180) return 'outOfRange';
  return null;
}

/** Rounds a coordinate to the six decimals the backend stores, so a dragged marker stays exact. */
export function roundCoordinate(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}
