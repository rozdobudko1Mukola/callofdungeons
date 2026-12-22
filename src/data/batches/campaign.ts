// Campaign batches (DATA_MODEL розд. 5, сценарії 2, 6; CLAUDE.md розд. 5.6–5.7).
// Every function takes the Firestore instance, so the same code runs in the
// app and in the emulator tests (tests/batches.test.ts).

import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import type { Creature } from '../../domain/bestiary';
import type { CampaignRestorePlan } from '../../domain/campaignBackup';
import type { ConditionList } from '../../domain/campaignConditions';
import { COMBAT_SCHEMA_VERSION } from '../../domain/combat';
import type { DistanceUnit, WeightUnit } from '../../domain/types';
import { CAMPAIGN_SCHEMA_VERSION, DEFAULT_ABILITY_NAMES, DEFAULT_CONDITIONS } from '../../domain/sheet';
import { NOTE_SCHEMA_VERSION } from '../../domain/notes';
import { addExamplesInBatch, restoreCreatures } from './bestiary';
import { membershipId } from './ids';
import { removePlayerBatch } from './players';
import { deleteCombatInBatch, clearCharacterInBatch } from './combat';

export type Created = {
  id: string;
  /** Resolves when the server accepts the batch; rejects when it refuses. */
  committed: Promise<void>;
};

/**
 * Scenario 2: campaign + master membership in one batch. Works offline: the
 * id is made on the device and the campaign is in the local cache at once.
 * `examples`: the profile is loaded and has no `examplesAdded` yet (0.5, 216).
 */
export function createCampaign(
  db: Firestore,
  input: { uid: string; displayName: string; name: string; examples?: boolean },
): Created {
  const ref = doc(collection(db, 'campaigns'));
  const batch = writeBatch(db);
  batch.set(ref, {
    name: input.name,
    masterUid: input.uid,
    settings: {
      distanceUnit: 'm',
      weightUnit: 'kg',
      abilityNames: DEFAULT_ABILITY_NAMES,
      conditions: DEFAULT_CONDITIONS,
    },
    createdAt: serverTimestamp(),
    schemaVersion: CAMPAIGN_SCHEMA_VERSION,
  });
  batch.set(doc(db, 'memberships', membershipId(ref.id, input.uid)), {
    campaignId: ref.id,
    uid: input.uid,
    role: 'master',
    displayName: input.displayName,
    characterId: null,
    joinedAt: serverTimestamp(),
    lastSeenAt: serverTimestamp(),
  });
  if (input.examples) addExamplesInBatch(db, batch, input.uid);
  return { id: ref.id, committed: batch.commit() };
}

/** Campaign settings (screen 4): name and units. Works offline. */
export function updateCampaign(
  db: Firestore,
  campaignId: string,
  change: Partial<{ name: string; distanceUnit: DistanceUnit; weightUnit: WeightUnit }>,
): Promise<void> {
  const data: Record<string, unknown> = {};
  if (change.name !== undefined) data.name = change.name;
  if (change.distanceUnit) data['settings.distanceUnit'] = change.distanceUnit;
  if (change.weightUnit) data['settings.weightUnit'] = change.weightUnit;
  return updateDoc(doc(db, 'campaigns', campaignId), data);
}

/**
 * Restore from a campaign copy (0.3, decision 131): a NEW campaign, the
 * master membership, the combat (monsters, NPCs, round) and the session notes
 * (0.6, 227) in one batch — all or nothing. No players, no applied states.
 * Works offline like creating a campaign. `creatures` (0.5, 199): with a bestiary in the file, the
 * creatures missing here; they are written before the campaign.
 */
