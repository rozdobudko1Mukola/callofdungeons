// «Закляття» block (0.7, spec/spells.md, decisions 234, 235, 237). The player
// types the spells; nothing is counted. `data.items` is a map, each spell is
// written by its own path (data/sheet-data.md). Pure functions, no Firebase.

import type { TabView } from './blocks';
import { normalizeText } from './fields';
import type { Block } from './types';

/** Characters of the texts; spells of a character in all its blocks together. */
export const SPELL_LIMITS = {
  name: 60,
  castingTime: 100,
  range: 60,
  material: 200,
  duration: 60,
  description: 1500,
  higherLevels: 500,
} as const;
export const SPELLS_MAX = 100;

export const SPELL_SCHOOLS = [
  'transmutation',
  'conjuration',
  'divination',
  'evocation',
  'illusion',
  'necromancy',
  'abjuration',
  'enchantment',
] as const;
export type SpellSchool = (typeof SPELL_SCHOOLS)[number];
/** 0 is a cantrip («Заговір»). */
export const SPELL_LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export type SpellData = {
  name: string;
  /** null: not filled in. */
  level: number | null;
  school: SpellSchool | null;
  castingTime: string;
  range: string;
  components: { v: boolean; s: boolean; m: boolean };
  material: string;
  duration: string;
  concentration: boolean;
  ritual: boolean;
  description: string;
  higherLevels: string;
};
export type Spell = SpellData & { id: string };

export const EMPTY_SPELL: SpellData = {
  name: '',
  level: null,
  school: null,
  castingTime: '',
  range: '',
  components: { v: false, s: false, m: false },
  material: '',
  duration: '',
  concentration: false,
  ritual: false,
  description: '',
  higherLevels: '',
};
export const SPELL_KEYS = Object.keys(EMPTY_SPELL) as (keyof SpellData)[];

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Id of a spell: unique inside a sheet, safe as a Firestore field name. */
export function newSpellId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return 's' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * A spell is always written whole and changed field by field, so one deleted
 * on another device and changed offline here comes back with some fields only.
 * Such a leftover is not a spell: it is never shown, counted or copied.
 */
const isWhole = (raw: unknown): boolean => {
  const o = obj(raw);
  return str(o.name) !== '' && SPELL_KEYS.every((k) => k in o);
};

/** `data` of a stored block without leftovers. */
export function wholeSpells(data: unknown): Record<string, unknown> {
  const d = obj(data);
  return { ...d, items: Object.fromEntries(Object.entries(obj(d.items)).filter(([, raw]) => isWhole(raw))) };
}

function readSpell(id: string, raw: unknown): Spell {
  const o = obj(raw);
  const c = obj(o.components);
  return {
    id,
    name: str(o.name),
    level: SPELL_LEVELS.includes(o.level as 0) ? (o.level as number) : null,
    school: SPELL_SCHOOLS.includes(o.school as SpellSchool) ? (o.school as SpellSchool) : null,
    castingTime: str(o.castingTime),
    range: str(o.range),
    components: { v: c.v === true, s: c.s === true, m: c.m === true },
    material: str(o.material),
    duration: str(o.duration),
    concentration: o.concentration === true,
    ritual: o.ritual === true,
    description: str(o.description),
    higherLevels: str(o.higherLevels),
  };
}

/** Spells of a block, in no order. */
export function spellsOf(data: Record<string, unknown>): Spell[] {
  return Object.entries(obj(data.items)).flatMap(([id, raw]) => (isWhole(raw) ? [readSpell(id, raw)] : []));
}

/** Groups by level, «Рівень не вказано» (null) last; Ukrainian alphabet inside. No empty groups. */
export function spellGroups(spells: readonly Spell[]): { level: number | null; spells: Spell[] }[] {
  return [...SPELL_LEVELS, null]
    .map((level) => ({
      level,
      spells: spells
        .filter((s) => s.level === level)
        .sort((a, b) => a.name.localeCompare(b.name, 'uk') || (a.id < b.id ? -1 : 1)),
    }))
    .filter((g) => g.spells.length > 0);
}

/** All spells of the character, hidden blocks too: the limit counts them together. */
export const countSpells = (tabs: readonly TabView[]): number =>
  tabs.reduce(
    (sum, t) => sum + t.items.reduce((n, i) => n + (i.kind === 'block' && i.block.type === 'spells' ? spellsOf(i.block.data).length : 0), 0),
    0,
  );

export const isEmptySpells = (block: Pick<Block, 'type' | 'data'>): boolean => block.type === 'spells' && spellsOf(block.data).length === 0;

export const spellData = ({ id: _id, ...data }: Spell): SpellData => data;

/** The form's values ready to write, or `null` without a name. A material without «М» is not kept. */
export function normalizeSpell(d: SpellData): SpellData | null {
  const name = normalizeText(d.name, SPELL_LIMITS.name);
  if (name === '') return null;
  const text = (k: Exclude<keyof typeof SPELL_LIMITS, 'name'>) => normalizeText(d[k], SPELL_LIMITS[k]);
  return {
    name,
    level: d.level,
    school: d.school,
    castingTime: text('castingTime'),
    range: text('range'),
    components: { ...d.components },
    material: d.components.m ? text('material') : '',
    duration: text('duration'),
    concentration: d.concentration,
    ritual: d.ritual,
    description: text('description'),
    higherLevels: text('higherLevels'),
  };
}

export const sameSpell = (a: SpellData, b: SpellData): boolean => SPELL_KEYS.every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));

/** Only the fields changed in the form: another device's changes of the same spell stay. */
export function spellChanges(before: SpellData, after: SpellData): Partial<SpellData> {
  return Object.fromEntries(SPELL_KEYS.filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k])).map((k) => [k, after[k]]));
}

/** Only a name so far. */
export const isBareSpell = (s: SpellData): boolean => sameSpell({ ...s, name: '' }, EMPTY_SPELL);
