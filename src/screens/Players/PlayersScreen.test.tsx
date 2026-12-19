import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { actions, data, push, ready } from '../../test/mocks';
import { renderApp, setOnline, signedIn } from '../../test/session';

const NOW = new Date(2026, 11, 17, 21, 5).getTime();

const member = (id: string, characterId: string, over: object = {}) => ({
  id: `k1_${id}`,
  campaignId: 'k1',
  uid: id,
  role: 'player',
  displayName: `Гравець ${id}`,
  characterId,
  joinedAt: new Date(NOW - 60_000),
  lastSeenAt: new Date(NOW - 30_000),
  ...over,
});

const character = (id: string, name: string, over: object = {}) => ({
  id,
  ownerUid: 'p',
  characterCode: `CODE${id.toUpperCase()}`,
  campaignId: 'k1',
  unlinkReason: null,
  name,
  className: 'Паладин',
  level: 3,
  race: '',
  summary: { hp: 24, hpMax: 31, ac: 16, passivePerception: 13, initiativeBonus: 2 },
  lastChangedAt: null,
  createdAt: null,
  ...over,
});

const master = { id: 'k1_u1', campaignId: 'k1', uid: 'u1', role: 'master', displayName: 'Мукола', characterId: null, joinedAt: null, lastSeenAt: null };

function setup(members: object[], characters: object[], meta: Partial<{ fromCache: boolean }> = {}) {
  data.campaigns.k1 = ready({ id: 'k1', name: 'Загублені копальні', masterUid: 'u1', settings: {} }, meta);
  data.members.k1 = ready([master, ...members], meta);
  data.campaignCharacters.k1 = ready(characters, meta);
}

function two() {
  setup(
    [
      member('p1', 'c1', { displayName: 'Олег', joinedAt: new Date(NOW - 3_600_000) }),
      member('p2', 'c2', { displayName: 'Ігор', lastSeenAt: new Date(NOW - 24 * 60_000) }),
    ],
    [character('c1', 'Арін'), character('c2', 'Тарн', { className: 'Жрець' })],
  );
}

const URL = '/campaigns/k1/players';

