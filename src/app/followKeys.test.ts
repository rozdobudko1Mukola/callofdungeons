import { describe, expect, it } from 'vitest';
import { followKeys } from './useFlip';

const rows = (...names: string[]) => names.map((name) => ({ kind: 'row', name, value: '' }));

describe('followKeys: rows without ids changed on another device', () => {
  const before = rows('a', 'b', 'c', 'd');
  const keys = ['1', '2', '3', '4'];
  const follow = (after: unknown[]) => followKeys(before, after, keys);

  it('the same rows keep their keys', () => expect(follow(rows('a', 'b', 'c', 'd'))).toEqual(keys));
  it('a deleted row loses its key, the rest keep theirs', () => expect(follow(rows('a', 'c', 'd'))).toEqual(['1', '3', '4']));
  it('moved rows keep their keys', () => expect(follow(rows('d', 'a', 'b', 'c'))).toEqual(['4', '1', '2', '3']));
  it('a changed value or name keeps the key', () => {
    expect(follow([...rows('a'), { kind: 'row', name: 'b', value: '+5' }, ...rows('c', 'd')])).toEqual(keys);
    expect(follow(rows('a', 'x', 'c', 'd'))).toEqual(keys);
  });
  it('one deleted and one added at the end: the new row gets a new key', () => {
    const out = follow(rows('a', 'c', 'd', 'x'));
    expect(out.slice(0, 3)).toEqual(['1', '3', '4']);
    expect(keys).not.toContain(out[3]);
  });
  it('equal rows: nothing is shared twice', () => {
    const out = followKeys(rows('', ''), rows('', '', ''), ['1', '2']);
    expect(new Set(out).size).toBe(3);
  });
});
