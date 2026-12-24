// Master's bestiary (0.5; spec/bestiary.md): the creature form, its limits,
// the search with the two filters and what the card shows. Pure logic. Every
// value is for display: no formulas, only the name is required.

import { parseSmallInt } from './combat';
import { toTime } from './parse';
import { charLength } from './text';
import type { Time } from './types';

type Data = Record<string, unknown>;

export const CREATURE_SCHEMA_VERSION = 1;

/** Limits in characters, the same as in `firestore.rules`. */
export const CREATURE_LIMITS = {
  name: 40,
  hpFormula: 40,
  acNote: 100,
  speed: 100,
  size: 60,
  type: 60,
  alignment: 60,
  challenge: 60,
  saves: 300,
  skills: 300,
  vulnerabilities: 300,
  resistances: 300,
  damageImmunities: 300,
  conditionImmunities: 300,
  senses: 300,
  languages: 300,
  traits: 5000,
  actions: 5000,
  reactions: 5000,
  legendaryActions: 5000,
  lair: 5000,
  notes: 5000,
} as const;

export const ABILITY_MAX = 12;
export const ABILITY_COUNT = 6;

export type CreatureText = keyof typeof CREATURE_LIMITS;
const TEXT_KEYS = Object.keys(CREATURE_LIMITS) as CreatureText[];

/** The values of a creature; an empty text is `''`, an empty number `null`. */
export type CreatureInput = Record<CreatureText, string> & {
  hpMax: number | null;
  ac: number | null;
  /** СИЛ, СПР, СТА, ІНТ, МУД, ХАР as text («14 (+2)»). */
  abilities: string[];
};

export type Creature = CreatureInput & { id: string; createdAt: Time };

const emptyAbilities = () => Array.from({ length: ABILITY_COUNT }, () => '');

export function parseCreature(id: string, d: Data): Creature {
  const texts = Object.fromEntries(TEXT_KEYS.map((k) => [k, typeof d[k] === 'string' ? d[k] : ''])) as Record<CreatureText, string>;
  const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const abilities = Array.isArray(d.abilities) ? (d.abilities as unknown[]) : [];
  return {
    id,
    ...texts,
    hpMax: int(d.hpMax),
    ac: int(d.ac),
    abilities: emptyAbilities().map((_, i) => (typeof abilities[i] === 'string' ? (abilities[i] as string) : '')),
    createdAt: toTime(d.createdAt),
  };
}

/** A creature from a backup file: every known field is inside its limit (spec/bestiary.md). */
export function isCreatureData(d: Data): boolean {
  const fits = (v: unknown, max: number) => typeof v === 'string' && charLength(v) <= max;
  const small = (v: unknown) => v === undefined || v === null || (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 999);
  return (
    typeof d.name === 'string' &&
    d.name !== '' &&
    d.name === d.name.trim() &&
    TEXT_KEYS.every((k) => d[k] === undefined || fits(d[k], CREATURE_LIMITS[k])) &&
    small(d.hpMax) &&
    small(d.ac) &&
    (d.abilities === undefined ||
      (Array.isArray(d.abilities) && d.abilities.length === ABILITY_COUNT && d.abilities.every((a) => fits(a, ABILITY_MAX))))
  );
}

/** Firestore values: an empty field is absent (the rules refuse `null`). */
export function creatureData(c: CreatureInput): Data {
  const data: Data = {};
  for (const k of TEXT_KEYS) if (c[k] !== '') data[k] = c[k];
  if (c.hpMax !== null) data.hpMax = c.hpMax;
  if (c.ac !== null) data.ac = c.ac;
  if (c.abilities.some((a) => a !== '')) data.abilities = [...c.abilities];
  return data;
}

// ---------- the form ----------

/** Everything as typed. */
export type CreatureDraft = Record<CreatureText, string> & { hpMax: string; ac: string; abilities: string[] };

export function draftOf(c: CreatureInput | null): CreatureDraft {
  const texts = Object.fromEntries(TEXT_KEYS.map((k) => [k, c?.[k] ?? ''])) as Record<CreatureText, string>;
  return {
    ...texts,
    hpMax: c?.hpMax == null ? '' : String(c.hpMax),
    ac: c?.ac == null ? '' : String(c.ac),
    abilities: c ? [...c.abilities] : emptyAbilities(),
  };
}

export type CreatureField = CreatureText | 'hpMax' | 'ac' | 'abilities';
export type CreatureError = { kind: 'empty' } | { kind: 'number' } | { kind: 'tooLong'; over: number; max: number };
export type CreatureErrors = Partial<Record<CreatureField, CreatureError>>;

/** One text over its limit, edge spaces not counted; `null` when it fits. */
export function tooLong(value: string, max: number): CreatureError | null {
  const over = charLength(value.trim()) - max;
  return over > 0 ? { kind: 'tooLong', over, max } : null;
}

