import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest';
import { parseCreature } from '../../domain/bestiary';
import { parseNote } from '../../domain/notes';
import { actions, data, push, ready } from '../../test/mocks';
import { renderApp, setOnline, signedIn } from '../../test/session';

const NAME = 'Загублені копальні';

function setup(meta: Partial<{ fromCache: boolean; pending: boolean }> = {}, players = 2) {
  data.campaigns.k1 = ready({ id: 'k1', name: NAME, masterUid: 'u1', settings: { distanceUnit: 'm', weightUnit: 'kg' } }, meta);
  data.members.k1 = ready([
    { id: 'k1_u1', campaignId: 'k1', uid: 'u1', role: 'master', characterId: null },
    ...Array.from({ length: players }, (_, i) => ({
      id: `k1_p${i}`,
      campaignId: 'k1',
      uid: `p${i}`,
      role: 'player',
      characterId: `c${i}`,
    })),
  ]);
}

const nameField = () => screen.getByRole('textbox', { name: /^Назва/ });

describe('4 «Налаштування кампанії»', () => {
  it('SET-1: header, groups, players row, units, later rows, bottom menu', async () => {
    setup();
    const { router } = renderApp(signedIn(), ['/campaigns/k1/settings']);
    expect(screen.getByRole('heading', { level: 1, name: 'Налаштування' })).toBeInTheDocument();
    expect(screen.getByText(NAME, { selector: 'p' })).toBeInTheDocument();
    for (const h of ['Загальне', 'Одиниці виміру', 'Списки']) {
      expect(screen.getByRole('heading', { level: 2, name: h })).toBeInTheDocument();
    }
    expect(nameField()).toHaveValue(NAME);
    expect(nameField()).toBeRequired();
    expect(screen.getByText('Зберігається автоматично')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Відстань' })).getByRole('button', { name: 'метри' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(screen.getByRole('group', { name: 'Вага' })).getByRole('button', { name: 'кг' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Змінюється лише підпис у листах, числа не перераховуються')).toBeInTheDocument();
    expect(screen.getByText('Персонажі лишаться в гравців у меню «Персонажі»')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Небезпечна зона' })).not.toBeInTheDocument();
    const lists = screen.getByRole('heading', { level: 2, name: 'Списки' }).closest('section') as HTMLElement;
    expect(
      within(lists)
        .getAllByRole('link')
        .map((l) => l.getAttribute('aria-label') ?? l.textContent),
    ).toEqual(['Стани, 14']);
    const nav = screen.getByRole('navigation', { name: 'Меню кампанії' });
    expect(within(nav).getByRole('link', { name: 'Кампанія' })).toHaveAttribute('aria-current', 'page');
    await userEvent.click(screen.getByRole('link', { name: 'Гравці, 2' }));
    expect(router.state.location.pathname).toBe('/campaigns/k1/players');
  });

  it('SET-2: the name is saved on blur, trimmed; the same name is not written', async () => {
    setup();
    renderApp(signedIn(), ['/campaigns/k1/settings']);
    await userEvent.click(nameField());
    await userEvent.tab();
    expect(actions.updateCampaign).not.toHaveBeenCalled();
    await userEvent.clear(nameField());
    await userEvent.type(nameField(), '  Копальні  ');
    expect(actions.updateCampaign).not.toHaveBeenCalled();
    await userEvent.tab();
    expect(actions.updateCampaign).toHaveBeenCalledWith('k1', { name: 'Копальні' });
    expect(nameField()).toHaveValue('Копальні');
  });

  it('SET-3: empty or only spaces is not saved: danger and «Збережено попередню»', async () => {
    setup();
    renderApp(signedIn(), ['/campaigns/k1/settings']);
    await userEvent.clear(nameField());
    await userEvent.type(nameField(), '   ');
    await userEvent.tab();
    expect(actions.updateCampaign).not.toHaveBeenCalled();
    expect(nameField()).toHaveAttribute('aria-invalid', 'true');
    expect(nameField()).toHaveAccessibleDescription(`Введіть назву кампанії. Збережено попередню: «${NAME}»`);
    expect(screen.queryByText('Зберігається автоматично')).not.toBeInTheDocument();
    await userEvent.type(nameField(), 'Нова');
    expect(nameField()).not.toHaveAttribute('aria-invalid');
    await userEvent.tab();
    expect(actions.updateCampaign).toHaveBeenCalledWith('k1', { name: 'Нова' });
  });

  it('SET-4: the 61st character is not typed or pasted', async () => {
    setup();
    renderApp(signedIn(), ['/campaigns/k1/settings']);
    await userEvent.clear(nameField());
    await userEvent.click(nameField());
    await userEvent.paste('к'.repeat(70));
    expect(nameField()).toHaveValue('к'.repeat(60));
    await userEvent.tab();
    expect(actions.updateCampaign).toHaveBeenCalledWith('k1', { name: 'к'.repeat(60) });
  });

  it('SET-5: units change only the label setting; the pressed one writes nothing', async () => {
    setup();
    renderApp(signedIn(), ['/campaigns/k1/settings']);
    await userEvent.click(screen.getByRole('button', { name: 'метри' }));
    await userEvent.click(screen.getByRole('button', { name: 'кг' }));
    expect(actions.updateCampaign).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'фути' }));
    expect(actions.updateCampaign).toHaveBeenCalledWith('k1', { distanceUnit: 'ft' });
    await userEvent.click(screen.getByRole('button', { name: 'фунти' }));
    expect(actions.updateCampaign).toHaveBeenCalledWith('k1', { weightUnit: 'lb' });
  });

  it('SET-6 (0.3): the row «Стани» shows the count and opens the list; no «Назви характеристик» row', async () => {
    setup();
    const { router } = renderApp(signedIn(), ['/campaigns/k1/settings']);
    await userEvent.click(screen.getByRole('link', { name: 'Стани, 14' }));
    expect(router.state.location.pathname).toBe('/campaigns/k1/settings/conditions');
    expect(screen.queryByText('Назви характеристик')).not.toBeInTheDocument();
  });

  it('SET-7: offline: strip, the name and units still save', async () => {
    setOnline(false);
    setup({ fromCache: true });
    renderApp(signedIn(), ['/campaigns/k1/settings']);
    expect(screen.getByText("Зміни збережемо на пристрої й синхронізуємо, коли з'явиться інтернет")).toBeInTheDocument();
    expect(screen.queryByText('Зберігається автоматично')).not.toBeInTheDocument();
    await userEvent.clear(nameField());
    await userEvent.type(nameField(), 'Копальні');
    await userEvent.tab();
    expect(actions.updateCampaign).toHaveBeenCalledWith('k1', { name: 'Копальні' });
    await userEvent.click(screen.getByRole('button', { name: 'фути' }));
    expect(actions.updateCampaign).toHaveBeenCalledWith('k1', { distanceUnit: 'ft' });
  });

  it('SET-8: a new name from another device shows up unless the field is being edited', async () => {
    setup();
    renderApp(signedIn(), ['/campaigns/k1/settings']);
    act(() => {
      data.campaigns.k1 = ready({ ...data.campaigns.k1.data, name: 'Копальні' });
      push();
    });
    expect(nameField()).toHaveValue('Копальні');
    await userEvent.type(nameField(), ' 2');
    act(() => {
      data.campaigns.k1 = ready({ ...data.campaigns.k1.data, name: 'Інша' });
      push();
    });
    expect(nameField()).toHaveValue('Копальні 2');
  });

  it('SET-9: loading skeleton with the menu; no copy offline: error with two ways out', async () => {
    const first = renderApp(signedIn(), ['/campaigns/k1/settings']);
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Завантаження налаштувань')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Меню кампанії' })).toBeInTheDocument();
    first.unmount();

    setOnline(false);
    const { router } = renderApp(signedIn(), ['/campaigns/k1/settings']);
    expect(screen.getByRole('alert')).toHaveTextContent('Не вдалося відкрити налаштування');
    expect(screen.getByText('На пристрої немає збереженої копії, а сервер не відповідає. Перевірте інтернет')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Спробувати ще раз' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'До гравців' }));
    expect(router.state.location.pathname).toBe('/campaigns/k1');
  });

  it('SET-10: the campaign is gone on the server: back to the home screen', () => {
    data.campaigns.k1 = { status: 'missing', fromCache: false, pending: false };
    const { router } = renderApp(signedIn(), ['/campaigns/k1/settings']);
    expect(router.state.location.pathname).toBe('/campaigns');
  });
});

