// The dashboard layout of this device (decision 21): one column, grid or one
// row. localStorage only, never in the database; a storage that throws keeps
// the default (phone: one column; tablet and desktop: grid).

import { useCallback, useSyncExternalStore } from 'react';

export type CardLayout = 'column' | 'grid' | 'row';
const KEY = 'cod.dashboardLayout';
const listeners = new Set<() => void>();

function read(): CardLayout | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'column' || v === 'grid' || v === 'row' ? v : null;
  } catch {
    return null;
  }
}

let fallback: CardLayout | null = null;

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The chosen layout, or null when this device has not chosen one. */
export function useCardLayout(): [CardLayout | null, (layout: CardLayout) => void] {
  const stored = useSyncExternalStore(subscribe, () => read() ?? fallback);
  const set = useCallback((layout: CardLayout) => {
    try {
      localStorage.setItem(KEY, layout);
    } catch {
      fallback = layout;
    }
    listeners.forEach((l) => l());
  }, []);
  return [stored, set];
}
