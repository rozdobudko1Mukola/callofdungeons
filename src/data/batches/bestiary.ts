// Master's bestiary (0.5; spec/bestiary.md): `users/{uid}/bestiary/{creatureId}`.
// One document per write; works offline.

import { collection, deleteDoc, doc, serverTimestamp, setDoc, writeBatch, type Firestore, type WriteBatch } from 'firebase/firestore';
import { CREATURE_SCHEMA_VERSION, creatureData, type Creature, type CreatureInput } from '../../domain/bestiary';
import { EXAMPLE_CREATURES } from '../../domain/exampleCreatures';
import type { Time } from '../../domain/types';
import type { Created } from './campaign';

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

/** «Видалити»: gone in every campaign; NPCs in combat keep their own values. */
export function deleteCreature(db: Firestore, uid: string, creatureId: string): Promise<void> {
  return deleteDoc(doc(db, 'users', uid, 'bestiary', creatureId));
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
