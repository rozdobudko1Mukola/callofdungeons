// Sign-in actions (spec/login.md) and sign-out. The profile is created by
// SessionProvider (ensureProfile.ts), the same way after every sign-in.

import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { clearIndexedDbPersistence, terminate, waitForPendingWrites } from 'firebase/firestore';
import { authErrorKind } from './authErrors';
import { forgetDeviceKeys } from './deviceKeys';
import { auth, db } from './firebase';

/** Seconds before the letter with a new password can be sent again. */
export const RESEND_SECONDS = 60;

export async function signInWithPassword(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(auth, email, password);
}

export async function signUpWithPassword(email: string, password: string): Promise<void> {
  await createUserWithEmailAndPassword(auth, email, password);
}

/**
 * The letter with a link to a new password. An email without an account ends
 * the same way as one with it: the screen must not tell them apart.
 */
export async function sendPasswordReset(email: string): Promise<void> {
  try {
    // The Firebase page offers to go back to the app once the password is set.
    await sendPasswordResetEmail(auth, email, { url: `${window.location.origin}/login` });
  } catch (error) {
    if (authErrorKind(error) !== 'wrong') throw error;
  }
}

/** Signs in with a Google ID token from Google Identity Services. */
export async function signInWithGoogleIdToken(idToken: string): Promise<void> {
  await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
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

/**
 * «Вийти» (схема 22, DATA_MODEL сценарій 16): signs out, then clears the
 * Firestore device cache and the app's own keys, so the next person on this
 * device sees nothing of this account. Unsent writes are dropped (the user
 * was warned). The page reloads onto `/` with a fresh Firestore.
 */
export async function signOutAndForget(): Promise<void> {
  await signOut(auth);
  try {
    await terminate(db);
    await clearIndexedDbPersistence(db);
  } catch {
    // Another tab of the app still holds the cache: it stays, the rules still
    // keep this account's data from the next user; the reload below goes on.
  }
  forgetDeviceKeys();
  // The address the person left is not kept: the next one to sign in starts on the
  // home screen. `/` is the landing in a browser and the sign-in screen in an installed app (206).
  window.history.replaceState(null, '', '/');
  window.location.reload();
}