describe('10 «Гравці кампанії»', () => {
  afterEach(() => {
    vi.useRealTimers();
  });
  const fakeNow = () => vi.useFakeTimers({ shouldAdvanceTime: true, now: NOW });

  it('PLR-1: header, newest first, rows with status, no bottom menu; a tap on a row opens nothing', async () => {
    fakeNow();
    two();
    const { router } = renderApp(signedIn(), [URL]);
    expect(screen.getByRole('heading', { level: 1, name: 'Гравці кампанії' })).toBeInTheDocument();
    expect(screen.getByText('2 гравці')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Меню кампанії' })).not.toBeInTheDocument();
    const rows = screen.getAllByRole('listitem');
    expect(rows[0]).toHaveAccessibleName('Тарн, Жрець рів. 3, гравець Ігор, не в мережі, останній стан о 20:41');
    expect(rows[1]).toHaveAccessibleName('Арін, Паладин рів. 3, гравець Олег, онлайн');
    expect(within(rows[0]!).getByText('20:41 ·')).toBeInTheDocument();
    expect(rows[0]!.className).toContain('off');
    expect(within(rows[1]!).getByText('Паладин рів. 3 · гравець Олег')).toBeInTheDocument();
    await userEvent.click(within(rows[1]!).getByText('Арін'));
    expect(router.state.location.pathname).toBe(URL);
    await userEvent.click(screen.getByRole('link', { name: 'До налаштувань' }));
    expect(router.state.location.pathname).toBe('/campaigns/k1/settings');
  });

  it('PLR-2: «Прибрати» asks first; «Скасувати» changes nothing; «Прибрати» removes in one batch', async () => {
    two();
    renderApp(signedIn(), [URL]);
    await userEvent.click(screen.getByRole('button', { name: 'Прибрати Тарн з кампанії' }));
    let sheet = screen.getByRole('dialog', { name: 'Прибрати Тарн з кампанії?' });
    expect(within(sheet).getByText(/Персонаж лишиться в гравця/)).toHaveTextContent('Персонаж лишиться в гравця Ігор без кампанії');
    expect(within(sheet).getByText('Ви більше не бачитимете його лист')).toBeInTheDocument();
    expect(within(sheet).getByText('Накладені стани буде скинуто')).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Скасувати' })).toHaveFocus();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Скасувати' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(actions.removePlayer).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Прибрати Тарн з кампанії' }));
    sheet = screen.getByRole('dialog');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Прибрати' }));
    expect(actions.removePlayer).toHaveBeenCalledWith({ campaignId: 'k1', uid: 'p2', characterId: 'c2', characterCode: 'CODEC2' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('PLR-3: a refused removal is not silent', async () => {
    two();
    actions.removePlayer.mockRejectedValueOnce(new Error('permission-denied'));
    renderApp(signedIn(), [URL]);
    await userEvent.click(screen.getByRole('button', { name: 'Прибрати Арін з кампанії' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Прибрати' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Не вдалося прибрати гравця. Спробуйте ще раз');
  });

  it('PLR-4: the row goes away elsewhere while the sheet is open: the sheet closes', async () => {
    two();
    renderApp(signedIn(), [URL]);
    await userEvent.click(screen.getByRole('button', { name: 'Прибрати Тарн з кампанії' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    act(() => {
      data.members.k1 = ready([master, member('p1', 'c1', { displayName: 'Олег' })]);
      push();
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('1 гравець')).toBeInTheDocument();
  });

  it('PLR-5: offline: strip, add and remove disabled with the reason; rows grey', async () => {
    setOnline(false);
    setup([member('p1', 'c1')], [character('c1', 'Арін')], { fromCache: true });
    renderApp(signedIn(), [URL]);
    expect(screen.getByText("Додати й прибрати гравців можна, коли з'явиться інтернет")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Додати персонажа за кодом' })).toBeDisabled();
    const remove = screen.getByRole('button', { name: 'Прибрати Арін з кампанії' });
    expect(remove).toBeDisabled();
    await userEvent.click(remove);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Додавання й прибирання потребують інтернету')).toBeInTheDocument();
    expect(screen.getByRole('listitem').className).toContain('off');
  });

  it('PLR-6: the network drops with the sheet open: «Прибрати» is disabled', async () => {
    two();
    renderApp(signedIn(), [URL]);
    await userEvent.click(screen.getByRole('button', { name: 'Прибрати Тарн з кампанії' }));
    act(() => setOnline(false));
    const confirm = within(screen.getByRole('dialog')).getByRole('button', { name: 'Прибрати' });
    expect(confirm).toBeDisabled();
    await userEvent.click(confirm);
    expect(actions.removePlayer).not.toHaveBeenCalled();
  });

  it('PLR-7: empty: the hint about the code and «Додати персонажа за кодом»', async () => {
    setup([], []);
    const { router } = renderApp(signedIn(), [URL]);
    expect(screen.getByText('0 гравців')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Гравців ще немає' })).toBeInTheDocument();
    expect(screen.getByText('Попросіть у гравця код персонажа: він у меню листа ≡ → «Код персонажа»')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Додати персонажа за кодом' }));
    expect(router.state.location.pathname).toBe('/campaigns/k1/players/add');
  });

  it('PLR-8: loading skeleton with the add button; no copy offline: error, «До налаштувань»', async () => {
    data.campaigns.k1 = ready({ id: 'k1', name: 'К', settings: {} });
    const first = renderApp(signedIn(), [URL]);
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Завантаження гравців')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Додати персонажа за кодом' })).toBeInTheDocument();
    first.unmount();

    setOnline(false);
    const { router } = renderApp(signedIn(), [URL]);
    expect(screen.getByRole('alert')).toHaveTextContent('Не вдалося завантажити гравців');
    expect(screen.getByText('На пристрої немає збереженої копії, а сервер не відповідає')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Спробувати ще раз' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'До налаштувань' }));
    expect(router.state.location.pathname).toBe('/campaigns/k1/settings');
  });

  const restored = (names: string[]) =>
    localStorage.setItem('cod.restoredRoster.k1', JSON.stringify({ names, matched: [], dashboardShown: true, closed: false }));
  const hint = () => screen.queryByText(/^У копії були:/);

  it('HC-01 / HC-02 / HC-03: the hint above the list until every name is matched; also after reopening', async () => {
    setup([], []);
    restored(['Арін', 'Лілея']);
    const view = renderApp(signedIn(), [URL]);
    expect(screen.getByText('У копії були: Арін, Лілея.')).toBeInTheDocument();
    expect(screen.getByText('Додайте їх знову за кодами персонажів')).toBeInTheDocument();
    // «арін» is added by code (letter case ignored).
    act(() => {
      setup([member('p1', 'c1')], [character('c1', 'арін')]);
      push();
    });
    expect(screen.getByText('У копії були: Лілея.')).toBeInTheDocument();
    act(() => {
      setup([member('p1', 'c1'), member('p2', 'c2')], [character('c1', 'арін'), character('c2', 'Лілея')]);
      push();
    });
    expect(hint()).toBeNull();
    view.unmount();
    renderApp(signedIn(), [URL]);
    expect(hint()).toBeNull();
    expect(localStorage.getItem('cod.restoredRoster.k1')).toBeNull();
  });

  it('HC-06: ✕ «Закрити підказку» hides it at once, no confirmation; it does not come back', async () => {
    setup([], []);
    restored(['Арін', 'Лілея']);
    const view = renderApp(signedIn(), [URL]);
    await userEvent.click(screen.getByRole('button', { name: 'Закрити підказку' }));
    expect(hint()).toBeNull();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    view.unmount();
    renderApp(signedIn(), [URL]);
    expect(hint()).toBeNull();
  });

  it('HC-07: offline — the hint is shown on the cached roster, «Додати» disabled', () => {
    setOnline(false);
    setup([], [], { fromCache: true });
    restored(['Арін']);
    renderApp(signedIn(), [URL]);
    expect(screen.getByText('У копії були: Арін.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Додати персонажа за кодом/ })).toBeDisabled();
  });

  it('HC-09: removing a matched player does not bring the name back', () => {
    setup([member('p1', 'c1')], [character('c1', 'Арін')]);
    restored(['Арін', 'Лілея']);
    renderApp(signedIn(), [URL]);
    expect(screen.getByText('У копії були: Лілея.')).toBeInTheDocument();
    act(() => {
      setup([], []);
      push();
    });
    expect(screen.getByText('У копії були: Лілея.')).toBeInTheDocument();
  });

  it('HC-04 / HC-05: no list on this device (another device, after «Вийти») — no hint, no error', () => {
    two();
    renderApp(signedIn(), [URL]);
    expect(hint()).toBeNull();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
