import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { reportFailure } from '../../data/syncFailures';
import { data, ready } from '../../test/mocks';
import { renderApp, setOnline, setViewport, signedIn } from '../../test/session';

const t0 = new Date('2026-12-16T18:00:00Z');
const member = (over: object) => ({
  id: 'x',
  campaignId: 'k1',
  uid: 'u1',
  role: 'player',
  displayName: 'Мукола',
  characterId: null,
  joinedAt: t0,
  lastSeenAt: null,
  ...over,
});
const campaign = (id: string, name: string) => ready({ id, name, masterUid: 'u1', settings: {}, createdAt: t0 });

function seed() {
  data.myMemberships = ready([
    member({ id: 'k1_u1', campaignId: 'k1', role: 'master' }),
    member({ id: 'k2_u1', campaignId: 'k2', characterId: 'c1', joinedAt: new Date('2026-12-10') }),
  ]);
  data.campaigns.k1 = campaign('k1', 'Загублені копальні');
  data.campaigns.k2 = campaign('k2', 'Тіні Ейрдейлу');
  data.characters.c1 = ready({ id: 'c1', name: 'Арін', className: 'Паладин', level: 3, race: 'людина', campaignId: 'k2' });
  const now = Date.now();
  data.members.k1 = ready([
    member({ id: 'k1_u1', role: 'master', uid: 'u1' }),
    member({ id: 'k1_a', uid: 'a', lastSeenAt: new Date(now - 30_000) }),
    member({ id: 'k1_b', uid: 'b', lastSeenAt: new Date(now - 60_000) }),
    member({ id: 'k1_c', uid: 'c', lastSeenAt: new Date(now - 10 * 60_000) }),
  ]);
}

