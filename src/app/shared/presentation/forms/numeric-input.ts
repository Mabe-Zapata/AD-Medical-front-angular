/** Keys that can start an exponent or a sign: clinical measures are plain non-negative numbers. */
const BLOCKED_KEYS: ReadonlySet<string> = new Set(['e', 'E', '+', '-']);

/** Stops the keys that would let a number input hold "1e3", "-2" or "+5". */
export function blockExponentKey(event: KeyboardEvent): void {
  if (BLOCKED_KEYS.has(event.key)) event.preventDefault();
}

/**
 * Reads a number input after a change (typing or paste) and keeps only digits and the decimal point.
 * The DOM value is rewritten too, so a pasted "e" does not stay on screen.
 */
export function cleanNumericInput(event: Event): string {
  const input = event.target as HTMLInputElement;
  const clean = input.value.replace(/[^0-9.]/g, '');
  if (clean !== input.value) input.value = clean;
  return clean;
}