export function checkCreature(d: CreatureDraft): { ok: true; value: CreatureInput } | { ok: false; errors: CreatureErrors } {
  const errors: CreatureErrors = {};
  const texts = {} as Record<CreatureText, string>;
  for (const k of TEXT_KEYS) {
    texts[k] = d[k].trim();
    const error = tooLong(d[k], CREATURE_LIMITS[k]);
    if (error) errors[k] = error;
  }
  if (texts.name === '') errors.name = { kind: 'empty' };
  const hpMax = parseSmallInt(d.hpMax, 0);
  const ac = parseSmallInt(d.ac, 0);
  if (hpMax === undefined) errors.hpMax = { kind: 'number' };
  if (ac === undefined) errors.ac = { kind: 'number' };
  const abilities = d.abilities.map((a) => a.trim());
  const long = d.abilities.map((a) => tooLong(a, ABILITY_MAX)).find((e) => e !== null);
  if (long) errors.abilities = long;
  if (Object.keys(errors).length > 0 || hpMax === undefined || ac === undefined) return { ok: false, errors };
  return { ok: true, value: { ...texts, hpMax, ac, abilities } };
}

export const sameDraft = (a: CreatureDraft, b: CreatureDraft) => JSON.stringify(a) === JSON.stringify(b);

// ---------- the list ----------

/** «1/4 (50)» → «1/4»: the part before a space or a bracket. */
export const challengeOf = (c: Pick<Creature, 'challenge'>) => c.challenge.trim().split(/[\s(]/)[0] ?? '';

/** Kinds are compared without case and extra spaces: «Привид» = « привид ». */
export const kindOf = (c: Pick<Creature, 'type'>) => c.type.trim().replace(/\s+/g, ' ').toLocaleLowerCase('uk');

/** 0, 1/8, 1/4, 1/2, 1, 2…; anything that is not a number goes last. */
function challengeNumber(v: string): number {
  const parts = v.split('/');
  const n = parts.length === 2 ? Number(parts[0]) / Number(parts[1]) : Number(v);
  return Number.isNaN(n) ? Infinity : n;
}

const byText = (a: string, b: string) => a.localeCompare(b, 'uk');

/** Values of the «Небезпечність» filter: only those the bestiary has. */
export function challenges(list: readonly Creature[]): string[] {
  const values = [...new Set(list.map(challengeOf).filter(Boolean))];
  return values.sort((a, b) => {
    const [x, y] = [challengeNumber(a), challengeNumber(b)];
    return x === y ? byText(a, b) : x - y;
  });
}

/** Values of the «Вид» filter. */
export const kinds = (list: readonly Creature[]): string[] => [...new Set(list.map(kindOf).filter(Boolean))].sort(byText);

export type CreatureFilter = { query: string; challenges: string[]; kinds: string[] };
export const NO_FILTER: CreatureFilter = { query: '', challenges: [], kinds: [] };

/** Chosen values that still exist: a kind no creature has leaves the filter. */
export function liveFilter(list: readonly Creature[], f: CreatureFilter): CreatureFilter {
  return {
    query: f.query,
    challenges: challenges(list).filter((v) => f.challenges.includes(v)),
    kinds: kinds(list).filter((v) => f.kinds.includes(v)),
  };
}

/** Found creatures in alphabetical order; several values of one filter add up. */
export function findCreatures(list: readonly Creature[], filter: CreatureFilter): Creature[] {
  const f = liveFilter(list, filter);
  const q = f.query.trim().toLocaleLowerCase('uk');
  return list
    .filter(
      (c) =>
        c.name.toLocaleLowerCase('uk').includes(q) &&
        (f.challenges.length === 0 || f.challenges.includes(challengeOf(c))) &&
        (f.kinds.length === 0 || f.kinds.includes(kindOf(c))),
    )
    .sort((a, b) => byText(a.name, b.name) || (a.id < b.id ? -1 : 1));
}

const nameKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('uk');

/** Creatures with this name, without case and extra spaces: asked before a new card is made in combat. */
export const sameNamed = (list: readonly Creature[], name: string): Creature[] =>
  list.filter((c) => nameKey(c.name) === nameKey(name));

// ---------- the card ----------

/** «Маленький гуманоїд, нейтрально-злий»; the challenge is added by the screen. */
export function creatureWho(c: CreatureInput): string {
  const who = [[c.size, c.type].filter(Boolean).join(' '), c.alignment].filter(Boolean).join(', ');
  return who.slice(0, 1).toLocaleUpperCase('uk') + who.slice(1);
}

/** Only a name so far. */
export const isBare = (c: CreatureInput) => Object.keys(creatureData(c)).every((k) => k === 'name');
