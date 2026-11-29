/**
 * Calendar rules for date fields. Dates are ISO `yyyy-mm-dd` strings, which compare correctly as text.
 * An empty string means "not set" and never blocks the other end of a range.
 */

/** A range is valid when its start is not after its end. An open end is always valid. */
export function isOrderedRange(from: string, to: string): boolean {
  return !from || !to || from <= to;
}

/**
 * The limits the two pickers of a range must show: the start can not be picked past the end, and the
 * end can not be picked before the start.
 */
export function dateBounds(from: string, to: string): { fromMax: string | undefined; toMin: string | undefined } {
  return { fromMax: to || undefined, toMin: from || undefined };
}

/** A date that already happened (a vaccine given, an event recorded) can not be later than today. */
export function isNotFuture(date: string, today: string): boolean {
  return !date || date <= today;
}
