// Sign-in actions (spec розд. 17) and creating the user profile.

import {
  GoogleAuthProvider,
  signOut,
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  signInWithCredential,
  signInWithEmailLink,
} from 'firebase/auth';
import {
  clearIndexedDbPersistence,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  terminate,
  waitForPendingWrites,
} from 'firebase/firestore';
import { normalizeDisplayName } from '../domain/text';
import { authErrorKind, emailMismatchError } from './authErrors';
import { forgetDeviceKeys } from './deviceKeys';
import { continueUrlFor } from './linkEmail';
import { markLinkSwitch } from './linkSwitch';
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
    // The email rides in the link (0.1.1): no typing it again after the link
    // opens in another browser (installed PWA → Safari on iPhone).
    url: continueUrlFor(window.location.origin, email),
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

/** How long the queue may take to empty before its writes count as unsent. */
export const UNSENT_CHECK_MS = 800;

/**
 * Are there writes on this device the server has not confirmed yet (DATA_MODEL
 * сценарій 16)? Offline the queue never empties in time, so any queued write
 * counts; online an empty queue answers at once.
 */
export async function hasUnsentWrites(): Promise<boolean> {
  const sent = waitForPendingWrites(db).then(
    () => true,
    () => true, // signed out or terminated: nothing left to send from here
  );
  const late = new Promise<false>((resolve) => setTimeout(() => resolve(false), UNSENT_CHECK_MS));
  return !(await Promise.race([sent, late]));
}

/** Signs out and clears the Firestore device cache and the app's own keys. */
async function forgetAccount(): Promise<void> {
  await signOut(auth);
  try {
    await terminate(db);
    await clearIndexedDbPersistence(db);
  } catch {
    // Another tab of the app still holds the cache: it stays, the rules still
    // keep this account's data from the next user; the reload below goes on.
  }
  forgetDeviceKeys();
}

/**
 * «Вийти» (схема 22, DATA_MODEL сценарій 16): signs out, then clears the
 * Firestore device cache and the app's own keys, so the next person on this
 * device sees nothing of this account. Unsent writes are dropped (the user
 * was warned). The page reloads onto the login screen with a fresh Firestore.
 */
export async function signOutAndForget(): Promise<void> {
  await forgetAccount();
  window.location.replace('/login');
}

/**
 * «Увійти» on «Увійти як …» while signed in as another account (decision 77):
 * signs out like «Вийти» (the caller warned about unsent writes), then reloads
 * the link; the fresh page completes the sign-in with `email`.
 */
export async function switchAccountWithLink(url: string, email: string): Promise<void> {
  await forgetAccount();
  markLinkSwitch(url, email);
  window.location.replace(url);
}
