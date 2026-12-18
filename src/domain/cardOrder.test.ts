import { describe, expect, it } from 'vitest';
import { canMoveCard, dropIndex, moveCard, orderRows } from './cardOrder';

const rows = (...uids: string[]) => uids.map((uid) => ({ uid }));
const uidOf = (r: { uid: string }) => r.uid;

describe('dashboard card order (21, 129, 130)', () => {
  it('no stored order: as given (newest first)', () => {
    expect(orderRows(rows('c', 'b', 'a'), undefined, uidOf).map(uidOf)).toEqual(['c', 'b', 'a']);
  });

  it('DO-07: a new player first; gone uids ignored; a replaced character keeps the uid and the place', () => {
    expect(orderRows(rows('new', 'c', 'b', 'a'), ['a', 'gone', 'c', 'b'], uidOf).map(uidOf)).toEqual(['new', 'a', 'c', 'b']);
  });

  it('DO-03: «Нижче» on the first moves it one down; edges', () => {
    expect(moveCard(['a', 'b', 'c'], 'a', 1)).toEqual(['b', 'a', 'c']);
    expect(moveCard(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c']);
    expect(canMoveCard(['a', 'b'], 'a', -1)).toBe(false);
    expect(canMoveCard(['a', 'b'], 'a', 1)).toBe(true);
    expect(canMoveCard(['a', 'b'], 'b', 1)).toBe(false);
  });

  it('dropIndex: reading order in a grid of two columns', () => {
    // a b / c d, centres 50 / 150 across, 50 / 150 down, half height 40.
    const box = (x: number, y: number) => ({ x, y, halfH: 40 });
    const others = [box(50, 50), box(150, 50), box(50, 150), box(150, 150)];
    expect(dropIndex(others, { x: 10, y: 10 })).toBe(0);
    expect(dropIndex(others, { x: 100, y: 50 })).toBe(1);
    expect(dropIndex(others, { x: 200, y: 60 })).toBe(2);
    expect(dropIndex(others, { x: 100, y: 150 })).toBe(3);
    expect(dropIndex(others, { x: 0, y: 400 })).toBe(4);
  });
});
