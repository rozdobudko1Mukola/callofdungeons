import { describe, expect, it } from 'vitest';
import { hintNames, matchRoster, readRosterHint, type RosterHint } from './restoredRoster';

const hint = (names: string[]): RosterHint => ({ names, matched: [], dashboardShown: true, closed: false });

describe('«У копії були: …» (decision 138)', () => {
  it('HC-02: a character with the same name, letter case ignored, removes the name', () => {
    expect(matchRoster(hint(['Арін', 'Лілея']), [{ id: 'c1', name: 'арін' }]).names).toEqual(['Лілея']);
  });

  it('HC-03: every name matched — nothing left to show', () => {
    const h = matchRoster(hint(['Арін', 'Лілея']), [
      { id: 'c1', name: 'Арін' },
      { id: 'c2', name: 'Лілея' },
    ]);
    expect(hintNames(h)).toEqual([]);
  });

  it('HC-08: two «Арін» in the copy — one added Арін removes one', () => {
    expect(matchRoster(hint(['Арін', 'Арін', 'Лілея']), [{ id: 'c1', name: 'Арін' }]).names).toEqual(['Арін', 'Лілея']);
  });

  it('HC-09: removing the player does not bring the name back; re-adding the same character does not count twice', () => {
    const added = matchRoster(hint(['Арін', 'Арін']), [{ id: 'c1', name: 'Арін' }]);
    const removed = matchRoster(added, []);
    expect(removed.names).toEqual(['Арін']);
    expect(matchRoster(removed, [{ id: 'c1', name: 'Арін' }]).names).toEqual(['Арін']);
  });

  it('a renamed character never matches; nothing changes → the same object', () => {
    const h = hint(['Арін']);
    expect(matchRoster(h, [{ id: 'c1', name: 'Арінель' }])).toBe(h);
  });

  it('HC-06: a closed hint shows nothing; a 0.3 value (bare list) still reads, not yet shown on the dashboard', () => {
    expect(hintNames({ ...hint(['Арін']), closed: true })).toEqual([]);
    expect(readRosterHint(['Арін', 5])).toEqual({ names: ['Арін'], matched: [], dashboardShown: false, closed: false });
    expect(readRosterHint('x')).toBeNull();
  });
});
