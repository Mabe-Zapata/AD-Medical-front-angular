import { describe, expect, it, vi } from 'vitest';

import { blockExponentKey, cleanNumericInput } from './numeric-input';

describe('numeric inputs', () => {
  it('stops the keys that would type an exponent or a sign', () => {
    for (const key of ['e', 'E', '+', '-']) {
      const event = new KeyboardEvent('keydown', { key, cancelable: true });
      blockExponentKey(event);
      expect(event.defaultPrevented).toBe(true);
    }
  });

  it('lets digits and the decimal point through', () => {
    const event = new KeyboardEvent('keydown', { key: '5', cancelable: true });
    blockExponentKey(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it('removes an e pasted into the field and rewrites what is on screen', () => {
    const input = document.createElement('input');
    input.type = 'number';
    input.value = '12e3';
    const clean = cleanNumericInput({ target: input } as unknown as Event);
    expect(clean).toBe('123');
    expect(input.value).toBe('123');
  });
});
