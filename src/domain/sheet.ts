// Sheet shape and the only sheet logic allowed in 0.1 (no formulas,
// CLAUDE.md розд. 5.13): the starting sheet, the death-save reset and the
// summary copied from the system blocks.

import { PROFICIENCY_START } from './proficiency';
import type { ListItem } from './blocks';
import { changePair } from './numbers';
import type { Block, CharacterSummary, HpData, PublicSheet, SystemBlock, SystemBlocks } from './types';

export const SHEET_SCHEMA_VERSION = 1;
export const CHARACTER_SCHEMA_VERSION = 1;
export const CAMPAIGN_SCHEMA_VERSION = 1;

/** Tab ids of the starting sheet. */
export const COMBAT_TAB = 'combat';
/** Label of the system tab, whatever title is stored (decision 109). */
export const COMBAT_TAB_TITLE = 'Основна';
export const SKILLS_TAB = 'skills';
export const SPELLS_TAB = 'spells';
export const NOTES_TAB = 'notes';

export const SYSTEM_KEYS = ['hp', 'ac', 'passivePerception', 'initiativeBonus', 'speed', 'proficiencyBonus', 'conditions'] as const;

/**
 * Default ability names (spec розд. 3, 19): campaign settings and the cells of
 * «Характеристики» in a new sheet. In the sheet they are plain text.
 */
export const DEFAULT_ABILITY_NAMES = ['СИЛ', 'СПР', 'СТА', 'ІНТ', 'МУД', 'ХАР'];

/**
 * D&D 5e skills of the minimal block set (spec розд. 3, v30): first names from
 * the Player's Handbook, grouped by ability, alphabetical inside a group. СТА
 * has no skills, only its saving throw.
 */
export const DEFAULT_SKILLS: readonly { ability: string; skills: readonly string[] }[] = [
  { ability: 'СИЛ', skills: ['Атлетика'] },
  { ability: 'СПР', skills: ['Акробатика', 'Скритність', 'Спритність рук'] },
  { ability: 'СТА', skills: [] },
  { ability: 'ІНТ', skills: ['Аналіз', 'Історія', 'Магія', 'Природа', 'Релігія'] },
  { ability: 'МУД', skills: ['Виживання', 'Догляд за тваринами', 'Медицина', 'Проникливість', 'Уважність'] },
  { ability: 'ХАР', skills: ['Виступ', 'Залякування', 'Обман', 'Переконання'] },
];

/** Title of the starting list; the tab stays «Навички» (0.10, decision 269). */
export const SKILLS_TITLE = 'Навички й рятунки';
/** The saving throw row, first in each ability group; capitals set it apart from the skills. */
export const saveRowName = (ability: string): string => `РЯТУНОК ${ability}`;

/**
 * Standard D&D 5e conditions (spec розд. 3, v28: names from Appendix A of the
 * Player's Handbook, alphabetical). Not editable in 0.1.
 */
export const DEFAULT_CONDITIONS = [
  'Без свідомості',
  'Виснаження',
  'Долілиць',
  'Невидимий',
  'Недієздатний',
  'Оглушений',
  'Окований',
  'Осліплений',
  'Отруєний',
  'Паралізований',
  'Переляканий',
  'Приголомшений',
  'Причарований',
  "Скам'янілий",
  'Схоплений',
];

/** Id of a regular block: unique inside a sheet, safe as a Firestore field name. */
export function newBlockId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return 'b' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Minimal block set of a new character (spec розд. 3, v30; DATA_MODEL_v10
 * розд. 3): tabs «Основна», «Навички», «Закляття» (0.7), «Нотатки». In «Бій» the six system blocks
 * (ХП, КЗ · Ініціатива · Пас. уваж. at 0, Швидкість not filled in, then «Стани» empty) and the regular
 * grid «Характеристики» with an empty block of weapons after it (0.8); in «Навички» the regular list «Навички й рятунки» (saves from 0.10); in «Закляття» an empty
 * block of spells. Everything
 * unlocked, because a new sheet opens in «Збірка»; no default values.
 */
