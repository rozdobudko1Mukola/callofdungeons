import { render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { routes } from './routes';

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

describe('routes of 0.1 screens', () => {
  it.each([
    ['/login', 'Вхід'],
    ['/login/name', 'Як вас звати?'],
    ['/campaigns', 'Кампанії'],
    ['/characters', 'Персонажі'],
    ['/campaigns/new', 'Нова кампанія'],
    ['/characters/new', 'Новий персонаж'],
    ['/characters/restore', 'Відновити з файлу'],
    ['/characters/c1', 'Лист персонажа'],
    ['/campaigns/k1', 'Дашборд майстра'],
    ['/campaigns/k1/characters/c1', 'Лист персонажа (лише читання)'],
    ['/campaigns/k1/settings', 'Налаштування'],
    ['/campaigns/k1/players', 'Гравці кампанії'],
    ['/campaigns/k1/players/add', 'Додати персонажа'],
    ['/profile', 'Профіль'],
  ])('ROUTE: %s shows «%s»', (path, title) => {
    renderAt(path);
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
  });

  it('ROUTE-HOME: / redirects to /characters («Персонажі» is the first tab)', () => {
    const router = renderAt('/');
    expect(router.state.location.pathname).toBe('/characters');
    expect(screen.getByRole('heading', { level: 1, name: 'Персонажі' })).toBeInTheDocument();
  });

  it('ROUTE-404: unknown address shows not-found with a link home', () => {
    renderAt('/nope');
    expect(screen.getByRole('heading', { level: 1, name: 'Сторінку не знайдено' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'На головний екран' })).toHaveAttribute('href', '/');
  });
});
