// Data hooks of 0.1. Master queries always filter by `campaignId`
// (CLAUDE.md розд. 5.9); hidden blocks live in `sheet/private`, which only
// the owner reads (розд. 5.10).

import { collection, doc, query, where } from 'firebase/firestore';
import {
  parseCampaign,
  parseCharacter,
  parseCharacterCode,
  parseMembership,
  parsePrivateSheet,
  parsePublicSheet,
} from '../../domain/parse';
import type {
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
