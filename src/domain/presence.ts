// «Онлайн» (DATA_MODEL сценарій 9): a player is online when their membership
// was updated not longer than 2 minutes before the moment we look from.

export const ONLINE_WINDOW_MS = 2 * 60_000;
export const PRESENCE_INTERVAL_MS = 60_000;

export function isOnlineAt(lastSeenAt: Date | null, at: number): boolean {
  return lastSeenAt !== null && at - lastSeenAt.getTime() <= ONLINE_WINDOW_MS;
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
