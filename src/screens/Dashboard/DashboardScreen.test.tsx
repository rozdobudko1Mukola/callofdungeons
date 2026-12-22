import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { actions, data, push, ready } from '../../test/mocks';
import { renderApp, setOnline, setViewport, signedIn } from '../../test/session';
import { fireEvent } from '@testing-library/react';

const NOW = new Date(2026, 11, 17, 21, 5).getTime();

const member = (id: string, characterId: string, over: object = {}) => ({
  id: `k1_${id}`,
  campaignId: 'k1',
  uid: id,
  role: 'player',
  displayName: id,
  characterId,
  joinedAt: new Date(NOW - 60_000),
  lastSeenAt: new Date(NOW - 30_000),
  ...over,
});

const character = (id: string, name: string, over: object = {}) => ({
  id,
  ownerUid: 'p',
  characterCode: 'N4RXK7QM',
  campaignId: 'k1',
  unlinkReason: null,
  name,
  className: 'Паладин',
  level: 3,
  race: '',
  summary: { hp: 24, hpMax: 31, ac: 16, passivePerception: 13, initiativeBonus: 2 },
  lastChangedAt: new Date(NOW - 600_000),
  createdAt: null,
  ...over,
});

const master = {
  id: 'k1_u1',
  campaignId: 'k1',
  uid: 'u1',
  role: 'master',
  displayName: 'Мукола',
  characterId: null,
  joinedAt: null,
  lastSeenAt: null,
};

function setup(members: object[], characters: object[], meta: Partial<{ fromCache: boolean; pending: boolean }> = {}) {
  data.campaigns.k1 = ready({ id: 'k1', name: 'Загублені копальні', masterUid: 'u1', settings: {} }, meta);
  data.members.k1 = ready([master, ...members], meta);
  data.campaignCharacters.k1 = ready(characters, meta);
}

