// Combat (0.2) and applied states: master only (spec/combat.md 40–47, 56).
// Everything works offline: the writes go to the device cache at once and to
// the server when the network is back. Screens do not wait for the promise.
// Edits are field updates, so on a conflict the last change of each field
// wins and the one combat document is never duplicated (42).

import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocsFromServer,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type WriteBatch,
} from 'firebase/firestore';
import type { CreatureInput } from '../../domain/bestiary';
import { appliedStateId, DELETE, newCombatData, type CombatPhase, type RosterPlayer } from '../../domain/combat';
import { newCreatureInBatch } from './bestiary';

export const APPLIED_STATE_SCHEMA_VERSION = 1;

const combatRef = (db: Firestore, campaignId: string) => doc(db, 'campaigns', campaignId, 'combat', 'current');

/**
 * «Почати бій»: all players of the campaign, round 1 (37); «Підготувати бій»
 * (`prep`, 0.4): the same players, round 0, no turn (149).
 */
export function startCombat(db: Firestore, campaignId: string, players: RosterPlayer[], phase: CombatPhase = 'active'): Promise<void> {
  return setDoc(combatRef(db, campaignId), { ...newCombatData(players, phase), startedAt: serverTimestamp() });
}

/** Any change made by the domain functions (field paths; DELETE → deleteField). */
export function updateCombat(db: Firestore, campaignId: string, update: Record<string | symbol, unknown>): Promise<void> {
  return updateDoc(combatRef(db, campaignId), fieldsOf(update));
}

function fieldsOf(update: Record<string | symbol, unknown>): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(update)) data[k] = v === DELETE ? deleteField() : v;
  return data;
}

/**
 * «Створити НПС або монстра» (0.10.3): the new creature of the bestiary and
 * the NPCs made from it in one batch, so there is never one without the other.
 */
export function createCreatureInCombat(
  db: Firestore,
  uid: string,
  campaignId: string,
  input: CreatureInput,
  update: (creatureId: string) => Record<string | symbol, unknown>,
): Promise<void> {
  const batch = writeBatch(db);
  const creatureId = newCreatureInBatch(db, batch, uid, input);
  batch.update(combatRef(db, campaignId), fieldsOf(update(creatureId)));
  return batch.commit();
}

/** «Так, завершити»: the combat is deleted at once; applied states stay (41, 65). */
export function endCombat(db: Firestore, campaignId: string): Promise<void> {
  return deleteDoc(combatRef(db, campaignId));
}

/** Combat deleted with the campaign (47): goes into the campaign's last batch. */
export function deleteCombatInBatch(db: Firestore, batch: WriteBatch, campaignId: string): void {
  batch.delete(combatRef(db, campaignId));
}

/** «Стани ⚑» → apply (56). One document per character and state. */
export function applyState(
  db: Firestore,
  p: { campaignId: string; characterId: string; ownerUid: string; state: string; masterUid: string },
): Promise<void> {
  return setDoc(doc(db, 'campaigns', p.campaignId, 'appliedStates', appliedStateId(p.characterId, p.state)), {
    characterId: p.characterId,
    ownerUid: p.ownerUid,
    state: p.state,
    appliedByUid: p.masterUid,
    appliedAt: serverTimestamp(),
    rounds: null,
    note: null,
    schemaVersion: APPLIED_STATE_SCHEMA_VERSION,
  });
}

/** «Стани ⚑» → remove. */
export function removeAppliedState(db: Firestore, campaignId: string, stateId: string): Promise<void> {
  return deleteDoc(doc(db, 'campaigns', campaignId, 'appliedStates', stateId));
}

/**
 * Removed from the campaign, replaced or the campaign deleted: all states
 * applied to the character are reset (spec «Накладені стани») and the cards
 * shown to it are gone (0.9) in the same batch. Reads from the server: these
 * operations need the network anyway.
 */
export async function clearCharacterInBatch(
  db: Firestore,
  batch: WriteBatch,
  campaignId: string,
  characterId: string,
): Promise<void> {
  const found = await Promise.all(
    ['appliedStates', 'sharedCreatures'].map((name) =>
      getDocsFromServer(query(collection(db, 'campaigns', campaignId, name), where('characterId', '==', characterId))),
    ),
  );
  for (const snap of found) for (const d of snap.docs) batch.delete(d.ref);
}