describe('28C «Видалити кампанію»', () => {
  async function openSheet() {
    await userEvent.click(screen.getByRole('button', { name: 'Видалити кампанію' }));
    return screen.getByRole('dialog', { name: `Видалити «${NAME}»?` });
  }

  it('DEL-1: points; «Видалити» only on the exact name (case kept, edge spaces trimmed); «Скасувати» changes nothing', async () => {
    setup();
    renderApp(signedIn(), ['/campaigns/k1/settings']);
    const sheet = await openSheet();
    for (const p of [
      'Гравці лишаться з персонажами без кампанії і побачать повідомлення',
      'Кампанія зникне з їхніх списків',
      'Повернути не можна',
    ]) {
      expect(within(sheet).getByText(p)).toBeInTheDocument();
    }
    expect(within(sheet).getByRole('button', { name: 'Скасувати' })).toHaveFocus();
    const field = within(sheet).getByRole('textbox', { name: 'Введіть назву кампанії для підтвердження' });
    const confirm = within(sheet).getByRole('button', { name: 'Видалити' });
    expect(confirm).toBeDisabled();
    await userEvent.type(field, 'загублені копальні');
    expect(confirm).toBeDisabled();
    await userEvent.clear(field);
    await userEvent.type(field, 'Загублені');
    expect(confirm).toBeDisabled();
    await userEvent.clear(field);
    await userEvent.type(field, `  ${NAME} `);
    expect(confirm).toBeEnabled();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Скасувати' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(actions.deleteCampaign).not.toHaveBeenCalled();
  });

  it('DEL-2: «Видалити» runs the delete once, shows «Видаляємо…», then the home screen', async () => {
    setup();
    let finish = () => {};
    actions.deleteCampaign.mockReturnValue(new Promise<void>((r) => (finish = r)));
    const { router } = renderApp(signedIn(), ['/campaigns/k1/settings']);
    const sheet = await openSheet();
    await userEvent.type(within(sheet).getByRole('textbox'), NAME);
    await userEvent.dblClick(within(sheet).getByRole('button', { name: 'Видалити' }));
    expect(actions.deleteCampaign).toHaveBeenCalledTimes(1);
    expect(actions.deleteCampaign).toHaveBeenCalledWith('k1', 'u1');
    expect(within(sheet).getByRole('button', { name: 'Видаляємо…' })).toBeDisabled();
    await act(async () => finish());
    expect(router.state.location.pathname).toBe('/campaigns');
  });

  it('HC-11 (138): a deleted campaign takes its «У копії були» names off the device; other campaigns keep theirs', async () => {
    setup();
    const hint = JSON.stringify({ names: ['Арін'], matched: [], dashboardShown: true, closed: false });
    localStorage.setItem('cod.restoredRoster.k1', hint);
    localStorage.setItem('cod.restoredRoster.k2', hint);
    renderApp(signedIn(), ['/campaigns/k1/settings']);
    const sheet = await openSheet();
    await userEvent.type(within(sheet).getByRole('textbox'), NAME);
    await userEvent.click(within(sheet).getByRole('button', { name: 'Видалити' }));
    await waitFor(() => expect(localStorage.getItem('cod.restoredRoster.k1')).toBeNull());
    expect(localStorage.getItem('cod.restoredRoster.k2')).toBe(hint);
  });

  it('DEL-3: offline: «Видалити» disabled with «Видалення потребує інтернету»', async () => {
    setOnline(false);
    setup({ fromCache: true });
    renderApp(signedIn(), ['/campaigns/k1/settings']);
    const sheet = await openSheet();
    await userEvent.type(within(sheet).getByRole('textbox'), NAME);
    expect(within(sheet).getByText('Видалення потребує інтернету')).toBeInTheDocument();
    const confirm = within(sheet).getByRole('button', { name: 'Видалити' });
    expect(confirm).toBeDisabled();
    await userEvent.click(confirm);
    expect(actions.deleteCampaign).not.toHaveBeenCalled();
    act(() => setOnline(true));
    expect(within(sheet).queryByText('Видалення потребує інтернету')).not.toBeInTheDocument();
    expect(confirm).toBeEnabled();
  });

  it('DEL-4: a failed delete says so and can be repeated (it finishes the interrupted one)', async () => {
    setup();
    actions.deleteCampaign.mockRejectedValueOnce(new Error('unavailable'));
    const { router } = renderApp(signedIn(), ['/campaigns/k1/settings']);
    const sheet = await openSheet();
    await userEvent.type(within(sheet).getByRole('textbox'), NAME);
    await userEvent.click(within(sheet).getByRole('button', { name: 'Видалити' }));
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Не вдалося видалити кампанію');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Видалити' }));
    expect(actions.deleteCampaign).toHaveBeenCalledTimes(2);
    await screen.findByRole('heading', { level: 1, name: /./ });
    expect(router.state.location.pathname).toBe('/campaigns');
  });

  it('DEL-5: the network drops mid-delete: «Видалити» comes back when it returns', async () => {
    setup();
    actions.deleteCampaign.mockReturnValue(new Promise<void>(() => {}));
    renderApp(signedIn(), ['/campaigns/k1/settings']);
    const sheet = await openSheet();
    await userEvent.type(within(sheet).getByRole('textbox'), NAME);
    await userEvent.click(within(sheet).getByRole('button', { name: 'Видалити' }));
    act(() => setOnline(false));
    expect(within(sheet).getByText('Видалення потребує інтернету')).toBeInTheDocument();
    act(() => setOnline(true));
    expect(within(sheet).getByRole('alert')).toHaveTextContent('Не вдалося видалити кампанію');
    expect(within(sheet).getByRole('button', { name: 'Видалити' })).toBeEnabled();
  });
});

