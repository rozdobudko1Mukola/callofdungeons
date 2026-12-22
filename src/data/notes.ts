// The master's session notes of one campaign (0.6; spec/notes.md). The
// Firestore device cache keeps them for offline.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Note } from '../domain/notes';
import type { Campaign } from '../domain/types';
import { useCampaignNotes, type DocState } from './hooks';
import { markSynced, useListView, type ListView } from './listView';
import { useOnline } from './useOnline';

export type NotesState = {
  view: ListView<Note>;
  /** As complete as it can be now: confirmed by the server, or the device copy while there is no answer. */
  settled: boolean;
  retry: () => void;
};

export function useNotes(campaignId: string, campaign: DocState<Campaign>): NotesState {
  const online = useOnline();
  const [attempt, setAttempt] = useState(0);
  const key = `notes:${campaignId}`;
  // A campaign made on this device that the server does not have yet: all its
  // notes are here, and the server would refuse the question.
  const local = campaign.status === 'ready' && campaign.pending && campaign.data.createdAt === null;
  const state = useCampaignNotes(campaign.status === 'loading' ? null : campaignId, attempt, local);
  const listed = useListView(key, state);
  useEffect(() => {
    if (local) markSynced(key);
  }, [local, key]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  // What was shown stays while the subscription starts again or fails: an open note is not closed.
  const last = useRef<{ campaignId: string; data: Note[] } | null>(null);
  let view: ListView<Note> = listed;
  if (view.kind !== 'list' && local && state.status === 'ready') view = { kind: 'list', data: state.data, strip: online ? null : 'offline' };
  if (view.kind !== 'list' && last.current?.campaignId === campaignId) {
    view = { kind: 'list', data: last.current.data, strip: !online ? 'offline' : view.kind === 'noCopy' ? 'server' : null };
  }
  const data = view.kind === 'list' ? view.data : null;
  useEffect(() => {
    if (data) last.current = { campaignId, data };
  }, [campaignId, data]);

  const fromServer = state.status === 'ready' && !state.fromCache;
  return { view, settled: view.kind === 'list' && (fromServer || local || view.strip !== null), retry };
}
