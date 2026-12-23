// Generic thin hooks over `onSnapshot` (CLAUDE.md розд. 3). The Firestore
// persistent cache is the only cache: these hooks keep no copy beyond React
// state of the latest snapshot.

import { useEffect, useState } from 'react';
import {
  onSnapshot,
  waitForPendingWrites,
  type DocumentData,
  type DocumentReference,
  type Query,
} from 'firebase/firestore';

export type Meta = {
  /** Data comes from the device cache, not confirmed by the server yet. */
  fromCache: boolean;
  /** Local writes not yet accepted by the server. */
  pending: boolean;
};

export type DocState<T> =
  | { status: 'loading' }
  | ({ status: 'ready'; data: T } & Meta)
  /** No document. With `fromCache` it may still exist on the server. */
  | ({ status: 'missing' } & Meta)
  | { status: 'error'; error: unknown };

export type ListState<T> =
  | { status: 'loading' }
  | ({ status: 'ready'; data: T[] } & Meta)
  | { status: 'error'; error: unknown };

const MAX_EARLY_ASKS = 3;

/**
 * The rules refuse to read a document that does not exist. After a restart
 * the listener may reach the server before the queued creation does: the
 * device has the document (or knows its parent is new), the server not yet.
 */
function askedTooEarly<T>(last: DocState<T> | null, error: unknown): boolean {
  if ((error as { code?: string }).code !== 'permission-denied') return false;
  return last?.status === 'ready' ? last.pending : last?.status === 'missing' && last.fromCache;
}

/** Subscribes to one document. `ref` null = not ready to subscribe. */
export function useDocSnapshot<T>(
  key: string | null,
  ref: () => DocumentReference<DocumentData> | null,
  parse: (id: string, data: DocumentData) => T,
): DocState<T> {
  const [state, setState] = useState<{ key: string | null; value: DocState<T> }>({
    key,
    value: { status: 'loading' },
  });

  useEffect(() => {
    const r = key ? ref() : null;
    if (!r) return;
    let last: DocState<T> | null = null;
    let tries = 0;
    let stop = () => {};
    let closed = false;
    const put = (value: DocState<T>) => {
      last = value;
      setState({ key, value });
    };
    const listen = (source: 'default' | 'cache') => {
      stop();
      stop = onSnapshot(
        r,
        { includeMetadataChanges: true, source },
        (snap) => {
          const meta = { fromCache: snap.metadata.fromCache, pending: snap.metadata.hasPendingWrites };
          put(snap.exists() ? { status: 'ready', data: parse(snap.id, snap.data()), ...meta } : { status: 'missing', ...meta });
        },
        (error) => {
          if (tries >= MAX_EARLY_ASKS || !askedTooEarly(last, error)) {
            put({ status: 'error', error });
            return;
          }
          // Until the queue is sent, the device copy goes on and shows new changes; then the server is asked again.
          tries++;
          listen('cache');
          waitForPendingWrites(r.firestore).then(
            () => !closed && listen('default'),
            () => undefined, // Another person signed in: this screen is closing.
          );
        },
      );
    };
    listen('default');
    return () => {
      closed = true;
      stop();
    };
    // oxlint-disable-next-line react/exhaustive-deps -- `ref` and `parse` are rebuilt every render; `key` names the target.
  }, [key]);

  return state.key === key ? state.value : { status: 'loading' };
}

/** Subscribes to a query. `key` null = not ready to subscribe. */
export function useQuerySnapshot<T>(
  key: string | null,
  q: () => Query<DocumentData> | null,
  parse: (id: string, data: DocumentData) => T,
  {
    estimate = false,
    cacheOnly = false,
  }: {
    /** A server time not known yet reads as the time of the local write, not as null. */
    estimate?: boolean;
    /** Listen to the device cache only: the server does not have the parent document yet. */
    cacheOnly?: boolean;
  } = {},
): ListState<T> {
  const [state, setState] = useState<{ key: string | null; value: ListState<T> }>({
    key,
    value: { status: 'loading' },
  });

  useEffect(() => {
    const query = key ? q() : null;
    if (!query) return;
    return onSnapshot(
      query,
      { includeMetadataChanges: true, source: cacheOnly ? 'cache' : 'default' },
      (snap) => {
        setState({
          key,
          value: {
            status: 'ready',
            data: snap.docs.map((d) => parse(d.id, d.data({ serverTimestamps: estimate ? 'estimate' : 'none' }))),
            fromCache: snap.metadata.fromCache,
            pending: snap.metadata.hasPendingWrites,
          },
        });
      },
      (error) => setState({ key, value: { status: 'error', error } }),
    );
    // oxlint-disable-next-line react/exhaustive-deps -- `q` and `parse` are rebuilt every render; `key` names the target and its options.
  }, [key]);

  return state.key === key ? state.value : { status: 'loading' };
}
