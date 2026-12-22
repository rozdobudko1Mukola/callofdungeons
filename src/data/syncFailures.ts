// Scheme 20C: something created on this device (offline) was refused by the
// server. Firestore removes it from the device; the app must say so and never
// fail silently (spec розд. 15, 16; CLAUDE.md розд. 5.12).
//
// Pending creations are kept in localStorage, so a refusal is noticed also
// after the app was closed and opened again (the batch promise is gone then).
// Before a refusal is believed, the server is asked (serverCheck.ts, 224).

import { useSyncExternalStore } from 'react';
import { isOnServer } from './serverCheck';

export type CreatedKind = 'campaign' | 'character';

export type PendingCreate = {
  uid: string;
  kind: CreatedKind;
  /** Firestore path of the main document, e.g. `campaigns/abc`. */
  path: string;
  name: string;
};

export type SyncFailure = { id: number; kind: CreatedKind; name: string };

const KEY = 'cod.pendingCreates';

export function readPending(): PendingCreate[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writePending(list: PendingCreate[]) {
  if (list.length === 0) localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, JSON.stringify(list));
}

export function addPending(entry: PendingCreate) {
  writePending([...readPending().filter((p) => p.path !== entry.path), entry]);
}

export function removePending(path: string) {
  writePending(readPending().filter((p) => p.path !== path));
}

/** Forget everything of this device (sign-out clears the cache too). */
export function clearPending() {
  localStorage.removeItem(KEY);
}

// ---------- failures shown on the home screen (session memory only) ----------

let failures: SyncFailure[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

export function reportFailure(kind: CreatedKind, name: string) {
  failures = [...failures, { id: nextId++, kind, name }];
  emit();
}

export function dismissFailures(kind: CreatedKind) {
  failures = failures.filter((f) => f.kind !== kind);
  emit();
}

export function resetFailuresForTests() {
  failures = [];
  emit();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Refused creations of `kind` since the app started. */
export function useSyncFailures(kind: CreatedKind): SyncFailure[] {
  const all = useSyncExternalStore(subscribe, () => failures, () => failures);
  return all.filter((f) => f.kind === kind);
}

// ---------- a refusal is checked (decision 224) ----------

/** How long the check waits for the server: then the answer is not known. */
export const CHECK_WAIT_MS = 8_000;

export type Verdict = 'there' | 'missing' | 'unknown';

/**
 * Asks the server about a creation. An answer forgets the pending entry;
 * without one («unknown») it stays, and the watcher asks after the next start.
 */
export async function settle(entry: PendingCreate): Promise<Verdict> {
  if (!navigator.onLine) return 'unknown';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const verdict = await Promise.race([
    isOnServer(entry).then(
      (there): Verdict => (there ? 'there' : 'missing'),
      (): Verdict => 'unknown',
    ),
    new Promise<Verdict>((resolve) => {
      timer = setTimeout(() => resolve('unknown'), CHECK_WAIT_MS);
    }),
  ]);
  clearTimeout(timer);
  if (verdict !== 'unknown') removePending(entry.path);
  return verdict;
}

/**
 * Track a creation: remembered until the server accepts it. A refusal is
 * checked first: the document is there → success; not there → 20C; not known
 * → the watcher settles it after the next start. With `heldByForm` the form
 * that made it is still open and shows a refusal itself, until it calls
 * `release()` (it moves on to another screen). Errors that are not a refusal
 * keep the entry for the watcher too.
 */
export function trackCreate(
  entry: PendingCreate,
  committed: Promise<void>,
  options: { heldByForm?: boolean } = {},
): { release: () => void; outcome: Promise<Verdict | 'other'> } {
  let held = options.heldByForm ?? false;
  addPending(entry);
  const outcome = committed.then(
    () => {
      removePending(entry.path);
      return 'there' as const;
    },
    async (error: unknown) => {
      if (!isRefusal(error)) return 'other' as const;
      const verdict = await settle(entry);
      if (verdict === 'missing' && !held) reportFailure(entry.kind, entry.name);
      return verdict;
    },
  );
  return {
    release: () => {
      held = false;
    },
    outcome,
  };
}

/** Server-side refusals of a write (rules, a taken code, a lost session). */
export function isRefusal(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return (
    code === 'permission-denied' ||
    code === 'unauthenticated' ||
    code === 'already-exists' ||
    code === 'invalid-argument' ||
    code === 'failed-precondition'
  );
}
