// Weapons for the tests of «Зброя» (0.8).
import type { Block } from '../domain/types';
import { EMPTY_WEAPON, WEAPON_LIMITS, WEAPON_PROPERTIES, type WeaponData } from '../domain/weapons';

export const weapon = (name: string, over: Partial<WeaponData> = {}): WeaponData => ({ ...EMPTY_WEAPON, name, order: 0, ...over });

/** Every text at its limit, all Cyrillic (two bytes a letter), everything filled in. */
export const longestWeapon = (n: number): WeaponData => ({
  name: `${n} `.padEnd(WEAPON_LIMITS.name, 'Щ'),
  attack: 'п'.repeat(WEAPON_LIMITS.attack),
  damage: 'ш'.repeat(WEAPON_LIMITS.damage),
  damageType: 'necrotic',
  twoHanded: 'д'.repeat(WEAPON_LIMITS.twoHanded),
  range: 'м'.repeat(WEAPON_LIMITS.range),
  properties: [...WEAPON_PROPERTIES],
  description: 'о'.repeat(WEAPON_LIMITS.description),
  order: n,
});

/** `n` weapons «Кинджал 1»… with ids `p1`…, in this order. */
export const many = (n: number, prefix = 'p'): Record<string, WeaponData> =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => [`${prefix}${i + 1}`, weapon(`Кинджал ${i + 1}`, { order: i })]));

export const weaponsBlock = (items: Record<string, unknown>, over: Partial<Block> = {}): Block => ({
  type: 'weapons',
  title: 'Зброя',
  order: 7,
  mode: 'static',
  locked: false,
  data: { items },
  ...over,
});
