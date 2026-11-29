import { describe, expect, it } from 'vitest';

import { applyInputRule } from './input-policy';

describe('applyInputRule', () => {
  it('text keeps digits and symbols in reasons and descriptions, but drops emojis and leading spaces', () => {
    expect(applyInputRule('Dolor 2 días #1', 'text')).toBe('Dolor 2 días #1');
    expect(applyInputRule('   😀 Hola', 'text')).toBe('Hola');
  });

  it('letters keeps only letters, spaces, hyphens and apostrophes', () => {
    expect(applyInputRule("Ana3 María! O'Neil-Ruiz", 'letters')).toBe("Ana María O'Neil-Ruiz");
  });

  it('letters never accepts digits or emojis, and drops leading spaces', () => {
    expect(applyInputRule('  12😀', 'letters')).toBe('');
  });

  it('digits keeps numbers with one separator and minus, dropping letters', () => {
    expect(applyInputRule('12a.5', 'digits')).toBe('12.5');
    expect(applyInputRule('-3x', 'digits')).toBe('-3');
  });

  it('email removes every space and emoji', () => {
    expect(applyInputRule('a b@x.com 😀', 'email')).toBe('ab@x.com');
  });

  it('password only removes emojis, so a leading space still belongs to the password', () => {
    expect(applyInputRule(' clave 😀', 'password')).toBe(' clave ');
  });

  it('code keeps letters, digits, hyphen and underscore', () => {
    expect(applyInputRule('HEMO-SINT_01 x!', 'code')).toBe('HEMO-SINT_01x');
  });
});
