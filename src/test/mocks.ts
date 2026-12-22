// Module mocks shared by screen tests: no Firebase SDK, no Google script.
import { vi } from 'vitest';

export const auth = {
  sendSignInLink: vi.fn<(email: string) => Promise<void>>(),
  isSignInLink: vi.fn<(url: string) => boolean>(),
  completeLinkSignIn: vi.fn<(url: string, email: string, typed: boolean) => Promise<void>>(),
  storedSignInEmail: vi.fn<() => string | null>(),
  storedSentAt: vi.fn<() => number | null>(),
  signInWithGoogleIdToken: vi.fn<(token: string) => Promise<void>>(),
  createProfile: vi.fn<(uid: string, email: string, name: string) => Promise<void>>(),
  hasUnsentWrites: vi.fn<() => Promise<boolean>>(),
  signOutAndForget: vi.fn<() => Promise<void>>(),
  switchAccountWithLink: vi.fn<(url: string, email: string) => Promise<void>>(),
};

export const gis = {
  load: vi.fn<() => Promise<unknown>>(),
  /** Set by the fake renderButton: simulate a credential from Google. */
  credential: null as null | ((token: string) => void),
};

/** Full page loads (app/reload.ts). */
export const reload = { reloadPage: vi.fn<() => void>(), openPage: vi.fn<(path: string) => void>() };

type Any = any; // eslint-free test fakes

/** Fake data hooks: tests set the state each hook returns. */
export const data = {
  myMemberships: { status: 'loading' } as Any,
  myCharacters: { status: 'loading' } as Any,
  campaigns: {} as Record<string, Any>,
  members: {} as Record<string, Any>,
  /** Master: characters of a campaign, by campaign id. */
  campaignCharacters: {} as Record<string, Any>,
  characters: {} as Record<string, Any>,
  publicSheets: {} as Record<string, Any>,
  privateSheets: {} as Record<string, Any>,
  /** 0.2: combat by campaign id; applied states by campaign id. */
  combats: {} as Record<string, Any>,
  appliedStates: {} as Record<string, Any>,
  /** 0.5: the master's bestiary. */
  bestiary: { status: 'loading' } as Any,
  /** 0.6: session notes by campaign id. */
  notes: {} as Record<string, Any>,
  /** 0.9: cards shown to the players by campaign id. */
  sharedCreatures: {} as Record<string, Any>,
  /** 0.9: the same for the player, and own creatures by character id. */
  mySharedCreatures: {} as Record<string, Any>,
  ownCreatures: {} as Record<string, Any>,
};

/** Ids every `usePrivateSheet` call asked for: the master's screens never ask. */
export const privateSheetReads: (string | null)[] = [];

// Live fakes: `push()` re-renders the screens reading the campaign hooks, as a
// new snapshot would.
let version = 0;
const listeners = new Set<() => void>();
export const live = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  version: () => version,
};
export function push() {
  version += 1;
  for (const l of listeners) l();
}

export const ready = <T,>(value: T, meta: Partial<{ fromCache: boolean; pending: boolean }> = {}) => ({
  status: 'ready' as const,
  data: value,
  fromCache: false,
  pending: false,
  ...meta,
});

export const actions = {
  createCampaign: vi.fn(),
  updateCampaign: vi.fn(),
  deleteCampaign: vi.fn(),
  removePlayer: vi.fn(),
  unlinkFromDeletedCampaign: vi.fn(),
  lookupCode: vi.fn(),
  addCharacter: vi.fn(),
  createCharacter: vi.fn(),
  deleteCharacter: vi.fn(),
  updateCharacterMeta: vi.fn(),
  changeHp: vi.fn(),
  changeSystemValue: vi.fn(),
  changeSpeed: vi.fn(),
  changeDeathSaves: vi.fn(),
  changeConditions: vi.fn(),
  changeBlockData: vi.fn(),
  changeBlockProps: vi.fn(),
  deleteBlock: vi.fn(),
  restoreBlock: vi.fn(),
  moveBlock: vi.fn(),
  placeBlocks: vi.fn(),
  addBlock: vi.fn(),
  createTab: vi.fn(),
  renameTab: vi.fn(),
  deleteTab: vi.fn(),
  addSpells: vi.fn(),
  changeSpell: vi.fn(),
  deleteSpell: vi.fn(),
  addWeapon: vi.fn(),
  changeWeapon: vi.fn(),
  orderWeapons: vi.fn(),
  deleteWeapon: vi.fn(),
  changeDisplayName: vi.fn(),
  startCombat: vi.fn(),
  updateCombat: vi.fn(),
  endCombat: vi.fn(),
  applyState: vi.fn(),
  updateConditionList: vi.fn(),
  updateCardOrder: vi.fn(),
  createCampaignFromBackup: vi.fn(),
  removeAppliedState: vi.fn(),
  saveCreature: vi.fn(),
  deleteCreature: vi.fn(),
  shareCreature: vi.fn(),
  findShown: vi.fn(),
  saveOwnCreature: vi.fn(),
  deleteOwnCreature: vi.fn(),
  newNoteId: vi.fn(),
  createNote: vi.fn(),
  updateNote: vi.fn(),
  pinNote: vi.fn(),
  deleteNote: vi.fn(),
  restoreNote: vi.fn(),
};

