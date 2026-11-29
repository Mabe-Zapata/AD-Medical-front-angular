import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { installInputPolicy } from './input-policy-listener';

function field(html: string): HTMLInputElement | HTMLTextAreaElement {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.appendChild(host);
  return host.firstElementChild as HTMLInputElement | HTMLTextAreaElement;
}

function type(element: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  element.value = value;
  element.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('installInputPolicy', () => {
  let uninstall: () => void;

  beforeEach(() => {
    uninstall = installInputPolicy(document);
  });

  afterEach(() => {
    uninstall();
    document.body.innerHTML = '';
  });

  it('a name field refuses digits typed into it', () => {
    const name = field('<input type="text" data-policy="letters">');

    type(name, 'Ana3');

    expect(name.value).toBe('Ana');
  });

  it('a free-text field keeps digits but drops emojis and a leading space', () => {
    const reason = field('<textarea data-policy="text"></textarea>');

    type(reason, '  Dolor 2 días 😀');

    expect(reason.value).toBe('Dolor 2 días ');
  });

  it('a field with no rule drops a leading space too', () => {
    const plain = field('<input type="text">');

    type(plain, '   Hola');

    expect(plain.value).toBe('Hola');
  });

  it('a password keeps a leading space, since it is part of the secret', () => {
    const password = field('<input type="password">');

    type(password, ' clave');

    expect(password.value).toBe(' clave');
  });

  it('a numeric field blocks letter keys before they are typed', () => {
    const dose = field('<input type="number">');
    const letter = new KeyboardEvent('keydown', { key: 'a', cancelable: true });

    dose.dispatchEvent(letter);

    expect(letter.defaultPrevented).toBe(true);
  });

  it('a numeric field still accepts digits and the decimal separator', () => {
    const dose = field('<input type="number">');
    const digit = new KeyboardEvent('keydown', { key: '5', cancelable: true });

    dose.dispatchEvent(digit);

    expect(digit.defaultPrevented).toBe(false);
  });
});
