import { createContext, useContext } from 'react';
import type { BlockRef, MoveTarget, RemovedRow } from '../../domain/blocks';
import type { ConditionList } from '../../domain/campaignConditions';
import type { Spell } from '../../domain/spells';
import type { Block, DistanceUnit } from '../../domain/types';
import type { Weapon } from '../../domain/weapons';

/** «Гра», «Збірка», or the master's read-only sheet (26): nothing changes the sheet. */
export type SheetMode = 'play' | 'build' | 'read';

/** What ⚙ opens: a regular block (found again by tab and id) or system blocks. */
export type SettingsTarget = MoveTarget;

/** «Закляття» (0.7) and «Зброя» (0.8): what the owner's sheet does for the block. */
export type RecordTools<T> = {
  /** Items of the character in all its blocks: the limit counts them together. */
  total: number;
  /** The form: a new item (`null`) or «Змінити». */
  openForm: (ref: BlockRef, item: T | null) => void;
  /** Deletes at once; «Повернути» for 5 s. */
  remove: (ref: BlockRef, item: T) => void;
  /** «Перейти в «Збірку»» of an empty block in «Гра». */
  toBuild: () => void;
};

export type SheetContextValue = {
  characterId: string;
  mode: SheetMode;
  /** Unit of «Швидкість»: from the campaign, metres without one (decision 210). */
  distanceUnit: DistanceUnit;
  /**
   * Tracks a write: offline it stays queued (no wait, the snapshot already
   * shows it); a server refusal shows the error strip (never silent).
   */
  track: (write: Promise<unknown>) => void;
  /** ⚙ of a block in «Збірка» (схема 25). */
  openSettings: (target: SettingsTarget) => void;
  /** Grip ⠿ of a block in «Збірка»: the move menu (plan 3c). */
  openMove: (target: MoveTarget) => void;
  /** The next block move animates (165): the menu moves; a drag has its own animation. */
  armMove?: () => void;
  /** Deletes a regular block at once; «Повернути» for 5 s. */
  removeBlock: (ref: BlockRef, block: Block) => void;
  /** A row of a block has just been deleted (225): «Повернути» for 5 s. */
  rowRemoved: (ref: BlockRef, row: RemovedRow) => void;
  /** Read-only sheet: blocks the player has just changed (system key, `deathSaves` or block id). */
  lit?: Set<string>;
  /** States the master applied (⚑, 0.2): filled chips in «Стани», read-only. */
  applied?: string[];
  /** The campaign's conditions list with descriptions (0.3, 125); null without a campaign. */
  conditionInfo?: ConditionList | null;
  /** Absent in the master's sheet: the cards only show. */
  spells?: RecordTools<Spell>;
  weapons?: RecordTools<Weapon>;
};

export const SheetContext = createContext<SheetContextValue>({
  characterId: '',
  mode: 'play',
  distanceUnit: 'm',
  track: () => undefined,
  openSettings: () => undefined,
  openMove: () => undefined,
  removeBlock: () => undefined,
  rowRemoved: () => undefined,
});

export const useSheet = () => useContext(SheetContext);