describe('«Зберегти копію кампанії» (decision 131)', () => {
  const time = new Date('2026-12-01T10:00:00Z');
  beforeEach(() => {
    data.notes.k1 = ready([parseNote('n1', { name: 'План', text: 'Табір', pinned: true, createdAt: time, updatedAt: time })]);
  });
  afterEach(() => vi.restoreAllMocks());

  it('CB-01: above «Видалити кампанію»; a JSON file with settings, descriptions, combat, roster; works offline', async () => {
    setup({}, 1);
    data.campaigns.k1.data.settings = {
      distanceUnit: 'ft',
      weightUnit: 'lb',
      conditions: ['Виснаження', 'Натхненний'],
      conditionDescriptions: { Натхненний: 'Перевага' },
    };
    data.campaignCharacters.k1 = ready([{ id: 'c0', name: 'Арін', className: 'Паладин', level: 3, ownerUid: 'p0', campaignId: 'k1' }]);
    data.combats.k1 = ready({
      round: 2,
      turn: null,
      entries: [
        { kind: 'player', id: 'p_p0', uid: 'p0', order: 1, initiative: 10 },
        {
          kind: 'npc',
          id: 'n1',
          order: 2,
          initiative: 5,
          name: 'Гоблін',
          hp: 7,
          hpMax: 7,
          ac: 15,
          conditions: { items: [], exhaustion: 0 },
          notes: '',
          group: null,
          groupIndex: null,
        },
      ],
      out: [],
    });
    data.appliedStates.k1 = ready([{ id: 'a1', characterId: 'c0', state: 'Натхненний' }]);
    const saved: { name: string; blob: Blob }[] = [];
    URL.createObjectURL = vi.fn((blob: Blob) => {
      saved.push({ name: '', blob });
      return 'blob:test';
    });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved[saved.length - 1]!.name = this.download;
    });
    data.bestiary = ready([parseCreature('c1', { name: 'Гоблін', notes: 'Боягузи' })]);
    setOnline(false);
    renderApp(signedIn(), ['/campaigns/k1/settings']);
    expect(screen.getByText('У файлі будуть усі нотатки сесії й весь ваш бестіарій з нотатками майстра. Не надсилайте файл гравцям')).toBeInTheDocument();
    const save = screen.getByRole('button', { name: 'Зберегти копію кампанії' });
    const del = screen.getByRole('button', { name: 'Видалити кампанію' });
    expect(save.compareDocumentPosition(del) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(save);
    expect(saved).toHaveLength(1);
    expect(saved[0]!.name).toMatch(/^kampaniia-.+\.json$/);
    const file = JSON.parse(await saved[0]!.blob.text());
    expect(file).toMatchObject({
      format: 'callofdungeons.campaign',
      formatVersion: 3,
      notes: [{ name: 'План', text: 'Табір', pinned: true, createdAt: '2026-12-01T10:00:00.000Z' }],
      bestiary: [{ id: 'c1', name: 'Гоблін', notes: 'Боягузи' }],
      campaign: {
        name: NAME,
        settings: {
          distanceUnit: 'ft',
          weightUnit: 'lb',
          conditions: ['Виснаження', 'Натхненний'],
          conditionDescriptions: { Натхненний: 'Перевага' },
        },
      },
      combat: { round: 2, out: {} },
      roster: [{ name: 'Арін', className: 'Паладин', level: 3 }],
      appliedStates: [{ character: 'Арін', state: 'Натхненний' }],
    });
    expect(Object.keys(file.combat.participants)).toEqual(['p_p0', 'n1']);
    expect(screen.getByText('Копію кампанії збережено у файл')).toBeInTheDocument();
  });

  it.each([
    ['BB-09 offline, never loaded', false, [], true, /Копія збережеться, коли з'явиться мережа/],
    ['online, only the device copy so far', true, [parseCreature('c1', { name: 'Гоблін' })], true, /Завантажуємо бестіарій/],
  ])('%s: no file, the reason; saved by itself when the server answers', async (_, online, list, fromCache, text) => {
    setup({}, 1);
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = () => undefined;
    setOnline(online);
    data.bestiary = ready(list, { fromCache });
    renderApp(signedIn(), ['/campaigns/k1/settings']);
    const save = screen.getByRole('button', { name: 'Зберегти копію кампанії' });
    await userEvent.click(save);
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(click).not.toHaveBeenCalled();
    act(() => {
      setOnline(true);
      data.bestiary = ready(list);
      push();
    });
    expect(screen.queryByText(text)).toBeNull();
    expect(click).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['NT-20 offline, notes never loaded', false, /^Нотатки сесії ще не завантажено.*коли з'явиться мережа/],
    ['online, only the device copy so far', true, /Завантажуємо нотатки сесії/],
  ])('%s: no file, the reason; saved by itself when the server answers', async (_, online, text) => {
    setup({}, 1);
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = () => undefined;
    data.bestiary = ready([]);
    data.notes.k1 = ready([], { fromCache: true });
    if (online) localStorage.setItem('cod.synced.notes:k1', '1');
    setOnline(online);
    renderApp(signedIn(), ['/campaigns/k1/settings']);
    await userEvent.click(screen.getByRole('button', { name: 'Зберегти копію кампанії' }));
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(click).not.toHaveBeenCalled();
    act(() => {
      setOnline(true);
      data.notes.k1 = ready([]);
      push();
    });
    expect(screen.queryByText(text)).toBeNull();
    expect(click).toHaveBeenCalledTimes(1);
  });
});
