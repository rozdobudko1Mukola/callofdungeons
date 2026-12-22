// The player's own creatures (0.9, decision 252) and «нове» (260). Pure logic.

import type { SharedCard } from './sharedCreatures';

/** Per character; kept by the app, the rules cannot count documents. */
export const OWN_CREATURES_MAX = 50;

/** What the device has seen: `creatureId` → the time of the show, ms. */
export type SeenCards = Record<string, number>;

/** A changed copy keeps its time, so it is not new; hidden and shown again, it is. */
export const isNewCard = (c: SharedCard, seen: SeenCards) => seen[c.creatureId] !== (c.sharedAt?.getTime() ?? 0);

export const seenOf = (cards: readonly SharedCard[]): SeenCards =>
  Object.fromEntries(cards.map((c) => [c.creatureId, c.sharedAt?.getTime() ?? 0]));
