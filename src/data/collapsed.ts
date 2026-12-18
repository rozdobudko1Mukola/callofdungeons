// Collapsed blocks and «Список» groups (рішення 16): kept on this device only
// (localStorage, never in the database), one key per sheet. The master's
// read-only sheet uses the same key on the master's own device. A storage
// that throws (private mode, full) just keeps nothing.

import { useCallback, useSyncExternalStore } from 'react';

const KEY = 'cod.collapsed.';
const listeners = new Set<() => void>();
// Same stored text → same array, so `useSyncExternalStore` sees no change.
const cache = new Map<string, { raw: string | null; list: string[] }>();

function read(characterId: string): string[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY + characterId);
  } catch {
    raw = null;
  }
  const hit = cache.get(characterId);
  if (hit && hit.raw === raw) return hit.list;
  let list: string[] = [];
  try {
    const parsed: unknown = JSON.parse(raw ?? '[]');
    if (Array.isArray(parsed)) list = parsed.filter((v): v is string => typeof v === 'string');
  } catch {
    list = [];
  }
  cache.set(characterId, { raw, list });
  return list;
}

function write(characterId: string, list: string[]) {
  const raw = list.length === 0 ? null : JSON.stringify(list);
  try {
    if (raw === null) localStorage.removeItem(KEY + characterId);
    else localStorage.setItem(KEY + characterId, raw);
    cache.set(characterId, { raw, list });
  } catch {
    // Storage refused: the state still changes on screen, not kept after reload.
    cache.set(characterId, { raw: null, list });
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Id of a «Список» group: block id and the header's name. */
export const groupKey = (blockId: string, header: string) => `${blockId}\u0000${header}`;

/** All collapsed keys of a sheet (for group headers of one list). */
export function useCollapsedSet(characterId: string): [string[], (key: string) => void] {
  const list = useSyncExternalStore(subscribe, () => read(characterId));
  const toggle = useCallback(
    (key: string) => {
      const now = read(characterId);
      write(characterId, now.includes(key) ? now.filter((k) => k !== key) : [...now, key]);
    },
    [characterId],
  );
  return [list, toggle];
}

/** Whether `key` (block id or group key) is collapsed, and a toggle. */
export function useCollapsed(characterId: string, key: string): [boolean, () => void] {
  const [list, toggle] = useCollapsedSet(characterId);
  return [list.includes(key), useCallback(() => toggle(key), [toggle, key])];
}

/** Blocks with more than this many rows get the chevron (рішення 16). */
export const COLLAPSE_AFTER = 10;
