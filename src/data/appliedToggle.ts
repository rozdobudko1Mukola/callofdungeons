// «Стани ⚑» of a player's card (spec/combat.md «Накладені стани», 56, 81):
// one write to apply or remove; offline it waits in the Firestore queue.
// Used by combat and the dashboard.

import { appliedStateId } from '../domain/combat';
import type { AppliedState } from '../domain/types';
import { actions } from './actions';

const lower = (s: string) => s.toLocaleLowerCase('uk');

export function toggleAppliedState({
  campaignId,
  masterUid,
  applied,
  characterId,
  ownerUid,
  state,
  on,
}: {
  campaignId: string;
  /** Null while the campaign is not loaded: nothing is applied then. */
  masterUid: string | null;
  applied: AppliedState[];
  characterId: string;
  ownerUid: string;
  state: string;
  on: boolean;
}) {
  if (on) {
    if (masterUid === null) return;
    actions.applyState({ campaignId, characterId, ownerUid, state, masterUid }).catch(() => undefined);
  } else {
    const found = applied.find((a) => a.characterId === characterId && lower(a.state) === lower(state));
    actions.removeAppliedState(campaignId, found?.id ?? appliedStateId(characterId, state)).catch(() => undefined);
  }
}
