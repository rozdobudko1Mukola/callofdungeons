import { describe, expect, it } from 'vitest';
import { parseSpeedInput, readSpeed, speedText } from './speed';

describe('speed (0.5)', () => {
  it.each([['7,5', 7.5], ['7.5', 7.5], [' 9 ', 9], ['0', 0], ['999', 999], ['', null], ['  ', null]])('SPD-03, 05: «%s»', (raw, n) => {
    expect(parseSpeedInput(raw)).toBe(n);
  });
  it.each(['-1', '−1', '1000', '999,5', '9 м', '7,55', '7,', ',5', 'швидко'])('SPD-04: «%s» is an error', (raw) => {
    expect(parseSpeedInput(raw)).toBeUndefined();
  });
  it('label and unit; null and absent are «—», 0 is a number', () => {
    expect([speedText(7.5, 'm'), speedText(30, 'ft'), speedText(0, 'm'), speedText(null, 'm'), speedText(undefined, 'm')]).toEqual([
      '7,5 м',
      '30 фт',
      '0 м',
      '—',
      '—',
    ]);
    expect([readSpeed('9'), readSpeed(-1), readSpeed(undefined), readSpeed(0)]).toEqual([null, null, null, 0]);
  });
});
