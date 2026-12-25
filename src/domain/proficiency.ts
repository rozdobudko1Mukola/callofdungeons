// Proficiency bonus of a player's character (0.10.4, decision 293): a whole
// number 0–99 typed by the player, or null (not filled in: no tile in «Гра»).
// Never counted from the level.

export const PROFICIENCY_MAX = 99;
/** A new sheet starts at level 1. */
export const PROFICIENCY_START = 2;

/** «+3» and «3» → 3, empty → null; anything else → undefined (error, the old value stays). */
export function parseProficiencyInput(raw: string): number | null | undefined {
  const s = raw.trim();
  if (s === '') return null;
  return /^\+?\d{1,2}$/.test(s) ? Number(s) : undefined;
}

/** A stored value read defensively: absent or broken → null. */
export const readProficiency = (v: unknown): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= PROFICIENCY_MAX ? v : null;
