import { createContext, useContext } from 'react';
import type { BlockRef, SystemKey } from '../../domain/blocks';
import type { Block } from '../../domain/types';

export type SheetMode = 'play' | 'build';

/** What ⚙ opens: a regular block (found again by tab and id) or system blocks. */
export type SettingsTarget = { kind: 'block'; tabId: string; blockId: string } | { kind: 'system'; keys: SystemKey[] };

export type SheetContextValue = {
  characterId: string;
  mode: SheetMode;
  /**
   * Tracks a write: offline it stays queued (no wait, the snapshot already
   * shows it); a server refusal shows the error strip (never silent).
   */
  track: (write: Promise<unknown>) => void;
  /** ⚙ of a block in «Збірка» (схема 25). */
  openSettings: (target: SettingsTarget) => void;
  /** Deletes a regular block at once; «Повернути» for 5 s. */
  removeBlock: (ref: BlockRef, block: Block) => void;
};

export const SheetContext = createContext<SheetContextValue>({
  characterId: '',
  mode: 'play',
  track: () => undefined,
  openSettings: () => undefined,
  removeBlock: () => undefined,
});

export const useSheet = () => useContext(SheetContext);
