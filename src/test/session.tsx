// Test helpers: a fake session and the network switch.
import { render } from '@testing-library/react';
import { RouterProvider, createMemoryRouter, type InitialEntry } from 'react-router';
import { routes } from '../app/routes';
import { SessionContext, type ProfileState, type Session } from '../data/session';

export const signedOut: Session = { status: 'signedOut' };

export function signedIn(profile: ProfileState = { status: 'ready', profile: { displayName: 'Мукола', email: 'm@example.com' } }): Session {
  return { status: 'signedIn', user: { uid: 'u1', email: 'm@example.com', providerName: null }, profile };
}

export function renderApp(session: Session, entries: InitialEntry[] = ['/']) {
  const router = createMemoryRouter(routes, { initialEntries: entries });
  const view = render(
    <SessionContext.Provider value={session}>
      <RouterProvider router={router} />
    </SessionContext.Provider>,
  );
  const setSession = (next: Session) =>
    view.rerender(
      <SessionContext.Provider value={next}>
        <RouterProvider router={router} />
      </SessionContext.Provider>,
    );
  return { router, setSession, ...view };
}

export function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => value });
  window.dispatchEvent(new Event(value ? 'online' : 'offline'));
}
