// The player's own creatures (0.9, decision 252):
// `characters/{characterId}/bestiary/{creatureId}`. One document per write; works offline.

import { collection, deleteDoc, doc, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore';
import { CREATURE_SCHEMA_VERSION, type CreatureInput } from '../../domain/bestiary';
import { shownData } from '../../domain/sharedCreatures';
import type { Time } from '../../domain/types';
import type { Created } from './campaign';

/** Without the master's notes: the rules refuse the field. */
export const ownCreatureData = (input: CreatureInput, createdAt: Time = null) => ({
  ...shownData(input),
  createdAt: createdAt ?? serverTimestamp(),
  updatedAt: serverTimestamp(),
  schemaVersion: CREATURE_SCHEMA_VERSION,
});

/** «Зберегти»: the whole form in one write, as in the master's bestiary. */
export function saveOwnCreature(
  db: Firestore,
  characterId: string,
  input: CreatureInput,
  edited?: { id: string; createdAt: Time },
): Created {
  const all = collection(db, 'characters', characterId, 'bestiary');
  const ref = edited ? doc(all, edited.id) : doc(all);
  return { id: ref.id, committed: setDoc(ref, ownCreatureData(input, edited?.createdAt)) };
}

export function deleteOwnCreature(db: Firestore, characterId: string, creatureId: string): Promise<void> {
  return deleteDoc(doc(db, 'characters', characterId, 'bestiary', creatureId));
}
