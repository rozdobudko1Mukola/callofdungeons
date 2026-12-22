import { describe, expect, it } from 'vitest';
import {
  challenges,
  checkCreature,
  creatureData,
  creatureWho,
  draftOf,
  findCreatures,
  isBare,
  kinds,
  NO_FILTER,
  parseCreature,
} from './bestiary';

const make = (id: string, d: Record<string, unknown> = {}) => parseCreature(id, { name: id, ...d });

describe('bestiary', () => {
  it('parses defensively and writes no empty fields', () => {
    const c = parseCreature('a', { name: 'Гоблін', hpMax: '7', ac: 15, abilities: ['8 (−1)', 5], actions: null });
    expect(c.hpMax).toBeNull();
    expect(c.abilities).toEqual(['8 (−1)', '', '', '', '', '']);
    expect(creatureData(c)).toEqual({ name: 'Гоблін', ac: 15, abilities: ['8 (−1)', '', '', '', '', ''] });
    expect(creatureData(make('Гоблін'))).toEqual({ name: 'Гоблін' });
    expect(isBare(make('Гоблін'))).toBe(true);
    expect(isBare(c)).toBe(false);
  });

  it('BST-06 / «1/4 (50)», «2», «1/8» and others / filter values / numeric order, one of each, no number last', () => {
    const list = ['1/4 (50)', '2', '1/8', '10', '0', '1/2', '1/4(50)', '', '?'].map((challenge, i) => make(`c${i}`, { challenge }));
    expect(challenges(list)).toEqual(['0', '1/8', '1/4', '1/2', '2', '10', '?']);
  });

  it('BST-17, 18 / «Привид» and « привид » / one kind that finds both; gone with the creatures', () => {
    const list = [make('А', { type: 'Привид' }), make('Б', { type: ' привид ' }), make('В', { type: 'звір' })];
    expect(kinds(list)).toEqual(['звір', 'привид']);
    expect(findCreatures(list, { ...NO_FILTER, kinds: ['привид'] }).map((c) => c.name)).toEqual(['А', 'Б']);
    // A chosen kind that no creature has any more hides nothing.
    expect(findCreatures(list.slice(2), { ...NO_FILTER, kinds: ['привид'] }).map((c) => c.name)).toEqual(['В']);
  });

  it('BST-05, 19 / search ignores the case; several values add up; Ukrainian order', () => {
    const list = [make('Їжак', { challenge: '1/8' }), make('Вовк', { challenge: '1/4' }), make('Гоблін', { challenge: '2' }), make('Ґава')];
    expect(findCreatures(list, NO_FILTER).map((c) => c.name)).toEqual(['Вовк', 'Гоблін', 'Ґава', 'Їжак']);
    expect(findCreatures(list, { ...NO_FILTER, query: ' ГОБ ' }).map((c) => c.name)).toEqual(['Гоблін']);
    expect(findCreatures(list, { ...NO_FILTER, challenges: ['1/8', '1/4'] }).map((c) => c.name)).toEqual(['Вовк', 'Їжак']);
  });

  it('BST-03, 14 / the form / empty name, wrong numbers, 5001 characters are errors; 5000 pass', () => {
    const d = draftOf(null);
    expect(checkCreature({ ...d, name: '  ' })).toEqual({ ok: false, errors: { name: { kind: 'empty' } } });
    expect(checkCreature({ ...d, name: 'А', hpMax: '1000', ac: '-1' })).toEqual({
      ok: false,
      errors: { hpMax: { kind: 'number' }, ac: { kind: 'number' } },
    });
    expect(checkCreature({ ...d, name: 'А', actions: 'я'.repeat(5001) })).toEqual({
      ok: false,
      errors: { actions: { kind: 'tooLong', over: 1, max: 5000 } },
    });
    const ok = checkCreature({ ...d, name: ' Гоблін ', hpMax: '7', actions: `${'я'.repeat(4998)}\nя\n` });
    expect(ok.ok && ok.value).toMatchObject({ name: 'Гоблін', hpMax: 7, ac: null, actions: `${'я'.repeat(4998)}\nя` });
  });

  it('a creature goes through the form unchanged', () => {
    const c = make('Гоблін', { hpMax: 0, ac: 15, speed: '6 м', abilities: ['1', '2', '3', '4', '5', '6'], notes: 'а\n\nб' });
    const back = checkCreature(draftOf(c));
    expect(back.ok && creatureData(back.value)).toEqual(creatureData(c));
  });

  it('the line «who»: only the parts that are filled in', () => {
    expect(creatureWho(make('А', { size: 'маленький', type: 'гуманоїд', alignment: 'нейтрально-злий' }))).toBe(
      'Маленький гуманоїд, нейтрально-злий',
    );
    expect(creatureWho(make('А', { alignment: 'злий' }))).toBe('Злий');
    expect(creatureWho(make('А'))).toBe('');
  });
});
