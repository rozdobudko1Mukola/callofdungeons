// Master's bestiary (0.5; spec/bestiary.md): `users/{uid}/bestiary/{creatureId}`.
// One document per write; works offline.

import { collection, deleteDoc, doc, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore';
import { CREATURE_SCHEMA_VERSION, creatureData, type CreatureInput } from '../../domain/bestiary';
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
