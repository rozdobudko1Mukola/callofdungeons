// Field limits and form checks (spec розд. 16 «Правила полів у формах»,
// DATA_MODEL розд. 3a). The UI counts characters the same way as the rules.

import { charLength, limitChars } from './text';
import type { ListItem } from './blocks';

export const LIMITS = {
  campaignName: 60,
  personName: 40,
  characterName: 40,
  className: 40,
  race: 30,
} as const;

/** Regular list rows (spec розд. 9, question 35, decided 17.12.2026). Rules do not check them. */
export const LIST_LIMITS = {
  /** Name of a row or a header. */
  name: 30,
  /** Number of a row, kept as typed. */
  value: 10,
  /** Rows in one block, headers included. */
  items: 50,
} as const;

export const LEVEL_MIN = 1;
export const LEVEL_MAX = 20;

/** Trim edge spaces and cut to `max` characters, never leaving an edge space. */
export function normalizeText(raw: string, max: number): string {
  return limitChars(raw.trim(), max).trim();
}

/** Show the «39 / 40» counter when the value is near the limit. */
export function showCounter(value: string, max: number): boolean {
  return charLength(value) >= max - 5;
}

export type LevelCheck =
  | { ok: true; level: number }
  | { ok: false; reason: 'notInteger' | 'outOfRange' };

/** Level field: empty = 1, integer 1–20. */
export function checkLevel(raw: string): LevelCheck {
  const value = raw.trim();
  if (value === '') return { ok: true, level: 1 };
  if (!/^[+-]?\d+$/.test(value)) return { ok: false, reason: 'notInteger' };
  const level = Number(value);
  if (level < LEVEL_MIN || level > LEVEL_MAX) return { ok: false, reason: 'outOfRange' };
  return { ok: true, level };
}

export type CampaignInput = { name: string };

export type CampaignCheck = { ok: true; value: CampaignInput } | { ok: false; error: 'nameEmpty' };

export function checkCampaignForm(raw: { name: string }): CampaignCheck {
  const name = normalizeText(raw.name, LIMITS.campaignName);
  if (name === '') return { ok: false, error: 'nameEmpty' };
  return { ok: true, value: { name } };
}

export type CharacterMetaInput = { name: string; className: string; level: number; race: string };

export type CharacterFieldError = 'nameEmpty' | 'levelNotInteger' | 'levelOutOfRange';

export type CharacterCheck =
  | { ok: true; value: CharacterMetaInput }
  | { ok: false; errors: Partial<Record<'name' | 'level', CharacterFieldError>> };

export function checkCharacterForm(raw: {
  name: string;
  className: string;
  level: string;
  race: string;
}): CharacterCheck {
  const name = normalizeText(raw.name, LIMITS.characterName);
  const level = checkLevel(raw.level);
  const errors: Partial<Record<'name' | 'level', CharacterFieldError>> = {};
  if (name === '') errors.name = 'nameEmpty';
  if (!level.ok) errors.level = level.reason === 'notInteger' ? 'levelNotInteger' : 'levelOutOfRange';
  if (errors.name || errors.level || !level.ok) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name,
      className: normalizeText(raw.className, LIMITS.className),
      level: level.level,
      race: normalizeText(raw.race, LIMITS.race),
    },
  };
}

/** True when meta fits the limits (used to validate a backup file). */
export function metaWithinLimits(m: { name: unknown; className: unknown; level: unknown; race: unknown }): boolean {
  const text = (v: unknown, min: number, max: number) =>
    typeof v === 'string' && v === v.trim() && charLength(v) >= min && charLength(v) <= max;
  return (
    text(m.name, 1, LIMITS.characterName) &&
    text(m.className, 0, LIMITS.className) &&
    text(m.race, 0, LIMITS.race) &&
    Number.isInteger(m.level) &&
    (m.level as number) >= LEVEL_MIN &&
    (m.level as number) <= LEVEL_MAX
  );
}

/** Number of a list row as written: edge spaces trimmed, at most 10 characters; `""` = empty. */
export function normalizeListValue(raw: string): string {
  return normalizeText(raw, LIST_LIMITS.value);
}

/**
 * A list row or header ready to write: name and number trimmed and cut to
 * their limits. A row without a name or a header without text is not saved
 * (spec розд. 3 «Тип «Список»»): returns `null`.
 */
export function normalizeListItem(item: ListItem): ListItem | null {
  const name = normalizeText(item.name, LIST_LIMITS.name);
  if (name === '') return null;
  if (item.kind === 'header') return { kind: 'header', name };
  return { kind: 'row', mark: item.mark, name, value: normalizeListValue(item.value) };
}

/** One more row or header fits into the block (50 at most, headers included). */
export function canAddListItem(items: readonly ListItem[]): boolean {
  return items.length < LIST_LIMITS.items;
}

/** Block title in ⚙ (owner's decision 17.12.2026): 1–30 characters after trimming. */
export const BLOCK_TITLE_MAX = 30;

/** Block title ready to write, or `null` when empty after trimming (the old title stays). */
export function normalizeBlockTitle(raw: string): string | null {
  const title = normalizeText(raw, BLOCK_TITLE_MAX);
  return title === '' ? null : title;
}

/** Grid cells (owner's decision 17.12.2026): name 1–30, value 0–10, note 0–30 characters. */
export const GRID_LIMITS = {
  name: 30,
  value: 10,
  note: 30,
} as const;
