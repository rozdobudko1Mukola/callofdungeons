import { describe, expect, it } from 'vitest';
import {
  checkListName,
  conditionList,
  descriptionFor,
  editableNames,
  listFull,
  normalizeDescription,
  removeListCondition,
  saveListCondition,
} from './campaignConditions';
import { DEFAULT_CONDITIONS } from './sheet';

describe('campaign conditions list (0.3, 125–128)', () => {
  it('SL-01: a new campaign: 14 names to edit («Виснаження» kept, not shown), no descriptions', () => {
    const list = conditionList({ conditions: DEFAULT_CONDITIONS });
    expect(editableNames(list)).toHaveLength(14);
    expect(editableNames(list)).not.toContain('Виснаження');
    expect(list.conditions).toContain('Виснаження');
    expect(list.descriptions).toEqual({});
  });

  it('reads a campaign before 0.3 and drops descriptions of names not in the list', () => {
    expect(conditionList({}).conditions).toEqual(DEFAULT_CONDITIONS);
    expect(conditionList({ conditions: ['А'], conditionDescriptions: { А: 'x', Б: 'y', В: 5 } }).descriptions).toEqual({ А: 'x' });
  });

  it('SL-07: names: empty, repeat ignoring case, «Виснаження»; the edited name is not a repeat', () => {
    const list = conditionList({ conditions: ['Отруєний', 'Виснаження'] });
    expect(checkListName(list, '  ', null)).toEqual({ ok: false, reason: 'empty' });
    expect(checkListName(list, 'отруєний', null)).toEqual({ ok: false, reason: 'repeat' });
    expect(checkListName(list, 'виснаження', null)).toEqual({ ok: false, reason: 'exhaustion' });
    expect(checkListName(list, 'ОТРУЄНИЙ', 'Отруєний')).toEqual({ ok: true, name: 'ОТРУЄНИЙ' });
    expect(checkListName(list, ` ${'я'.repeat(35)} `, null)).toEqual({ ok: true, name: 'я'.repeat(30) });
  });

  it('SL-02, SL-04: description kept with line breaks; rename moves it; empty description removes the key', () => {
    let list = conditionList({ conditions: ['Отруєний'] });
    list = saveListCondition(list, 'Отруєний', 'Отруєний', '– один\r\n– два  ');
    expect(list.descriptions).toEqual({ Отруєний: '– один\n– два' });
    list = saveListCondition(list, 'Отруєний', 'Отрута', list.descriptions.Отруєний!);
    expect(list).toEqual({ conditions: ['Отрута'], descriptions: { Отрута: '– один\n– два' } });
    expect(descriptionFor(list, 'Отруєний')).toBeNull();
    expect(descriptionFor(list, 'отрута')).toBe('– один\n– два');
    expect(saveListCondition(list, 'Отрута', 'Отрута', '').descriptions).toEqual({});
    expect(descriptionFor(null, 'Отрута')).toBeNull();
  });

  it('SL-06: description stops at 500 characters', () => {
    expect(Array.from(normalizeDescription('а'.repeat(501)))).toHaveLength(500);
  });

  it('SL-05: full at 30 stored names; remove drops the description too', () => {
    const names = Array.from({ length: 30 }, (_, i) => `С${i}`);
    expect(listFull(conditionList({ conditions: names }))).toBe(true);
    expect(listFull(conditionList({ conditions: names.slice(1) }))).toBe(false);
    const list = removeListCondition({ conditions: ['А', 'Б'], descriptions: { А: 'x' } }, 'А');
    expect(list).toEqual({ conditions: ['Б'], descriptions: {} });
  });
});
