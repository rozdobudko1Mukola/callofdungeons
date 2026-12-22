// The player's bestiary (0.9; spec/player-bestiary.md «Гравець»): cards shown
// by the master and the character's own creatures. The sheet subscribes too,
// so the dot appears by itself and both lists are on the device for offline.

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Creature } from '../domain/bestiary';
import { isNewCard, seenOf, type SeenCards } from '../domain/playerBestiary';
import type { SharedCard } from '../domain/sharedCreatures';
import type { Character } from '../domain/types';
import { useMySharedCreatures, useOwnCreatures } from './hooks';
import { markSynced, useListView, wasSynced } from './listView';
import { useOnline } from './useOnline';

export type PlayerBestiary = {
  view:
    | { kind: 'loading' | 'noCopy' }
    /** `shared`: `null` without a campaign. */
    | { kind: 'list'; shared: SharedCard[] | null; own: Creature[]; strip: 'offline' | 'server' | null };
  /**
   * Own creatures as completely known as now possible; `null` before that: a
   * copy would miss some, and deleting the character would leave them behind.
   */
  own: Creature[] | null;
  /** Cards shown by the master; `null` without a campaign or not known yet. */
  shared: SharedCard[] | null;
  retry: () => void;
};

/** `character` null: not loaded yet. `pending`: with writes the server does not have. */
export function usePlayerBestiary(character: Character | null, pending: boolean): PlayerBestiary {
  const online = useOnline();
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const id = character?.id ?? null;
  const campaignId = character?.campaignId ?? null;

  // Made on this device, not on the server yet: all its creatures are here, and the server would refuse the question.
  const local = character !== null && pending && character.createdAt === null;
  const ownKey = id && `ownCreatures:${id}`;
  const ownState = useOwnCreatures(id, attempt, local);
  const ownView = useListView(ownKey, ownState);
  useEffect(() => {
    if (local && ownKey) markSynced(ownKey);
  }, [local, ownKey]);

  const sharedState = useMySharedCreatures(campaignId, character?.ownerUid ?? null, id, attempt);
  const sharedView = useListView(campaignId && id && `mySharedCreatures:${campaignId}:${id}`, sharedState);

  const own = local && ownState.status === 'ready' ? ownState.data : ownView.kind === 'list' ? ownView.data : null;
  const shared = campaignId !== null && sharedView.kind === 'list' ? sharedView.data : null;
  const strip = (ownView.kind === 'list' ? ownView.strip : null) ?? (campaignId !== null && sharedView.kind === 'list' ? sharedView.strip : null);
  const ownFromServer = ownState.status === 'ready' && !ownState.fromCache;
  const ownKnown = ownFromServer || local || (ownKey !== null && wasSynced(ownKey) && (!online || strip !== null));

  const kinds = [own ? 'list' : ownView.kind, campaignId === null ? 'list' : sharedView.kind];
  const view: PlayerBestiary['view'] =
    character === null || kinds.includes('loading')
      ? { kind: 'loading' }
      : own === null || kinds.includes('noCopy')
        ? { kind: 'noCopy' }
        : { kind: 'list', shared, own, strip };
  return { view, own: ownKnown ? own : null, shared, retry };
}

// ---------- «нове» (decision 260): kept on this device only ----------

const SEEN = 'cod.seenCards.';

function readSeen(characterId: string): SeenCards {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(SEEN + characterId) ?? '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as SeenCards) : {};
  } catch {
    return {};
  }
}

function writeSeen(characterId: string, seen: SeenCards) {
  try {
    if (Object.keys(seen).length === 0) localStorage.removeItem(SEEN + characterId);
    else localStorage.setItem(SEEN + characterId, JSON.stringify(seen));
  } catch {
    // Without storage the dot comes back; nothing else is lost.
  }
}

/** The dot on ≡ and on «Бестіарій»: a card the player has not seen in the list. */
export function useHasNewCard(characterId: string, shared: SharedCard[] | null): boolean {
  return useMemo(() => {
    if (!shared || shared.length === 0) return false;
    const seen = readSeen(characterId);
    return shared.some((c) => isNewCard(c, seen));
  }, [characterId, shared]);
}

/**
 * Ids of the cards marked «нове», until the player leaves the bestiary. While
 * the list is on the screen, its cards are remembered as seen.
 */
export function useNewCards(characterId: string, shared: SharedCard[] | null, listOpen: boolean): ReadonlySet<string> {
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (!listOpen || !shared) return;
    const seen = readSeen(characterId);
    const added = shared.filter((c) => isNewCard(c, seen)).map((c) => c.id);
    if (added.length > 0) setFresh((old) => new Set([...old, ...added]));
    writeSeen(characterId, seenOf(shared));
  }, [characterId, shared, listOpen]);
  return fresh;
}
