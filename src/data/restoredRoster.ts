// «У копії були: …» (decisions 131, 138): the roster of a restored campaign,
// on this device only (localStorage, prefix `cod.`, so «Вийти» clears it with
// the other device data). In try/catch: without storage there is no hint.

import { matchRoster, readRosterHint, type RosterHint } from '../domain/restoredRoster';

const KEY = 'cod.restoredRoster.';

function read(campaignId: string): RosterHint | null {
  try {
    const raw = localStorage.getItem(KEY + campaignId);
    return raw === null ? null : readRosterHint(JSON.parse(raw));
  } catch {
    return null;
  }
}

function write(campaignId: string, hint: RosterHint) {
  try {
    if (hint.names.length === 0 || hint.closed) localStorage.removeItem(KEY + campaignId);
    else localStorage.setItem(KEY + campaignId, JSON.stringify(hint));
  } catch {
    // The hint is a convenience: without storage it is just not shown.
  }
}

export function rememberRestoredRoster(campaignId: string, names: string[]) {
  if (names.length === 0) return;
  write(campaignId, { names, matched: [], dashboardShown: false, closed: false });
}

/** The dashboard shows the names once (131): [] when already shown, closed or none. */
export function dashboardRoster(campaignId: string): string[] {
  const hint = read(campaignId);
  return !hint || hint.closed || hint.dashboardShown ? [] : hint.names;
}

/** After the dashboard showed them; «Гравці кампанії» keeps showing the names. */
export function markDashboardRosterShown(campaignId: string) {
  const hint = read(campaignId);
  if (hint && !hint.dashboardShown) write(campaignId, { ...hint, dashboardShown: true });
}

/** «Гравці кампанії» (138): the names still not matched by the campaign's characters. */
export function matchRestoredRoster(campaignId: string, characters: { id: string; name: string }[]): string[] {
  const hint = read(campaignId);
  if (!hint || hint.closed) return [];
  const next = matchRoster(hint, characters);
  if (next !== hint) write(campaignId, next);
  return next.names;
}

/** ✕ on the hint (143): gone on this device at once, never back. */
export function closeRestoredRoster(campaignId: string) {
  write(campaignId, { names: [], matched: [], dashboardShown: true, closed: true });
}

/** The campaign is deleted: its device data goes too. */
export function forgetRestoredRoster(campaignId: string) {
  try {
    localStorage.removeItem(KEY + campaignId);
  } catch {
    // Nothing to forget without storage.
  }
}
