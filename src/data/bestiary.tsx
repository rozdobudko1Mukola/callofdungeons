// The master's bestiary while a campaign is open (0.5; spec/bestiary.md): one
// subscription for the «Бестіарій» screen, «З бестіарію» and the creature card
// in combat. The Firestore device cache keeps the creatures for offline.

import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { Outlet } from 'react-router';
import type { Creature } from '../domain/bestiary';
import { useBestiary as useBestiarySnapshot } from './hooks';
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
  retry: () => void;
};

const BestiaryContext = createContext<BestiaryState>({ view: { kind: 'loading' }, settled: false, retry: () => undefined });

export const useBestiary = () => useContext(BestiaryContext);

/** Layout route around every screen of a campaign and «Відновити кампанію з файлу». */
export function BestiaryProvider() {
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
  const value = useMemo<BestiaryState>(
    () => ({ view: list ? { kind: 'list', data: list, strip } : { kind: kind as 'loading' | 'noCopy' }, settled, retry }),
    [kind, list, strip, settled, retry],
  );
  return (
    <BestiaryContext.Provider value={value}>
      <Outlet />
    </BestiaryContext.Provider>
  );
}
