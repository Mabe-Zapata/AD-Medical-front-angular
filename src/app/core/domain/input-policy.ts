import { sanitizeCode, sanitizeEmail, stripEmoji } from './text';

/**
 * What a text field may contain, applied to every typed value before the form reads it:
 * - text: free text (reasons, descriptions). Digits and symbols stay; emojis and leading spaces go.
 * - letters: names and labels. Letters, spaces, hyphens and apostrophes only.
 * - digits: numeric text. Digits, one decimal separator and a leading minus.
 * - email: no spaces or emojis at all.
 * - code: identifiers and rule codes (letters, digits, "-" and "_").
 * - password: emojis only. A leading space is part of a password and must survive.
 */
export type InputRule = 'text' | 'letters' | 'digits' | 'email' | 'code' | 'password';

export function applyInputRule(value: string, rule: InputRule): string {
  switch (rule) {
    case 'password':
      return stripEmoji(value);
    case 'email':
      return sanitizeEmail(value);
    case 'code':
      return sanitizeCode(stripEmoji(value).replace(/^\s+/, ''));
    case 'letters':
      return stripEmoji(value)
        .replace(/^\s+/, '')
        .replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s'-]/g, '');
    case 'digits':
      return stripEmoji(value)
        .replace(/^\s+/, '')
        .replace(/[^0-9.,-]/g, '');
    case 'text':
      return stripEmoji(value).replace(/^\s+/, '');
  }
}
