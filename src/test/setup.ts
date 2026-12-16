import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { resetMocks } from './mocks';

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

vi.mock('../data/config', () => ({
  googleClientId: 'test-client-id',
  useEmulators: false,
  firebaseConfig: {},
}));

beforeEach(() => {
  resetMocks();
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => true });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});
