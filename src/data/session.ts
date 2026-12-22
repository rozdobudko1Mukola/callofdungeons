// Session state shared by the app: who is signed in and their profile.
// No Firebase import here, so screens and tests can use it without the SDK.

import { createContext, useContext } from 'react';

export type SessionUser = {
  uid: string;
  email: string | null;
  /** Name from the sign-in provider (Google); null for email and password. */
  providerName: string | null;
  /** How the account signs in (profile «Спосіб входу»). */
  method: 'google' | 'email';
};

export type UserProfile = {
  displayName: string;
  email: string;
  /** 0.5 (216): the ten example creatures were added once; never again. */
  examplesAdded?: boolean;
};

export type ProfileState =
  | { status: 'loading' }
  /** The server says there is no `users/{uid}` yet: it is being created. */
  | { status: 'missing' }
  /** Not in the device cache and no answer from the server yet (offline). */
  | { status: 'unknown' }
  | { status: 'ready'; profile: UserProfile }
  | { status: 'error' };

export type Session =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; user: SessionUser; profile: ProfileState };

export const SessionContext = createContext<Session>({ status: 'loading' });

export function useSession(): Session {
  return useContext(SessionContext);
}
