// Order of the dashboard cards (spec/campaign.md «Реалізація — 0.3»,
// decisions 21, 129, 130). Stored in the campaign as `settings.cardOrder`:
// player uids, so a replaced character (same membership, same uid) keeps the
// place of the old one. Pure functions.

/**
 * Rows in the master's order. `rows` come newest first (joinedAt): a player
 * not in the stored order yet (just added) stays in front; uids in the order
 * that no longer have a row are ignored.
 */
export function orderRows<T>(rows: readonly T[], order: readonly string[] | undefined, uidOf: (row: T) => string): T[] {
  if (!order || order.length === 0) return [...rows];
  const place = new Map(order.map((uid, i) => [uid, i]));
  const fresh = rows.filter((r) => !place.has(uidOf(r)));
  const known = rows.filter((r) => place.has(uidOf(r))).sort((a, b) => place.get(uidOf(a))! - place.get(uidOf(b))!);
  return [...fresh, ...known];
}

/** «Вище» (−1) / «Нижче» (+1): the uids of the shown cards after the move. */
export function moveCard(uids: readonly string[], uid: string, dir: -1 | 1): string[] {
  const i = uids.indexOf(uid);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= uids.length) return [...uids];
  const next = [...uids];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

export function canMoveCard(uids: readonly string[], uid: string, dir: -1 | 1): boolean {
  const j = uids.indexOf(uid) + dir;
  return uids.includes(uid) && j >= 0 && j < uids.length;
}

export type Point = { x: number; y: number };
export type Box = { x: number; y: number; halfH: number };

/**
 * Where a dragged card goes: the number of other cards before the pointer in
 * reading order (rows top to bottom, in a row left to right). Works for one
 * column, the grid and one row.
 */
export function dropIndex(others: readonly Box[], p: Point): number {
  return others.filter((c) => c.y + c.halfH < p.y || (Math.abs(c.y - p.y) <= c.halfH && c.x < p.x)).length;
}
