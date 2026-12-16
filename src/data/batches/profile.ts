// Scenario 12: change the display name (needs the network). The user, all own
// memberships and all own codes in one batch. Listing codes is forbidden, so
// the codes come from the `characterCode` of own characters.

import {
  collection,
  doc,
  getDocsFromServer,
  query,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';

export async function changeDisplayName(db: Firestore, uid: string, displayName: string): Promise<void> {
  const [members, characters] = await Promise.all([
    getDocsFromServer(query(collection(db, 'memberships'), where('uid', '==', uid))),
    getDocsFromServer(query(collection(db, 'characters'), where('ownerUid', '==', uid))),
  ]);
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid), { displayName });
  for (const m of members.docs) batch.update(m.ref, { displayName });
  for (const c of characters.docs) {
    const code = c.data().characterCode;
    if (typeof code === 'string') batch.update(doc(db, 'characterCodes', code), { ownerDisplayName: displayName });
  }
  await batch.commit();
}
