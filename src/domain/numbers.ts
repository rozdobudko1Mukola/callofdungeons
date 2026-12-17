// Numeric fields (spec/sheet.md «Поточне не більше за максимум», рішення 11;
// «Клавіатура числових полів», рішення 9). Pure; the caller writes the result.

/** Max 0 means «not set»: no limit. Above 0 the value is cut to the max. */
export function limitToMax(value: number, max: number): number {
  return max > 0 ? Math.min(value, max) : value;
}

/** Whether «+» may add one more: off at the max, always on without a max. */
export function canIncrease(current: number, max: number): boolean {
  return max <= 0 || current < max;
}

/**
 * Current / max pair (HP, «Ресурс ±») after a change of either: a current
 * above the max is saved as the max; a max lowered below the current lowers
 * the current in the same value (one write).
 */
export function changePair<T extends { current: number; max: number }>(
  old: T,
  change: Partial<Pick<T, 'current' | 'max'>>,
): T {
  const next = { ...old, ...change };
  if (change.current === undefined && change.max === undefined) return next;
  return { ...next, current: limitToMax(next.current, next.max) };
}

/** «±»: 2 → −2 → 2; 0 stays 0 (never −0). */
export function flipSign(n: number): number {
  return n === 0 ? 0 : -n;
}
