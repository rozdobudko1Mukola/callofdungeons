import { useEffect, useRef, useState } from 'react';
import { JUST_CHANGED_MS, newlyChanged } from '../domain/presence';
import { changedKeys } from '../domain/readSheet';

/**
 * Ids to show as «щойно змінилось» for 5 s; a newer change restarts the 5 s.
 * `detect` runs once per new `key` and returns the ids changed since the last run.
 */
function useLit(key: string, detect: () => string[]): Set<string> {
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const [lit, setLit] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const changed = detect();
    if (changed.length === 0) return;
    setLit((s) => new Set([...s, ...changed]));
    for (const id of changed) {
      clearTimeout(timers.current.get(id));
      timers.current.set(
        id,
        setTimeout(() => {
          timers.current.delete(id);
          setLit((s) => {
            const next = new Set(s);
            next.delete(id);
            return next;
          });
        }, JUST_CHANGED_MS),
      );
    }
    // oxlint-disable-next-line react/exhaustive-deps -- `key` stands for the input of `detect`, rebuilt every render.
  }, [key]);

  useEffect(() => {
    const all = timers.current;
    return () => all.forEach((t) => clearTimeout(t));
  }, []);

  return lit;
}

/**
 * Ids of the cards to show as «щойно змінилось» (spec розд. 5): from the next
 * change after the dashboard opened, for 5 s; a newer change restarts the 5 s.
 */
export function useJustChanged(items: { id: string; changedAt: number | null }[]): Set<string> {
  const seen = useRef(new Map<string, number | null>());
  const key = items.map((i) => `${i.id}:${i.changedAt ?? ''}`).join(',');
  return useLit(key, () => newlyChanged(seen.current, items));
}

/**
 * Blocks of the read-only sheet (26) to highlight for 5 s, by signature
 * (`blockSignatures`). `null` while the sheet is not live: nothing is compared
 * then, so the cache → server step on opening lights nothing, and changes
 * that arrive when the network comes back light up.
 */
export function useJustChangedBlocks(signatures: Record<string, string> | null): Set<string> {
  const seen = useRef(new Map<string, string>());
  const key = signatures ? JSON.stringify(signatures) : '';
  return useLit(key, () => (signatures ? changedKeys(seen.current, signatures) : []));
}
