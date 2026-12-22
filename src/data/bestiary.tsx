// The master's bestiary while a campaign is open (0.5; spec/bestiary.md): one
// subscription for the «Бестіарій» screen, «З бестіарію» and the creature card
// in combat. The Firestore device cache keeps the creatures for offline.

import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { Outlet } from 'react-router';
import type { Creature } from '../domain/bestiary';
import { useBestiary as useBestiarySnapshot } from './hooks';
import { useListView, type ListView } from './listView';
import { useSession } from './session';

export type BestiaryState = { view: ListView<Creature>; retry: () => void };

const BestiaryContext = createContext<BestiaryState>({ view: { kind: 'loading' }, retry: () => undefined });

export const useBestiary = () => useContext(BestiaryContext);

/** Layout route around every screen of a campaign. */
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
  const value = useMemo<BestiaryState>(
    () => ({ view: list ? { kind: 'list', data: list, strip } : { kind: kind as 'loading' | 'noCopy' }, retry }),
    [kind, list, strip, retry],
  );
  return (
    <BestiaryContext.Provider value={value}>
      <Outlet />
    </BestiaryContext.Provider>
  );
}
