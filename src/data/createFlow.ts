// Creating from a form (spec розд. 16 «Стани форм», 15): offline the new item
// is on the device at once and the form moves on; online the form waits for
// the server a short while, so a refusal is shown in the form («Не вдалося
// створити…», input kept). A late refusal is reported by 20C.

import { isRefusal, trackCreate, type PendingCreate } from './syncFailures';

/** How long an online form waits for the server before moving on. */
export const FORM_WAIT_MS = 8_000;

export async function runCreate(
  committed: Promise<void>,
  entry: PendingCreate,
  online: boolean,
  waitMs = FORM_WAIT_MS,
): Promise<'done' | 'refused'> {
  const handle = trackCreate(entry, committed, { heldByForm: online });
  if (!online) return 'done';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const outcome = await Promise.race([
    committed.then(
      () => 'ok' as const,
      (e: unknown) => (isRefusal(e) ? ('refused' as const) : ('other' as const)),
    ),
    new Promise<'timeout'>((resolve) => {
      timer = setTimeout(() => resolve('timeout'), waitMs);
    }),
  ]);
  clearTimeout(timer);
  if (outcome === 'refused') return 'refused';
  handle.release();
  return 'done';
}
