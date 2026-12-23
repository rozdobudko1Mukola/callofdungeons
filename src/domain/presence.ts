// «Онлайн» (DATA_MODEL сценарій 9): a player is online when their membership
// was updated not longer than 2 minutes before the moment we look from.

export const ONLINE_WINDOW_MS = 2 * 60_000;
export const PRESENCE_INTERVAL_MS = 60_000;

export function isOnlineAt(lastSeenAt: Date | null, at: number): boolean {
  return lastSeenAt !== null && at - lastSeenAt.getTime() <= ONLINE_WINDOW_MS;
}

type Placed = { id: string; campaignId: string | null };

/**
 * An own character has just been added to a campaign, a new or another one
 * (275): the player says «онлайн» at once. `before` is the previous list;
 * without it (the app has just started) nothing is new, the first beat is on
 * its way. A character not in it counts only if that list came from the
 * server: the cache of a new device knows only a part.
 */
export function justAdded(before: { list: Placed[]; fromCache: boolean } | null, now: Placed[]): boolean {
  if (!before) return false;
  const known = new Map(before.list.map((c) => [c.id, c.campaignId]));
  return now.some((c) => c.campaignId !== null && (known.has(c.id) ? known.get(c.id) !== c.campaignId : !before.fromCache));
}

/** «щойно», «15 хв тому», «2 год тому», then the date. */
export function agoText(ms: number, now: number): string {
  const min = Math.floor((now - ms) / 60_000);
  if (min < 1) return 'щойно';
  if (min < 60) return `${min} хв тому`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} год тому`;
  const d = new Date(ms);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Ukrainian plural: 1 гравець, 2 гравці, 5 гравців. */
export function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

/** «20:41» on the same day, «16.12» on another (last known state on a card). */
export function clockText(ms: number, now: number): string {
  const d = new Date(ms);
  const today = new Date(now);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (d.toDateString() === today.toDateString()) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}`;
}

/** «Щойно змінилось» stays this long (spec розд. 5). */
export const JUST_CHANGED_MS = 5_000;

/**
 * Highlight of the cards a player has just changed (spec розд. 5). `seen`
 * holds the last known change time of each card; a card seen for the first
 * time (opening the dashboard, a new card) is not highlighted. A newer change
 * restarts the 5 s; a batch of offline changes arriving together is one.
 * Returns the cards to highlight until `now + JUST_CHANGED_MS`.
 */
export function newlyChanged(seen: Map<string, number | null>, current: { id: string; changedAt: number | null }[]): string[] {
  const out: string[] = [];
  for (const { id, changedAt } of current) {
    if (seen.has(id)) {
      const before = seen.get(id) ?? null;
      if (changedAt !== null && (before === null || changedAt > before)) out.push(id);
    }
    seen.set(id, changedAt);
  }
  return out;
}
