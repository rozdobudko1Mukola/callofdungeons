// Applied states (⚑) of a campaign (spec/combat.md «Накладені стани»). Pure logic.

import type { AppliedState } from './types';

/** Applied states of one character, in the order applied. */
export function appliedOf(applied: AppliedState[], characterId: string): AppliedState[] {
  return applied
    .filter((a) => a.characterId === characterId)
    .sort((a, b) => (a.appliedAt?.getTime() ?? Infinity) - (b.appliedAt?.getTime() ?? Infinity));
}
