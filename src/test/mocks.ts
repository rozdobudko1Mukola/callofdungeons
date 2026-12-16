// Module mocks shared by screen tests: no Firebase SDK, no Google script.
import { vi } from 'vitest';

export const auth = {
  sendSignInLink: vi.fn<(email: string) => Promise<void>>(),
  isSignInLink: vi.fn<(url: string) => boolean>(),
  completeLinkSignIn: vi.fn<(url: string, email: string, typed: boolean) => Promise<void>>(),
  storedSignInEmail: vi.fn<() => string | null>(),
  signInWithGoogleIdToken: vi.fn<(token: string) => Promise<void>>(),
  createProfile: vi.fn<(uid: string, email: string, name: string) => Promise<void>>(),
};

export const gis = {
  load: vi.fn<() => Promise<unknown>>(),
  /** Set by the fake renderButton: simulate a credential from Google. */
  credential: null as null | ((token: string) => void),
};

export function resetMocks() {
  auth.sendSignInLink.mockReset().mockResolvedValue();
  auth.isSignInLink.mockReset().mockReturnValue(false);
  auth.completeLinkSignIn.mockReset().mockResolvedValue();
  auth.storedSignInEmail.mockReset().mockReturnValue(null);
  auth.signInWithGoogleIdToken.mockReset().mockResolvedValue();
  auth.createProfile.mockReset().mockResolvedValue();
  gis.credential = null;
  gis.load.mockReset().mockResolvedValue({});
}

/** Error shaped like FirebaseError (code is what the app reads). */
export function fbError(code: string) {
  return Object.assign(new Error(code), { code, name: 'FirebaseError' });
}
