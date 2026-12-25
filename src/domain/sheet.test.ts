import { describe, expect, it } from 'vitest';
import { COMBAT_TAB, NOTES_TAB, SKILLS_TAB, SPELLS_TAB, SYSTEM_KEYS, newBlockId, newPublicSheet, nextHp, hpMinusChange, summaryFromSystem } from './sheet';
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
      expect(s.system[k]!.tabId).toBe(COMBAT_TAB);
      expect(s.system[k]!.systemRole).toBe(k);
      expect(s.system[k]!.locked).toBe(false);
    }
    expect(s.tabs[COMBAT_TAB]?.title).toBe('Основна');
  });

  it('SHEET-2, SPD-01: order ХП, КЗ, Ініціатива, Пас. уваж., Швидкість (null), Бонус майстерності (+2), Стани; ХП dynamic, the rest static', () => {
    const { system } = newPublicSheet();
    expect(
      [system.hp, system.ac, system.initiativeBonus, system.passivePerception, system.speed!, system.proficiencyBonus!, system.conditions].map((b) => b.order),
    ).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(system.proficiencyBonus).toMatchObject({ mode: 'static', locked: false, data: { value: 2 } });
    expect(system.speed).toMatchObject({ mode: 'static', data: { value: null } });
    expect(system.hp.mode).toBe('dynamic');
    expect(system.ac.mode).toBe('static');
  });

  it('SHEET-3 (v30): tabs «Бій», «Навички», «Закляття» (0.7), «Нотатки»; «Нотатки» empty', () => {
    const { tabs } = newPublicSheet();
    expect(Object.entries(tabs).map(([id, t]) => [id, t.title, t.order])).toEqual([
      [COMBAT_TAB, 'Основна', 0],
      [SKILLS_TAB, 'Навички', 1],
      [SPELLS_TAB, 'Закляття', 2],
      [NOTES_TAB, 'Нотатки', 3],
    ]);
    expect(Object.values(tabs[SPELLS_TAB]!.blocks)).toEqual([
      { type: 'spells', title: 'Закляття', order: 0, mode: 'static', locked: false, data: { items: {} } },
    ]);
    expect(tabs[NOTES_TAB]!.blocks).toEqual({});
  });

  it('SHEET-5 (v30), WP-01: «Характеристики» in «Бій» after «Стани»: static, unlocked, six empty cells; then an empty «Зброя»', () => {
    let n = 0;
    const s = newPublicSheet(() => `id${n++}`);
    expect(s.tabs[COMBAT_TAB]!.blocks).toEqual({
      id0: {
        type: 'grid',
        title: 'Характеристики',
        order: 7,
        mode: 'static',
        locked: false,
        data: {
          cells: ['СИЛ', 'СПР', 'СТА', 'ІНТ', 'МУД', 'ХАР'].map((name) => ({ name, value: '', note: '' })),
        },
      },
      id3: { type: 'weapons', title: 'Зброя', order: 8, mode: 'static', locked: false, data: { items: {} } },
    });
  });

  it('SHEET-6, SAV-01 (269): «Навички й рятунки»: 6 headers and 24 rows in the spec order, the save first, all ○, numbers empty', () => {
    const block = Object.values(newPublicSheet().tabs[SKILLS_TAB]!.blocks)[0]!;
    expect(block).toMatchObject({ type: 'list', title: 'Навички й рятунки', order: 0, mode: 'static', locked: false });
    const items = (block.data as { items: { kind: string; name: string; mark?: string; value?: string }[] }).items;
    expect(items.map((i) => (i.kind === 'header' ? `# ${i.name}` : i.name))).toEqual([
      '# СИЛ', 'РЯТУНОК СИЛ', 'Атлетика',
      '# СПР', 'РЯТУНОК СПР', 'Акробатика', 'Скритність', 'Спритність рук',
      '# СТА', 'РЯТУНОК СТА',
      '# ІНТ', 'РЯТУНОК ІНТ', 'Аналіз', 'Історія', 'Магія', 'Природа', 'Релігія',
      '# МУД', 'РЯТУНОК МУД', 'Виживання', 'Догляд за тваринами', 'Медицина', 'Проникливість', 'Уважність',
      '# ХАР', 'РЯТУНОК ХАР', 'Виступ', 'Залякування', 'Обман', 'Переконання',
    ]);
    expect(items.filter((i) => i.kind === 'row')).toHaveLength(24);
    for (const i of items) {
      if (i.kind === 'row') expect(i).toEqual({ kind: 'row', mark: 'none', name: i.name, value: '' });
      else expect(Object.keys(i).sort()).toEqual(['kind', 'name']);
    }
  });

  it('SHEET-7: block ids are distinct and safe as Firestore field names', () => {
    const ids = new Set(Array.from({ length: 100 }, newBlockId));
    expect(ids.size).toBe(100);
    for (const id of ids) expect(id).toMatch(/^b[0-9a-f]{18}$/);
    const s = newPublicSheet();
    expect(Object.keys(s.tabs[COMBAT_TAB]!.blocks)[0]).not.toBe(Object.keys(s.tabs[SKILLS_TAB]!.blocks)[0]);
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

  it('N-02 / N-03 / N-10: current is cut to the max, a lower max lowers current, temp has no limit', () => {
    const hp: HpData = { current: 30, max: 31, temp: 0, deathSaves: { successes: 0, failures: 0 } };
    expect(nextHp(hp, { current: 40 }).current).toBe(31);
    expect(nextHp(hp, { max: 25 })).toMatchObject({ current: 25, max: 25 });
    expect(nextHp(hp, { temp: 50 })).toMatchObject({ current: 30, max: 31, temp: 50 });
    expect(nextHp({ ...hp, current: 0, max: 0 }, { current: 12 }).current).toBe(12);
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
    s.system.speed!.data.value = 7.5;
    const summary = { hp: 24, hpMax: 31, ac: 16, passivePerception: 13, initiativeBonus: 3 };
    expect(summaryFromSystem(s.system)).toEqual({ ...summary, speed: 7.5 });
    delete s.system.speed;
    expect(summaryFromSystem(s.system)).toEqual({ ...summary, speed: null });
  });
});

describe('hpMinusChange (рішення 17)', () => {
  it('P2-01: 20 + 5 temp, 7 × «−» → temp 0, current 18', () => {
    let hp = { current: 20, temp: 5 };
    for (let i = 0; i < 7; i++) hp = { ...hp, ...hpMinusChange(hp) };
    expect(hp).toEqual({ current: 18, temp: 0 });
  });
  it('lowers temp even at current 0; nothing to lower → null', () => {
    expect(hpMinusChange({ current: 0, temp: 2 })).toEqual({ temp: 1 });
    expect(hpMinusChange({ current: 0, temp: 0 })).toBeNull();
  });
});
