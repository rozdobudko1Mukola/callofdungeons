// «Онлайн» (DATA_MODEL сценарій 9): while the app is open, visible and
// online, it updates `lastSeenAt` in all own memberships once a minute.

import { collection, getDocsFromCache, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { useEffect } from 'react';
import { PRESENCE_INTERVAL_MS } from '../domain/presence';
import { db } from './firebase';

async function beat(uid: string) {
  if (!navigator.onLine || document.visibilityState !== 'visible') return;
  try {
    const own = await getDocsFromCache(query(collection(db, 'memberships'), where('uid', '==', uid)));
    await Promise.all(own.docs.map((d) => updateDoc(d.ref, { lastSeenAt: serverTimestamp() })));
  } catch {
    // Nothing cached yet or a refused write: the next beat tries again.
  }
}

export function usePresence(uid: string | null): void {
  useEffect(() => {
    if (!uid) return;
    void beat(uid);
    const timer = setInterval(() => void beat(uid), PRESENCE_INTERVAL_MS);
    const onVisible = () => void beat(uid);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
    };
  }, [uid]);
}
