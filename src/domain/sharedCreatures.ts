// Creature cards shown to the players (0.9, decisions 250, 259;
// spec/player-bestiary.md): a copy of the creature without the master's notes,
// one document per character. Pure logic.

import { creatureData, parseCreature, type Creature, type CreatureInput } from './bestiary';
import { toTime } from './parse';
import type { Time } from './types';

type Data = Record<string, unknown>;

export const SHARED_CREATURE_SCHEMA_VERSION = 1;

/** `id` is the document's; `creatureId` the creature of the master's bestiary. */
export type SharedCard = Creature & {
  creatureId: string;
  characterId: string;
  ownerUid: string;
  /** The first show; `null` until the server sets it. */
  sharedAt: Time;
};

/** One card of a creature per character: showing again makes no duplicate. */
export const sharedCardId = (creatureId: string, characterId: string) => `${creatureId}_${characterId}`;

/** What the player gets: never the master's notes. */
export function shownData(c: CreatureInput): Data {
  const data = creatureData(c);
  delete data.notes;
  return data;
}

/** Is this the id of a shown card, not of the player's own creature? */
export const isSharedCardId = (id: string, characterId: string) => id.endsWith(`_${characterId}`);

const str = (v: unknown) => (typeof v === 'string' ? v : '');

export function parseSharedCard(id: string, d: Data): SharedCard {
  return {
    ...parseCreature(id, d),
    creatureId: str(d.creatureId),
    characterId: str(d.characterId),
    ownerUid: str(d.ownerUid),
    sharedAt: toTime(d.sharedAt),
  };
}

/** `creatureData` writes the keys in one order, so the texts are comparable. */
export const sameShown = (a: CreatureInput, b: CreatureInput) => JSON.stringify(shownData(a)) === JSON.stringify(shownData(b));

/** A player who can see the card: the character and its owner. */
export type Seer = { characterId: string; ownerUid: string };

export type SharePlan = {
  /** `sharedAt` of a card shown before is kept, so it does not become new again. */
  set: (Seer & { sharedAt: Time })[];
  /** Document ids. */
  remove: string[];
};

/**
 * The one batch of «Показати» / «Готово» / «Сховати від усіх» (scenario 21):
 * the marked players see the present creature, the others do not. A card in
 * which nothing changes is not written. `cards`: all cards of this creature
 * in the campaign.
 */
export function sharePlan(creature: Creature, cards: readonly SharedCard[], players: readonly Seer[], marked: ReadonlySet<string>): SharePlan {
  const see = players.filter((p) => marked.has(p.characterId));
  const cardOf = (p: Seer) => cards.find((c) => c.characterId === p.characterId);
  return {
    set: see.flatMap((p) => {
      const card = cardOf(p);
      if (card && card.ownerUid === p.ownerUid && sameShown(card, creature)) return [];
      return [{ characterId: p.characterId, ownerUid: p.ownerUid, sharedAt: card?.sharedAt ?? null }];
    }),
    // A card of somebody not in the list (not loaded here) goes only with «Сховати від усіх».
    remove: cards
      .filter((c) => !marked.has(c.characterId) && (see.length === 0 || players.some((p) => p.characterId === c.characterId)))
      .map((c) => c.id),
  };
}

export const isEmptyPlan = (p: SharePlan) => p.set.length === 0 && p.remove.length === 0;
