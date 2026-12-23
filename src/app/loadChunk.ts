// Parts of the app loaded with `import()` (0.10.1, decision 272). After a
// release the old files are gone from the site and from the service worker, so
// an app opened before it cannot load them. One reload brings the new version.

import { reloadPage } from './reload';

/** In `sessionStorage`, one mark per part: the page was reloaded because of it. */
const MARK = 'cod.reloadedFor.';

/** False: already reloaded for this part, or no storage to remember it in. */
function markOnce(key: string): boolean {
  try {
    if (sessionStorage.getItem(key) !== null) return false;
    sessionStorage.setItem(key, '1');
    return true;
  } catch {
    return false;
  }
}

function clearMark(key: string) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Blocked storage: there was no mark.
  }
}

/**
 * Every `import()` of the app goes through here. Not loaded with the network on:
 * the page reloads once, and until then the promise stays pending. Offline, or
 * not loaded after that reload either: the error goes on, as without this helper.
 * The mark goes only when this very part loads: another part loading after the
 * reload must not allow the next one.
 */
export async function loadChunk<T>(name: string, load: () => Promise<T>): Promise<T> {
  const key = MARK + name;
  try {
    const part = await load();
    clearMark(key);
    return part;
  } catch (error) {
    if (!navigator.onLine || !markOnce(key)) throw error;
    reloadPage();
    return new Promise<never>(() => undefined);
  }
}
