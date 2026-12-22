// Sheet edits by the owner (DATA_MODEL розд. 5, сценарії 7, 17). All of them
// work offline: Firestore queues the write and the snapshot shows it at once.

import { deleteField, doc, FieldPath, serverTimestamp, setDoc, updateDoc, writeBatch, type Firestore } from 'firebase/firestore';
import { spellData, type Spell, type SpellData } from '../../domain/spells';
import type { BlockRef, OrderChange, TabMovePlan } from '../../domain/blocks';
import { newSpeedBlock, SHEET_SCHEMA_VERSION } from '../../domain/sheet';
import type { TabRemoval } from '../../domain/tabs';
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

/**
 * «Швидкість» (0.5, decision 210): the block and the summary in one batch.
 * `create`: the sheet is older than 0.5, the first value writes the whole
 * block where the sheet already shows it.
 */
export function changeSpeed(
  db: Firestore,
  characterId: string,
  value: number | null,
  create?: { tabId: string; order: number },
): Promise<void> {
  const charRef = doc(db, 'characters', characterId);
  const batch = writeBatch(db);
  batch.update(
    doc(charRef, 'sheet', 'public'),
    create ? { 'system.speed': newSpeedBlock(create.tabId, create.order, value) } : { 'system.speed.data.value': value },
  );
  batch.update(charRef, { 'summary.speed': value, lastChangedAt: serverTimestamp() });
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

/**
 * A block from the palette «Додати блок» at the end of a tab. Merge keeps
 * the sheet and writes the tab's title and order too: the tab may exist only
 * in the other document (a tab whose blocks are all private).
 */
export function addBlock(
  db: Firestore,
  characterId: string,
  ref: BlockRef,
  tab: { title: string; order: number },
  block: Block,
): Promise<void> {
  return setDoc(
    sheetDoc(db, characterId, ref.sheet),
    { tabs: { [ref.tabId]: { title: tab.title, order: tab.order, blocks: { [ref.blockId]: block } } } },
    { merge: true },
  );
}

/**
 * Grip ⠿ (plan 0.1, п. 3c): new `order` of blocks inside a tab, or a move to
 * another tab (`toTabId`), in one batch over both documents. A regular block
 * stays in its document (visibility does not change): its field moves from
 * one tab to the other. A system block changes `tabId` and `order`.
 */
export function placeBlocks(
  db: Firestore,
  characterId: string,
  changes: readonly OrderChange[],
  move?: { fromTabId: string; toTabId: string; plan: TabMovePlan },
): Promise<void> {
  if (changes.length === 0) return Promise.resolve();
  const updates: Record<BlockRef['sheet'], unknown[]> = { public: [], private: [] };
  const dropped = move?.plan.dropPublicTab ?? null;
  if (dropped) updates.public.push(new FieldPath('tabs', dropped), deleteField());
  // Regular blocks that go into the destination tab, by document.
  const arriving: Record<BlockRef['sheet'], Record<string, Block>> = { public: {}, private: {} };
  for (const c of changes) {
    // A change with `tabId` goes to the other tab; the rest get a new place (and column) where they are.
    const moving = move && c.tabId === move.toTabId;
    if (c.kind === 'system' && c.key === 'speed' && c.absent) {
      const block = newSpeedBlock(moving ? move.toTabId : c.absent, c.order);
      updates.public.push(new FieldPath('system', 'speed'), { ...block, ...(c.column !== undefined ? { column: c.column } : {}) });
    } else if (c.kind === 'system') {
      updates.public.push(new FieldPath('system', c.key, 'order'), c.order);
      if (c.column !== undefined) updates.public.push(new FieldPath('system', c.key, 'column'), c.column);
      if (moving) updates.public.push(new FieldPath('system', c.key, 'tabId'), move.toTabId);
    } else if (!moving) {
      updates[c.ref.sheet].push(blockPath(c.ref, 'order'), c.order);
      if (c.column !== undefined) updates[c.ref.sheet].push(blockPath(c.ref, 'column'), c.column);
    } else {
      // The dropped public tab takes the old field with it (no overlapping paths in one update).
      if (!(c.ref.sheet === 'public' && dropped === c.ref.tabId)) updates[c.ref.sheet].push(blockPath(c.ref), deleteField());
      arriving[c.ref.sheet][c.ref.blockId] = { ...c.block, order: c.order, ...(c.column !== undefined ? { column: c.column } : {}) };
    }
  }
  if (move) {
    for (const sheet of ['public', 'private'] as const) {
      const add = move.plan.addTab[sheet];
      // A tab missing in this document comes whole: title, order and the blocks that arrive.
      if (add) updates[sheet].push(new FieldPath('tabs', add.tabId), { title: add.title, order: add.order, blocks: arriving[sheet] });
      else
        for (const [blockId, block] of Object.entries(arriving[sheet]))
          updates[sheet].push(new FieldPath('tabs', move.toTabId, 'blocks', blockId), block);
    }
  }
  const batch = writeBatch(db);
  for (const sheet of ['public', 'private'] as const) {
    const [first, value, ...more] = updates[sheet] as [FieldPath, unknown, ...unknown[]];
    if (first) batch.update(sheetDoc(db, characterId, sheet), first, value, ...more);
  }
  return batch.commit();
}

// ---------- own tabs (0.7, decision 236) ----------

const tabPath = (tabId: string, ...rest: string[]) => new FieldPath('tabs', tabId, ...rest);

/** «Нова вкладка»: empty, in the public sheet; the private one gets it with its first hidden block. */
export function createTab(db: Firestore, characterId: string, tabId: string, tab: { title: string; order: number }): Promise<void> {
  return updateDoc(sheetDoc(db, characterId, 'public'), tabPath(tabId), { ...tab, blocks: {} });
}

/** «Перейменувати»: the title in every document that has the tab, one batch. */
export function renameTab(
  db: Firestore,
  characterId: string,
  tabId: string,
  title: string,
  sheets: readonly BlockRef['sheet'][],
): Promise<void> {
  const batch = writeBatch(db);
  for (const sheet of sheets) batch.update(sheetDoc(db, characterId, sheet), tabPath(tabId, 'title'), title);
  return batch.commit();
}

/**
 * «Видалити» (scenario 20): the tab leaves both documents and its system
 * blocks go to the end of «Основна», in one batch: whole or not at all.
 * `sheets`: the documents that have the tab.
 */
export function deleteTab(
  db: Firestore,
  characterId: string,
  removal: TabRemoval,
  sheets: readonly BlockRef['sheet'][],
): Promise<void> {
  const updates: Record<BlockRef['sheet'], unknown[]> = { public: [], private: [] };
  for (const sheet of sheets) updates[sheet].push(tabPath(removal.tabId), deleteField());
  for (const { key, order } of removal.system) {
    updates.public.push(new FieldPath('system', key, 'tabId'), removal.mainTabId, new FieldPath('system', key, 'order'), order);
  }
  const batch = writeBatch(db);
  for (const sheet of ['public', 'private'] as const) {
    const [first, value, ...more] = updates[sheet] as [FieldPath, unknown, ...unknown[]];
    if (first) batch.update(sheetDoc(db, characterId, sheet), first, value, ...more);
  }
  return batch.commit();
}

// ---------- spells (0.7, decision 234) ----------

const spellPath = (ref: BlockRef, spellId: string, ...rest: string[]) => blockPath(ref, 'data', 'items', spellId, ...rest);

/**
 * New spells, each by its own path, in one write: a spell from the form,
 * «Додати приклади» (five or none), «Повернути». Other spells are not touched.
 */
export function addSpells(db: Firestore, characterId: string, ref: BlockRef, spells: readonly Spell[]): Promise<void> {
  const pairs = spells.flatMap((s) => [spellPath(ref, s.id), spellData(s)]);
  const [first, value, ...more] = pairs as [FieldPath, unknown, ...unknown[]];
  return updateDoc(sheetDoc(db, characterId, ref.sheet), first, value, ...more);
}

/**
 * «Змінити»: only the changed fields. A spell deleted on another device
 * meanwhile does not come back: what is left of it is not whole and is never
 * read (domain/spells.ts).
 */
export function changeSpell(
  db: Firestore,
  characterId: string,
  ref: BlockRef,
  spellId: string,
  changes: Partial<SpellData>,
): Promise<void> {
  const pairs = Object.entries(changes).flatMap(([key, value]) => [spellPath(ref, spellId, key), value]);
  const [first, value, ...more] = pairs as [FieldPath, unknown, ...unknown[]];
  return updateDoc(sheetDoc(db, characterId, ref.sheet), first, value, ...more);
}

export function deleteSpell(db: Firestore, characterId: string, ref: BlockRef, spellId: string): Promise<void> {
  return updateDoc(sheetDoc(db, characterId, ref.sheet), spellPath(ref, spellId), deleteField());
}
