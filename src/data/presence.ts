// «Онлайн» (DATA_MODEL сценарій 9, spec/campaign.md «Онлайн»): while the app
// is open, visible and online, it updates `lastSeenAt` in all own
// memberships once a minute.
//
// 0.1.1: own memberships are read from the server, not the cache. A
// membership the master creates while the player's sheet is open never
// reaches the player's cache (no screen there listens to memberships), so a
// cache-only read found nothing and the player stayed «не в мережі».

import {
  collection,
  getDocsFromServer,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import { useEffect } from 'react';
import { PRESENCE_INTERVAL_MS } from '../domain/presence';
import { db } from './firebase';

/**
 * One beat. Without a server answer nothing is written: a beat queued
 * offline would arrive later with a fresh server time and show the player
 * «онлайн» when they were not, or touch a membership the master has removed
 * meanwhile (P-04). A removed membership is not in the server answer, so it
 * gets no write.
 */
export async function beat(firestore: Firestore, uid: string): Promise<void> {
  if (!navigator.onLine || document.visibilityState !== 'visible') return;
  try {
    const own = await getDocsFromServer(query(collection(firestore, 'memberships'), where('uid', '==', uid)));
    await Promise.all(own.docs.map((d) => updateDoc(d.ref, { lastSeenAt: serverTimestamp() })));
  } catch {
    // No server answer or a refused write: the next beat tries again; nothing to show.
  }
}

export function usePresence(uid: string | null): void {
  useEffect(() => {
    if (!uid) return;
    const run = () => void beat(db, uid);
    run();
    const timer = setInterval(run, PRESENCE_INTERVAL_MS);
    document.addEventListener('visibilitychange', run);
    window.addEventListener('online', run);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', run);
      window.removeEventListener('online', run);
    };
  }, [uid]);
}
