// Generic thin hooks over `onSnapshot` (CLAUDE.md розд. 3). The Firestore
// persistent cache is the only cache: these hooks keep no copy beyond React
// state of the latest snapshot.

import { useEffect, useState } from 'react';
import {
  onSnapshot,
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
    return onSnapshot(
      r,
      { includeMetadataChanges: true },
      (snap) => {
        const meta = { fromCache: snap.metadata.fromCache, pending: snap.metadata.hasPendingWrites };
        setState({
          key,
          value: snap.exists()
            ? { status: 'ready', data: parse(snap.id, snap.data()), ...meta }
            : { status: 'missing', ...meta },
        });
      },
      (error) => setState({ key, value: { status: 'error', error } }),
    );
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
