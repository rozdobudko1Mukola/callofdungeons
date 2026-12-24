// Everything the combat screens read: the campaign, its players, the combat
// document and the applied states. Also keeps the stored combat in line with
// the campaign (45) and writes changes without waiting (offline, 42).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { actions } from '../../data/actions';
import { useCampaign, useCampaignAppliedStates, useCombat } from '../../data/hooks';
import { markSynced, useDocView, wasSynced } from '../../data/listView';
import { useSession } from '../../data/session';
import { useOnline } from '../../data/useOnline';
import { useRoster, type RosterRow } from '../../data/useRoster';
import { prepSafe, reconcileUpdate, visibleEntries, type Combat, type Entry, type RosterPlayer } from '../../domain/combat';
import type { CreatureInput } from '../../domain/bestiary';
import type { AppliedState } from '../../domain/types';

type Data = Record<string, unknown>;

/** A stable text of an update, to avoid sending the same reconcile twice. */
const signature = (u: Data) =>
  Object.entries(u)
    .map(([k, v]) => `${k}=${typeof v === 'symbol' ? 'DEL' : JSON.stringify(v)}`)
    .sort()
    .join('&');

export function useCombatState(campaignId: string, attempt: number) {
  const campaign = useCampaign(campaignId);
  const roster = useRoster(campaignId, attempt);
  const combatState = useCombat(campaignId, attempt);
  // Offline, «no combat» from the cache is trusted once the server has answered here before.
  const syncedKey = `combat:${campaignId}`;
  const fromServer = (combatState.status === 'ready' || combatState.status === 'missing') && !combatState.fromCache;
  useEffect(() => {
    if (fromServer) markSynced(syncedKey);
  }, [fromServer, syncedKey]);
  const view = useDocView(combatState);
  const combat =
    view.kind === 'noCopy' && combatState.status === 'missing' && (fromServer || wasSynced(syncedKey))
      ? ({ kind: 'missing' } as const)
      : view;
  // Players' sheets are opened only once the combat document is settled (or
  // there is no network): opening them while «Почати бій» is still on its way
  // made the Firestore emulator lose the new document, so it is avoided.
  const online = useOnline();
  const settled = combatState.status === 'ready' && !combatState.pending;
  const [sheetsOn, setSheetsOn] = useState(false);
  useEffect(() => {
    if (!sheetsOn && (settled || !online)) setSheetsOn(true);
  }, [sheetsOn, settled, online]);
  const appliedState = useCampaignAppliedStates(campaignId);
  const [writeFailed, setWriteFailed] = useState(false);

  const rows: RosterRow[] = useMemo(() => (roster.kind === 'list' ? roster.rows : []), [roster]);
  const players: RosterPlayer[] = useMemo(() => rows.map((r) => ({ uid: r.member.uid })), [rows]);
  const rosterLive = roster.kind === 'list' && roster.live;
  const c: Combat | null = combat.kind === 'doc' ? combat.data : null;
  const visible: Entry[] = useMemo(() => (c ? visibleEntries(c, players) : []), [c, players]);
  const applied: AppliedState[] = appliedState.status === 'ready' ? appliedState.data : [];

  const phase = c?.phase;
  const write = useCallback(
    (raw: Data | null) => {
      // In preparation the turn and the round are not written (149).
      const update = prepSafe(phase, raw);
      if (!update || Object.keys(update).length === 0) return;
      // Offline the promise waits for the network: the cache already shows the change.
      actions.updateCombat(campaignId, update).catch(() => setWriteFailed(true));
    },
    [campaignId, phase],
  );

  const session = useSession();
  const uid = session.status === 'signedIn' ? session.user.uid : null;
  /** A new creature and its NPCs in one write (0.10.3). */
  const writeWithCreature = useCallback(
    (input: CreatureInput, update: (creatureId: string) => Data) => {
      if (!uid) return;
      actions.createCreatureInCombat(uid, campaignId, input, update).catch(() => setWriteFailed(true));
    },
    [uid, campaignId],
  );

  // A player added to or removed from the campaign mid-combat (45).
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (!c || roster.kind !== 'list') return;
    const update = reconcileUpdate(c, players, rosterLive);
    if (!update) {
      sent.current = null;
      return;
    }
    const sig = signature(update);
    if (sent.current === sig) return;
    sent.current = sig;
    write(update);
  }, [c, players, rosterLive, roster.kind, write]);

  return {
    campaign,
    roster,
    rows,
    players,
    combat,
    combatState,
    c,
    visible,
    applied,
    write,
    writeWithCreature,
    writeFailed,
    sheetsOn,
    clearWriteFailed: () => setWriteFailed(false),
  };
}

export type CombatState = ReturnType<typeof useCombatState>;

export { appliedOf } from '../../domain/applied';
