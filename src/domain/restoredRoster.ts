// «У копії були: …» (decisions 131, 138): names of the players in a campaign
// copy, shown after a restore until each is matched by a character added to
// the campaign. Pure functions; the device storage is in src/data.

export type RosterHint = {
  /** Names not matched yet, in the copy's order (repeats kept). */
  names: string[];
  /** Characters that already matched a name: removing and re-adding one never counts twice. */
  matched: string[];
  /** The dashboard shows the hint once on this device. */
  dashboardShown: boolean;
  /** ✕ on the hint (decision 143): hidden on this device for good. */
  closed: boolean;
};

const same = (a: string, b: string) => a.trim().toLocaleLowerCase('uk') === b.trim().toLocaleLowerCase('uk');

/**
 * Each character of the campaign not counted yet removes one name equal to
 * its own (letter case ignored). A player removed later does not bring the
 * name back: the name is already gone from the list.
 */
export function matchRoster(hint: RosterHint, characters: { id: string; name: string }[]): RosterHint {
  let names = hint.names;
  let matched = hint.matched;
  for (const c of characters) {
    if (matched.includes(c.id)) continue;
    const i = names.findIndex((n) => same(n, c.name));
    if (i < 0) continue;
    names = [...names.slice(0, i), ...names.slice(i + 1)];
    matched = [...matched, c.id];
  }
  return names === hint.names ? hint : { ...hint, names, matched };
}

/** Stored value of any shape (0.3 kept a bare array) → a hint, or null. */
export function readRosterHint(raw: unknown): RosterHint | null {
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  if (Array.isArray(raw)) return { names: strings(raw), matched: [], dashboardShown: false, closed: false };
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  return { names: strings(o.names), matched: strings(o.matched), dashboardShown: o.dashboardShown === true, closed: o.closed === true };
}

/** Names to show, [] when the hint is closed or every name is matched. */
export const hintNames = (hint: RosterHint | null): string[] => (hint && !hint.closed ? hint.names : []);
