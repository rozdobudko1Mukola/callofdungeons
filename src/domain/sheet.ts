// Sheet shape and the only sheet logic allowed in 0.1 (no formulas,
// CLAUDE.md розд. 5.13): the starting sheet, the death-save reset and the
// summary copied from the system blocks.

import type { CharacterSummary, HpData, PublicSheet, SystemBlocks } from './types';

export const SHEET_SCHEMA_VERSION = 1;
export const CHARACTER_SCHEMA_VERSION = 1;
export const CAMPAIGN_SCHEMA_VERSION = 1;

/** Tab ids of the starting sheet. */
export const COMBAT_TAB = 'combat';
export const NOTES_TAB = 'notes';

export const SYSTEM_KEYS = ['hp', 'ac', 'passivePerception', 'initiativeBonus'] as const;

/** Default ability names (spec розд. 3, 19). Not editable in 0.1. */
export const DEFAULT_ABILITY_NAMES = ['СИЛ', 'СПР', 'СТА', 'ІНТ', 'МУД', 'ХАР'];

/**
 * Standard D&D 5e conditions (spec розд. 3, 4). Not editable in 0.1.
 * Ukrainian names are a proposal (not in the spec), listed in the PR.
 */
export const DEFAULT_CONDITIONS = [
  'Осліплений',
  'Зачарований',
  'Оглушений',
  'Наляканий',
  'Схоплений',
  'Недієздатний',
  'Невидимий',
  'Паралізований',
  'Скам’янілий',
  'Отруєний',
  'Збитий з ніг',
  'Обплутаний',
  'Приголомшений',
  'Непритомний',
  'Виснаження',
];

/**
 * Starting sheet (spec розд. 3, схема 31): tabs «Бій» and «Нотатки»; the four
 * system blocks in «Бій» with value 0 (ХП first, then КЗ · Ініціатива ·
 * Пас. уваж.), unlocked, because a new sheet opens in «Збірка».
 */
export function newPublicSheet(): PublicSheet {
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
  };
  return {
    schemaVersion: SHEET_SCHEMA_VERSION,
    system,
    tabs: {
      [COMBAT_TAB]: { title: 'Бій', order: 0, blocks: {} },
      [NOTES_TAB]: { title: 'Нотатки', order: 1, blocks: {} },
    },
  };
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

/** Summary of a sheet's system blocks (character card, master dashboard). */
export function summaryFromSystem(system: SystemBlocks): CharacterSummary {
  return {
    hp: system.hp.data.current,
    hpMax: system.hp.data.max,
    ac: system.ac.data.value,
    passivePerception: system.passivePerception.data.value,
    initiativeBonus: system.initiativeBonus.data.value,
  };
}

/**
 * New HP values. When current HP becomes greater than 0, death saves are
 * reset in the same write (spec розд. 3; rules reject the write otherwise).
 */
export function nextHp(old: HpData, change: Partial<Pick<HpData, 'current' | 'max' | 'temp'>>): HpData {
  const next = { ...old, ...change, deathSaves: { ...old.deathSaves } };
  if (next.current > 0) next.deathSaves = { successes: 0, failures: 0 };
  return next;
}