describe('3 «Дашборд майстра»', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function fakeNow() {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: NOW });
  }

  it('DASH-1: header, cards newest first, HP bar, values, online dot; card opens the read-only sheet', () => {
    fakeNow();
    setup(
      [
        member('p1', 'c1', { joinedAt: new Date(NOW - 3_600_000) }),
        member('p2', 'c2', { joinedAt: new Date(NOW - 60_000), lastSeenAt: new Date(NOW - 3_600_000 * 0.4) }),
      ],
      [
        character('c1', 'Арін'),
        character('c2', 'Тарн', { className: 'Жрець', summary: { hp: 21, hpMax: 35, ac: 17, passivePerception: 14 } }),
      ],
    );
    renderApp(signedIn(), ['/campaigns/k1']);
    expect(screen.getByRole('heading', { level: 1, name: 'Загублені копальні' })).toBeInTheDocument();
    expect(screen.getByText('Майстер · 2 гравці, 1 онлайн')).toBeInTheDocument();
    const cards = screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/campaigns/k1/characters/'));
    expect(cards.map((c) => c.getAttribute('href'))).toEqual(['/campaigns/k1/characters/c2', '/campaigns/k1/characters/c1']);
    const arin = cards[1]!;
    expect(arin).toHaveAccessibleName(/^Арін, Паладин рів\. 3, онлайн, ХП 24 \/ 31, КЗ 16, Пас\. уваж\. 13, Швидкість —$/);
    expect(within(arin).getByRole('img', { name: 'ХП 77%' })).toBeInTheDocument();
    // Тарн was seen 24 min ago: grey with the time.
    expect(cards[0]).toHaveAccessibleName(/^Тарн, Жрець рів\. 3, не в мережі, останній стан о 20:41/);
    expect(cards[0]!.className).toContain('off');
    expect(within(cards[0]!).getByText('20:41')).toBeInTheDocument();
  });

  it('SPD-06, 09: speed with the campaign unit; not filled in is «—»', () => {
    const speed = (v: number) => ({ summary: { hp: 24, hpMax: 31, ac: 16, passivePerception: 13, initiativeBonus: 2, speed: v } });
    setup([member('p1', 'c1'), member('p2', 'c2')], [character('c1', 'Арін', speed(7.5)), character('c2', 'Тарн')]);
    data.campaigns.k1 = ready({ ...data.campaigns.k1.data, settings: { distanceUnit: 'ft' } });
    renderApp(signedIn(), ['/campaigns/k1']);
    expect(screen.getByRole('link', { name: /^Арін/ })).toHaveTextContent('Швидк. 7,5 фт');
    expect(screen.getByRole('link', { name: /^Тарн/ })).toHaveTextContent('Швидк. —');
  });

  it('DASH-2: HP 0 / 0 is «при смерті»; a 40-character name is truncated, full in the label', () => {
    fakeNow();
    const long = 'Северин Довгополий-Ярославович Великий'.padEnd(40, 'й');
    setup([member('p1', 'c1')], [character('c1', long, { level: 1, summary: { hp: 0, hpMax: 0, ac: 0, passivePerception: 0 } })]);
    renderApp(signedIn(), ['/campaigns/k1']);
    expect(screen.getByText('· при смерті')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: new RegExp(`^${long}, `) })).toBeInTheDocument();
  });

  it('DASH-3: master offline: strip, all cards grey with the last known time, «15 хв тому» in the header', () => {
    fakeNow();
    localStorage.setItem('cod.membersSyncedAt.k1', String(NOW - 15 * 60_000));
    setOnline(false);
    setup([member('p1', 'c1', { lastSeenAt: new Date(NOW - 15 * 60_000 - 30_000) })], [character('c1', 'Арін')], { fromCache: true });
    renderApp(signedIn(), ['/campaigns/k1']);
    expect(screen.getByText(/Показано останній відомий стан/)).toBeInTheDocument();
    expect(screen.getByText('Майстер · 1 гравець, 1 онлайн, 15 хв тому')).toBeInTheDocument();
    const card = screen.getByRole('link', { name: /^Арін/ });
    expect(card.className).toContain('off');
    expect(within(card).getByText('20:50')).toBeInTheDocument();
  });

  it('DASH-4: no highlight on opening; a change lights the card 5 s; a newer change restarts the 5 s', async () => {
    fakeNow();
    setup([member('p1', 'c1'), member('p2', 'c2')], [character('c1', 'Арін'), character('c2', 'Лія')]);
    renderApp(signedIn(), ['/campaigns/k1']);
    expect(screen.queryByText('· щойно змінилось')).not.toBeInTheDocument();

    const change = (at: number, hp: number) => {
      data.campaignCharacters.k1 = ready([
        character('c1', 'Арін'),
        character('c2', 'Лія', { lastChangedAt: new Date(at), summary: { hp, hpMax: 32, ac: 14, passivePerception: 12 } }),
      ]);
      act(() => push());
    };
    change(Date.now(), 9);
    const lia = () => screen.getByRole('link', { name: /^Лія/ });
    expect(within(lia()).getByText('· щойно змінилось')).toBeInTheDocument();
    expect(lia().className).toContain('lit');
    expect(screen.getByRole('link', { name: /^Арін/ }).className).not.toContain('lit');

    await act(async () => vi.advanceTimersByTime(3_000));
    change(Date.now(), 8);
    await act(async () => vi.advanceTimersByTime(3_000));
    expect(lia().className).toContain('lit');
    await act(async () => vi.advanceTimersByTime(2_100));
    expect(lia().className).not.toContain('lit');
    expect(screen.queryByText('· щойно змінилось')).not.toBeInTheDocument();
  });

  it('DASH-5: the cache → server step on opening lights nothing', () => {
    fakeNow();
    setup([member('p1', 'c1')], [character('c1', 'Арін')], { fromCache: true });
    renderApp(signedIn(), ['/campaigns/k1']);
    setup([member('p1', 'c1')], [character('c1', 'Арін', { lastChangedAt: new Date(NOW - 1_000) })]);
    act(() => push());
    expect(screen.queryByText('· щойно змінилось')).not.toBeInTheDocument();
  });

  it('DASH-6 / C-07 (20B): empty: only «Додати персонажа», no «Налаштувати кампанію»', async () => {
    setup([], []);
    const { router } = renderApp(signedIn(), ['/campaigns/k1']);
    expect(screen.getByText('Майстер · 0 гравців')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Гравців ще немає' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Налаштувати кампанію' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Додати персонажа' }));
    expect(router.state.location.pathname).toBe('/campaigns/k1/players/add');
  });

  it('DASH-7 (20B offline): created offline: «не синхронізовано», strip, add disabled', () => {
    setOnline(false);
    setup([], [], { fromCache: true, pending: true });
    renderApp(signedIn(), ['/campaigns/k1']);
    expect(screen.getByText('Майстер · 0 гравців · не синхронізовано')).toBeInTheDocument();
    expect(screen.getByText('Кампанію збережено на пристрої. Налаштування працюють')).toBeInTheDocument();
    expect(screen.getByText("Додати персонажа за кодом можна, коли з'явиться інтернет")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Додати персонажа' })).toBeDisabled();
  });

  it('DASH-8: loading: skeleton and «завантажуємо…»; no copy offline: error with two ways out', async () => {
    data.campaigns.k1 = ready({ id: 'k1', name: 'Загублені копальні', settings: {} });
    const { unmount } = renderApp(signedIn(), ['/campaigns/k1']);
    expect(screen.getByText('Майстер · завантажуємо…')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    unmount();

    setOnline(false);
    const { router } = renderApp(signedIn(), ['/campaigns/k1']);
    expect(screen.getByText(/Не вдалося завантажити гравців/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Спробувати ще раз' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'На головний екран' }));
    expect(router.state.location.pathname).toBe('/campaigns');
  });

  it('DASH-9: bottom menu: «Гравці» current, «Кампанія» opens settings, «Бій» active from 0.2, «Нотатки» from 0.6', async () => {
    setup([member('p1', 'c1')], [character('c1', 'Арін')]);
    const { router } = renderApp(signedIn(), ['/campaigns/k1']);
    const nav = screen.getByRole('navigation', { name: 'Меню кампанії' });
    expect(within(nav).getByRole('link', { name: 'Гравці' })).toHaveAttribute('aria-current', 'page');
    // CMB-12: no combat → no marker.
    expect(within(nav).getByRole('link', { name: 'Бій' })).not.toHaveAttribute('aria-disabled');
    expect(within(nav).queryByTestId('combat-marker')).toBeNull();
    expect(within(nav).getByRole('link', { name: 'Нотатки' })).toHaveAttribute('href', '/campaigns/k1/notes');
    expect(within(nav).getByRole('link', { name: 'Бестіарій' })).toHaveAttribute('href', '/campaigns/k1/bestiary');
    expect(router.state.location.pathname).toBe('/campaigns/k1');
    await userEvent.click(within(nav).getByRole('link', { name: 'Кампанія' }));
    expect(router.state.location.pathname).toBe('/campaigns/k1/settings');
  });

  it('DASH-10: portrait tablet: status with text', () => {
    fakeNow();
    setViewport(820);
    setup(
      [member('p1', 'c1'), member('p2', 'c2', { lastSeenAt: new Date(NOW - 24 * 60_000) })],
      [character('c1', 'Арін'), character('c2', 'Тарн')],
    );
    renderApp(signedIn(), ['/campaigns/k1']);
    expect(within(screen.getByRole('link', { name: /^Арін/ })).getByText('онлайн')).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: /^Тарн/ })).getByText('не в мережі · 20:41')).toBeInTheDocument();
  });

  it('OL-01 / OL-02 (154), FX-01 (161, 163): desktop 1280 px — online is the circle alone, offline the grey circle and the time, no words; the label keeps them', () => {
    fakeNow();
    setViewport(1280, { hover: true });
    const long = 'Северин Довгополий-Ярославович Великий'.padEnd(40, 'й');
    setup(
      [
        member('p1', 'c1'),
        member('p2', 'c2', { lastSeenAt: new Date(NOW - 24 * 60_000) }),
        member('p3', 'c3', { lastSeenAt: new Date(NOW - 24 * 60_000) }),
      ],
      [character('c1', 'Арін'), character('c2', 'Борін'), character('c3', long)],
    );
    renderApp(signedIn(), ['/campaigns/k1']);
    const arin = screen.getByRole('link', { name: /^Арін/ });
    expect(within(arin).queryByText('онлайн')).not.toBeInTheDocument();
    expect(arin).toHaveAccessibleName(/^Арін, Паладин рів\. 3, онлайн/);
    const borin = screen.getByRole('link', { name: /^Борін/ });
    expect(within(borin).getByText('20:41')).toBeInTheDocument();
    expect(within(borin).queryByText(/не в мережі/)).not.toBeInTheDocument();
    expect(borin).toHaveAccessibleName(/^Борін, Паладин рів\. 3, не в мережі, останній стан о 20:41/);
    const longCard = screen.getByRole('link', { name: new RegExp(`^${long}`) });
    expect(within(longCard).getByText('20:41')).toBeInTheDocument();
  });

  it('FX-01 (161): a landscape tablet by touch is the same as the desktop — no «онлайн», no «не в мережі»', () => {
    fakeNow();
    setViewport(1180);
    setup(
      [member('p1', 'c1'), member('p2', 'c2', { lastSeenAt: new Date(NOW - 24 * 60_000) })],
      [character('c1', 'Арін'), character('c2', 'Тарн')],
    );
    renderApp(signedIn(), ['/campaigns/k1']);
    expect(within(screen.getByRole('link', { name: /^Арін/ })).queryByText('онлайн')).not.toBeInTheDocument();
    const tarn = screen.getByRole('link', { name: /^Тарн/ });
    expect(within(tarn).getByText('20:41')).toBeInTheDocument();
    expect(within(tarn).queryByText(/не в мережі/)).not.toBeInTheDocument();
    expect(tarn).toHaveAccessibleName(/^Тарн, Паладин рів\. 3, не в мережі, останній стан о 20:41/);
  });

  it('DASH-11: a membership whose character is not here yet shows no card', () => {
    setup([member('p1', 'c1'), member('p2', 'c9')], [character('c1', 'Арін')]);
    renderApp(signedIn(), ['/campaigns/k1']);
    expect(screen.getByText(/^Майстер · 1 гравець/)).toBeInTheDocument();
  });
});

