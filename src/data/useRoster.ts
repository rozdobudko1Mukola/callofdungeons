// The campaign's players with their characters, for the master: the dashboard
// (3) and «Гравці кампанії» (10) show the same rows in the same order.

import { useEffect } from 'react';
import type { Character, Membership } from '../domain/types';
import { useCampaignCharacters, useCampaignMembers } from './hooks';
import { useListView } from './listView';
import { useOnline } from './useOnline';

/** Last time this device saw the campaign's players from the server. */
export const MEMBERS_SYNCED_AT = 'cod.membersSyncedAt.';

export type RosterRow = { member: Membership; character: Character };

export type Roster =
  | { kind: 'loading' }
  | { kind: 'noCopy' }
  | {
      kind: 'list';
      rows: RosterRow[];
      /** Online and both lists come from the server. */
      live: boolean;
      /** Last live sync of this device, ms. */
      syncedAt: number | null;
      strip: 'offline' | 'server' | null;
    };

/** New character first; a replaced character keeps its place (the same membership, spec розд. 5). */
function byJoined(a: Membership, b: Membership) {
  return (b.joinedAt?.getTime() ?? Infinity) - (a.joinedAt?.getTime() ?? Infinity);
}

export function useRoster(campaignId: string, attempt: number): Roster {
  const online = useOnline();
  const membersState = useCampaignMembers(campaignId, attempt);
  const charactersState = useCampaignCharacters(campaignId, attempt);
  const members = useListView(`members:${campaignId}`, membersState);
  const characters = useListView(`campaignCharacters:${campaignId}`, charactersState);

  const live =
    online &&
    membersState.status === 'ready' &&
    !membersState.fromCache &&
    charactersState.status === 'ready' &&
    !charactersState.fromCache;
  const syncedKey = MEMBERS_SYNCED_AT + campaignId;
  useEffect(() => {
    if (live) localStorage.setItem(syncedKey, String(Date.now()));
  }, [live, syncedKey, membersState, charactersState]);

  // Without players the characters query proves nothing and is not waited for (20B offline).
  const noPlayers = members.kind === 'list' && !members.data.some((m) => m.role === 'player' && m.characterId);
  const charactersView = noPlayers ? ({ kind: 'list', data: [], strip: null } as const) : characters;

  if (members.kind === 'loading' || charactersView.kind === 'loading') return { kind: 'loading' };
  if (members.kind === 'noCopy' || charactersView.kind === 'noCopy') return { kind: 'noCopy' };

  const rows = members.data
    .filter((m) => m.role === 'player' && m.characterId)
    .sort(byJoined)
    .flatMap((member) => {
      const character = charactersView.data.find((c) => c.id === member.characterId);
      return character ? [{ member, character }] : [];
    });
  return {
    kind: 'list',
    rows,
    live,
    syncedAt: Number(localStorage.getItem(syncedKey)) || null,
    strip: members.strip ?? charactersView.strip,
  };
}
