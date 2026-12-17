import { describe, expect, it } from 'vitest';
import { finishForgetting, forgetDeviceKeys } from './deviceKeys';

describe('device keys after «Вийти» (DATA_MODEL сценарій 16)', () => {
  it('PRF-D1: app keys go now and again on the next start; other keys stay', () => {
    localStorage.setItem('cod.synced.x', '1');
    localStorage.setItem('other', 'keep');
    forgetDeviceKeys();
    expect(localStorage.getItem('cod.synced.x')).toBeNull();
    // A screen still mounted writes again before the reload.
    localStorage.setItem('cod.membersSyncedAt.k1', '5');
    finishForgetting();
    expect(localStorage.getItem('cod.membersSyncedAt.k1')).toBeNull();
    expect(localStorage.getItem('other')).toBe('keep');
    // Only once: a later start leaves new keys alone.
    localStorage.setItem('cod.synced.y', '1');
    finishForgetting();
    expect(localStorage.getItem('cod.synced.y')).toBe('1');
  });
});
