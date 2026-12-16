// How a home list is shown (spec розд. 16 «Стани головного екрана»):
// skeleton while nothing is known; full-screen error only when the device has
// no copy; otherwise the list with a strip for offline or a silent server.
// No Firebase import: works on the ListState of the hooks.

import { useEffect, useState } from 'react';
import type { DocState, ListState } from './hooks/snapshot';
import { useOnline } from './useOnline';

/** Online, but the server has not answered this long: «Сервер не відповідає». */
export const SERVER_SILENT_MS = 10_000;

export type ListView<T> =
  | { kind: 'loading' }
  | { kind: 'noCopy' }
  | { kind: 'list'; data: T[]; strip: 'offline' | 'server' | null };

const KEY = 'cod.synced.';

/** Was this list ever confirmed by the server on this device? */
export function wasSynced(key: string): boolean {
  return localStorage.getItem(KEY + key) === '1';
}

export function markSynced(key: string) {
  localStorage.setItem(KEY + key, '1');
}

export function useListView<T>(key: string | null, state: ListState<T>): ListView<T> {
  const online = useOnline();
  const fromServer = state.status === 'ready' && !state.fromCache;
  const [silent, setSilent] = useState(false);

  useEffect(() => {
    if (key && fromServer) markSynced(key);
  }, [key, fromServer]);

  // Online and still only the cache: after a while the server is «silent».
  const waiting = online && state.status !== 'error' && !fromServer;
  useEffect(() => {
    setSilent(false);
    if (!waiting) return;
    const timer = setTimeout(() => setSilent(true), SERVER_SILENT_MS);
    return () => clearTimeout(timer);
  }, [waiting]);

  const synced = key !== null && (fromServer || wasSynced(key));

  if (state.status === 'ready' && (synced || state.data.length > 0)) {
    const strip = !online ? 'offline' : !fromServer && silent ? 'server' : null;
    return { kind: 'list', data: state.data, strip };
  }
  // No copy on the device: an empty cached answer proves nothing.
  if (state.status === 'error' || !online || silent) return { kind: 'noCopy' };
  return { kind: 'loading' };
}

export type DocView<T> =
  | { kind: 'loading' }
  | { kind: 'noCopy' }
  /** The server says the document does not exist. */
  | { kind: 'missing' }
  | { kind: 'doc'; data: T; strip: 'offline' | 'server' | null; fromCache: boolean; pending: boolean };

/**
 * Same states for one document (the sheet): the device copy is shown with a
 * strip; full-screen error only without a copy.
 */
export function useDocView<T>(state: DocState<T>): DocView<T> {
  const online = useOnline();
  const fromServer = (state.status === 'ready' || state.status === 'missing') && !state.fromCache;
  const [silent, setSilent] = useState(false);

  const waiting = online && state.status !== 'error' && !fromServer;
  useEffect(() => {
    setSilent(false);
    if (!waiting) return;
    const timer = setTimeout(() => setSilent(true), SERVER_SILENT_MS);
    return () => clearTimeout(timer);
  }, [waiting]);

  if (state.status === 'ready') {
    const strip = !online ? 'offline' : !fromServer && silent ? 'server' : null;
    return { kind: 'doc', data: state.data, strip, fromCache: state.fromCache, pending: state.pending };
  }
  if (state.status === 'missing' && fromServer) return { kind: 'missing' };
  if (state.status === 'error' || !online || silent) return { kind: 'noCopy' };
  return { kind: 'loading' };
}