/** Does the server have the created document (224)? By default it does not. */
export const isOnServer = vi.fn<(entry: { path: string }) => Promise<boolean>>();

export function resetMocks() {
  isOnServer.mockReset().mockResolvedValue(false);
  data.myMemberships = { status: 'loading' };
  data.myCharacters = { status: 'loading' };
  data.campaigns = {};
  data.members = {};
  data.campaignCharacters = {};
  data.characters = {};
  data.publicSheets = {};
  data.privateSheets = {};
  data.combats = {};
  data.appliedStates = {};
  data.bestiary = { status: 'loading' };
  data.notes = {};
  data.sharedCreatures = {};
  data.mySharedCreatures = {};
  data.ownCreatures = {};
  privateSheetReads.length = 0;
  for (const fn of Object.values(actions)) fn.mockReset();
  for (const key of ['changeHp', 'changeSystemValue', 'changeSpeed', 'changeDeathSaves', 'changeConditions', 'changeBlockData', 'changeBlockProps', 'deleteBlock', 'restoreBlock', 'moveBlock', 'placeBlocks', 'addBlock', 'createTab', 'renameTab', 'deleteTab', 'addSpells', 'changeSpell', 'deleteSpell', 'addWeapon', 'changeWeapon', 'orderWeapons', 'deleteWeapon', 'deleteCharacter', 'updateCharacterMeta', 'updateCampaign', 'deleteCampaign', 'removePlayer', 'unlinkFromDeletedCampaign', 'addCharacter', 'changeDisplayName', 'startCombat', 'updateCombat', 'endCombat', 'applyState', 'removeAppliedState', 'updateConditionList', 'updateCardOrder', 'deleteCreature', 'shareCreature', 'deleteOwnCreature', 'createNote', 'updateNote', 'pinNote', 'deleteNote', 'restoreNote'] as const) {
    actions[key].mockResolvedValue(undefined);
  }
  actions.saveCreature.mockImplementation((_uid, _input, edited) => ({ id: edited?.id ?? 'new1', committed: Promise.resolve() }));
  actions.saveOwnCreature.mockImplementation((_id, _input, edited) => ({ id: edited?.id ?? 'new1', committed: Promise.resolve() }));
  actions.findShown.mockResolvedValue([]);
  let noteIds = 0;
  actions.newNoteId.mockImplementation(() => `new${++noteIds}`);
  auth.sendSignInLink.mockReset().mockResolvedValue();
  auth.isSignInLink.mockReset().mockReturnValue(false);
  auth.completeLinkSignIn.mockReset().mockResolvedValue();
  auth.storedSignInEmail.mockReset().mockReturnValue(null);
  auth.storedSentAt.mockReset().mockReturnValue(null);
  auth.signInWithGoogleIdToken.mockReset().mockResolvedValue();
  auth.createProfile.mockReset().mockResolvedValue();
  auth.hasUnsentWrites.mockReset().mockResolvedValue(false);
  auth.signOutAndForget.mockReset().mockResolvedValue();
  auth.switchAccountWithLink.mockReset().mockResolvedValue();
  reload.reloadPage.mockReset();
  reload.openPage.mockReset();
  gis.credential = null;
  gis.load.mockReset().mockResolvedValue({});
}

/** Error shaped like FirebaseError (code is what the app reads). */
export function fbError(code: string) {
  return Object.assign(new Error(code), { code, name: 'FirebaseError' });
}
