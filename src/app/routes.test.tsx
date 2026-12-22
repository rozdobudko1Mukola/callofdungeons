import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp, signedIn, signedOut } from '../test/session';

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
