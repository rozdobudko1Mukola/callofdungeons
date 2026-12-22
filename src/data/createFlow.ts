// Creating from a form (spec розд. 16 «Стани форм», 15): offline the new item
// is on the device at once and the form moves on; online the form waits for
// the server a short while, so a refusal is shown in the form («Не вдалося
// створити…», input kept). A late refusal is reported by 20C.

import { useCallback, useRef } from 'react';
import { settle, trackCreate, type CreatedKind, type PendingCreate } from './syncFailures';

/** How long an online form waits for the server before moving on. */
export const FORM_WAIT_MS = 8_000;

/** `source`: which copy it is made from, so another file is never taken for the earlier one. */
type Item = { uid: string; kind: CreatedKind; name: string; source?: string };
type Started = { id: string; committed: Promise<void> };

const FOLDER: Record<CreatedKind, string> = { campaign: 'campaigns', character: 'characters' };
const idOf = (entry: PendingCreate) => entry.path.slice(entry.path.indexOf('/') + 1);

/**
 * `create(item, start, online)` → the id to open, or null: show the error and
 * keep the input. A refused creation whose check failed (no network) is
 * remembered while the form is open: the next press asks about it first and
 * creates only if it is not on the server, so no twin appears (224).
 */
export function useCreate(waitMs = FORM_WAIT_MS) {
  const unsettled = useRef<{ entry: PendingCreate; source?: string } | null>(null);
  return useCallback(
    async ({ source, ...item }: Item, start: () => Started, online: boolean): Promise<string | null> => {
      if (unsettled.current && unsettled.current.source === source) {
        const earlier = unsettled.current.entry;
        const verdict = await settle(earlier);
        if (verdict === 'unknown') return null;
        unsettled.current = null;
        if (verdict === 'there') return idOf(earlier);
      }
      const { id, committed } = start();
      const entry: PendingCreate = { ...item, path: `${FOLDER[item.kind]}/${id}` };
      const { release, outcome } = trackCreate(entry, committed, { heldByForm: online });
      if (!online) return id;
      let timer: ReturnType<typeof setTimeout> | undefined;
      // Only the wait for the server's answer is limited: once refused, the form stays for the check.
      const answer = await Promise.race([
        committed.then(
          () => 'answered' as const,
          () => 'answered' as const,
        ),
        new Promise<'timeout'>((resolve) => {
          timer = setTimeout(() => resolve('timeout'), waitMs);
        }),
      ]);
      clearTimeout(timer);
      if (answer === 'answered') {
        const result = await outcome;
        if (result === 'unknown') unsettled.current = { entry, source };
        if (result === 'unknown' || result === 'missing') return null;
      }
      release();
      return id;
    },
    [waitMs],
  );
}
