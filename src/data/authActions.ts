// Sign-in actions (spec розд. 17) and creating the user profile.

import {
  GoogleAuthProvider,
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  signInWithCredential,
  signInWithEmailLink,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { normalizeDisplayName } from '../domain/text';
import { authErrorKind, emailMismatchError } from './authErrors';
import { auth, db } from './firebase';

export const USER_SCHEMA_VERSION = 1;

const EMAIL_KEY = 'cod.signInEmail';
const SENT_AT_KEY = 'cod.signInSentAt';

/** Seconds before the link can be sent again (spec розд. 17, 15A). */
export const RESEND_SECONDS = 60;

export function storedSignInEmail(): string | null {
  return localStorage.getItem(EMAIL_KEY);
}

/** When the last link was sent from this device (ms), or null. */
export function storedSentAt(): number | null {
  const v = Number(localStorage.getItem(SENT_AT_KEY));
  return Number.isFinite(v) && v > 0 ? v : null;
}

export async function sendSignInLink(email: string): Promise<void> {
  await sendSignInLinkToEmail(auth, email, {
    url: `${window.location.origin}/login`,
    handleCodeInApp: true,
  });
  localStorage.setItem(EMAIL_KEY, email);
  localStorage.setItem(SENT_AT_KEY, String(Date.now()));
}

export function isSignInLink(url: string): boolean {
  return isSignInWithEmailLink(auth, url);
}

/**
 * Completes an email-link sign-in. With `typedEmail` (15E, link opened on
 * another device) a mismatch with the link's email is reported as
 * `emailMismatch`.
 */
export async function completeLinkSignIn(url: string, email: string, typed: boolean): Promise<void> {
  try {
    await signInWithEmailLink(auth, email, url);
  } catch (error) {
    if (typed && authErrorKind(error) === 'invalidEmail') {
      throw emailMismatchError();
    }
    throw error;
  }
  localStorage.removeItem(EMAIL_KEY);
  localStorage.removeItem(SENT_AT_KEY);
}

/**
 * Signs in with a Google ID token from Google Identity Services. On the first
 * sign-in the profile gets the Google account name; without a usable name the
 * profile stays missing and the app asks for it (15C).
 */
export async function signInWithGoogleIdToken(idToken: string): Promise<void> {
  const { user } = await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
  const ref = doc(db, 'users', user.uid);
  const existing = await getDoc(ref);
  const name = normalizeDisplayName(user.displayName);
  if (!existing.exists() && name !== '' && user.email) {
    await createProfile(user.uid, user.email, name);
  }
}

/**
 * Creates `users/{uid}`. Resolves when the server accepts the write; the
 * profile appears on the device at once from the local cache.
 */
export function createProfile(uid: string, email: string, displayName: string): Promise<void> {
  return setDoc(doc(db, 'users', uid), {
    displayName: normalizeDisplayName(displayName),
    email,
    createdAt: serverTimestamp(),
    schemaVersion: USER_SCHEMA_VERSION,
  });
}
