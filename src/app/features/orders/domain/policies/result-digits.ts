/**
 * How many digits a numeric result can have, by its unit. A glucose value never needs six digits
 * before the decimal point, so the limit follows the kind of measurement, not one size for all.
 * An unknown unit gets a generous default, so a new analyte is never blocked by a missing entry.
 */
export interface DigitLimit {
  /** Digits before the decimal separator. */
  readonly integer: number;
  /** Digits after the decimal separator. */
  readonly decimals: number;
}

const DEFAULT_LIMIT: DigitLimit = { integer: 4, decimals: 2 };

const LIMIT_BY_UNIT: Readonly<Record<string, DigitLimit>> = {
  'mg/dL': { integer: 3, decimals: 2 }, // glucose, lipids, creatinine
  'g/dL': { integer: 2, decimals: 1 }, // hemoglobin
  '%': { integer: 2, decimals: 1 }, // HbA1c
  'mg/L': { integer: 3, decimals: 2 }, // C-reactive protein
  'ug/L': { integer: 4, decimals: 2 }, // ferritin
  'fL': { integer: 3, decimals: 1 }, // mean corpuscular volume
  '10^3/uL': { integer: 3, decimals: 2 }, // leukocytes, platelets
  '10^6/uL': { integer: 1, decimals: 2 }, // red blood cells
};

export function digitLimitFor(unit: string | null | undefined): DigitLimit {
  return (unit && LIMIT_BY_UNIT[unit]) || DEFAULT_LIMIT;
}

/** True when the text is a plain number (one decimal separator, "." or ",") within the limit. */
export function isWithinDigitLimit(text: string, limit: DigitLimit): boolean {
  const match = /^(\d+)(?:[.,](\d+))?$/.exec(text.trim());
  if (!match) return false;
  const [, whole, fraction] = match;
  if (whole.length > limit.integer) return false;
  return fraction === undefined || fraction.length <= limit.decimals;
}

/** The longest text the field needs: its whole digits, one separator and its decimals. */
export function maxInputLength(limit: DigitLimit): number {
  return limit.integer + 1 + limit.decimals;
}
