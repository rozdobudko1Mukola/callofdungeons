// Sheet edits by the owner (DATA_MODEL розд. 5, сценарії 7, 17). All of them
// work offline: Firestore queues the write and the snapshot shows it at once.

import { doc, FieldPath, serverTimestamp, updateDoc, writeBatch, type Firestore } from 'firebase/firestore';
import type { BlockRef } from '../../domain/blocks';

export type TileKey = 'ac' | 'passivePerception' | 'initiativeBonus';

/**
 * КЗ, пас. уваж., бонус ініціативи: the system block and the character's
 * summary (the master's card reads it) in one batch.
 */
export function changeSystemValue(db: Firestore, characterId: string, key: TileKey, value: number): Promise<void> {
  const charRef = doc(db, 'characters', characterId);
  const batch = writeBatch(db);
  batch.update(doc(charRef, 'sheet', 'public'), { [`system.${key}.data.value`]: value });
  batch.update(charRef, { [`summary.${key}`]: value, lastChangedAt: serverTimestamp() });
  return batch.commit();
}

/** Death saves at 0 HP (the rules reject marks while HP > 0). */
export function changeDeathSaves(
  db: Firestore,
  characterId: string,
  deathSaves: { successes: number; failures: number },
): Promise<void> {
  return updateDoc(doc(db, 'characters', characterId, 'sheet', 'public'), { 'system.hp.data.deathSaves': deathSaves });
}

/** Values of a regular block, in the sheet document that holds it. */
export function changeBlockData(
  db: Firestore,
  characterId: string,
  ref: BlockRef,
  data: Record<string, unknown>,
): Promise<void> {
  return updateDoc(
    doc(db, 'characters', characterId, 'sheet', ref.sheet),
    new FieldPath('tabs', ref.tabId, 'blocks', ref.blockId, 'data'),
    data,
  );
}
