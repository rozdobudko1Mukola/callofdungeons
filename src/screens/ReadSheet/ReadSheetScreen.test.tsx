import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newPublicSheet } from '../../domain/sheet';
import type { Block, PublicSheet } from '../../domain/types';
import { actions, data, fbError, privateSheetReads, push, ready } from '../../test/mocks';
import { renderApp, setOnline, setViewport, signedIn } from '../../test/session';

// Collapse toggles (рішення 16, `aria-expanded`) and plates that open their
// description (125, `aria-haspopup`) change nothing in the sheet.
const changeButtons = (b: HTMLElement[]) =>
  b.filter((e) => !e.hasAttribute('aria-expanded') && e.getAttribute('aria-haspopup') !== 'dialog');

const NOW = new Date(2026, 11, 17, 21, 5).getTime();
const PATH = '/campaigns/k1/characters/c1';

const character = (over: object = {}) => ({
  id: 'c1',
  ownerUid: 'p1',
  characterCode: 'N4RXK7QM',
  campaignId: 'k1',
  unlinkReason: null,
  name: 'Лія',
  className: 'Чарівниця',
  level: 3,
  race: 'ельфійка',
  summary: { hp: 9, hpMax: 32, ac: 14, passivePerception: 12 },
  lastChangedAt: new Date(NOW - 600_000),
  createdAt: null,
  ...over,
});

const member = (over: object = {}) => ({
  id: 'k1_p1',
  campaignId: 'k1',
  uid: 'p1',
  role: 'player',
  displayName: 'Оля',
  characterId: 'c1',
  joinedAt: new Date(NOW - 3_600_000),
  lastSeenAt: new Date(NOW - 30_000),
  ...over,
});

const master = { id: 'k1_u1', campaignId: 'k1', uid: 'u1', role: 'master', displayName: 'Мукола', characterId: null, joinedAt: null, lastSeenAt: null };

const text = (title: string, value: string, order: number, mode: 'static' | 'dynamic' = 'dynamic'): Block => ({
  type: 'text',
  title,
  order,
  mode,
  locked: false,
  data: { text: value },
});

function sheet(edit: (s: PublicSheet) => void = () => {}) {
  const s = newPublicSheet();
  s.system.hp.data = { current: 9, max: 32, temp: 0, deathSaves: { successes: 0, failures: 0 } };
  s.system.ac.data.value = 14;
  s.system.initiativeBonus.data.value = 2;
  s.system.passivePerception.data.value = 12;
  s.tabs.spells = { title: 'Закляття', order: 3, blocks: { b1: text('Підготовлені', 'Щит, Магічна стріла', 0) } };
  edit(s);
  return s;
}

type Meta = Partial<{ fromCache: boolean; pending: boolean }>;

function setup(pub: PublicSheet = sheet(), meta: Meta = {}, members: object[] = [member()]) {
  data.campaigns.k1 = ready({ id: 'k1', name: 'Загублені копальні', masterUid: 'u1', settings: {} }, meta);
  data.members.k1 = ready([master, ...members], meta);
  data.campaignCharacters.k1 = ready([character()], meta);
  data.characters.c1 = ready(character(), meta);
  data.publicSheets.c1 = ready(pub, meta);
}

/** A new snapshot from the server, as onSnapshot would deliver it. */
function update(pub: PublicSheet) {
  data.publicSheets.c1 = ready(pub);
  act(() => push());
}

const region = (name: string) => screen.getByRole('region', { name });

