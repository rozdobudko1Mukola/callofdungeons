// Which address was reloaded from «Щось зламалося» (decision 218): the same
// address crashing again right after it shows the second hint. Storage may be
// blocked in the browser: then there is simply no second hint.

const KEY = 'cod.crashReload';
/** «Right after the reload»: a slow phone still gets the app started in this time. */
export const CRASH_AGAIN_MS = 60_000;

const address = () => window.location.pathname + window.location.search;

export function markReload(now = Date.now()): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ at: now, address: address() }));
  } catch {
    // No storage: no second hint.
  }
}

export function crashedAgain(now = Date.now()): boolean {
  try {
    const mark = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { at?: unknown; address?: unknown } | null;
    return !!mark && mark.address === address() && typeof mark.at === 'number' && now - mark.at < CRASH_AGAIN_MS;
  } catch {
    return false;
  }
}
