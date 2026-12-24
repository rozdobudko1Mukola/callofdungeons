// Master's bestiary (0.5; spec/bestiary.md): `users/{uid}/bestiary/{creatureId}`.
// One document per write; works offline.

import { collection, doc, serverTimestamp, setDoc, writeBatch, type Firestore, type WriteBatch } from 'firebase/firestore';
import { CREATURE_SCHEMA_VERSION, creatureData, type Creature, type CreatureInput } from '../../domain/bestiary';
import { EXAMPLE_CREATURES } from '../../domain/exampleCreatures';
import type { Time } from '../../domain/types';
import type { Created } from './campaign';
import { hideInBatch, type ShownIn } from './sharedCreatures';

/**
 * «Зберегти»: the whole form in one write, so the last saved form wins and
 * there is never half a creature. With `edited` the same document is written
 * again, also when it was deleted on another device meanwhile.
 */
export function saveCreature(
  db: Firestore,
  uid: string,
  input: CreatureInput,
  edited?: { id: string; createdAt: Time },
): Created {
  const all = collection(db, 'users', uid, 'bestiary');
  const ref = edited ? doc(all, edited.id) : doc(all);
  const committed = setDoc(ref, {
    ...creatureData(input),
    createdAt: edited?.createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
    schemaVersion: CREATURE_SCHEMA_VERSION,
  });
  return { id: ref.id, committed };
}

/** A new creature inside another batch; returns its id. */
export function newCreatureInBatch(db: Firestore, batch: WriteBatch, uid: string, input: CreatureInput): string {
  const ref = doc(collection(db, 'users', uid, 'bestiary'));
  batch.set(ref, {
    ...creatureData(input),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    schemaVersion: CREATURE_SCHEMA_VERSION,
  });
  return ref.id;
}

/**
 * «Видалити»: gone in every campaign; NPCs in combat keep their own values.
 * The cards shown to players go too (0.9): those of the open campaign (`here`)
 * in the same batch. Cards of other campaigns are found by a query, so the
 * creature does not wait for them; each campaign has its own batch, because
 * one deleted meanwhile would refuse the others.
 */
export function deleteCreature(
  db: Firestore,
  uid: string,
  creatureId: string,
  shown?: { here: ShownIn; everywhere: Promise<ShownIn[]> },
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'users', uid, 'bestiary', creatureId));
  if (!shown) return batch.commit();
  const { here, everywhere } = shown;
  hideInBatch(db, batch, here);
  const committed = batch.commit();
  const rest = everywhere
    .then((all) =>
      Promise.all(
        all.map((s) => {
          const cardIds = s.campaignId === here.campaignId ? s.cardIds.filter((id) => !here.cardIds.includes(id)) : s.cardIds;
          if (cardIds.length === 0) return undefined;
          const other = writeBatch(db);
          hideInBatch(db, other, { campaignId: s.campaignId, cardIds });
          return other.commit();
        }),
      ),
    )
    // A card that stays is an accepted limit (risk 31), not a failed delete.
    .catch(() => undefined);
  return Promise.all([committed, rest]).then(() => undefined);
}

/**
 * The ten example creatures, once per account (216): in the batch of the new
 * campaign, together with the mark in the profile, so it is all or nothing.
 */
export function addExamplesInBatch(db: Firestore, batch: WriteBatch, uid: string): void {
  setCreaturesInBatch(db, batch, uid, EXAMPLE_CREATURES);
  batch.update(doc(db, 'users', uid), { examplesAdded: true });
}

function setCreaturesInBatch(db: Firestore, batch: WriteBatch, uid: string, creatures: Creature[]): void {
  for (const creature of creatures) {
    batch.set(doc(db, 'users', uid, 'bestiary', creature.id), {
      ...creatureData(creature),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      schemaVersion: CREATURE_SCHEMA_VERSION,
    });
  }
}

/** Creatures in one batch of a restore: their texts stay far below the 10 MB of a request. */
const RESTORE_BATCH = 50;

/**
 * Creatures of a campaign copy that the bestiary does not have (0.5, 199). The
 * caller leaves out the ids it has: an existing creature is never written. The
 * first batch also marks the examples as added (216), so a new campaign does
 * not write over the restored ones. All batches enter the queue at once, so an
 * interrupted restore goes on, or is repeated without loss.
 */
export function restoreCreatures(db: Firestore, uid: string, creatures: Creature[]): Promise<void> {
  const commits: Promise<void>[] = [];
  for (let i = 0; i === 0 || i < creatures.length; i += RESTORE_BATCH) {
    const batch = writeBatch(db);
    setCreaturesInBatch(db, batch, uid, creatures.slice(i, i + RESTORE_BATCH));
    if (i === 0) batch.update(doc(db, 'users', uid), { examplesAdded: true });
    commits.push(batch.commit());
  }
  return Promise.all(commits).then(() => undefined);
}
