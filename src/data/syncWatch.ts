// Settles creations left pending by an earlier run of the app (20C). After
// the queued writes reach the server (accepted or refused), each pending
// document is read from the server: there → synced; missing or unreadable →
// refused (the rules refuse reading a document that does not exist).

import { useEffect } from 'react';
import { isOnServer } from './serverCheck';
import { readPending, removePending, reportFailure } from './syncFailures';

export function useSyncWatch(uid: string | null): void {
  useEffect(() => {
    if (!uid) return;
    const earlier = readPending().filter((p) => p.uid === uid);
    if (earlier.length === 0) return;
    let active = true;
    (async () => {
      for (const p of earlier) {
        if (!active) return;
        let exists: boolean;
        try {
          exists = await isOnServer(p);
        } catch {
          continue; // offline or signed out meanwhile: next start
        }
        if (!active || !readPending().some((x) => x.path === p.path)) continue;
        removePending(p.path);
        if (!exists) reportFailure(p.kind, p.name);
      }
    })();
    return () => {
      active = false;
    };
  }, [uid]);
}
