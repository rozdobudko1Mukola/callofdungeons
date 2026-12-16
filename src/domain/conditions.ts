// Own conditions (spec розд. 3 «Блок «Стани»», DATA_MODEL_v9 сценарій 17).
// The rules check the count (≤ 20), exact repeats and exhaustion 0–6; the
// app also checks each name (1–30 characters, trimmed), repeats ignoring
// letter case, and that a custom one is not called «Виснаження».

import type { ConditionsData } from './types';
import { charLength } from './text';

export const CONDITIONS_MAX = 20;
export const CONDITION_NAME_MAX = 30;
export const EXHAUSTION = 'Виснаження';
export const EXHAUSTION_MAX = 6;

const same = (a: string, b: string) => a.toLocaleLowerCase('uk') === b.toLocaleLowerCase('uk');

/** How many conditions the block shows (exhaustion counts as one). */
export function conditionCount(c: ConditionsData): number {
  return c.items.length + (c.exhaustion > 0 ? 1 : 0);
}

export type AddCheck =
  | { ok: true; value: ConditionsData }
  | { ok: false; reason: 'empty' | 'tooLong' | 'repeat' | 'limit' };

/** Adds a condition from the list or a custom one. Exhaustion starts at 1. */
export function addCondition(c: ConditionsData, raw: string): AddCheck {
  const name = raw.trim();
  if (name === '') return { ok: false, reason: 'empty' };
  if (charLength(name) > CONDITION_NAME_MAX) return { ok: false, reason: 'tooLong' };
  if (same(name, EXHAUSTION)) {
    if (c.exhaustion > 0) return { ok: false, reason: 'repeat' };
    if (conditionCount(c) >= CONDITIONS_MAX) return { ok: false, reason: 'limit' };
    return { ok: true, value: { ...c, exhaustion: 1 } };
  }
  if (c.items.some((x) => same(x, name))) return { ok: false, reason: 'repeat' };
  if (conditionCount(c) >= CONDITIONS_MAX) return { ok: false, reason: 'limit' };
  return { ok: true, value: { ...c, items: [...c.items, name] } };
}

/** «×» removes the condition (exhaustion completely). */
export function removeCondition(c: ConditionsData, name: string): ConditionsData {
  if (same(name, EXHAUSTION)) return { ...c, exhaustion: 0 };
  return { ...c, items: c.items.filter((x) => x !== name) };
}

export function setExhaustion(c: ConditionsData, level: number): ConditionsData {
  return { ...c, exhaustion: Math.min(EXHAUSTION_MAX, Math.max(1, Math.trunc(level))) };
}

/** Full check of stored data (backup file, DATA_MODEL сценарій 13). */
export function isValidConditions(v: unknown): v is ConditionsData {
  if (!v || typeof v !== 'object') return false;
  const { items, exhaustion } = v as Record<string, unknown>;
  if (Object.keys(v).sort().join() !== 'exhaustion,items') return false;
  if (!Number.isInteger(exhaustion) || (exhaustion as number) < 0 || (exhaustion as number) > EXHAUSTION_MAX) return false;
  if (!Array.isArray(items)) return false;
  const ok = items.every(
    (x) =>
      typeof x === 'string' && x === x.trim() && charLength(x) >= 1 && charLength(x) <= CONDITION_NAME_MAX && !same(x, EXHAUSTION),
  );
  const unique = new Set(items.map((x) => String(x).toLocaleLowerCase('uk'))).size === items.length;
  return ok && unique && items.length + ((exhaustion as number) > 0 ? 1 : 0) <= CONDITIONS_MAX;
}
