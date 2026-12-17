// Google Identity Services (GIS) button: Google draws it, we pass the ID token
// to Firebase (spec розд. 17, v22). Dark theme; the text follows the browser
// language, so no locale is set.

import { useEmulators } from './config';

const GIS_SRC = 'https://accounts.google.com/gsi/client';

type CredentialResponse = { credential?: string };

type GoogleAccountsId = {
  initialize(options: {
    client_id: string;
    callback: (response: CredentialResponse) => void;
    ux_mode?: 'popup' | 'redirect';
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }): void;
  renderButton(
    parent: HTMLElement,
    options: {
      type?: 'standard' | 'icon';
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      logo_alignment?: 'left' | 'center';
      width?: number;
      click_listener?: () => void;
    },
  ): void;
};

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleAccountsId } };
  }
}

let loading: Promise<GoogleAccountsId> | null = null;

/** Loads the GIS script once. Rejects if it is blocked or the network fails. */
export function loadGoogleIdentity(): Promise<GoogleAccountsId> {
  const ready = window.google?.accounts?.id;
  if (ready) return Promise.resolve(ready);
  if (loading) return loading;
  // Emulator builds never load Google's script: e2e tests that need the
  // button inject a fake `window.google` before the page starts.
  if (useEmulators) return Promise.reject(new Error('GIS is not loaded with the emulators'));
  loading = new Promise<GoogleAccountsId>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GIS_SRC;
    script.async = true;
    script.onload = () => {
      const id = window.google?.accounts?.id;
      if (id) resolve(id);
      else reject(new Error('GIS loaded without google.accounts.id'));
    };
    script.onerror = () => reject(new Error('GIS failed to load'));
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    loading = null; // allow a retry later (e.g. after the network returns)
    throw error;
  });
  return loading;
}

export type GoogleButtonHandlers = {
  onCredential: (idToken: string) => void;
  onClick: () => void;
};

/** Renders the Google button into `parent` (max width 400 px by GIS). */
export function renderGoogleButton(
  gis: GoogleAccountsId,
  parent: HTMLElement,
  clientId: string,
  handlers: GoogleButtonHandlers,
): void {
  gis.initialize({
    client_id: clientId,
    ux_mode: 'popup',
    auto_select: false,
    callback: (response) => {
      if (response.credential) handlers.onCredential(response.credential);
    },
  });
  // `parent` may still be hidden (width 0) while the button is drawn: measure
  // the visible area around it.
  const available = parent.clientWidth || parent.parentElement?.clientWidth || 320;
  const width = Math.min(400, Math.max(200, Math.floor(available)));
  parent.replaceChildren();
  gis.renderButton(parent, {
    type: 'standard',
    theme: 'filled_black',
    size: 'large',
    text: 'signin_with',
    shape: 'rectangular',
    logo_alignment: 'center',
    width,
    click_listener: handlers.onClick,
  });
}
