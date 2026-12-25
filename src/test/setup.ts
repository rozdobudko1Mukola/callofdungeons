import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { resetMocks } from './mocks';
import { resetFailuresForTests } from '../data/syncFailures';
import { installViewport } from './session';

// Unit tests never load the Firebase SDK or Google's script: the modules that
// talk to them are replaced by the fakes in ./mocks.
vi.mock('../data/authActions', async () => {
  const m = await import('./mocks');
  return { RESEND_SECONDS: 60, ...m.auth };
});

vi.mock('../data/googleIdentity', async () => {
  const m = await import('./mocks');
  return {
    loadGoogleIdentity: () => m.gis.load(),
    renderGoogleButton: (
      _gis: unknown,
      parent: HTMLElement,
      _clientId: string,
      handlers: { onCredential: (t: string) => void; onClick: () => void },
    ) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Google';
      button.addEventListener('click', handlers.onClick);
      parent.replaceChildren(button);
      m.gis.credential = handlers.onCredential;
    },
  };
});

vi.mock('../data/hooks', async () => {
  const m = await import('./mocks');
  const { useSyncExternalStore } = await import('react');
  const loading = { status: 'loading' };
  const none = { status: 'ready', data: [], fromCache: false, pending: false };
  const useLive = () => useSyncExternalStore(m.live.subscribe, m.live.version);
  return {
    useMyMemberships: () => {
      useLive();
      return m.data.myMemberships;
    },
    useMyCharacters: () => {
      useLive();
      return m.data.myCharacters;
    },
    useCampaign: (id: string | null) => {
      useLive();
      return id ? (m.data.campaigns[id] ?? loading) : loading;
    },
    useCampaignMembers: (id: string | null) => {
      useLive();
      return id ? (m.data.members[id] ?? loading) : loading;
    },
    useCharacter: (id: string | null) => {
      useLive();
      return id ? (m.data.characters[id] ?? loading) : loading;
    },
    useCampaignCharacters: (id: string | null) => {
      useLive();
      return id ? (m.data.campaignCharacters[id] ?? loading) : loading;
    },
    useCharacterCode: () => loading,
    usePublicSheet: (id: string | null) => {
      useLive();
      return id ? (m.data.publicSheets[id] ?? loading) : loading;
    },
    useCombat: (id: string | null) => {
      useLive();
      return id ? (m.data.combats[id] ?? loading) : loading;
    },
    useCampaignNotes: (id: string | null) => {
      useLive();
      return id ? (m.data.notes[id] ?? loading) : loading;
    },
    useCampaignSharedCreatures: (id: string | null) => {
      useLive();
      return id ? (m.data.sharedCreatures[id] ?? none) : loading;
    },
    useMySharedCreatures: (id: string | null, uid: string | null) => {
      useLive();
      return id && uid ? (m.data.mySharedCreatures[id] ?? none) : loading;
    },
    useOwnCreatures: (id: string | null) => {
      useLive();
      return id ? (m.data.ownCreatures[id] ?? none) : loading;
    },
    useBestiary: () => {
      useLive();
      return m.data.bestiary;
    },
    useCampaignAppliedStates: (id: string | null) => {
      useLive();
      return id ? (m.data.appliedStates[id] ?? { status: 'ready', data: [], fromCache: false, pending: false }) : loading;
    },
    useMyAppliedStates: (id: string | null) => {
      useLive();
      return id ? (m.data.appliedStates[id] ?? { status: 'ready', data: [], fromCache: false, pending: false }) : loading;
    },
    usePrivateSheet: (id: string | null) => {
      m.privateSheetReads.push(id);
      return id ? (m.data.privateSheets[id] ?? loading) : loading;
    },
  };
});

vi.mock('../data/actions', async () => {
  const m = await import('./mocks');
  return { actions: m.actions };
});

vi.mock('../data/serverCheck', async () => ({ isOnServer: (await import('./mocks')).isOnServer }));

vi.mock('../app/reload', async () => (await import('./mocks')).reload);

vi.mock('../data/config', () => ({
  googleClientId: 'test-client-id',
  useEmulators: false,
  firebaseConfig: {},
  appVersion: 'test',
  posthogKey: 'phc_test',
}));

beforeEach(() => {
  resetMocks();
  installViewport();
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => true });
});

afterEach(() => {
  cleanup();
  resetFailuresForTests();
  localStorage.clear();
});
