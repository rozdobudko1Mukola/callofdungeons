import { describe, expect, it } from 'vitest';
import { changedText, cutNote, dayText, findNotes, isBlank, noteTitle, parseNote, sortNotes, type Note } from './notes';

const now = new Date(2026, 11, 22, 12, 4);
const note = (id: string, name: string, updatedAt: Date | null, pinned = false, createdAt: Date | null = new Date(2026, 11, 1)): Note => ({
  id,
  name,
  text: 'дракон',
  pinned,
  createdAt,
  updatedAt,
});

describe('notes', () => {
  it('dates: today, yesterday, a day, a day of a past year', () => {
    expect(changedText(new Date(2026, 11, 22, 9, 5), now)).toBe('сьогодні, 09:05');
    expect(changedText(new Date(2026, 11, 21, 22, 48), now)).toBe('вчора, 22:48');
    expect(changedText(new Date(2026, 11, 18), now)).toBe('18 грудня');
    expect(changedText(new Date(2025, 11, 31), new Date(2026, 0, 1, 1, 0))).toBe('вчора, 00:00');
    expect(dayText(new Date(2025, 0, 2), now)).toBe('2 січня 2025');
  });

  it('NT-03, NT-15: without a name the creation date is shown', () => {
    expect(noteTitle(note('a', '', null), now)).toBe('1 грудня');
    expect(noteTitle(note('a', '', null, false, null), now)).toBe('22 грудня');
  });

  it('NT-04: pinned first, then the last changed; an unknown time is now', () => {
    const list = [note('b', 'B', new Date(2)), note('c', 'C', new Date(3)), note('a', 'A', new Date(1), true), note('n', 'N', null)];
    expect(sortNotes(list).map((n) => n.id)).toEqual(['a', 'n', 'c', 'b']);
  });

  it('NT-05: search by the shown name only, any case, edge spaces off', () => {
    const list = [note('a', 'Барон', new Date(1)), note('b', 'Сесія 5', new Date(2)), note('c', '', new Date(3))];
    const ids = (q: string) => findNotes(list, q, now).map((n) => n.id);
    expect(ids('  бАР ')).toEqual(['a']);
    expect(ids('дракон')).toEqual([]);
    expect(ids('1 груд')).toEqual(['c']);
    expect(ids('  ')).toEqual(['c', 'b', 'a']);
  });

  it('NT-09: cut by UTF-16 units, an emoji stays whole', () => {
    expect(cutNote('абвг', 3)).toBe('абв');
    expect(cutNote('аб🐉', 3)).toBe('аб');
    expect(cutNote('аб🐉', 4)).toBe('аб🐉');
  });

  it('only spaces are blank; a broken document is read', () => {
    expect(isBlank({ name: '  ', text: '\n ' })).toBe(true);
    expect(isBlank({ name: '', text: ' а' })).toBe(false);
    expect(parseNote('x', { name: 5, pinned: 'так' })).toEqual({ id: 'x', name: '', text: '', pinned: false, createdAt: null, updatedAt: null });
  });
});
