// The app's own keys on the device (localStorage, prefix `cod.`). After
// «Вийти» they are cleared on the next start, before anything renders: screens
// still mounted while signing out may write some of them again (DATA_MODEL
// сценарій 16). No Firebase import here.

const PREFIX = 'cod.';
const FORGET = 'cod.forgetDevice';
/** Somebody is signed in on this device: index.html reads it before the first paint. */
export const SIGNED_IN = 'cod.signedIn';

function clearKeys() {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(PREFIX)) localStorage.removeItem(key);
  }
}

/** Keeps the marker the same as the session (0.10, decision 206): with it `/` never shows the landing. */
export function markSignedIn(signedIn: boolean) {
  if (signedIn) localStorage.setItem(SIGNED_IN, '1');
  else localStorage.removeItem(SIGNED_IN);
}

/** Clears the keys now and once more on the next start of the app. */
export function forgetDeviceKeys() {
  clearKeys();
  sessionStorage.setItem(FORGET, '1');
}

/** Called once at start: finishes a sign-out of the previous page. */
export function finishForgetting() {
  if (sessionStorage.getItem(FORGET) !== '1') return;
  sessionStorage.removeItem(FORGET);
  clearKeys();
}
