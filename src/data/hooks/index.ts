// Data hooks of 0.1. Master queries always filter by `campaignId`
// (CLAUDE.md розд. 5.9); hidden blocks live in `sheet/private`, which only
// the owner reads (розд. 5.10).

import { collection, doc, query, where } from 'firebase/firestore';
import { parseCreature, type Creature } from '../../domain/bestiary';
import { parseCombat, type Combat } from '../../domain/combat';
import { parseNote, type Note } from '../../domain/notes';
import { parseSharedCard, type SharedCard } from '../../domain/sharedCreatures';
import {
  parseAppliedState,
  parseCampaign,
  parseCharacter,
  parseCharacterCode,
  parseMembership,
  parsePrivateSheet,
  parsePublicSheet,
} from '../../domain/parse';
import type {
  AppliedState,
  Campaign,
  Character,
  CharacterCodeDoc,
  Membership,
  PrivateSheet,
  PublicSheet,
} from '../../domain/types';
import { db } from '../firebase';
import { useDocSnapshot, useQuerySnapshot, type DocState, type ListState } from './snapshot';

export type { DocState, ListState } from './snapshot';

// `attempt` re-subscribes after «Ще раз» on a full-screen error.

/** Home «Кампанії»: own memberships (master and player). */
export function useMyMemberships(uid: string | null, attempt = 0): ListState<Membership> {
  return useQuerySnapshot(
    uid && `memberships?uid=${uid}#${attempt}`,
    () => query(collection(db, 'memberships'), where('uid', '==', uid)),
    parseMembership,
  );
}

/** Home «Персонажі»: own characters. */
export function useMyCharacters(uid: string | null, attempt = 0): ListState<Character> {
  return useQuerySnapshot(
    uid && `characters?ownerUid=${uid}#${attempt}`,
    () => query(collection(db, 'characters'), where('ownerUid', '==', uid)),
    parseCharacter,
  );
}

export function useCampaign(campaignId: string | null, attempt = 0): DocState<Campaign> {
  return useDocSnapshot(
    campaignId && `campaigns/${campaignId}${attempt ? `#${attempt}` : ''}`,
    () => doc(db, 'campaigns', campaignId as string),
    parseCampaign,
  );
}

/** Master: all memberships of the campaign. */
export function useCampaignMembers(campaignId: string | null, attempt = 0): ListState<Membership> {
  return useQuerySnapshot(
    campaignId && `memberships?campaignId=${campaignId}#${attempt}`,
    () => query(collection(db, 'memberships'), where('campaignId', '==', campaignId)),
    parseMembership,
  );
}

/** Master: characters of the campaign (summary for the dashboard). */
export function useCampaignCharacters(campaignId: string | null, attempt = 0): ListState<Character> {
  return useQuerySnapshot(
    campaignId && `characters?campaignId=${campaignId}#${attempt}`,
    () => query(collection(db, 'characters'), where('campaignId', '==', campaignId)),
    parseCharacter,
  );
}

export function useCharacter(characterId: string | null, attempt = 0): DocState<Character> {
  return useDocSnapshot(
    characterId && `characters/${characterId}#${attempt}`,
    () => doc(db, 'characters', characterId as string),
    parseCharacter,
  );
}

export function useCharacterCode(code: string | null): DocState<CharacterCodeDoc> {
  return useDocSnapshot(
    code && `characterCodes/${code}`,
    () => doc(db, 'characterCodes', code as string),
    parseCharacterCode,
  );
}

/** Owner and the campaign's master read it. */
export function usePublicSheet(characterId: string | null, attempt = 0): DocState<PublicSheet> {
  return useDocSnapshot(
    characterId && `characters/${characterId}/sheet/public#${attempt}`,
    () => doc(db, 'characters', characterId as string, 'sheet', 'public'),
    (_id, data) => parsePublicSheet(data),
  );
}

/** Owner only. Never subscribe to it on the master's screens. */
export function usePrivateSheet(characterId: string | null, attempt = 0): DocState<PrivateSheet> {
  return useDocSnapshot(
    characterId && `characters/${characterId}/sheet/private#${attempt}`,
    () => doc(db, 'characters', characterId as string, 'sheet', 'private'),
    (_id, data) => parsePrivateSheet(data),
  );
}

