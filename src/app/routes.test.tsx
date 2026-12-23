import { screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { hideLanding, isLandingShown, showLanding } from '../landing/show';
import { renderApp, setStandalone, signedIn, signedOut } from '../test/session';

describe('routes of 0.1 screens (signed in)', () => {
  it.each([
    ['/campaigns', 'Кампанії'],
    ['/characters', 'Персонажі'],
    ['/campaigns/new', 'Нова кампанія'],
    ['/characters/new', 'Новий персонаж'],
    ['/characters/restore', 'Відновити з файлу'],
    ['/characters/c1', 'Лист персонажа'],
    ['/campaigns/k1/characters/c1', 'Лист персонажа'],
    ['/campaigns/k1/settings', 'Налаштування'],
    ['/campaigns/k1/players', 'Гравці кампанії'],
    ['/campaigns/k1/players/add', 'Додати персонажа'],
    ['/profile', 'Профіль'],
    ['/profile/how-to', 'Як користуватися'],
  ])('ROUTE: %s shows «%s»', (path, title) => {
    renderApp(signedIn(), [path]);
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
  });

  it('ROUTE-HOME: / redirects to /characters («Персонажі» is the first tab)', () => {
    const { router } = renderApp(signedIn(), ['/']);
    expect(router.state.location.pathname).toBe('/characters');
    expect(screen.getByRole('heading', { level: 1, name: 'Персонажі' })).toBeInTheDocument();
  });

  it('ROUTE-404: unknown address shows not-found with a link home', () => {
    renderApp(signedOut, ['/nope']);
    expect(screen.getByRole('heading', { level: 1, name: 'Сторінку не знайдено' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'На головний екран' })).toHaveAttribute('href', '/');
  });
});

describe('session guard', () => {
  it('AU-11: without sign-in a deep link goes to /login', () => {
    const { router } = renderApp(signedOut, ['/characters/x']);
    expect(router.state.location.pathname).toBe('/login');
    expect(screen.getByRole('heading', { level: 1, name: 'Поклик Підземелля' })).toBeInTheDocument();
  });

  it('AU-11a: after sign-in the user returns to the requested address', () => {
    const { router, setSession } = renderApp(signedOut, ['/campaigns/k1']);
    expect(router.state.location.pathname).toBe('/login');
    setSession(signedIn());
    expect(router.state.location.pathname).toBe('/campaigns/k1');
  });

  it('PW-05: signed in, the profile not created yet: a skeleton, no question about the name', () => {
    const { router, setSession } = renderApp(signedIn({ status: 'missing' }), ['/characters']);
    expect(router.state.location.pathname).toBe('/characters');
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    setSession(signedIn());
    expect(screen.getByRole('heading', { level: 1, name: 'Персонажі' })).toBeInTheDocument();
  });

  it('PW-12: the old address /login/name opens the sign-in screen', () => {
    const { router } = renderApp(signedOut, ['/login/name']);
    expect(router.state.location.pathname).toBe('/login');
    expect(screen.getByRole('button', { name: 'Увійти' })).toBeInTheDocument();
  });

  it('AU-10a: profile not cached and no server answer (offline) lets the user in', () => {
    renderApp(signedIn({ status: 'unknown' }), ['/characters']);
    expect(screen.getByRole('heading', { level: 1, name: 'Персонажі' })).toBeInTheDocument();
  });

  it('SES-1: while the session loads a skeleton is shown, not the login screen', () => {
    const { router } = renderApp({ status: 'loading' }, ['/characters']);
    expect(router.state.location.pathname).toBe('/characters');
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
  });

  it('SES-2: signed-in user opening /login goes home', () => {
    const { router } = renderApp(signedIn(), ['/login']);
    expect(router.state.location.pathname).toBe('/characters');
  });
});

describe('`/` (0.10, decision 206)', () => {
  afterEach(() => {
    setStandalone(false);
    hideLanding();
  });

  it('LP-01: a browser, signed out: the landing, with its title', async () => {
    const { router } = renderApp(signedOut, ['/']);
    expect(router.state.location.pathname).toBe('/');
    await waitFor(() => expect(isLandingShown()).toBe(true));
    expect(document.title).toBe('Лист персонажа для НРІ онлайн — Поклик Підземелля');
  });

  it('LP-02: the session is loading: a skeleton, no landing; signed in: «Персонажі»', () => {
    const { router, setSession } = renderApp({ status: 'loading' }, ['/']);
    expect(isLandingShown()).toBe(false);
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    setSession(signedIn());
    expect(router.state.location.pathname).toBe('/characters');
    expect(isLandingShown()).toBe(false);
    expect(document.title).toBe('Поклик Підземелля');
  });

  it('a marker without a session: loading, then the landing', async () => {
    const { setSession } = renderApp({ status: 'loading' }, ['/']);
    expect(isLandingShown()).toBe(false);
    setSession(signedOut);
    await waitFor(() => expect(isLandingShown()).toBe(true));
  });

  it('chosen by index.html: stays while the session loads, goes when the person turns out to be signed in', async () => {
    showLanding();
    await waitFor(() => expect(isLandingShown()).toBe(true));
    const { router, setSession } = renderApp({ status: 'loading' }, ['/']);
    expect(isLandingShown()).toBe(true);
    setSession(signedIn());
    expect(isLandingShown()).toBe(false);
    expect(router.state.location.pathname).toBe('/characters');
  });

  it('LP-04: an installed app, signed out: the sign-in screen', () => {
    setStandalone(true);
    const { router } = renderApp(signedOut, ['/']);
    expect(router.state.location.pathname).toBe('/login');
    expect(isLandingShown()).toBe(false);
  });

  it('LP-16: «Увійти й узяти» leads through sign-in to «Готові персонажі» with this one marked', () => {
    const { router, setSession } = renderApp(signedOut, ['/login?hero=aeliria']);
    expect(router.state.location).toMatchObject({ pathname: '/login', search: '' });
    setSession(signedIn());
    expect(router.state.location).toMatchObject({ pathname: '/characters/ready', search: '?hero=aeliria' });
  });

  it('an unknown name in `?hero=` is ignored', () => {
    const { router, setSession } = renderApp(signedOut, ['/login?hero=https://example.com']);
    setSession(signedIn());
    expect(router.state.location.pathname).toBe('/characters');
  });
});
