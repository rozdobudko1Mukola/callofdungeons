import { describe, expect, it } from 'vitest';
import { canIncrease, changePair, flipSign, limitToMax } from './numbers';

describe('limitToMax', () => {
  it('N-02: 40 with max 31 is saved as 31', () => expect(limitToMax(40, 31)).toBe(31));
  it('N-04: max 0 is no limit', () => expect(limitToMax(12, 0)).toBe(12));
  it('keeps a value below the max', () => expect(limitToMax(10, 31)).toBe(10));
});

describe('canIncrease', () => {
  it('N-01: off at the max', () => {
    expect(canIncrease(30, 31)).toBe(true);
    expect(canIncrease(31, 31)).toBe(false);
  });
  it('N-05: resource 2 / 2 is at the max', () => expect(canIncrease(2, 2)).toBe(false));
  it('no max: always on', () => expect(canIncrease(99, 0)).toBe(true));
});

describe('changePair', () => {
  it('N-03: lowering the max below current lowers current in the same value', () => {
    expect(changePair({ current: 30, max: 31 }, { max: 25 })).toEqual({ current: 25, max: 25 });
  });
  it('N-02: a typed current above the max is the max', () => {
    expect(changePair({ current: 10, max: 31 }, { current: 40 })).toEqual({ current: 31, max: 31 });
  });
  it('N-04: max 0 does not limit', () => {
    expect(changePair({ current: 0, max: 0 }, { current: 12 })).toEqual({ current: 12, max: 0 });
  });
  it('raising the max keeps current; max 0 keeps current', () => {
    expect(changePair({ current: 20, max: 31 }, { max: 40 })).toEqual({ current: 20, max: 40 });
    expect(changePair({ current: 20, max: 31 }, { max: 0 })).toEqual({ current: 20, max: 0 });
  });
  it('keeps other fields and leaves old data alone when neither changes', () => {
    expect(changePair({ current: 40, max: 31, temp: 5 }, { temp: 50 } as never)).toEqual({ current: 40, max: 31, temp: 50 });
  });
});

describe('flipSign', () => {
  it('N-07: 2 → −2 → 2; 0 stays 0', () => {
    expect(flipSign(2)).toBe(-2);
    expect(flipSign(-2)).toBe(2);
    expect(Object.is(flipSign(0), 0)).toBe(true);
  });
});
