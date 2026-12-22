// The master's bestiary while a campaign is open (0.5; spec/bestiary.md): one
// subscription for the «Бестіарій» screen, «З бестіарію» and the creature card
// in combat. The Firestore device cache keeps the creatures for offline.

import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { Outlet, useParams } from 'react-router';
import type { Creature } from '../domain/bestiary';
import type { SharedCard } from '../domain/sharedCreatures';
import { useBestiary as useBestiarySnapshot, useCampaign, useCampaignSharedCreatures } from './hooks';
import { useListView, type ListView } from './listView';
import { useSession } from './session';

export type BestiaryState = {
  view: ListView<Creature>;
  /**
   * The list is as complete as it can be now: confirmed by the server, or the
   * device copy while there is no answer. Before that a campaign copy would be
   * incomplete, and a restore could write over a creature.
   */
  settled: boolean;
  /** Cards shown to the players of the open campaign (0.9); `noCopy`: not known on this device. */
  shown: SharedCard[] | 'loading' | 'noCopy';
  retry: () => void;
};

const BestiaryContext = createContext<BestiaryState>({ view: { kind: 'loading' }, settled: false, shown: 'loading', retry: () => undefined });

export const useBestiary = () => useContext(BestiaryContext);

/** Subscribed while the campaign is open, so the cards are known offline too. */
function useShown(campaignId: string | null, attempt: number): BestiaryState['shown'] {
  const campaign = useCampaign(campaignId);
  // Made on this device, not on the server yet: every card is here, and the server would refuse the question.
  const local = campaign.status === 'ready' && campaign.pending && campaign.data.createdAt === null;
  const state = useCampaignSharedCreatures(campaign.status === 'ready' ? campaignId : null, attempt, local);
  const view = useListView(campaignId && `sharedCreatures:${campaignId}`, state);
  if (local && state.status === 'ready') return state.data;
  return view.kind === 'list' ? view.data : view.kind;
}

/** Layout route around every screen of a campaign and «Відновити кампанію з файлу». */
export function BestiaryProvider() {
  const { campaignId = null } = useParams();
  const session = useSession();
  const uid = session.status === 'signedIn' ? session.user.uid : null;
  const [attempt, setAttempt] = useState(0);
  const state = useBestiarySnapshot(uid, attempt);
  const view = useListView(uid && `bestiary:${uid}`, state);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const { kind } = view;
  const list = view.kind === 'list' ? view.data : null;
  const strip = view.kind === 'list' ? view.strip : null;
  const fromServer = state.status === 'ready' && !state.fromCache;
  const settled = list !== null && (fromServer || strip !== null);
  const shown = useShown(campaignId, attempt);
  const value = useMemo<BestiaryState>(
    () => ({ view: list ? { kind: 'list', data: list, strip } : { kind: kind as 'loading' | 'noCopy' }, settled, shown, retry }),
    [kind, list, strip, settled, shown, retry],
  );
  return (
    <BestiaryContext.Provider value={value}>
      <Outlet />
    </BestiaryContext.Provider>
  );
}