describe('26 «Лист для читання»', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function fakeNow() {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: NOW });
  }

  it('RS-1: header with ← «До дашборду», class and online, «лише читання»; no ≡, no «Гра / Збірка»', async () => {
    fakeNow();
    setup();
    const { router } = renderApp(signedIn(), [PATH]);
    expect(screen.getByRole('heading', { level: 1, name: 'Лія' })).toBeInTheDocument();
    expect(screen.getByRole('banner')).toHaveTextContent('Чарівниця рів. 3 · онлайн');
    expect(screen.getByText('лише читання')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Гра' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Збірка' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Меню листа' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Основна', 'Навички', 'Закляття']);
    await userEvent.click(screen.getByRole('link', { name: 'До дашборду' }));
    expect(router.state.location.pathname).toBe('/campaigns/k1');
  });

  it('RS-2: nothing changes the sheet: HP without ±, no «+ стан», marks shown only; no write is possible', async () => {
    setup(
      sheet((s) => {
        s.system.conditions.data = { items: ['Отруєна'], exhaustion: 2 };
      }),
    );
    renderApp(signedIn(), [PATH]);
    const hp = region('ХП');
    expect(hp).toHaveTextContent('9 / 32');
    expect(within(hp).getByLabelText('ХП 9 з 32')).toBeInTheDocument();
    expect(hp).toHaveTextContent('тимчасові ХП: 0');
    expect(within(hp).getByRole('img', { name: 'ХП 28%' })).toBeInTheDocument();
    expect(within(hp).queryByText('видно майстру')).not.toBeInTheDocument();
    expect(region('КЗ')).toHaveTextContent('14');
    expect(region('Ініціатива')).toHaveTextContent('+2');
    const conditions = region('Стани');
    expect(within(conditions).getByText('Отруєна')).toBeInTheDocument();
    expect(within(conditions).getByText('Виснаження 2')).toBeInTheDocument();
    // The whole sheet: the only buttons are the tabs.
    const main = screen.getByRole('tabpanel');
    expect(changeButtons(within(main).queryAllByRole('button'))).toEqual([]);
    expect(within(main).queryAllByRole('textbox')).toEqual([]);

    await userEvent.click(screen.getByRole('tab', { name: 'Навички' }));
    const skills = region('Навички й рятунки');
    expect(changeButtons(within(skills).queryAllByRole('button'))).toEqual([]);
    expect(within(skills).getByRole('img', { name: 'Акробатика: без володіння' })).toBeInTheDocument();
    // Static block: the dashed frame stays, the word «статичний» does not.
    expect(within(skills).queryByText('статичний')).not.toBeInTheDocument();
    for (const fn of Object.values(actions)) expect(fn).not.toHaveBeenCalled();
  });

  it('RS-3: without conditions the line «Стани · немає»', () => {
    setup();
    renderApp(signedIn(), [PATH]);
    const conditions = region('Стани');
    expect(conditions).toHaveTextContent('Станинемає');
    expect(within(conditions).queryByRole('button')).not.toBeInTheDocument();
  });

  it('RS-4 (при смерті): HP 0 shows death saves as display only', () => {
    setup(sheet((s) => (s.system.hp.data = { current: 0, max: 32, temp: 3, deathSaves: { successes: 1, failures: 2 } })));
    renderApp(signedIn(), [PATH]);
    const ds = region('Смерть-рятунки');
    expect(within(ds).getByRole('group', { name: 'Успіхи: 1 з 3' })).toBeInTheDocument();
    expect(within(ds).getByRole('group', { name: 'Провали: 2 з 3' })).toBeInTheDocument();
    expect(within(ds).queryAllByRole('button')).toEqual([]);
  });

  it('RS-5: the private part is never read; a hidden block is absent, without a hint', () => {
    setup();
    data.privateSheets.c1 = ready({ schemaVersion: 1, tabs: { spells: { title: 'Закляття', order: 3, blocks: { s1: text('Таємниця', 'x', 1) } } } });
    renderApp(signedIn(), [PATH]);
    expect(privateSheetReads.filter(Boolean)).toEqual([]);
    expect(screen.queryByText('Таємниця')).not.toBeInTheDocument();
    expect(screen.queryByText(/прихован/i)).not.toBeInTheDocument();
  });

  it('RS-6: the player hides a block while the master looks: it goes at once; hiding the last block of a tab removes the tab; showing brings it back', async () => {
    setup(
      sheet((s) => {
        s.tabs.spells!.blocks.b2 = text('Компоненти', 'кажан', 1);
      }),
    );
    renderApp(signedIn(), [PATH]);
    await userEvent.click(screen.getByRole('tab', { name: 'Закляття' }));
    expect(region('Компоненти')).toBeInTheDocument();

    // b2 moved to sheet/private: gone from the public sheet.
    update(sheet());
    expect(screen.queryByRole('region', { name: 'Компоненти' })).not.toBeInTheDocument();
    expect(region('Підготовлені')).toBeInTheDocument();

    // The last block of «Закляття» hidden too: the public tab is dropped in the same write.
    update(sheet((s) => delete s.tabs.spells));
    expect(screen.queryByRole('tab', { name: 'Закляття' })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Основна', selected: true })).toBeInTheDocument();
    expect(screen.queryByText(/Закляття/)).not.toBeInTheDocument();

    // Shown again.
    update(sheet());
    expect(screen.getByRole('tab', { name: 'Закляття' })).toBeInTheDocument();
  });

  it('RS-7: no highlight on opening; a change by the player lights its block for 5 s with «щойно змінилось»', async () => {
    fakeNow();
    setup(sheet(), { fromCache: true });
    renderApp(signedIn(), [PATH]);
    // Cache → server on opening: nothing lights.
    update(sheet((s) => (s.system.hp.data.current = 8)));
    expect(screen.queryByText('щойно змінилось')).not.toBeInTheDocument();

    update(sheet((s) => (s.system.hp.data.current = 7)));
    const hp = region('ХП');
    expect(within(hp).getByText('щойно змінилось')).toBeInTheDocument();
    expect(hp.className).toContain('lit');
    expect(region('Стани').className).not.toContain('lit');

    update(
      sheet((s) => {
        s.system.hp.data.current = 7;
        s.system.conditions.data = { items: ['Осліплена'], exhaustion: 0 };
        s.system.ac.data.value = 15;
      }),
    );
    expect(within(region('Стани')).getByText('щойно змінилось')).toBeInTheDocument();
    expect(region('КЗ').className).toContain('lit');

    await act(async () => vi.advanceTimersByTime(5_100));
    expect(screen.queryByText('щойно змінилось')).not.toBeInTheDocument();
  });

  it('RS-8 (гравець не в мережі): grey dot and time in the header, strip with the last state', () => {
    fakeNow();
    setup(sheet(), {}, [member({ lastSeenAt: new Date(NOW - 24 * 60_000) })]);
    renderApp(signedIn(), [PATH]);
    expect(screen.getByRole('banner')).toHaveTextContent('Чарівниця рів. 3 · не в мережі · 20:41');
    const strip = screen.getByRole('status');
    expect(strip).toHaveTextContent("Лія не в мережі. Останній стан о 20:41. Зміни з'являться, коли гравець повернеться");
  });

  it('RS-9 (майстер без мережі): strip «Немає мережі. Показано стан на 21:05», the last known sheet', () => {
    fakeNow();
    localStorage.setItem('cod.sheetSyncedAt.c1', String(NOW));
    setOnline(false);
    setup(sheet(), { fromCache: true });
    renderApp(signedIn(), [PATH]);
    expect(screen.getByText('Немає мережі.').closest('[role="status"]')).toHaveTextContent('Немає мережі. Показано стан на 21:05');
    expect(screen.getByRole('banner')).toHaveTextContent('Чарівниця рів. 3 · стан на 21:05');
    expect(region('ХП')).toHaveTextContent('9');
  });

  it('RS-10 (персонажа немає): replaced or removed while the sheet is open', async () => {
    setup();
    const { router } = renderApp(signedIn(), [PATH]);
    expect(screen.getByRole('heading', { level: 1, name: 'Лія' })).toBeInTheDocument();
    // Another device of the master removed the player: membership and character leave the campaign.
    data.members.k1 = ready([master]);
    data.campaignCharacters.k1 = ready([]);
    act(() => push());
    expect(screen.getByRole('heading', { name: 'Цього персонажа вже немає в кампанії' })).toBeInTheDocument();
    expect(screen.getByText('Гравець замінив його іншим, або персонажа прибрали з кампанії')).toBeInTheDocument();
    expect(screen.queryByText('лише читання')).not.toBeInTheDocument();
    // The app does not leave by itself.
    expect(router.state.location.pathname).toBe(PATH);
    await userEvent.click(screen.getByRole('button', { name: 'До дашборду' }));
    expect(router.state.location.pathname).toBe('/campaigns/k1');
  });

  it('RS-11: the rules refuse the sheet (character left the campaign) → «Персонажа немає», not an error', () => {
    setup();
    renderApp(signedIn(), [PATH]);
    data.publicSheets.c1 = { status: 'error', error: fbError('permission-denied') };
    act(() => push());
    expect(screen.getByRole('heading', { name: 'Цього персонажа вже немає в кампанії' })).toBeInTheDocument();
  });

  it('RS-12: the master offline keeps the last known sheet; «Персонажа немає» comes once the network is back', () => {
    setOnline(false);
    setup(sheet(), { fromCache: true });
    renderApp(signedIn(), [PATH]);
    expect(screen.getByRole('heading', { level: 1, name: 'Лія' })).toBeInTheDocument();

    setOnline(true);
    data.members.k1 = ready([master, member({ characterId: 'c2' })]);
    data.campaignCharacters.k1 = ready([character({ id: 'c2', name: 'Тарн' })]);
    act(() => push());
    expect(screen.getByRole('heading', { name: 'Цього персонажа вже немає в кампанії' })).toBeInTheDocument();
  });

  it('RS-13: loading: skeleton, name from the dashboard copy, «завантажуємо…»', () => {
    data.members.k1 = ready([master, member()]);
    data.campaignCharacters.k1 = ready([character()]);
    renderApp(signedIn(), [PATH]);
    expect(screen.getByRole('heading', { level: 1, name: 'Лія' })).toBeInTheDocument();
    expect(screen.getByText('Чарівниця рів. 3 · завантажуємо…')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Завантажуємо лист');
  });

  it('RS-14 (помилка): no copy on the device: «Не вдалося відкрити лист», retry and «До дашборду»', async () => {
    setOnline(false);
    data.members.k1 = ready([master, member()], { fromCache: true });
    data.campaignCharacters.k1 = ready([character()], { fromCache: true });
    const { router } = renderApp(signedIn(), [PATH]);
    expect(screen.getByRole('heading', { name: 'Не вдалося відкрити лист' })).toBeInTheDocument();
    expect(screen.getByText("Перевірте з'єднання й спробуйте ще раз")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Спробувати ще раз' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'До дашборду' }));
    expect(router.state.location.pathname).toBe('/campaigns/k1');
  });

  it('RS-15: tablet: «Бій» in the left column, the other tabs on the right, no change buttons', () => {
    setViewport(1180);
    setup();
    renderApp(signedIn(), [PATH]);
    const left = region('Колонка «Основна»');
    expect(within(left).getByRole('region', { name: 'ХП' })).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Навички', 'Закляття']);
    expect(changeButtons(within(left).queryAllByRole('button'))).toEqual([]);
    expect(changeButtons(within(screen.getByRole('tabpanel')).queryAllByRole('button'))).toEqual([]);
  });

  it('DL-05: tablet: the read-only sheet keeps the player\'s columns, no grips', () => {
    setViewport(1180);
    setup(
      sheet((s) => {
        s.tabs.skills = { title: 'Навички', order: 1, blocks: {} };
        s.tabs.spells!.blocks.b1 = { ...text('Підготовлені', '', 0), column: 2 };
        s.tabs.spells!.blocks.b2 = { ...text('Ритуали', '', 1), column: 2 };
        s.tabs.spells!.blocks.b3 = { ...text('Свитки', '', 2), column: 1 };
      }),
    );
    renderApp(signedIn(), [PATH]);
    act(() => screen.getByRole('tab', { name: 'Закляття' }).click());
    const panel = screen.getByRole('tabpanel');
    const col = (name: string) => within(panel).getByRole('region', { name }).closest('[class*="column"]')!;
    expect(col('Підготовлені')).toBe(col('Ритуали'));
    expect(col('Свитки')).not.toBe(col('Ритуали'));
    expect(col('Свитки').compareDocumentPosition(col('Ритуали')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(panel).queryAllByRole('button')).toEqual([]);
  });

  it('RS-16: a character of another campaign opened by address is «Персонажа немає»', () => {
    setup();
    data.characters.c1 = ready(character({ campaignId: 'k2' }));
    renderApp(signedIn(), [PATH]);
    expect(screen.getByRole('heading', { name: 'Цього персонажа вже немає в кампанії' })).toBeInTheDocument();
  });

  describe('0.1.2 рішення 36: only the changed block lights; the sheet never blinks', () => {
    it('R-HL-U1 (R-HL-01): HP changes → only HP lit; header, tabs and other blocks keep their DOM; no skeleton', () => {
      fakeNow();
      setup();
      renderApp(signedIn(), [PATH]);
      const h1 = screen.getByRole('heading', { level: 1, name: 'Лія' });
      const ac = region('КЗ');
      const conditions = region('Стани');
      const tab = screen.getByRole('tab', { name: 'Основна' });
      const hp = region('ХП');

      update(sheet((s) => (s.system.hp.data.current = 8)));
      expect(screen.queryByRole('status', { name: /Завантажуємо/ })).not.toBeInTheDocument();
      expect(screen.queryByText('Завантажуємо лист')).not.toBeInTheDocument();
      expect(region('ХП')).toBe(hp);
      expect(hp).toHaveTextContent('8 / 32');
      expect(hp.className).toContain('lit');
      expect(screen.getAllByText('щойно змінилось')).toHaveLength(1);
      expect(screen.getByRole('heading', { level: 1, name: 'Лія' })).toBe(h1);
      expect(region('КЗ')).toBe(ac);
      expect(region('Стани')).toBe(conditions);
      expect(screen.getByRole('tab', { name: 'Основна' })).toBe(tab);
      expect(ac.className).not.toContain('lit');
    });

    it('R-HL-U2: the same values in another field order light nothing', () => {
      fakeNow();
      setup();
      renderApp(signedIn(), [PATH]);
      const reorder = (v: unknown): unknown =>
        Array.isArray(v)
          ? v.map(reorder)
          : v && typeof v === 'object'
            ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, reorder(x)]))
            : v;
      update(reorder(sheet()) as PublicSheet);
      expect(screen.queryByText('щойно змінилось')).not.toBeInTheDocument();
      update(reorder(sheet((s) => (s.system.hp.data.current = 5))) as PublicSheet);
      expect(screen.getAllByText('щойно змінилось')).toHaveLength(1);
      expect(region('ХП').className).toContain('lit');
    });

    it('R-HL-U3 (R-HL-02): name, class or level → the header updates; no block lit', () => {
      fakeNow();
      setup();
      renderApp(signedIn(), [PATH]);
      const tabpanel = screen.getByRole('tabpanel');
      data.characters.c1 = ready(character({ name: 'Лія Сріблоока', className: 'Відьма', level: 4 }));
      act(() => push());
      expect(screen.getByRole('heading', { level: 1, name: 'Лія Сріблоока' })).toBeInTheDocument();
      expect(screen.getByRole('banner')).toHaveTextContent('Відьма рів. 4 · онлайн');
      expect(screen.queryByText('щойно змінилось')).not.toBeInTheDocument();
      expect(screen.getByRole('tabpanel')).toBe(tabpanel);
    });

    it('R-HL-U4: once loaded, a snapshot without the document (loading, a cache miss, re-subscribe) keeps the sheet, no skeleton or error', () => {
      fakeNow();
      setup();
      renderApp(signedIn(), [PATH]);
      const hp = region('ХП');
      for (const state of [{ status: 'loading' }, { status: 'missing', fromCache: true, pending: false }]) {
        data.publicSheets.c1 = state;
        data.characters.c1 = state;
        act(() => push());
        expect(screen.queryByText('Завантажуємо лист')).not.toBeInTheDocument();
        expect(screen.queryByRole('heading', { name: 'Не вдалося відкрити лист' })).not.toBeInTheDocument();
        expect(region('ХП')).toBe(hp);
        expect(screen.getByRole('heading', { level: 1, name: 'Лія' })).toBeInTheDocument();
      }
      // The sheet comes back: the changed block lights, the rest stays.
      data.characters.c1 = ready(character());
      update(sheet((s) => (s.system.ac.data.value = 15)));
      expect(region('ХП')).toBe(hp);
      expect(region('КЗ').className).toContain('lit');
      expect(hp.className).not.toContain('lit');
    });

    it('R-HL-U5: the server has no public sheet while the character is still there (deletion in progress) → no error screen', () => {
      setup();
      renderApp(signedIn(), [PATH]);
      data.publicSheets.c1 = { status: 'missing', fromCache: false, pending: false };
      act(() => push());
      expect(screen.queryByRole('heading', { name: 'Не вдалося відкрити лист' })).not.toBeInTheDocument();
      expect(region('ХП')).toBeInTheDocument();
      // Then the character goes: «Персонажа немає».
      data.characters.c1 = { status: 'missing', fromCache: false, pending: false };
      act(() => push());
      expect(screen.getByRole('heading', { name: 'Цього персонажа вже немає в кампанії' })).toBeInTheDocument();
    });

    it('R-HL-U6 (R-HL-04): three changes within 5 s keep HP lit and restart the 5 s', async () => {
      fakeNow();
      setup();
      renderApp(signedIn(), [PATH]);
      update(sheet((s) => (s.system.hp.data.current = 8)));
      await act(async () => vi.advanceTimersByTime(3_000));
      update(sheet((s) => (s.system.hp.data.current = 7)));
      await act(async () => vi.advanceTimersByTime(3_000));
      update(sheet((s) => (s.system.hp.data.current = 6)));
      await act(async () => vi.advanceTimersByTime(3_000));
      expect(region('ХП').className).toContain('lit');
      await act(async () => vi.advanceTimersByTime(2_100));
      expect(screen.queryByText('щойно змінилось')).not.toBeInTheDocument();
    });
  });
});
