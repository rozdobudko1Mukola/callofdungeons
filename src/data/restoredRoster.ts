// «У копії були: …» (decision 131): the roster names of a restored campaign,
// shown once on its dashboard on this device. localStorage in try/catch.

const KEY = 'cod.restoredRoster.';

export function rememberRestoredRoster(campaignId: string, names: string[]) {
  if (names.length === 0) return;
  try {
    localStorage.setItem(KEY + campaignId, JSON.stringify(names));
  } catch {
    // The hint is a convenience: without storage it is just not shown.
  }
}

/** The names saved for this campaign; [] when none. */
export function readRestoredRoster(campaignId: string): string[] {
  try {
    const raw = localStorage.getItem(KEY + campaignId);
    if (raw === null) return [];
    const list: unknown = JSON.parse(raw);
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Once shown, the hint does not come back. */
export function forgetRestoredRoster(campaignId: string) {
  try {
    localStorage.removeItem(KEY + campaignId);
  } catch {
    // Nothing to forget without storage.
  }
}