export function newPublicSheet(newId: () => string = newBlockId): PublicSheet {
  const system: SystemBlocks = {
    hp: {
      type: 'resource',
      title: 'ХП',
      mode: 'dynamic',
      locked: false,
      systemRole: 'hp',
      tabId: COMBAT_TAB,
      order: 0,
      data: { current: 0, max: 0, temp: 0, deathSaves: { successes: 0, failures: 0 } },
    },
    ac: systemNumber('ac', 'КЗ', 1),
    initiativeBonus: systemNumber('initiativeBonus', 'Бонус ініціативи', 2),
    passivePerception: systemNumber('passivePerception', 'Пас. уваж.', 3),
    speed: newSpeedBlock(COMBAT_TAB, 4),
    proficiencyBonus: newProficiencyBlock(COMBAT_TAB, 5, PROFICIENCY_START),
    // Always dynamic, never locked (rules check it).
    conditions: {
      type: 'list',
      title: 'Стани',
      mode: 'dynamic',
      locked: false,
      systemRole: 'conditions',
      tabId: COMBAT_TAB,
      order: 6,
      data: { items: [], exhaustion: 0 },
    },
  };
  const [abilities, skills, spells, weapons] = [newId(), newId(), newId(), newId()];
  return {
    schemaVersion: SHEET_SCHEMA_VERSION,
    system,
    tabs: {
      [COMBAT_TAB]: { title: COMBAT_TAB_TITLE, order: 0, blocks: { [abilities]: abilitiesBlock(), [weapons]: weaponsBlock() } },
      [SKILLS_TAB]: { title: 'Навички', order: 1, blocks: { [skills]: skillsBlock() } },
      [SPELLS_TAB]: { title: 'Закляття', order: 2, blocks: { [spells]: spellsBlock() } },
      [NOTES_TAB]: { title: 'Нотатки', order: 3, blocks: {} },
    },
  };
}

/** «Характеристики»: static grid after «Стани», six cells with empty value and note. */
function abilitiesBlock(): Block {
  return {
    type: 'grid',
    title: 'Характеристики',
    order: 7,
    mode: 'static',
    locked: false,
    data: { cells: DEFAULT_ABILITY_NAMES.map((name) => ({ name, value: '', note: '' })) },
  };
}

/** «Зброя» (0.8, decision 247): empty, after «Характеристики»; the player fills it or deletes it. */
function weaponsBlock(): Block {
  return { type: 'weapons', title: 'Зброя', order: 8, mode: 'static', locked: false, data: { items: {} } };
}

/** «Закляття» (0.7, decision 236): empty; the player fills it or deletes it with the tab. */
function spellsBlock(): Block {
  return { type: 'spells', title: 'Закляття', order: 0, mode: 'static', locked: false, data: { items: {} } };
}

/** «Навички й рятунки»: static list, a header per ability, its saving throw, then its skills; all ○, numbers empty. */
function skillsBlock(): Block {
  const items: ListItem[] = [];
  for (const group of DEFAULT_SKILLS) {
    items.push({ kind: 'header', name: group.ability });
    for (const name of [saveRowName(group.ability), ...group.skills]) items.push({ kind: 'row', mark: 'none', name, value: '' });
  }
  return { type: 'list', title: SKILLS_TITLE, order: 0, mode: 'static', locked: false, data: { items } };
}

function systemNumber<R extends 'ac' | 'passivePerception' | 'initiativeBonus'>(role: R, title: string, order: number) {
  return {
    type: 'number' as const,
    title,
    mode: 'static' as const,
    locked: false,
    systemRole: role,
    tabId: COMBAT_TAB,
    order,
    data: { value: 0 },
  };
}

/** «Швидкість» (0.5): not filled in is null, not 0 (decision 210). */
export function newSpeedBlock(tabId: string, order: number, value: number | null = null): SystemBlock<{ value: number | null }> {
  return { type: 'number', title: 'Швидкість', mode: 'static', locked: false, systemRole: 'speed', tabId, order, data: { value } };
}

/** «Бонус майстерності» (0.10.4, decision 293). */
export function newProficiencyBlock(tabId: string, order: number, value: number | null = null): SystemBlock<{ value: number | null }> {
  return {
    type: 'number',
    title: 'Бонус майстерності',
    mode: 'static',
    locked: false,
    systemRole: 'proficiencyBonus',
    tabId,
    order,
    data: { value },
  };
}

/** Summary of a sheet's system blocks (character card, master dashboard). */
export function summaryFromSystem(system: SystemBlocks): CharacterSummary {
  return {
    hp: system.hp.data.current,
    hpMax: system.hp.data.max,
    ac: system.ac.data.value,
    passivePerception: system.passivePerception.data.value,
    initiativeBonus: system.initiativeBonus.data.value,
    speed: system.speed?.data.value ?? null,
  };
}

/**
 * New HP values. When current HP becomes greater than 0, death saves are
 * reset in the same write (spec розд. 3; rules reject the write otherwise).
 */
/**
 * The HP «−» (рішення 17): lowers temporary HP by 1 first; when it is 0,
 * lowers current HP. Null when there is nothing to lower.
 */
export function hpMinusChange(hp: Pick<HpData, 'current' | 'temp'>): Partial<Pick<HpData, 'current' | 'temp'>> | null {
  if (hp.temp > 0) return { temp: hp.temp - 1 };
  if (hp.current > 0) return { current: hp.current - 1 };
  return null;
}

export function nextHp(old: HpData, change: Partial<Pick<HpData, 'current' | 'max' | 'temp'>>): HpData {
  // Current HP is never above a set max (рішення 11); temp HP has no limit.
  const next = { ...changePair(old, change), deathSaves: { ...old.deathSaves } };
  if (next.current > 0) next.deathSaves = { successes: 0, failures: 0 };
  return next;
}