describe('⚑ on the dashboard cards (0.2.1, decision 72)', () => {
  const applied = (id: string, characterId: string, state: string, at: number) => ({
    id,
    characterId,
    ownerUid: 'p',
    state,
    appliedAt: new Date(at),
  });

  it('APS-21-01: filled chips with the spiral, in the order applied; read «…, накладений»; only this character', () => {
    setup([member('p1', 'c1'), member('p2', 'c2')], [character('c1', 'Арін'), character('c2', 'Тарн')]);
    data.appliedStates.k1 = ready([applied('s2', 'c1', 'Позначений', NOW - 1_000), applied('s1', 'c1', 'Отруєний', NOW - 5_000)]);
    renderApp(signedIn(), ['/campaigns/k1']);
    const arin = screen.getByRole('link', { name: /^Арін/ });
    expect(arin).toHaveAccessibleName(/КЗ 16, Пас\. уваж\. 13, Швидкість —, Отруєний, накладений, Позначений, накладений$/);
    // No native title since 0.3: the desktop tooltip shows a cut name (decision 108).
    const chips = arin.querySelectorAll('.chip');
    expect([...chips].map((c) => c.textContent)).toEqual(['Отруєний', 'Позначений']);
    expect(chips[0]!.querySelector('svg')).not.toBeNull();
    expect(screen.getByRole('link', { name: /^Тарн/ })).not.toHaveAccessibleName(/накладений/);
  });

  it('APS-21-02: removed on another device → the chip goes away', async () => {
    setup([member('p1', 'c1')], [character('c1', 'Арін')]);
    data.appliedStates.k1 = ready([applied('s1', 'c1', 'Отруєний', NOW)]);
    renderApp(signedIn(), ['/campaigns/k1']);
    expect(screen.getByRole('link', { name: /Отруєний, накладений/ })).toBeInTheDocument();
    data.appliedStates.k1 = ready([]);
    act(() => push());
    expect(screen.getByRole('link', { name: /^Арін/ })).not.toHaveAccessibleName(/накладений/);
    expect(screen.queryByText('Отруєний')).toBeNull();
  });

  it('a long name keeps the full text for the tooltip and the screen reader', () => {
    const long = 'Під дією дуже довгого закляття';
    setup([member('p1', 'c1')], [character('c1', 'Арін')]);
    data.appliedStates.k1 = ready([applied('s1', 'c1', long, NOW)], { fromCache: true });
    renderApp(signedIn(), ['/campaigns/k1']);
    expect(screen.getByRole('link', { name: new RegExp(`${long}, накладений`) })).toBeInTheDocument();
    expect(screen.getByText(long)).toHaveTextContent(long);
  });

  it('P2-07 (81): ⋮ on a card → «Стани ⚑» → apply; ⚑ on the card; the card link still opens the sheet', async () => {
    setup([member('p1', 'c1')], [character('c1', 'Арін')]);
    const { router } = renderApp(signedIn(), ['/campaigns/k1']);
    await userEvent.click(screen.getByRole('button', { name: 'Меню: Арін' }));
    const menu = screen.getByRole('dialog', { name: 'Арін' });
    expect(within(menu).queryByRole('button', { name: 'Прибрати з бою' })).not.toBeInTheDocument();
    await userEvent.click(within(menu).getByRole('button', { name: 'Стани ⚑' }));
    const sheet = screen.getByRole('dialog', { name: 'Стани ⚑ · Арін' });
    await userEvent.click(within(sheet).getByRole('checkbox', { name: 'Отруєний' }));
    expect(actions.applyState).toHaveBeenCalledWith({
      campaignId: 'k1',
      characterId: 'c1',
      ownerUid: 'p1',
      state: 'Отруєний',
      masterUid: 'u1',
    });
    data.appliedStates.k1 = ready([{ id: 's1', characterId: 'c1', ownerUid: 'p1', state: 'Отруєний', appliedAt: new Date() }]);
    push();
    expect(await within(sheet).findByRole('checkbox', { name: 'Отруєний', checked: true })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Арін, .*Отруєний, накладений/ })).toBeInTheDocument();
    // P2-08: removing works the same way (offline it waits in the queue).
    await userEvent.click(within(sheet).getByRole('checkbox', { name: 'Отруєний' }));
    expect(actions.removeAppliedState).toHaveBeenCalledWith('k1', 's1');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Закрити' }));
    await userEvent.click(screen.getByRole('link', { name: /^Арін/ }));
    expect(router.state.location.pathname).toBe('/campaigns/k1/characters/c1');
  });

  it('P2 (81): a player removed while the menu is open — the menu goes with the card', async () => {
    setup([member('p1', 'c1')], [character('c1', 'Арін')]);
    renderApp(signedIn(), ['/campaigns/k1']);
    await userEvent.click(screen.getByRole('button', { name: 'Меню: Арін' }));
    expect(screen.getByRole('dialog', { name: 'Арін' })).toBeInTheDocument();
    data.members.k1 = ready([master]);
    data.campaignCharacters.k1 = ready([]);
    act(() => push());
    expect(screen.queryByRole('dialog', { name: 'Арін' })).not.toBeInTheDocument();
  });

  it('CB-03: a campaign restored on this device: «У копії були: …» once', async () => {
    setup([], []);
    localStorage.setItem('cod.restoredRoster.k1', JSON.stringify(['Арін', 'Лілея']));
    const first = renderApp(signedIn(), ['/campaigns/k1']);
    expect(screen.getByText('У копії були: Арін, Лілея.')).toBeInTheDocument();
    expect(screen.getByText('Додайте їх знову за кодами персонажів')).toBeInTheDocument();
    first.unmount();
    renderApp(signedIn(), ['/campaigns/k1']);
    expect(screen.queryByText(/У копії були/)).not.toBeInTheDocument();
  });

  describe('0.3 card order and layout (21, 129, 130)', () => {
    const three = () =>
      setup(
        [
          member('p1', 'c1', { joinedAt: new Date(NOW - 3_000_000) }),
          member('p2', 'c2', { joinedAt: new Date(NOW - 2_000_000) }),
          member('p3', 'c3', { joinedAt: new Date(NOW - 1_000_000) }),
        ],
        [character('c1', 'Арін'), character('c2', 'Борін'), character('c3', 'Віра')],
      );
    const names = () =>
      screen
        .getAllByRole('link')
        .filter((a) => a.getAttribute('href')?.startsWith('/campaigns/k1/characters/'))
        .map((a) => a.getAttribute('aria-label')!.split(',')[0]);

    it('DO-02, DO-07: the stored order of uids; a new player first', () => {
      three();
      data.campaigns.k1.data.settings = { cardOrder: ['p1', 'p3'] };
      renderApp(signedIn(), ['/campaigns/k1']);
      expect(names()).toEqual(['Борін', 'Арін', 'Віра']);
    });

    it('DO-03: ⋮ → «Нижче» on the first card writes the order once; the menu stays open', async () => {
      three();
      renderApp(signedIn(), ['/campaigns/k1']);
      expect(names()).toEqual(['Віра', 'Борін', 'Арін']);
      await userEvent.click(screen.getByRole('button', { name: 'Меню: Віра' }));
      const menu = screen.getByRole('dialog', { name: 'Віра' });
      expect(within(menu).getByRole('button', { name: 'Вище' })).toBeDisabled();
      await userEvent.click(within(menu).getByRole('button', { name: 'Нижче' }));
      expect(actions.updateCardOrder).toHaveBeenCalledWith('k1', ['p2', 'p3', 'p1']);
      expect(screen.getByRole('dialog', { name: 'Віра' })).toBeInTheDocument();
      expect(screen.getByRole('status', { hidden: true })).toHaveTextContent('Віра: місце 2 з 3');
    });

    it('DO-01: drag the third card to the top by the grip — one write', () => {
      three();
      renderApp(signedIn(), ['/campaigns/k1']);
      const items = screen.getAllByRole('listitem');
      items.forEach((li, i) => {
        li.getBoundingClientRect = () =>
          ({
            top: i * 100,
            left: 0,
            width: 300,
            height: 90,
            bottom: i * 100 + 90,
            right: 300,
            x: 0,
            y: i * 100,
            toJSON: () => ({}),
          }) as DOMRect;
      });
      const grip = items[2]!.querySelector('[class*="grip"]')!;
      fireEvent.pointerDown(grip, { clientX: 10, clientY: 245 });
      act(() => {
        window.dispatchEvent(new MouseEvent('pointermove', { clientX: 10, clientY: 5 }));
      });
      act(() => {
        window.dispatchEvent(new MouseEvent('pointerup'));
      });
      expect(actions.updateCardOrder).toHaveBeenCalledTimes(1);
      expect(actions.updateCardOrder).toHaveBeenCalledWith('k1', ['p1', 'p3', 'p2']);
    });

    it('DO-04: header icon → «Розкладка карток» → «Сітка»: kept on this device only, no write', async () => {
      three();
      renderApp(signedIn(), ['/campaigns/k1']);
      const list = screen.getByRole('list', { name: 'Картки гравців' });
      expect(list.className).toContain('column');
      await userEvent.click(screen.getByRole('button', { name: 'Розкладка карток' }));
      const sheet = screen.getByRole('dialog', { name: 'Розкладка карток' });
      expect(within(sheet).getByRole('radio', { name: 'Одна колонка' })).toHaveAttribute('aria-checked', 'true');
      await userEvent.click(within(sheet).getByRole('radio', { name: 'Сітка' }));
      expect(screen.getByRole('list', { name: 'Картки гравців' }).className).toContain('grid');
      expect(localStorage.getItem('cod.dashboardLayout')).toBe('grid');
      expect(actions.updateCardOrder).not.toHaveBeenCalled();
    });

    it('tablet without a choice: the grid; «Один рядок» scrolls sideways and takes focus', async () => {
      setViewport(1180);
      three();
      renderApp(signedIn(), ['/campaigns/k1']);
      expect(screen.getByRole('list', { name: 'Картки гравців' }).className).toContain('grid');
      await userEvent.click(screen.getByRole('button', { name: 'Розкладка карток' }));
      await userEvent.click(screen.getByRole('radio', { name: 'Один рядок' }));
      const list = screen.getByRole('list', { name: 'Картки гравців' });
      expect(list.className).toContain('row');
      expect(list).toHaveAttribute('tabindex', '0');
    });
  });
});
