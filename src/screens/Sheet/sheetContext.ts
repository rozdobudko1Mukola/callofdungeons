import { createContext, useContext } from 'react';

export type SheetMode = 'play' | 'build';

export type SheetContextValue = {
  characterId: string;
  mode: SheetMode;
  /**
   * Tracks a write: offline it stays queued (no wait, the snapshot already
   * shows it); a server refusal shows the error strip (never silent).
   */
  track: (write: Promise<unknown>) => void;
};

export const SheetContext = createContext<SheetContextValue>({
  characterId: '',
  mode: 'play',
  track: () => undefined,
});

export const useSheet = () => useContext(SheetContext);
