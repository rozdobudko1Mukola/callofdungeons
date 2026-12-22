// Spells for the tests of «Закляття» (0.7).
import { EMPTY_SPELL, SPELL_LIMITS, type SpellData } from '../domain/spells';
import type { Block } from '../domain/types';

export const spell = (name: string, over: Partial<SpellData> = {}): SpellData => ({ ...EMPTY_SPELL, name, ...over });

/** Every text at its limit, all Cyrillic (two bytes a letter), everything filled in. */
export const longestSpell = (n: number): SpellData => ({
  name: `${n} `.padEnd(SPELL_LIMITS.name, 'Щ'),
  level: n % 10,
  school: 'necromancy',
  castingTime: 'ч'.repeat(SPELL_LIMITS.castingTime),
  range: 'д'.repeat(SPELL_LIMITS.range),
  components: { v: true, s: true, m: true },
  material: 'м'.repeat(SPELL_LIMITS.material),
  duration: 'т'.repeat(SPELL_LIMITS.duration),
  concentration: true,
  ritual: true,
  description: 'о'.repeat(SPELL_LIMITS.description),
  higherLevels: 'в'.repeat(SPELL_LIMITS.higherLevels),
});

/** `n` spells «Закляття 1»… with ids `p1`…. */
export const many = (n: number, prefix = 'p'): Record<string, SpellData> =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => [`${prefix}${i + 1}`, spell(`Закляття ${i + 1}`)]));

export const spellsBlock = (items: Record<string, unknown>, over: Partial<Block> = {}): Block => ({
  type: 'spells',
  title: 'Закляття',
  order: 0,
  mode: 'static',
  locked: false,
  data: { items },
  ...over,
});
