// The profile `users/{uid}` made by the app itself (0.10, decision 265).

import { doc, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore';
import { normalizeDisplayName } from '../domain/text';

export const USER_SCHEMA_VERSION = 1;

/**
 * Creates the profile if the server has none: first sign-in, a sign-up
 * stopped halfway, a Google account without a name. A transaction: it needs
 * the server, so nothing is queued offline, and a profile that appeared
 * meanwhile (another tab or device) is never overwritten.
 */
export async function ensureProfile(
  db: Firestore,
  user: { uid: string; email: string | null; providerName: string | null },
  defaultName: string,
): Promise<void> {
  const ref = doc(db, 'users', user.uid);
  await runTransaction(db, async (tx) => {
    if ((await tx.get(ref)).exists()) return;
    tx.set(ref, {
      displayName: normalizeDisplayName(user.providerName) || normalizeDisplayName(defaultName),
      email: user.email ?? '',
      createdAt: serverTimestamp(),
      schemaVersion: USER_SCHEMA_VERSION,
    });
  });
}
