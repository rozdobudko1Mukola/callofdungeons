// Public Firebase web config and Google OAuth client ID.
// Firebase web config is public by design (CLAUDE.md розд. 7): access is
// guarded by firestore.rules and the authorized domains of Firebase Auth.

import type { FirebaseOptions } from 'firebase/app';

/** Build-time switch: `VITE_FIREBASE_EMULATORS=1` talks to local emulators. */
export const useEmulators = import.meta.env.VITE_FIREBASE_EMULATORS === '1';

// Project «callofdungeons»: Firebase console → Project settings → Your apps → Web app.
const productionConfig: FirebaseOptions = {
  apiKey: 'AIzaSyBT4OOFCh0rpjIkcfWoYH-QpQRBBllO9D4',
  authDomain: 'callofdungeons.firebaseapp.com',
  projectId: 'callofdungeons',
  appId: '1:987406764230:web:82dd7e2570bc1da9cfefc7',
};

// Demo project for the emulators (same ID as in `npm test`).
const emulatorConfig: FirebaseOptions = {
  apiKey: 'demo-api-key',
  authDomain: 'demo-callofdungeons.firebaseapp.com',
  projectId: 'demo-callofdungeons',
  appId: 'demo-app',
};

export const firebaseConfig = useEmulators ? emulatorConfig : productionConfig;

// Firebase console → Authentication → Sign-in method → Google →
// Web SDK configuration → Web client ID. Empty: the Google button shows
// «Вхід через Google зараз недоступний. Увійдіть поштою». With the emulators
// Google's script is not loaded (googleIdentity.ts); e2e tests inject a fake.
export const googleClientId = useEmulators
  ? 'demo-google-client-id'
  : '987406764230-7c10st4al9i2q3p4gt0olqvb4duq37gr.apps.googleusercontent.com';

/** Released version, sent with the anonymous statistics (0.10.5): change it in every release. */
export const appVersion = '0.10.6';

// PostHog project key (EU): public by design, it can only add events. Empty: nothing is sent.
export const posthogKey: string = 'phc_uKwUZZsXjRqVBCY9hkQc96jJ9EXxBjZvve9LuviF4qoz';
