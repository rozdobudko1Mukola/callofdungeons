import { describe, expect, it } from 'vitest';
import { agoText, isOnlineAt, plural } from './presence';

describe('online and time texts', () => {
  const now = Date.parse('2026-12-16T18:00:00Z');

  it('PRES-1: online when seen within 2 minutes of the moment', () => {
    expect(isOnlineAt(new Date(now - 119_000), now)).toBe(true);
    expect(isOnlineAt(new Date(now - 121_000), now)).toBe(false);
    expect(isOnlineAt(null, now)).toBe(false);
  });

  it('PRES-2: «15 хв тому», hours, then the date', () => {
    expect(agoText(now - 20_000, now)).toBe('щойно');
    expect(agoText(now - 15 * 60_000, now)).toBe('15 хв тому');
    expect(agoText(now - 3 * 3600_000, now)).toBe('3 год тому');
    expect(agoText(now - 3 * 86400_000, now)).toMatch(/^\d\d\.\d\d$/);
  });

  it('PRES-3: Ukrainian plural of «гравець»', () => {
    const w = ['гравець', 'гравці', 'гравців'] as const;
    expect([0, 1, 2, 4, 5, 11, 12, 21, 22, 25].map((n) => plural(n, ...w))).toEqual([
      'гравців', 'гравець', 'гравці', 'гравці', 'гравців', 'гравців', 'гравців', 'гравець', 'гравці', 'гравців',
    ]);
  });
});
