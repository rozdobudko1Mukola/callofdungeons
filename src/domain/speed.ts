// Speed of a player's character (0.5, decisions 114, 210, 217): a number 0–999
// with at most one decimal, or null (not filled in, «—»). The unit is only a
// label from the campaign: nothing is converted.

import type { DistanceUnit } from './types';

export const SPEED_MAX = 999;

/** «7,5» and «7.5» → 7.5, empty → null; anything else → undefined (error, the old value stays). */
export function parseSpeedInput(raw: string): number | null | undefined {
  const s = raw.trim();
  if (s === '') return null;
  if (!/^\d{1,3}([.,]\d)?$/.test(s)) return undefined;
  const n = Number(s.replace(',', '.'));
  return n <= SPEED_MAX ? n : undefined;
}

/** A stored value read defensively: absent or broken → null. */
export const readSpeed = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= SPEED_MAX ? v : null;

/** «7,5»; '' for null (the field of «Збірка»). */
export const speedNumber = (v: number | null): string => (v === null ? '' : String(v).replace('.', ','));

const UNIT: Record<DistanceUnit, string> = { m: 'м', ft: 'фт' };
export const speedUnit = (unit: DistanceUnit): string => UNIT[unit];

/** «7,5 м», «30 фт», «—». */
export const speedText = (v: number | null | undefined, unit: DistanceUnit): string =>
  v === null || v === undefined ? '—' : `${speedNumber(v)} ${UNIT[unit]}`;
