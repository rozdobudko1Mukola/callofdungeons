import { describe, expect, it } from 'vitest';
import { parseCreature } from './bestiary';
import { isEmptyPlan, parseSharedCard, sameShown, sharePlan, shownData } from './sharedCreatures';

const T = new Date('2026-12-20T10:00:00Z');
const goblin = parseCreature('gob', { name: 'Гоблін', ac: 15, notes: 'Знає, де ключ' });
const player = (id: string) => ({ characterId: id, ownerUid: `u-${id}` });
const team = ['a', 'b', 'c', 'd'].map(player);
const card = (id: string, over = {}) =>
  parseSharedCard(`gob_${id}`, { ...shownData(goblin), creatureId: 'gob', ...player(id), sharedAt: { toDate: () => T }, ...over });

describe('shown cards', () => {
  it('PB-03 / the copy never has the master\'s notes', () => {
    expect(shownData(goblin)).toEqual({ name: 'Гоблін', ac: 15 });
    expect(goblin.notes).toBe('Знає, де ключ');
  });

  it('PB-01 / not shown yet, all marked / one card per player, nothing removed', () => {
    expect(sharePlan(goblin, [], team, new Set(['a', 'b', 'c', 'd']))).toEqual({
      set: team.map((p) => ({ ...p, sharedAt: null })),
      remove: [],
    });
  });

  it('PB-16 / shown to three of four / unmark one, mark the fourth / the other two are not written', () => {
    const plan = sharePlan(goblin, [card('a'), card('b'), card('c')], team, new Set(['b', 'c', 'd']));
    expect(plan).toEqual({ set: [{ ...player('d'), sharedAt: null }], remove: ['gob_a'] });
  });

  it('«Готово» without changes / empty plan', () => {
    expect(isEmptyPlan(sharePlan(goblin, [card('a')], team, new Set(['a'])))).toBe(true);
  });

  it('PB-17 / AC changed / copies are written with their first `sharedAt`; the notes alone change nothing', () => {
    const changed = { ...goblin, ac: 16 };
    expect(sameShown(card('a'), changed)).toBe(false);
    expect(sharePlan(changed, [card('a')], team, new Set(['a']))).toEqual({ set: [{ ...player('a'), sharedAt: T }], remove: [] });
    expect(sameShown(card('a'), { ...goblin, notes: 'Інше' })).toBe(true);
  });

  it('PB-15 / nobody marked / every card goes, also of a player not in the list; otherwise that card stays', () => {
    const cards = [card('a'), card('z')];
    expect(sharePlan(goblin, cards, team, new Set())).toEqual({ set: [], remove: ['gob_a', 'gob_z'] });
    expect(sharePlan(goblin, cards, team, new Set(['b'])).remove).toEqual(['gob_a']);
  });
});
