import { describe, expect, it } from 'vitest';
import { agoText, isOnlineAt, justAdded, plural, clockText, newlyChanged } from './presence';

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

describe('dashboard highlight and last known time (spec розд. 5)', () => {
  it('PRS-H1: first sight lights nothing; a newer change lights; an older or equal one does not', () => {
    const seen = new Map<string, number | null>();
    expect(newlyChanged(seen, [{ id: 'a', changedAt: 10 }, { id: 'b', changedAt: null }])).toEqual([]);
    expect(newlyChanged(seen, [{ id: 'a', changedAt: 10 }, { id: 'b', changedAt: 5 }])).toEqual(['b']);
    expect(newlyChanged(seen, [{ id: 'a', changedAt: 20 }, { id: 'b', changedAt: 5 }])).toEqual(['a']);
    expect(newlyChanged(seen, [{ id: 'a', changedAt: 15 }])).toEqual([]);
    // A new card (a player just added) is not lit.
    expect(newlyChanged(seen, [{ id: 'c', changedAt: 99 }])).toEqual([]);
  });

  it('PRS-H2: «20:41» today, the date on another day', () => {
    const now = new Date(2026, 11, 17, 21, 5).getTime();
    expect(clockText(new Date(2026, 11, 17, 20, 41).getTime(), now)).toBe('20:41');
    expect(clockText(new Date(2026, 11, 16, 20, 41).getTime(), now)).toBe('16.12');
  });
});

describe('justAdded (275)', () => {
  const list = (campaignId: string | null, id = 'c1') => [{ id, campaignId }];
  const server = (l: ReturnType<typeof list>) => ({ list: l, fromCache: false });

  it('ON-01, ON-05: a new campaign or another one counts; the same one and leaving do not', () => {
    expect(justAdded(server(list(null)), list('k1'))).toBe(true);
    expect(justAdded(server(list('k1')), list('k2'))).toBe(true);
    expect(justAdded(server(list('k1')), list('k1'))).toBe(false);
    expect(justAdded(server(list('k1')), list(null))).toBe(false);
  });

  it('ON-06: the first list, and characters the cache of a new device did not know, are not new', () => {
    expect(justAdded(null, list('k1'))).toBe(false);
    expect(justAdded({ list: [], fromCache: true }, list('k1'))).toBe(false);
    expect(justAdded(server([]), list('k1'))).toBe(true);
  });
});
