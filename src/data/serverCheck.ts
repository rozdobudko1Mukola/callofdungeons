// `isOnServer` bound to the app's Firestore; unit tests replace this module.

import { isOnServer as check } from './batches/created';
import { db } from './firebase';
import type { PendingCreate } from './syncFailures';

export const isOnServer = (entry: PendingCreate): Promise<boolean> => check(db, entry);