describe('16 «Кампанії»', () => {
  it('HOME-1: master card with players and online, player card with own character', () => {
    seed();
    renderApp(signedIn(), ['/campaigns']);
    const master = screen.getByRole('link', { name: /Загублені копальні, Майстер/ });
    expect(master).toHaveAttribute('href', '/campaigns/k1');
    expect(within(master).getByText('3 гравці')).toBeInTheDocument();
    expect(within(master).getByText('2 онлайн')).toBeInTheDocument();
    const player = screen.getByRole('link', { name: /Тіні Ейрдейлу, Гравець/ });
    expect(player).toHaveAttribute('href', '/characters/c1');
    expect(within(player).getByText('Ваш персонаж: Арін, Паладин рів. 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Створити кампанію' })).toBeEnabled();
  });

  it('HOME-2: empty list shows the empty state with the vault and one action', () => {
    data.myMemberships = ready([]);
    renderApp(signedIn(), ['/campaigns']);
    expect(screen.getByRole('heading', { name: 'Кампаній ще немає' })).toBeInTheDocument();
    expect(screen.getByText('Створіть свою або дайте майстру код персонажа (меню листа ≡)')).toBeInTheDocument();
    expect(screen.getByTestId('ornament-empty-vault')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getAllByRole('button', { name: 'Створити кампанію' })).toHaveLength(1);
  });

  it('HOME-3: loading shows the card skeleton, the action is disabled', () => {
    renderApp(signedIn(), ['/campaigns']);
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Створити кампанію' })).toBeDisabled();
  });

  it('HOME-4: offline with a copy: list and strip, no error screen', () => {
    seed();
    localStorage.setItem('cod.membersSyncedAt.k1', String(Date.now() - 15 * 60_000));
    data.myMemberships = { ...data.myMemberships, fromCache: true };
    setOnline(false);
    renderApp(signedIn(), ['/campaigns']);
    expect(screen.getByText('Немає мережі.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Загублені копальні/ })).toBeInTheDocument();
    expect(screen.queryByText('Не вдалося завантажити кампанії.')).not.toBeInTheDocument();
    // Last known count as of the last sync of this device.
    expect(screen.getByText(/онлайн, 15 хв тому/)).toBeInTheDocument();
  });

  it('HOME-5: offline without a copy: full-screen error; «Ще раз» re-subscribes', async () => {
    data.myMemberships = ready([], { fromCache: true });
    setOnline(false);
    renderApp(signedIn(), ['/campaigns']);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Не вдалося завантажити кампанії. На цьому пристрої ще нічого не збережено. Перевірте інтернет і спробуйте ще раз',
    );
    data.myMemberships = ready([]);
    setOnline(true);
    await userEvent.click(screen.getByRole('button', { name: 'Ще раз' }));
    expect(screen.getByRole('heading', { name: 'Кампаній ще немає' })).toBeInTheDocument();
  });

  it('HOME-6: server silent with a copy: list and strip with «Ще раз»', () => {
    vi.useFakeTimers();
    try {
      seed();
      localStorage.setItem('cod.synced.memberships:u1', '1');
      data.myMemberships = { ...data.myMemberships, fromCache: true };
      renderApp(signedIn(), ['/campaigns']);
      expect(screen.queryByText('Сервер не відповідає.')).not.toBeInTheDocument();
      act(() => vi.advanceTimersByTime(10_000));
      expect(screen.getByText('Сервер не відповідає.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Ще раз' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Загублені копальні/ })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('HOME-7: 60-character name stays one line, screen readers get it whole', () => {
    seed();
    const long = 'К'.repeat(60);
    data.campaigns.k1 = campaign('k1', long);
    renderApp(signedIn(), ['/campaigns']);
    const card = screen.getByRole('link', { name: new RegExp(`^${long}, Майстер`) });
    expect(within(card).getByText(long)).toBeInTheDocument();
  });

  it('20C: refused campaign is reported above the list', () => {
    seed();
    renderApp(signedIn(), ['/campaigns']);
    act(() => reportFailure('campaign', 'Загублені копальні'));
    expect(screen.getByRole('alert')).toHaveTextContent('Кампанію «Загублені копальні» не вдалося зберегти на сервері');
  });

  it('HOME-8: «Створити кампанію» opens the form; profile circle shows the first letter', async () => {
    seed();
    const { router } = renderApp(signedIn(), ['/campaigns']);
    expect(screen.getByRole('link', { name: 'Профіль' })).toHaveTextContent('М');
    await userEvent.click(screen.getByRole('button', { name: 'Створити кампанію' }));
    expect(router.state.location.pathname).toBe('/campaigns/new');
  });
});

describe('0.4 home screen on tablet and desktop (171, 177)', () => {
  it('HL-01 / tablet 820 / campaigns / grid, the same cards in the same order; buttons in the header', () => {
    setViewport(820);
    seed();
    renderApp(signedIn(), ['/campaigns']);
    const main = screen.getByRole('main');
    expect(main.className).toContain('grid');
    expect(within(main).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/campaigns/k1', '/characters/c1']);
    expect(within(screen.getByRole('banner')).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Відновити кампанію з файлу',
      'Створити кампанію',
    ]);
  });

  it('HL-05 / desktop, offline with a copy / — / list, offline strip, no error screen', () => {
    setViewport(1440);
    seed();
    data.myMemberships = { ...data.myMemberships, fromCache: true };
    setOnline(false);
    renderApp(signedIn(), ['/campaigns']);
    expect(screen.getByText('Немає мережі.')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Загублені копальні|Тіні Ейрдейлу/ })).toHaveLength(2);
    expect(screen.queryByText('Не вдалося завантажити кампанії.')).not.toBeInTheDocument();
  });

  it('desktop loading / — / six card skeletons in the grid, the header button disabled', () => {
    setViewport(1440);
    renderApp(signedIn(), ['/campaigns']);
    expect(screen.getByRole('main').className).toContain('grid');
    expect(screen.getByRole('status').querySelectorAll('[aria-hidden="true"]')).toHaveLength(6);
    expect(within(screen.getByRole('banner')).getByRole('button', { name: 'Створити кампанію' })).toBeDisabled();
  });
});
