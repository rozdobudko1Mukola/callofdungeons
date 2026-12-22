// Cards shown to the players (0.9, scenario 21): master only,
// `campaigns/{cid}/sharedCreatures/{creatureId}_{characterId}`.

import {
  collection,
  doc,
  getDocs,
  getDocsFromCache,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type DocumentData,
  type Firestore,
  type Query,
  type QuerySnapshot,
  type WriteBatch,
} from 'firebase/firestore';
import type { Creature } from '../../domain/bestiary';
import { isEmptyPlan, SHARED_CREATURE_SCHEMA_VERSION, sharedCardId, shownData, type SharePlan } from '../../domain/sharedCreatures';

/** Cards of one creature in one campaign, by document id. */
export type ShownIn = { campaignId: string; cardIds: string[] };

const cards = (db: Firestore, campaignId: string) => collection(db, 'campaigns', campaignId, 'sharedCreatures');

/** All marks in one batch: for everybody or for nobody. Works offline. Nothing changed — nothing is written. */
export function shareCreature(db: Firestore, campaignId: string, creature: Creature, plan: SharePlan): Promise<void> {
  if (isEmptyPlan(plan)) return Promise.resolve();
  const batch = writeBatch(db);
  for (const p of plan.set) {
    batch.set(doc(cards(db, campaignId), sharedCardId(creature.id, p.characterId)), {
      ...shownData(creature),
      creatureId: creature.id,
      characterId: p.characterId,
      ownerUid: p.ownerUid,
      sharedAt: p.sharedAt ?? serverTimestamp(),
      schemaVersion: SHARED_CREATURE_SCHEMA_VERSION,
    });
  }
  hideInBatch(db, batch, { campaignId, cardIds: plan.remove });
  return batch.commit();
}

export function hideInBatch(db: Firestore, batch: WriteBatch, shown: ShownIn): void {
  for (const id of shown.cardIds) batch.delete(doc(cards(db, shown.campaignId), id));
}

/** The server gets this long, then the device copy answers: deleting a creature must not wait. */
const LOOKUP_WAIT_MS = 5_000;

async function read(q: Query<DocumentData>, online: boolean): Promise<QuerySnapshot<DocumentData>> {
  if (!online) return getDocsFromCache(q);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), LOOKUP_WAIT_MS);
  });
  try {
    return (await Promise.race([getDocs(q), late])) ?? (await getDocsFromCache(q));
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Where the creature is shown, in all campaigns of the master. Offline, what
 * this device knows: a card of a campaign never opened here may stay (risk 31).
 */
export async function findShown(db: Firestore, uid: string, creatureId: string, online = navigator.onLine): Promise<ShownIn[]> {
  const mine = await read(query(collection(db, 'memberships'), where('uid', '==', uid)), online);
  const campaignIds = mine.docs.filter((m) => m.data().role === 'master').map((m) => String(m.data().campaignId));
  const found = await Promise.all(
    campaignIds.map(async (campaignId): Promise<ShownIn> => {
      try {
        const snap = await read(query(cards(db, campaignId), where('creatureId', '==', creatureId)), online);
        return { campaignId, cardIds: snap.docs.map((d) => d.id) };
      } catch {
        // The campaign is being deleted, or it is not on the server yet: nothing is shown in it.
        return { campaignId, cardIds: [] };
      }
    }),
  );
  return found.filter((s) => s.cardIds.length > 0);
}