/** Master: the combat of the campaign (0.2). Players are refused by the rules. */
export function useCombat(campaignId: string | null, attempt = 0): DocState<Combat> {
  return useDocSnapshot(
    campaignId && `campaigns/${campaignId}/combat/current#${attempt}`,
    () => doc(db, 'campaigns', campaignId as string, 'combat', 'current'),
    (_id, data) => parseCombat(data),
  );
}

/** Master: all applied states of the campaign (0.2). */
export function useCampaignAppliedStates(campaignId: string | null): ListState<AppliedState> {
  return useQuerySnapshot(
    campaignId && `campaigns/${campaignId}/appliedStates`,
    () => collection(db, 'campaigns', campaignId as string, 'appliedStates'),
    parseAppliedState,
  );
}

/** Owner: states applied to own character (the query filters by `ownerUid`, as the rules ask). */
export function useMyAppliedStates(
  campaignId: string | null,
  uid: string | null,
  characterId: string | null,
): ListState<AppliedState> {
  return useQuerySnapshot(
    campaignId && uid && characterId ? `campaigns/${campaignId}/appliedStates?ownerUid=${uid}&characterId=${characterId}` : null,
    () =>
      query(
        collection(db, 'campaigns', campaignId as string, 'appliedStates'),
        where('ownerUid', '==', uid),
        where('characterId', '==', characterId),
      ),
    parseAppliedState,
  );
}

/** Master: own bestiary, one for all campaigns (0.5). Nobody else may read it. */
export function useBestiary(uid: string | null, attempt = 0): ListState<Creature> {
  return useQuerySnapshot(
    uid && `users/${uid}/bestiary#${attempt}`,
    () => collection(db, 'users', uid as string, 'bestiary'),
    parseCreature,
  );
}

/**
 * Master: all cards shown to the players of the campaign (0.9). `local`: the
 * campaign is not on the server yet, only the cache answers.
 */
export function useCampaignSharedCreatures(campaignId: string | null, attempt = 0, local = false): ListState<SharedCard> {
  return useQuerySnapshot(
    campaignId && `campaigns/${campaignId}/sharedCreatures#${attempt}${local ? '#local' : ''}`,
    () => collection(db, 'campaigns', campaignId as string, 'sharedCreatures'),
    parseSharedCard,
    { cacheOnly: local },
  );
}

/** Owner: cards the master shows to this character (the query filters by `ownerUid`, as the rules ask). */
export function useMySharedCreatures(
  campaignId: string | null,
  uid: string | null,
  characterId: string | null,
  attempt = 0,
): ListState<SharedCard> {
  return useQuerySnapshot(
    campaignId && uid && characterId
      ? `campaigns/${campaignId}/sharedCreatures?ownerUid=${uid}&characterId=${characterId}#${attempt}`
      : null,
    () =>
      query(
        collection(db, 'campaigns', campaignId as string, 'sharedCreatures'),
        where('ownerUid', '==', uid),
        where('characterId', '==', characterId),
      ),
    parseSharedCard,
  );
}

/**
 * Owner: the character's own creatures (0.9); the master is refused. `local`:
 * the character is not on the server yet, only the cache answers.
 */
export function useOwnCreatures(characterId: string | null, attempt = 0, local = false): ListState<Creature> {
  return useQuerySnapshot(
    characterId && `characters/${characterId}/bestiary#${attempt}${local ? '#local' : ''}`,
    () => collection(db, 'characters', characterId as string, 'bestiary'),
    parseCreature,
    { cacheOnly: local },
  );
}

/**
 * Master: session notes of the campaign (0.6). Players are refused by the
 * rules. `local`: the campaign is not on the server yet, only the cache answers.
 */
export function useCampaignNotes(campaignId: string | null, attempt = 0, local = false): ListState<Note> {
  return useQuerySnapshot(
    campaignId && `campaigns/${campaignId}/notes#${attempt}${local ? '#local' : ''}`,
    () => collection(db, 'campaigns', campaignId as string, 'notes'),
    parseNote,
    { estimate: true, cacheOnly: local },
  );
}
