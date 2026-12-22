// Master's batches for the campaign's players (DATA_MODEL розд. 5,
// сценарії 3, 3a, 5). They need the network: the app disables them offline.

import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  query,
  runTransaction,
  serverTimestamp,
  where,
  writeBatch,
  type Firestore,
  type WriteBatch,
} from 'firebase/firestore';
import { parseCharacterCode } from '../../domain/parse';
import type { CharacterCodeDoc, UnlinkReason } from '../../domain/types';
import { membershipId } from './ids';
import { clearCharacterInBatch } from './combat';

type Unlink = {
  campaignId: string;
  uid: string;
  characterId: string;
  characterCode: string;
  reason: UnlinkReason;
};

/** Scenario 5 into `batch`: delete membership, unlink character and code. */
export function removePlayerBatch(db: Firestore, batch: WriteBatch, u: Unlink): void {
  batch.delete(doc(db, 'memberships', membershipId(u.campaignId, u.uid)));
  batch.update(doc(db, 'characters', u.characterId), { campaignId: null, unlinkReason: u.reason });
  batch.update(doc(db, 'characterCodes', u.characterCode), { campaignId: null });
}

/** Scenario 5: «прибрати гравця»; the character's applied states (0.2) and shown cards (0.9) go in the same batch. */
export async function removePlayer(
  db: Firestore,
  p: { campaignId: string; uid: string; characterId: string; characterCode: string },
): Promise<void> {
  const batch = writeBatch(db);
  removePlayerBatch(db, batch, { ...p, reason: 'removed' });
  await clearCharacterInBatch(db, batch, p.campaignId, p.characterId);
  return batch.commit();
}

/**
 * Scenario 6a (0.4.1, decision 187): the campaign document is gone but the
 * player's own character is still linked. Unlinks the character and its code
 * and deletes the own membership if it is still there, all or nothing. The
 * rules accept it only when the campaign does not exist.
 *
 * A transaction, not a `writeBatch`: a batch shows on the device before the
 * server answers, so a rejected one would flash «Кампанію … видалено», and
 * offline it would wait in the queue. False: already unlinked elsewhere.
 */
export async function unlinkFromDeletedCampaign(
  db: Firestore,
  p: { uid: string; campaignId: string; characterId: string },
): Promise<boolean> {
  // Reading a missing membership by id is refused by the rules: a query.
  const own = await getDocsFromServer(query(collection(db, 'memberships'), where('uid', '==', p.uid)));
  const membership = own.docs.find((m) => m.data().campaignId === p.campaignId && m.data().role === 'player');
  const characterRef = doc(db, 'characters', p.characterId);
  return runTransaction(db, async (tx) => {
    const character = (await tx.get(characterRef)).data();
    if (character?.campaignId !== p.campaignId) return false;
    tx.update(characterRef, { campaignId: null, unlinkReason: 'campaignDeleted' satisfies UnlinkReason });
    tx.update(doc(db, 'characterCodes', String(character.characterCode)), { campaignId: null });
    if (membership) tx.delete(membership.ref);
    return true;
  });
}

/**
 * Scenarios 3 and 3a: add the character behind `code` to the campaign. With
 * `replacing` (the player already has a character here) the old one is
 * unlinked with `unlinkReason: replaced` in the same batch. Applied states
 * and shown cards (0.9) the incoming character may have left in this campaign
 * from an earlier participation are deleted in the same batch too (0.2.1, decision 78).
 */
export async function addCharacter(
  db: Firestore,
  p: {
    campaignId: string;
    code: CharacterCodeDoc;
    replacing?: { characterId: string; characterCode: string };
  },
): Promise<void> {
  const { campaignId, code, replacing } = p;
  const batch = writeBatch(db);
  const memberRef = doc(db, 'memberships', membershipId(campaignId, code.ownerUid));
  if (replacing) {
    batch.update(doc(db, 'characters', replacing.characterId), { campaignId: null, unlinkReason: 'replaced' });
    batch.update(doc(db, 'characterCodes', replacing.characterCode), { campaignId: null });
    batch.update(memberRef, { characterId: code.characterId, joinedAt: serverTimestamp() });
    // States and cards of the old character do not move to the new one (0.2, 0.9).
    await clearCharacterInBatch(db, batch, campaignId, replacing.characterId);
  } else {
    batch.set(memberRef, {
      campaignId,
      uid: code.ownerUid,
      role: 'player',
      displayName: code.ownerDisplayName,
      characterId: code.characterId,
      joinedAt: serverTimestamp(),
      lastSeenAt: null,
    });
  }
  batch.update(doc(db, 'characters', code.characterId), { campaignId, unlinkReason: null });
  batch.update(doc(db, 'characterCodes', code.code), { campaignId });
  await clearCharacterInBatch(db, batch, campaignId, code.characterId);
  return batch.commit();
}

export type CodeLookup =
  | { status: 'notFound' }
  | { status: 'own' }
  | { status: 'taken' }
  /** Already in this campaign: nothing to add. */
  | { status: 'alreadyHere'; code: CharacterCodeDoc }
  | { status: 'free'; code: CharacterCodeDoc; replacing: null | { characterId: string; characterCode: string; name: string } };

/**
 * Checks before adding by code (scenario 3): the code exists, it is not the
 * master's own character, the character has no campaign. Finds the player's
 * current character in this campaign for a replacement (3a). Reads from the
 * server only; the membership is found by the master's campaign query
 * (reading a missing membership by id is refused by the rules).
 */
export async function lookupCode(
  db: Firestore,
  p: { campaignId: string; masterUid: string; code: string },
): Promise<CodeLookup> {
  const snap = await getDocFromServer(doc(db, 'characterCodes', p.code));
  if (!snap.exists()) return { status: 'notFound' };
  const code = parseCharacterCode(p.code, snap.data());
  if (code.ownerUid === p.masterUid) return { status: 'own' };
  if (code.campaignId === p.campaignId) return { status: 'alreadyHere', code };
  if (code.campaignId !== null) return { status: 'taken' };
  const members = await getDocsFromServer(
    query(collection(db, 'memberships'), where('campaignId', '==', p.campaignId)),
  );
  const current = members.docs.map((d) => d.data()).find((m) => m.uid === code.ownerUid && m.role === 'player');
  if (!current || typeof current.characterId !== 'string') return { status: 'free', code, replacing: null };
  const old = await getDocFromServer(doc(db, 'characters', current.characterId));
  if (!old.exists()) return { status: 'free', code, replacing: null };
  return {
    status: 'free',
    code,
    replacing: {
      characterId: old.id,
      characterCode: String(old.data().characterCode),
      name: String(old.data().name),
    },
  };
}
