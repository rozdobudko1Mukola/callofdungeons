// Settles creations left pending by an earlier run of the app (20C). After
// the queued writes reach the server (accepted or refused), each pending
// document is read from the server: there → synced; missing or unreadable →
// refused (the rules refuse reading a document that does not exist).

import { doc, getDocFromServer, waitForPendingWrites } from 'firebase/firestore';
import { useEffect } from 'react';
import { db } from './firebase';
import { readPending, removePending, reportFailure } from './syncFailures';

export function useSyncWatch(uid: string | null): void {
  useEffect(() => {
    if (!uid) return;
    const earlier = readPending().filter((p) => p.uid === uid);
    if (earlier.length === 0) return;
    let active = true;
    (async () => {
      try {
        await waitForPendingWrites(db);
      } catch {
        return; // signed out meanwhile
      }
      for (const p of earlier) {
        if (!active) return;
        let exists: boolean;
        try {
          exists = (await getDocFromServer(doc(db, p.path))).exists();
        } catch (error) {
          if ((error as { code?: string }).code !== 'permission-denied') continue; // offline: next start
          exists = false;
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
