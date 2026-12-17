// Sheet edits by the owner (DATA_MODEL розд. 5, сценарії 7, 17). All of them
// work offline: Firestore queues the write and the snapshot shows it at once.

import { deleteField, doc, FieldPath, serverTimestamp, updateDoc, writeBatch, type Firestore } from 'firebase/firestore';
import type { BlockRef } from '../../domain/blocks';
import { SHEET_SCHEMA_VERSION } from '../../domain/sheet';
import type { Block } from '../../domain/types';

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

const sheetDoc = (db: Firestore, characterId: string, sheet: BlockRef['sheet']) =>
  doc(db, 'characters', characterId, 'sheet', sheet);
const blockPath = (ref: BlockRef, ...rest: string[]) => new FieldPath('tabs', ref.tabId, 'blocks', ref.blockId, ...rest);

/**
 * Title, mode or lock of a regular block (⚙, схема 25). The caller passes
 * `locked: false` with `mode: 'dynamic'` (a dynamic block is never locked).
 */
export function changeBlockProps(
  db: Firestore,
  characterId: string,
  ref: BlockRef,
  props: Partial<Pick<Block, 'title' | 'mode' | 'locked'>>,
): Promise<void> {
  const pairs: unknown[] = [];
  for (const [key, value] of Object.entries(props)) pairs.push(blockPath(ref, key), value);
  const [first, value, ...more] = pairs as [FieldPath, unknown, ...unknown[]];
  return updateDoc(sheetDoc(db, characterId, ref.sheet), first, value, ...more);
}

/** Deletes a regular block; «Повернути» puts it back with `restoreBlock`. */
export function deleteBlock(db: Firestore, characterId: string, ref: BlockRef): Promise<void> {
  return updateDoc(sheetDoc(db, characterId, ref.sheet), blockPath(ref), deleteField());
}

/** «Повернути»: the deleted block comes back with the same id, values and place. */
export function restoreBlock(db: Firestore, characterId: string, ref: BlockRef, block: Block): Promise<void> {
  return updateDoc(sheetDoc(db, characterId, ref.sheet), blockPath(ref), block);
}

export type MoveBlock = {
  ref: BlockRef;
  block: Block;
  /** Title and order of the tab, written with the block into the other sheet. */
  tab: { title: string; order: number };
  /**
   * Moving to private took the last block of the public tab: the tab leaves
   * the public sheet too (a tab with only private blocks does not exist for
   * the master).
   */
  dropPublicTab: boolean;
};

/**
 * «Видно майстру»: the block moves between `sheet/public` and `sheet/private`
 * in one batch (DATA_MODEL розд. 3). The private sheet is created by the
 * first private block (merge keeps what is there).
 */
export function moveBlock(db: Firestore, characterId: string, move: MoveBlock): Promise<void> {
  const { ref, block, tab, dropPublicTab } = move;
  const to = ref.sheet === 'public' ? 'private' : 'public';
  const batch = writeBatch(db);
  batch.set(
    sheetDoc(db, characterId, to),
    {
      ...(to === 'private' ? { schemaVersion: SHEET_SCHEMA_VERSION } : {}),
      tabs: { [ref.tabId]: { title: tab.title, order: tab.order, blocks: { [ref.blockId]: block } } },
    },
    { merge: true },
  );
  const from = sheetDoc(db, characterId, ref.sheet);
  if (ref.sheet === 'public' && dropPublicTab) batch.update(from, new FieldPath('tabs', ref.tabId), deleteField());
  else batch.update(from, blockPath(ref), deleteField());
  return batch.commit();
}
