// Test helpers: a fake session and the network switch.
import { render } from '@testing-library/react';
import { RouterProvider, createMemoryRouter, type InitialEntry } from 'react-router';
import { routes } from '../app/routes';
import { ScreenReporter } from '../app/ScreenReporter';
import { SessionContext, type ProfileState, type Session } from '../data/session';

export const signedOut: Session = { status: 'signedOut' };

export function signedIn(profile: ProfileState = { status: 'ready', profile: { displayName: 'Мукола', email: 'm@example.com' } }): Session {
  return { status: 'signedIn', user: { uid: 'u1', email: 'm@example.com', providerName: null, method: 'email' }, profile };
}

export function renderApp(session: Session, entries: InitialEntry[] = ['/']) {
  const router = createMemoryRouter(routes, { initialEntries: entries });
  const view = render(
    <SessionContext.Provider value={session}>
      <ScreenReporter router={router} />
      <RouterProvider router={router} />
    </SessionContext.Provider>,
  );
  const setSession = (next: Session) =>
    view.rerender(
      <SessionContext.Provider value={next}>
        <ScreenReporter router={router} />
        <RouterProvider router={router} />
      </SessionContext.Provider>,
    );
  return { router, setSession, ...view };
}

let viewportWidth = 390;
let viewportHover = false;
const viewportListeners = new Set<() => void>();

/**
 * Screen width for `matchMedia` (jsdom answers media queries for a 1024 px
 * window). Unit tests start on a 390 px phone; a tablet test sets 1180 or 820.
 */
export function setViewport(width: number, { hover = false }: { hover?: boolean } = {}) {
  viewportWidth = width;
  viewportHover = hover;
  for (const l of viewportListeners) l();
}

export function installViewport() {
  viewportWidth = 390;
  viewportHover = false;
  window.matchMedia = (query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    return {
      media: query,
      get matches() {
        // A desktop (decision 108) is a wide window on a device with hover.
        if (/\(hover:\s*hover\)/.test(query) && !viewportHover) return false;
        return min ? viewportWidth >= Number(min[1]) : false;
      },
      onchange: null,
      addEventListener: (_: string, l: () => void) => viewportListeners.add(l),
      removeEventListener: (_: string, l: () => void) => viewportListeners.delete(l),
      addListener: (l: () => void) => viewportListeners.add(l),
      removeListener: (l: () => void) => viewportListeners.delete(l),
      dispatchEvent: () => true,
    } as unknown as MediaQueryList;
  };
}

/** Opened from the home screen, as iOS says it. */
export function setStandalone(value: boolean) {
  Object.defineProperty(window.navigator, 'standalone', { configurable: true, get: () => value });
}

export function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => value });
  window.dispatchEvent(new Event(value ? 'online' : 'offline'));
}
