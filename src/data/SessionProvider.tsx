import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState, type ReactNode } from 'react';
import { auth, db } from './firebase';
import { usePresence } from './presence';
import { useSyncWatch } from './syncWatch';
import { SessionContext, type ProfileState, type Session, type UserProfile } from './session';

function toSessionUser(user: User) {
  const google = user.providerData.some((p) => p.providerId === 'google.com');
  return { uid: user.uid, email: user.email, providerName: user.displayName, method: google ? ('google' as const) : ('email' as const) };
}

/** Thin hook over `onSnapshot(users/{uid})`. */
function useProfile(uid: string | null): ProfileState {
  const [state, setState] = useState<ProfileState>({ status: 'loading' });

  useEffect(() => {
    if (!uid) return;
    setState({ status: 'loading' });
    return onSnapshot(
      doc(db, 'users', uid),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const profile: UserProfile = {
            displayName: String(data.displayName ?? ''),
            email: String(data.email ?? ''),
            examplesAdded: data.examplesAdded === true,
          };
          setState({ status: 'ready', profile });
        } else {
          // A cache miss is not proof that the profile does not exist.
          setState({ status: snap.metadata.fromCache ? 'unknown' : 'missing' });
        }
      },
      () => setState({ status: 'error' }),
    );
  }, [uid]);

  return state;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  const profile = useProfile(user ? user.uid : null);
  // 20C: settle creations left pending by an earlier run of the app.
  useSyncWatch(user ? user.uid : null);
  usePresence(user ? user.uid : null);

  let session: Session;
  if (user === undefined) session = { status: 'loading' };
  else if (user === null) session = { status: 'signedOut' };
  else session = { status: 'signedIn', user: toSessionUser(user), profile };

  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}
