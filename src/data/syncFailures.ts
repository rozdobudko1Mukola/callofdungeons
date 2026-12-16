// Scheme 20C: something created on this device (offline) was refused by the
// server. Firestore removes it from the device; the app must say so and never
// fail silently (spec розд. 15, 16; CLAUDE.md розд. 5.12).
//
// Pending creations are kept in localStorage, so a refusal is noticed also
// after the app was closed and opened again (the batch promise is gone then).
// No Firebase import here: the watcher lives in syncWatch.ts.

import { useSyncExternalStore } from 'react';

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

/**
 * Track a creation: remembered until the server accepts it. A refusal removes
 * it and reports 20C. With `heldByForm` the form that made it is still open
 * and shows a refusal itself, until it calls `release()` (it moves on to
 * another screen). Errors that are not a refusal keep the entry for the
 * watcher to settle after the next start.
 */
export function trackCreate(
  entry: PendingCreate,
  committed: Promise<void>,
  options: { heldByForm?: boolean } = {},
): { release: () => void } {
  let held = options.heldByForm ?? false;
  addPending(entry);
  committed.then(
    () => removePending(entry.path),
    (error: unknown) => {
      if (isRefusal(error)) {
        removePending(entry.path);
        if (!held) reportFailure(entry.kind, entry.name);
      }
    },
  );
  return {
    release: () => {
      held = false;
    },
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
