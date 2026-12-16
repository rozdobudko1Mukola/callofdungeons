import { describe, expect, it } from 'vitest';
import { charLength, checkEmail, limitChars, normalizeDisplayName } from './text';

describe('text limits', () => {
  it('TXT-1: counts characters, not UTF-16 units', () => {
    expect(charLength('Ґанок')).toBe(5);
    expect(charLength('𝔄𝔟')).toBe(2);
  });

  it('TXT-2: limitChars keeps surrogate pairs whole', () => {
    expect(limitChars('𝔄𝔟𝔠', 2)).toBe('𝔄𝔟');
    expect(limitChars('Арін', 40)).toBe('Арін');
  });

  it('TXT-3: display name trimmed and cut to 40 characters', () => {
    expect(normalizeDisplayName('  Мукола  ')).toBe('Мукола');
    expect(normalizeDisplayName('   ')).toBe('');
    expect(normalizeDisplayName(null)).toBe('');
    expect(charLength(normalizeDisplayName('ж'.repeat(45)))).toBe(40);
    // A cut that ends on a space must not leave an edge space (rules reject it).
    expect(normalizeDisplayName(`${'ж'.repeat(39)} кінець`)).toBe('ж'.repeat(39));
  });

  it('TXT-4: email check before sending a link', () => {
    expect(checkEmail('  ')).toEqual({ ok: false, reason: 'empty' });
    expect(checkEmail('name.example.com')).toEqual({ ok: false, reason: 'noAt' });
    expect(checkEmail(' name@example.com ')).toEqual({ ok: true, email: 'name@example.com' });
  });
});
