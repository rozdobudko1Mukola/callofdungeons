// The campaign's conditions list with descriptions (spec/campaign.md «Список
// станів кампанії», decisions 125–128). Stored as `settings.conditions`
// (names, ≤ 30) and the optional map `settings.conditionDescriptions`
// (name → text ≤ 500). The rules check the counts and lengths; the app also
// checks names like own conditions: 1–30 characters, trimmed, no repeats
// ignoring letter case, not «Виснаження». Pure functions.

import { CONDITION_NAME_MAX, EXHAUSTION } from './conditions';
import { DEFAULT_CONDITIONS } from './sheet';
import { charLength, limitChars } from './text';

export const CAMPAIGN_CONDITIONS_MAX = 30;
export const CONDITION_DESCRIPTION_MAX = 500;

export type ConditionList = {
  /** Every stored name, «Виснаження» included when the list has it. */
  conditions: string[];
  /** Name → description; names without a description have no key. */
  descriptions: Record<string, string>;
};

const same = (a: string, b: string) => a.toLocaleLowerCase('uk') === b.toLocaleLowerCase('uk');

/** Reads the settings defensively: a campaign before 0.3 has no descriptions. */
export function conditionList(settings: unknown): ConditionList {
  const s = settings && typeof settings === 'object' ? (settings as Record<string, unknown>) : {};
  const conditions = Array.isArray(s.conditions)
    ? s.conditions.filter((x): x is string => typeof x === 'string')
    : [...DEFAULT_CONDITIONS];
  const raw = s.conditionDescriptions;
  const descriptions: Record<string, string> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof v === 'string' && v !== '' && conditions.includes(k)) descriptions[k] = v;
    }
  }
  return { conditions, descriptions };
}

/**
 * Names the master edits on the «Стани» screen: «Виснаження» is a state with
 * levels, not a name to rename or describe, so it is kept in the stored list
 * but not shown there (SL-01: 14 standard names).
 */
export function editableNames(list: ConditionList): string[] {
  return list.conditions.filter((n) => !same(n, EXHAUSTION));
}

/** «+ Додати стан» is off when the stored list is full (rules: ≤ 30, «Виснаження» counts). */
export function listFull(list: ConditionList): boolean {
  return list.conditions.length >= CAMPAIGN_CONDITIONS_MAX;
}

export type NameCheck = { ok: true; name: string } | { ok: false; reason: 'empty' | 'repeat' | 'exhaustion' };

/** A name typed in the sheet; `editing` is the name being changed (null for a new one). */
export function checkListName(list: ConditionList, raw: string, editing: string | null): NameCheck {
  const name = limitChars(raw.trim(), CONDITION_NAME_MAX);
  if (name === '') return { ok: false, reason: 'empty' };
  if (same(name, EXHAUSTION)) return { ok: false, reason: 'exhaustion' };
  if (list.conditions.some((n) => n !== editing && same(n, name))) return { ok: false, reason: 'repeat' };
  return { ok: true, name };
}

/** Description as stored: up to 500 characters, line breaks kept, edges trimmed. */
export function normalizeDescription(raw: string): string {
  return limitChars(raw.replace(/\r\n?/g, '\n').trim(), CONDITION_DESCRIPTION_MAX);
}

/**
 * Adds (`editing` null) or changes a state. A rename changes only the list
 * (decision 126): applied states and own plates keep the old name.
 */
export function saveListCondition(list: ConditionList, editing: string | null, name: string, description: string): ConditionList {
  const conditions =
    editing === null ? [...list.conditions, name] : list.conditions.map((n) => (n === editing ? name : n));
  const descriptions = { ...list.descriptions };
  if (editing !== null) delete descriptions[editing];
  const text = normalizeDescription(description);
  if (text !== '') descriptions[name] = text;
  return { conditions, descriptions };
}

export function removeListCondition(list: ConditionList, name: string): ConditionList {
  const descriptions = { ...list.descriptions };
  delete descriptions[name];
  return { conditions: list.conditions.filter((n) => n !== name), descriptions };
}

/**
 * The plate's sheet (decision 125): the description when the plate's name is
 * in the campaign list (letter case ignored) and it has one; otherwise null —
 * the sheet shows the name only.
 */
export function descriptionFor(list: ConditionList | null, name: string): string | null {
  if (!list) return null;
  const key = list.conditions.find((n) => same(n, name));
  return key !== undefined ? (list.descriptions[key] ?? null) : null;
}

/** Characters of a description as the rules count them (for the counter). */
export const descriptionLength = (text: string) => charLength(text);
