import { useEffect, useRef, useState } from 'react';
import { JUST_CHANGED_MS, newlyChanged } from '../domain/presence';

/**
 * Ids of the cards to show as «щойно змінилось» (spec розд. 5): from the next
 * change after the dashboard opened, for 5 s; a newer change restarts the 5 s.
 */
export function useJustChanged(items: { id: string; changedAt: number | null }[]): Set<string> {
  const seen = useRef(new Map<string, number | null>());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const [lit, setLit] = useState<Set<string>>(() => new Set());
  const key = items.map((i) => `${i.id}:${i.changedAt ?? ''}`).join(',');

  useEffect(() => {
    const changed = newlyChanged(seen.current, items);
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
    // `key` stands for the items.
  }, [key]);

  useEffect(() => {
    const all = timers.current;
    return () => all.forEach((t) => clearTimeout(t));
  }, []);

  return lit;
}
