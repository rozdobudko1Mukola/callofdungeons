// Is a created document really missing on the server (decision 224)? A batch
// can be sent twice after the network returns; the rules deny the second one
// although the first was accepted, so a refusal alone proves nothing.

import { doc, getDocFromServer, waitForPendingWrites, type Firestore } from 'firebase/firestore';
import type { PendingCreate } from '../syncFailures';

/**
 * Reads the main document from the server, never from the cache, after the
 * queued writes have settled. True: it is there and belongs to this user.
 * False: it is not, or the rules deny reading it (so they do for a document
 * that does not exist). Rejects when the server could not be asked.
 */
export async function isOnServer(db: Firestore, entry: Pick<PendingCreate, 'uid' | 'kind' | 'path'>): Promise<boolean> {
  await waitForPendingWrites(db);
  try {
    const snap = await getDocFromServer(doc(db, entry.path));
    return snap.exists() && snap.get(entry.kind === 'campaign' ? 'masterUid' : 'ownerUid') === entry.uid;
  } catch (error) {
    if ((error as { code?: string }).code === 'permission-denied') return false;
    throw error;
  }
}