export function createCampaignFromBackup(
  db: Firestore,
  input: { uid: string; displayName: string; plan: CampaignRestorePlan; creatures?: Creature[] },
): Created {
  const { plan } = input;
  const restored = input.creatures ? restoreCreatures(db, input.uid, input.creatures) : Promise.resolve();
  const ref = doc(collection(db, 'campaigns'));
  const batch = writeBatch(db);
  batch.set(ref, {
    name: plan.name,
    masterUid: input.uid,
    settings: {
      distanceUnit: plan.distanceUnit,
      weightUnit: plan.weightUnit,
      abilityNames: DEFAULT_ABILITY_NAMES,
      conditions: plan.conditions.conditions,
      conditionDescriptions: plan.conditions.descriptions,
    },
    createdAt: serverTimestamp(),
    schemaVersion: CAMPAIGN_SCHEMA_VERSION,
  });
  batch.set(doc(db, 'memberships', membershipId(ref.id, input.uid)), {
    campaignId: ref.id,
    uid: input.uid,
    role: 'master',
    displayName: input.displayName,
    characterId: null,
    joinedAt: serverTimestamp(),
    lastSeenAt: serverTimestamp(),
  });
  if (plan.combat) {
    batch.set(doc(db, 'campaigns', ref.id, 'combat', 'current'), {
      round: plan.combat.round,
      turn: plan.combat.turn,
      participants: plan.combat.participants,
      out: {},
      startedAt: serverTimestamp(),
      schemaVersion: COMBAT_SCHEMA_VERSION,
    });
  }
  for (const note of plan.notes) {
    batch.set(doc(collection(db, 'campaigns', ref.id, 'notes')), { ...note, schemaVersion: NOTE_SCHEMA_VERSION });
  }
  return { id: ref.id, committed: Promise.all([restored, batch.commit()]).then(() => undefined) };
}

/**
 * The campaign's conditions list (0.3, decisions 125–128): names and
 * descriptions in one write, so a rename never leaves a description behind.
 * Offline it waits in the Firestore queue; a refusal rejects the promise.
 */
export function updateConditionList(db: Firestore, campaignId: string, list: ConditionList): Promise<void> {
  return updateDoc(doc(db, 'campaigns', campaignId), {
    'settings.conditions': list.conditions,
    'settings.conditionDescriptions': list.descriptions,
  });
}

/**
 * Order of the dashboard cards (0.3, decisions 21, 129): player uids in the
 * campaign, shared by the master's devices. Offline it waits in the queue;
 * two devices offline — the last write wins.
 */
export function updateCardOrder(db: Firestore, campaignId: string, uids: string[]): Promise<void> {
  return updateDoc(doc(db, 'campaigns', campaignId), { 'settings.cardOrder': uids });
}

const LAST_BATCH_DOCS = 400;

/**
 * Scenario 6: each player is removed by its own batch with
 * `unlinkReason: campaignDeleted`, then the master membership and the campaign
 * go in one batch with the combat and the session notes (0.6). Reads from the
 * server (needs the network). A repeated call finishes an interrupted delete: players already removed are not listed.
 */
export async function deleteCampaign(db: Firestore, campaignId: string, masterUid: string): Promise<void> {
  const members = await getDocsFromServer(
    query(collection(db, 'memberships'), where('campaignId', '==', campaignId)),
  );
  for (const m of members.docs) {
    const data = m.data();
    if (data.role !== 'player') continue;
    const characterId = typeof data.characterId === 'string' ? data.characterId : null;
    let characterCode: string | null = null;
    if (characterId) {
      const ch = await getDocFromServer(doc(db, 'characters', characterId));
      if (ch.exists() && ch.data().campaignId === campaignId) characterCode = String(ch.data().characterCode);
    }
    const batch = writeBatch(db);
    if (characterId && characterCode) {
      removePlayerBatch(db, batch, {
        campaignId,
        uid: String(data.uid),
        characterId,
        characterCode,
        reason: 'campaignDeleted',
      });
      await clearCharacterInBatch(db, batch, campaignId, characterId);
    } else {
      batch.delete(m.ref);
    }
    await batch.commit();
  }
  // Shown cards left without their player (0.9) go with the notes.
  const found = await Promise.all(['notes', 'sharedCreatures'].map((name) => getDocsFromServer(collection(db, 'campaigns', campaignId, name))));
  const docs = found.flatMap((snap) => snap.docs);
  // A batch holds 500 writes. The 200 notes of a campaign always go in the last one.
  while (docs.length > LAST_BATCH_DOCS) {
    const batch = writeBatch(db);
    for (const d of docs.splice(0, LAST_BATCH_DOCS)) batch.delete(d.ref);
    await batch.commit();
  }
  const last = writeBatch(db);
  for (const d of docs) last.delete(d.ref);
  deleteCombatInBatch(db, last, campaignId);
  last.delete(doc(db, 'memberships', membershipId(campaignId, masterUid)));
  last.delete(doc(db, 'campaigns', campaignId));
  await last.commit();
}
