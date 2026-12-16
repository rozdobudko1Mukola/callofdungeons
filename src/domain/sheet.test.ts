import { describe, expect, it } from 'vitest';
import { COMBAT_TAB, SYSTEM_KEYS, newPublicSheet, nextHp, summaryFromSystem } from './sheet';
import type { HpData } from './types';

describe('starting sheet (spec розд. 3, схема 31)', () => {
  it('SHEET-1: exactly the five system blocks, numbers 0, no conditions, in «Бій»', () => {
    const s = newPublicSheet();
    expect(Object.keys(s.system).sort()).toEqual([...SYSTEM_KEYS].sort());
    expect(s.system.hp.data).toEqual({ current: 0, max: 0, temp: 0, deathSaves: { successes: 0, failures: 0 } });
    expect(s.system.ac.data.value).toBe(0);
    expect(s.system.passivePerception.data.value).toBe(0);
    expect(s.system.initiativeBonus.data.value).toBe(0);
    expect(s.system.conditions.data).toEqual({ items: [], exhaustion: 0 });
    expect(s.system.conditions.mode).toBe('dynamic');
    expect(s.system.conditions.title).toBe('Стани');
    for (const k of SYSTEM_KEYS) {
      expect(s.system[k].tabId).toBe(COMBAT_TAB);
      expect(s.system[k].systemRole).toBe(k);
      expect(s.system[k].locked).toBe(false);
    }
    expect(s.tabs[COMBAT_TAB]?.title).toBe('Бій');
  });

  it('SHEET-2: order ХП, КЗ, Ініціатива, Пас. уваж., Стани; ХП dynamic, the rest static', () => {
    const { system } = newPublicSheet();
    expect(
      [system.hp, system.ac, system.initiativeBonus, system.passivePerception, system.conditions].map((b) => b.order),
    ).toEqual([0, 1, 2, 3, 4]);
    expect(system.hp.mode).toBe('dynamic');
    expect(system.ac.mode).toBe('static');
  });

  it('SHEET-3: no regular blocks at the start', () => {
    for (const tab of Object.values(newPublicSheet().tabs)) expect(tab.blocks).toEqual({});
  });

  it('SHEET-4: each call returns a fresh object', () => {
    const a = newPublicSheet();
    a.system.hp.data.current = 5;
    expect(newPublicSheet().system.hp.data.current).toBe(0);
  });
});

describe('HP and death saves', () => {
  const dying: HpData = { current: 0, max: 20, temp: 0, deathSaves: { successes: 2, failures: 1 } };

  it('HP-1: HP above 0 resets death saves in the same write', () => {
    expect(nextHp(dying, { current: 5 })).toEqual({ ...dying, current: 5, deathSaves: { successes: 0, failures: 0 } });
  });

  it('HP-2: HP 0 or below keeps the marks', () => {
    expect(nextHp(dying, { temp: 3 }).deathSaves).toEqual({ successes: 2, failures: 1 });
    expect(nextHp(dying, { current: -2 }).deathSaves).toEqual({ successes: 2, failures: 1 });
  });

  it('HP-3: old value is not changed', () => {
    nextHp(dying, { current: 7 });
    expect(dying.deathSaves.successes).toBe(2);
  });

  it('HP-4: summary is copied from the system blocks', () => {
    const s = newPublicSheet();
    s.system.hp.data = { ...s.system.hp.data, current: 24, max: 31 };
    s.system.ac.data.value = 16;
    s.system.initiativeBonus.data.value = 3;
    s.system.passivePerception.data.value = 13;
    expect(summaryFromSystem(s.system)).toEqual({ hp: 24, hpMax: 31, ac: 16, passivePerception: 13, initiativeBonus: 3 });
  });
});
