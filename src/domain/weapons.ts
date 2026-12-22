// «Зброя» block (0.8, spec/weapons.md, decisions 247, 248, 254). The player
// types the weapons; nothing is counted. `data.items` is a map, each weapon is
// written by its own path (data/sheet-data.md). Pure functions, no Firebase.

import type { TabView } from './blocks';
import { normalizeText } from './fields';
import type { Block } from './types';

/** Characters of the texts; weapons of a character in all its blocks together. */
export const WEAPON_LIMITS = {
  name: 60,
  attack: 10,
  damage: 30,
  twoHanded: 30,
  range: 30,
  description: 1000,
} as const;
export const WEAPONS_MAX = 30;

export const DAMAGE_TYPES = [
  'slashing',
  'piercing',
  'bludgeoning',
  'fire',
  'cold',
  'lightning',
  'thunder',
  'acid',
  'poison',
  'radiant',
  'necrotic',
  'psychic',
  'force',
] as const;
export type DamageType = (typeof DAMAGE_TYPES)[number];

export const WEAPON_PROPERTIES = [
  'ammunition',
  'heavy',
  'twoHanded',
  'reach',
  'light',
  'thrown',
  'special',
  'loading',
  'versatile',
  'finesse',
] as const;
export type WeaponProperty = (typeof WEAPON_PROPERTIES)[number];

/** What the form changes. */
export type WeaponFields = {
  name: string;
  attack: string;
  damage: string;
  /** null: not filled in. */
  damageType: DamageType | null;
  twoHanded: string;
  range: string;
  /** In the order of `WEAPON_PROPERTIES`, each once. */
  properties: WeaponProperty[];
  description: string;
};
/** `order`: the place in the block, chosen by the player. */
export type WeaponData = WeaponFields & { order: number };
export type Weapon = WeaponData & { id: string };

export const EMPTY_WEAPON: WeaponFields = {
  name: '',
  attack: '',
  damage: '',
  damageType: null,
  twoHanded: '',
  range: '',
  properties: [],
  description: '',
};
const FIELD_KEYS = Object.keys(EMPTY_WEAPON) as (keyof WeaponFields)[];
export const WEAPON_KEYS: readonly (keyof WeaponData)[] = [...FIELD_KEYS, 'order'];

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Id of a weapon: unique inside a sheet, safe as a Firestore field name. */
export function newWeaponId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return 'w' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * A weapon is always written whole and changed field by field, so one deleted
 * on another device and changed (or moved) offline here comes back with some
 * fields only. Such a leftover is not a weapon: never shown, counted or copied.
 */
const isWhole = (raw: unknown): boolean => {
  const o = obj(raw);
  return str(o.name) !== '' && WEAPON_KEYS.every((k) => k in o);
};

/** `data` of a stored block without leftovers. */
export function wholeWeapons(data: unknown): Record<string, unknown> {
  const d = obj(data);
  return { ...d, items: Object.fromEntries(Object.entries(obj(d.items)).filter(([, raw]) => isWhole(raw))) };
}

/** Known properties in the order of the list, each once. */
const sortProperties = (v: unknown): WeaponProperty[] => WEAPON_PROPERTIES.filter((p) => Array.isArray(v) && v.includes(p));

function readWeapon(id: string, raw: unknown): Weapon {
  const o = obj(raw);
  return {
    id,
    name: str(o.name),
    attack: str(o.attack),
    damage: str(o.damage),
    damageType: DAMAGE_TYPES.includes(o.damageType as DamageType) ? (o.damageType as DamageType) : null,
    twoHanded: str(o.twoHanded),
    range: str(o.range),
    properties: sortProperties(o.properties),
    description: str(o.description),
    order: typeof o.order === 'number' && Number.isFinite(o.order) ? o.order : 0,
  };
}

/** Weapons of a block in the player's order; two added offline to the same place stand by id, the same on every device. */
export function weaponsOf(data: Record<string, unknown>): Weapon[] {
  return Object.entries(obj(data.items))
    .flatMap(([id, raw]) => (isWhole(raw) ? [readWeapon(id, raw)] : []))
    .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
}

/** All weapons of the character, hidden blocks too: the limit counts them together. */
export const countWeapons = (tabs: readonly TabView[]): number =>
  tabs.reduce(
    (sum, t) => sum + t.items.reduce((n, i) => n + (i.kind === 'block' && i.block.type === 'weapons' ? weaponsOf(i.block.data).length : 0), 0),
    0,
  );

export const isEmptyWeapons = (block: Pick<Block, 'type' | 'data'>): boolean => block.type === 'weapons' && weaponsOf(block.data).length === 0;

/** `order` of a new weapon: after the last one. */
export const nextWeaponOrder = (weapons: readonly Weapon[]): number => Math.max(-1, ...weapons.map((w) => w.order)) + 1;

/**
 * «Вище» / «Нижче»: new `order` by id, only of the weapons that change; empty
 * at the ends. Two neighbours swap. When some places are the same (weapons
 * added on two devices offline), all are numbered anew, or nothing would move.
 */
export function moveWeapon(weapons: readonly Weapon[], id: string, dir: -1 | 1): Record<string, number> {
  const from = weapons.findIndex((w) => w.id === id);
  const a = weapons[from];
  const b = weapons[from + dir];
  if (!a || !b) return {};
  if (new Set(weapons.map((w) => w.order)).size === weapons.length) return { [a.id]: b.order, [b.id]: a.order };
  const next = [...weapons];
  next[from] = b;
  next[from + dir] = a;
  return Object.fromEntries(next.flatMap((w, i) => (w.order === i ? [] : [[w.id, i]])));
}

export const weaponData = ({ id: _id, ...data }: Weapon): WeaponData => data;

/** The form's values ready to write, or `null` without a name. */
export function normalizeWeapon(d: WeaponFields): WeaponFields | null {
  const text = (k: keyof typeof WEAPON_LIMITS) => normalizeText(d[k], WEAPON_LIMITS[k]);
  const name = text('name');
  if (name === '') return null;
  return {
    name,
    attack: text('attack'),
    damage: text('damage'),
    damageType: d.damageType,
    twoHanded: text('twoHanded'),
    range: text('range'),
    properties: sortProperties(d.properties),
    description: text('description'),
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export const sameWeapon = (a: WeaponFields, b: WeaponFields): boolean => FIELD_KEYS.every((k) => same(a[k], b[k]));

/** Only the fields changed in the form: another device's changes of the same weapon stay, and so does its place. */
export function weaponChanges(before: WeaponFields, after: WeaponFields): Partial<WeaponFields> {
  return Object.fromEntries(FIELD_KEYS.filter((k) => !same(before[k], after[k])).map((k) => [k, after[k]]));
}

/** Only a name so far. */
export const isBareWeapon = (w: WeaponFields): boolean => sameWeapon({ ...w, name: '' }, EMPTY_WEAPON);
