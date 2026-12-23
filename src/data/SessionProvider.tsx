import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState, type ReactNode } from 'react';
import { markSignedIn } from './deviceKeys';
import { ensureProfile } from './ensureProfile';
import { auth, db } from './firebase';
import { usePresence } from './presence';
import { useSyncWatch } from './syncWatch';
import { useOnline } from './useOnline';
import { uk } from '../strings/uk';
import { SessionContext, type ProfileState, type Session, type SessionUser, type UserProfile } from './session';

function toSessionUser(user: User): SessionUser {
  const google = user.providerData.some((p) => p.providerId === 'google.com');
  return { uid: user.uid, email: user.email, providerName: user.displayName, method: google ? 'google' : 'email' };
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

/**
 * The server says there is no profile: the app creates it with the Google name
 * or «Гравець» and nothing is asked (265). `missing` is known only from the
 * server; offline and `unknown` create nothing, a break is finished on the
 * next start or when the network returns.
 */
function useOwnProfile(user: SessionUser | null): ProfileState {
  const profile = useProfile(user ? user.uid : null);
  const online = useOnline();
  const [failed, setFailed] = useState(false);
  const { uid = null, email = null, providerName = null } = user ?? {};
  const create = uid !== null && profile.status === 'missing' && online;

  useEffect(() => {
    if (!create || uid === null) return;
    let active = true;
    setFailed(false);
    ensureProfile(db, { uid, email, providerName }, uk.profile.defaultName).catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [create, uid, email, providerName]);

  if (profile.status !== 'missing') return profile;
  if (!online) return { status: 'unknown' };
  return failed ? { status: 'error' } : profile;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(
    () =>
      onAuthStateChanged(auth, (next) => {
        markSignedIn(next !== null);
        setUser(next);
      }),
    [],
  );

  const profile = useOwnProfile(user ? toSessionUser(user) : null);
  // 20C: settle creations left pending by an earlier run of the app.
  useSyncWatch(user ? user.uid : null);
  usePresence(user ? user.uid : null);

  let session: Session;
  if (user === undefined) session = { status: 'loading' };
  else if (user === null) session = { status: 'signedOut' };
  else session = { status: 'signedIn', user: toSessionUser(user), profile };

  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}
