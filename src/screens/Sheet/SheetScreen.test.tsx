import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { newPublicSheet } from '../../domain/sheet';
import type { PublicSheet } from '../../domain/types';
import { actions, data, push, ready } from '../../test/mocks';
import { renderApp, setOnline, signedIn } from '../../test/session';

// Collapse toggles (рішення 16, `aria-expanded`) and plates that open their
// description (125, `aria-haspopup`) change nothing in the sheet.
const changeButtons = (b: HTMLElement[]) =>
  b.filter((e) => !e.hasAttribute('aria-expanded') && e.getAttribute('aria-haspopup') !== 'dialog');

const character = (over: object = {}) => ({
  id: 'c1',
  ownerUid: 'u1',
  characterCode: 'N4RXK7QM',
  campaignId: null,
  unlinkReason: null,
  name: 'Арін',
  className: 'Паладин',
  level: 3,
  race: 'людина',
  summary: {},
  lastChangedAt: null,
  createdAt: null,
  ...over,
});

function sheet(edit: (s: PublicSheet) => void = () => {}) {
  const s = newPublicSheet();
  s.system.hp.data = { current: 24, max: 31, temp: 0, deathSaves: { successes: 0, failures: 0 } };
  s.system.ac.data.value = 16;
  s.system.initiativeBonus.data.value = 3;
  s.system.passivePerception.data.value = 13;
  edit(s);
  return s;
}

function open(pub = sheet(), meta: object = {}, state?: object) {
  data.characters.c1 = ready(character(), meta);
  data.publicSheets.c1 = ready(pub, meta);
  data.privateSheets.c1 = { status: 'missing', fromCache: false, pending: false };
  return renderApp(signedIn(), [{ pathname: '/characters/c1', state }]);
}

const region = (name: string) => screen.getByRole('region', { name });

describe('1 «Гра», 31, states of the sheet', () => {
  it('SH-1: header, tabs and the combat tab: HP, tiles, collapsed «Стани»', () => {
    data.campaigns.k1 = ready({ id: 'k1', name: 'Тіні Ейрдейлу', settings: {} });
    data.characters.c1 = ready(character({ campaignId: 'k1' }));
    data.publicSheets.c1 = ready(sheet());
    data.privateSheets.c1 = { status: 'missing', fromCache: false, pending: false };
    renderApp(signedIn(), ['/characters/c1']);
    expect(screen.getByRole('heading', { level: 1, name: 'Арін' })).toBeInTheDocument();
    expect(screen.getByText('Паладин рів. 3 · людина · Тіні Ейрдейлу')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Гра', pressed: true })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Основна', selected: true })).toBeInTheDocument();
    expect(within(region('ХП')).getByRole('button', { name: 'ХП 24 з 31. Ввести точне значення' })).toBeInTheDocument();
    expect(within(region('ХП')).getByRole('img', { name: 'Видно майстру' })).toBeInTheDocument();
    expect(region('КЗ')).toHaveTextContent('16');
    expect(region('Ініціатива')).toHaveTextContent('+3');
    expect(region('Пас. уваж.')).toHaveTextContent('13');
    expect(within(region('Стани')).getByRole('button', { name: 'Додати стан' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Смерть-рятунки' })).not.toBeInTheDocument();
  });

  it('SH-2 (31): HP 0: death saves shown; ± and the exact value write through changeHp', async () => {
    open(sheet((s) => (s.system.hp.data = { current: 0, max: 0, temp: 0, deathSaves: { successes: 1, failures: 0 } })));
    const ds = region('Смерть-рятунки');
    expect(within(ds).getByRole('group', { name: 'Успіхи: 1 з 3' })).toBeInTheDocument();
    await userEvent.click(within(ds).getByRole('button', { name: 'Провали: 2' }));
    expect(actions.changeDeathSaves).toHaveBeenLastCalledWith('c1', { successes: 1, failures: 2 });
    // A tap on the last marked circle takes it back.
    await userEvent.click(within(ds).getByRole('button', { name: 'Успіхи: 1' }));
    expect(actions.changeDeathSaves).toHaveBeenLastCalledWith('c1', { successes: 0, failures: 0 });

    const hp = region('ХП');
    expect(within(hp).getByRole('button', { name: 'Мінус 1 ХП' })).toBeDisabled();
    await userEvent.click(within(hp).getByRole('button', { name: 'Плюс 1 ХП' }));
    expect(actions.changeHp).toHaveBeenLastCalledWith('c1', expect.objectContaining({ current: 0 }), { current: 1 });
    await userEvent.click(within(hp).getByRole('button', { name: /^ХП 0 з 0/ }));
    const exact = screen.getByRole('textbox', { name: 'Поточні ХП' });
    expect(exact).toHaveFocus();
    await userEvent.clear(exact);
    await userEvent.type(exact, '12{Enter}');
    expect(actions.changeHp).toHaveBeenLastCalledWith('c1', expect.anything(), { current: 12 });
  });

  it('SH-3: a value that is not an integer or below 0 is not written', async () => {
    open();
    await userEvent.click(screen.getByRole('button', { name: /^ХП 24 з 31/ }));
    const exact = screen.getByRole('textbox', { name: 'Поточні ХП' });
    await userEvent.clear(exact);
    await userEvent.type(exact, '-3{Enter}');
    await userEvent.click(screen.getByRole('button', { name: /^ХП 24 з 31/ }));
    await userEvent.clear(screen.getByRole('textbox', { name: 'Поточні ХП' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Поточні ХП' }), '2.5{Enter}');
    expect(actions.changeHp).not.toHaveBeenCalled();
  });

  it('SH-4: loading shows the skeleton; no copy offline shows the error with «Ще раз»', () => {
    renderApp(signedIn(), ['/characters/c1']);
    expect(screen.getByText('Завантаження з пристрою, потім з мережі')).toBeInTheDocument();
    act(() => setOnline(false));
    expect(screen.getByRole('heading', { name: 'Не вдалося відкрити лист' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ще раз' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'На головний екран' })).toHaveLength(2);
  });

  it('SH-5: offline with a device copy: the sheet works with the strip', async () => {
    setOnline(false);
    open(sheet(), { fromCache: true, pending: true });
    expect(screen.getByText('Без мережі.')).toBeInTheDocument();
    await userEvent.click(within(region('ХП')).getByRole('button', { name: 'Мінус 1 ХП' }));
    expect(actions.changeHp).toHaveBeenCalled();
  });

  it('P2-01, P2-03 (17): «−» lowers temporary HP first; «+» never touches it', async () => {
    open(sheet((s) => (s.system.hp.data = { current: 20, max: 30, temp: 5, deathSaves: { successes: 0, failures: 0 } })));
    await userEvent.click(within(region('ХП')).getByRole('button', { name: 'Мінус 1 ХП' }));
    expect(actions.changeHp).toHaveBeenLastCalledWith('c1', expect.objectContaining({ current: 20, temp: 5 }), { temp: 4 });
    await userEvent.click(within(region('ХП')).getByRole('button', { name: 'Плюс 1 ХП' }));
    expect(actions.changeHp).toHaveBeenLastCalledWith('c1', expect.objectContaining({ temp: 5 }), { current: 21 });
  });

  it('P2 (17): current 0 with temporary HP left — «−» still lowers temporary', async () => {
    open(sheet((s) => (s.system.hp.data = { current: 0, max: 30, temp: 2, deathSaves: { successes: 0, failures: 0 } })));
    const minus = within(region('ХП')).getByRole('button', { name: 'Мінус 1 ХП' });
    expect(minus).toBeEnabled();
    await userEvent.click(minus);
    expect(actions.changeHp).toHaveBeenLastCalledWith('c1', expect.anything(), { temp: 1 });
  });

  it('SH-6: the character is gone on the server: a screen with the way home', () => {
    data.characters.c1 = { status: 'missing', fromCache: false, pending: false };
    renderApp(signedIn(), ['/characters/c1']);
    expect(screen.getByRole('heading', { name: 'Цього персонажа вже немає' })).toBeInTheDocument();
  });

  it('SH-7 (20C for edits): a write refused by the server shows the error strip', async () => {
    actions.changeHp.mockRejectedValue(new Error('permission-denied'));
    open();
    await userEvent.click(within(region('ХП')).getByRole('button', { name: 'Плюс 1 ХП' }));
    expect(await screen.findByText('Не вдалося зберегти зміну.')).toBeInTheDocument();
  });

  it('SH-8: an empty tab in «Гра» leads to «Збірка»; ← goes home', async () => {
    const { router } = open();
    await userEvent.click(screen.getByRole('tab', { name: 'Нотатки' }));
    expect(screen.getByRole('heading', { name: 'У вкладці «Нотатки» ще порожньо' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Перейти в «Збірку»' }));
    expect(screen.getByRole('button', { name: 'Збірка', pressed: true })).toBeInTheDocument();
    expect(screen.getByText('Додайте блок')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'На головний екран' }));
    expect(router.state.location.pathname).toBe('/characters');
  });

  it('SH-9: «Синхронізовано» appears after the network returns and the queue is sent, then hides', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setOnline(false);
    open(sheet(), { fromCache: true, pending: true });
    data.publicSheets.c1 = ready(sheet());
    data.characters.c1 = ready(character());
    act(() => setOnline(true));
    expect(await screen.findByText('Синхронізовано')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(3100));
    expect(screen.queryByText('Синхронізовано')).not.toBeInTheDocument();
    vi.useRealTimers();
  });
});

describe('«Стани» (spec розд. 3)', () => {
  it('ST-1: add from the list; present ones inactive «вже є»; first one expands the block', async () => {
    open(sheet((s) => (s.system.conditions.data = { items: ['Отруєний'], exhaustion: 0 })));
    const block = region('Стани');
    expect(within(block).getByText('Отруєний')).toBeInTheDocument();
    await userEvent.click(within(block).getByRole('button', { name: 'Додати стан' }));
    const dialog = screen.getByRole('dialog', { name: 'Додати стан' });
    expect(within(dialog).getByRole('button', { name: /Отруєний/ })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: /Отруєний/ })).toHaveTextContent('вже є');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Осліплений' }));
    expect(actions.changeConditions).toHaveBeenCalledWith('c1', { items: ['Отруєний', 'Осліплений'], exhaustion: 0 });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('ST-2: custom: trimmed, 30 characters max, repeats ignoring case and «Виснаження» refused', async () => {
    open(sheet((s) => (s.system.conditions.data = { items: ['Отруєний'], exhaustion: 0 })));
    await userEvent.click(screen.getByRole('button', { name: 'Додати стан' }));
    const dialog = screen.getByRole('dialog', { name: 'Додати стан' });
    const input = within(dialog).getByRole('textbox', { name: 'Свій стан' });
    const add = within(dialog).getByRole('button', { name: 'Додати' });
    await userEvent.click(add);
    expect(within(dialog).getByText('Введіть назву стану')).toBeInTheDocument();
    await userEvent.type(input, 'отруєний');
    await userEvent.click(add);
    expect(within(dialog).getByText('Такий стан уже є')).toBeInTheDocument();
    await userEvent.clear(input);
    await userEvent.type(input, 'виснаження');
    await userEvent.click(add);
    expect(within(dialog).getByText('Такий стан уже є')).toBeInTheDocument();
    await userEvent.clear(input);
    await userEvent.type(input, 'я'.repeat(31));
    expect(input).toHaveValue('я'.repeat(30));
    await userEvent.clear(input);
    await userEvent.type(input, "  П'яний 🍺 ");
    await userEvent.click(add);
    expect(actions.changeConditions).toHaveBeenCalledTimes(1);
    expect(actions.changeConditions).toHaveBeenCalledWith('c1', { items: ['Отруєний', "П'яний 🍺"], exhaustion: 0 });
  });

  it('ST-3: exhaustion: added at level 1, the chip opens levels 1–6, × removes it all', async () => {
    open(sheet((s) => (s.system.conditions.data = { items: [], exhaustion: 2 })));
    const block = region('Стани');
    await userEvent.click(within(block).getByRole('button', { name: 'Виснаження 2. Змінити рівень' }));
    const levels = screen.getByRole('dialog', { name: 'Рівень виснаження' });
    expect(within(levels).getByRole('button', { name: '2', pressed: true })).toBeInTheDocument();
    expect(within(levels).getAllByRole('button', { pressed: false })).toHaveLength(5);
    await userEvent.click(within(levels).getByRole('button', { name: '6' }));
    expect(actions.changeConditions).toHaveBeenLastCalledWith('c1', { items: [], exhaustion: 6 });
    await userEvent.click(within(block).getByRole('button', { name: 'Зняти стан «Виснаження»' }));
    expect(actions.changeConditions).toHaveBeenLastCalledWith('c1', { items: [], exhaustion: 0 });
  });

  it('ST-4 (125): without a campaign a tap on a plate opens the name only; × removes only that one', async () => {
    open(sheet((s) => (s.system.conditions.data = { items: ['Отруєний', "П'яний"], exhaustion: 0 })));
    await userEvent.click(screen.getByRole('button', { name: 'Отруєний' }));
    const info = screen.getByRole('dialog', { name: 'Отруєний' });
    expect(info.querySelector('p')).toBeNull();
    await userEvent.click(within(info).getByRole('button', { name: 'Закрити' }));
    await userEvent.click(screen.getByRole('button', { name: 'Зняти стан «Отруєний»' }));
    expect(actions.changeConditions).toHaveBeenCalledWith('c1', { items: ["П'яний"], exhaustion: 0 });
  });

  it('SL-03, SL-04 (125, 126): in a campaign the plate opens the description; a name not in the list — name only', async () => {
    data.campaigns.k1 = ready({
      id: 'k1',
      name: 'Тіні Ейрдейлу',
      masterUid: 'm',
      settings: { conditions: ['Отрута', 'Осліплений'], conditionDescriptions: { Отрута: '– перешкода на атаки\n– перешкода на перевірки' } },
    });
    data.characters.c1 = ready(character({ campaignId: 'k1' }));
    data.publicSheets.c1 = ready(sheet((s) => (s.system.conditions.data = { items: ['Отруєний', 'отрута'], exhaustion: 0 })));
    data.privateSheets.c1 = { status: 'missing', fromCache: false, pending: false };
    renderApp(signedIn(), ['/characters/c1']);
    await userEvent.click(screen.getByRole('button', { name: 'отрута' }));
    const info = screen.getByRole('dialog', { name: 'отрута' });
    expect(info).toHaveTextContent('– перешкода на атаки');
    expect(within(info).getByText(/перешкода на перевірки/).textContent).toBe('– перешкода на атаки\n– перешкода на перевірки');
    await userEvent.click(within(info).getByRole('button', { name: 'Закрити' }));
    // Renamed in the list (126): the old plate keeps its name and shows it only.
    await userEvent.click(screen.getByRole('button', { name: 'Отруєний' }));
    expect(screen.getByRole('dialog', { name: 'Отруєний' }).querySelector('p')).toBeNull();
  });

  it('ST-5: at 20 conditions «+ стан» is inactive with the hint', () => {
    const items = Array.from({ length: 19 }, (_, i) => `Стан ${i}`);
    open(sheet((s) => (s.system.conditions.data = { items, exhaustion: 1 })));
    expect(screen.getByRole('button', { name: 'Додати стан' })).toBeDisabled();
    expect(screen.getByText('Не більше 20 станів')).toBeInTheDocument();
  });

  it('ST-6: the dialog closes with Esc and with ✕', async () => {
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Додати стан' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Додати стан' }));
    await userEvent.click(screen.getByRole('button', { name: 'Закрити' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('regular blocks in «Гра»', () => {
  const withBlocks = () =>
    sheet((s) => {
      s.tabs.combat!.blocks = {
        a: { type: 'grid', title: 'Характеристики', order: 5, mode: 'static', locked: true, data: { cells: [{ name: 'СИЛ', value: '+2', note: '15' }] } },
        b: { type: 'slots', title: 'Слоти заклять', order: 6, mode: 'dynamic', locked: false, data: { '1': { total: 4, used: 2 } } },
        c: { type: 'resource', title: 'Кості здоров’я', order: 7, mode: 'dynamic', locked: false, data: { current: 2, max: 3 } },
        d: { type: 'number', title: 'Золото', order: 8, mode: 'static', locked: false, data: { value: 20 } },
        e: { type: 'list', title: 'Мови', order: 9, mode: 'dynamic', locked: false, data: { items: ['Загальна'] } },
        f: { type: 'text', title: 'Нотатка', order: 10, mode: 'dynamic', locked: false, data: { text: 'стара' } },
      };
    });

  it('RB-1 / PT-05: static blocks only show, with the lock icon (no words); dynamic ones change', async () => {
    open(withBlocks());
    expect(within(region('Характеристики')).getByRole('img', { name: 'Статичний: у грі не змінюється' })).toBeInTheDocument();
    expect(region('Характеристики')).not.toHaveTextContent('статичний');
    expect(region('Характеристики')).toHaveTextContent('СИЛ+215');
    expect(within(region('Золото')).queryByRole('textbox')).not.toBeInTheDocument();

    const slots = region('Слоти заклять');
    expect(within(slots).getByLabelText('1 рівень: доступно 2 з 4')).toBeInTheDocument();
    // Available slots fill from the left, used ones stay on the right.
    const pips = Array.from(slots.querySelectorAll('.slotsPips > .slot'));
    expect(pips.map((p) => p.classList.contains('used'))).toEqual([false, false, true, true]);
    await userEvent.click(within(slots).getByRole('button', { name: '1 рівень: витратити комірку' }));
    expect(actions.changeBlockData).toHaveBeenLastCalledWith('c1', { sheet: 'public', tabId: 'combat', blockId: 'b' }, { '1': { total: 4, used: 3 } });
    await userEvent.click(within(slots).getByRole('button', { name: '1 рівень: повернути комірку' }));
    expect(actions.changeBlockData).toHaveBeenLastCalledWith('c1', expect.anything(), { '1': { total: 4, used: 1 } });

    await userEvent.click(within(region('Кості здоров’я')).getByRole('button', { name: 'Кості здоров’я: мінус 1' }));
    expect(actions.changeBlockData).toHaveBeenLastCalledWith('c1', expect.anything(), { rows: [{ name: '', current: 1, max: 3 }] });

    // A dynamic list changes its numbers in «Гра»; a row written before v30 (plain text)
    // is a row without mark and is written in the new shape on the first change.
    const list = region('Мови');
    expect(within(list).queryByRole('textbox')).not.toBeInTheDocument();
    await userEvent.click(within(list).getByRole('button', { name: 'Загальна, число: порожньо. Змінити' }));
    await userEvent.type(within(list).getByRole('textbox', { name: 'Загальна, число' }), ' рідна {Enter}');
    expect(actions.changeBlockData).toHaveBeenLastCalledWith('c1', expect.anything(), {
      items: [{ kind: 'row', mark: null, name: 'Загальна', value: 'рідна' }],
    });

    const text = within(region('Нотатка')).getByRole('textbox', { name: 'Нотатка' });
    await userEvent.clear(text);
    await userEvent.type(text, 'нова');
    await userEvent.tab();
    expect(actions.changeBlockData).toHaveBeenLastCalledWith('c1', expect.anything(), { text: 'нова' });
  });

  it('RB-2: a private block carries «приховано від майстра» and writes to sheet/private', async () => {
    data.characters.c1 = ready(character());
    data.publicSheets.c1 = ready(sheet());
    data.privateSheets.c1 = ready({
      schemaVersion: 1,
      tabs: {
        notes: {
          title: 'Нотатки',
          order: 2,
          blocks: {
            p: { type: 'list', title: 'Особисті', order: 0, mode: 'dynamic', locked: false, data: { items: [{ kind: 'row', mark: 'proficient', name: 'Борг', value: '' }] } },
          },
        },
      },
    });
    renderApp(signedIn(), ['/characters/c1']);
    await userEvent.click(screen.getByRole('tab', { name: 'Нотатки' }));
    const block = region('Особисті');
    expect(within(block).getByRole('img', { name: 'Приховано від майстра' })).toBeInTheDocument();
    await userEvent.click(within(block).getByRole('button', { name: 'Борг: володіння' }));
    expect(actions.changeBlockData).toHaveBeenCalledWith('c1', { sheet: 'private', tabId: 'notes', blockId: 'p' }, {
      items: [{ kind: 'row', mark: 'expertise', name: 'Борг', value: '' }],
    });
  });
});

describe('31, 32: minimal block set and list rows (spec розд. 3, v30)', () => {
  const skillsRef = (s: PublicSheet) => ({ sheet: 'public', tabId: 'skills', blockId: Object.keys(s.tabs.skills!.blocks)[0] });

  it('LST-1 (31): «Бій» has empty «Характеристики» after «Стани»; tabs «Бій», «Навички», «Закляття», «Нотатки»', () => {
    open(sheet());
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Основна', 'Навички', 'Закляття', 'Нотатки']);
    const abil = region('Характеристики');
    expect(within(abil).getByRole('img', { name: 'Статичний: у грі не змінюється' })).toBeInTheDocument();
    expect(abil).toHaveTextContent('СИЛ——СПР——СТА——ІНТ——МУД——ХАР——');
  });

  it('GR-01, GR-03, GR-04, GR-06 (270): six short cells in one row in «Гра»; a long value, a 7th cell or «Збірка» — 3 per row', () => {
    const grid = () => within(region('Характеристики')).getByRole('list');
    const edit = (change: (cells: { name: string; value: string; note: string }[]) => void) =>
      sheet((s) => {
        const block = Object.values(s.tabs.combat!.blocks).find((x) => x.type === 'grid')!;
        change((block.data as { cells: { name: string; value: string; note: string }[] }).cells);
      });
    let view = open(sheet());
    expect(grid()).toHaveClass('gridRow');
    view.unmount();
    view = open(edit((c) => (c[0]!.value = '16 (+3)')));
    expect(grid()).not.toHaveClass('gridRow');
    view.unmount();
    view = open(edit((c) => c.push({ name: 'УДА', value: '', note: '' })));
    expect(grid()).not.toHaveClass('gridRow');
    view.unmount();
    open(sheet(), {}, { mode: 'build' });
    expect(grid()).not.toHaveClass('gridRow');
  });

  it('LST-2 (32), SAV-01: «Навички й рятунки»: 6 headers, 24 rows, all ○, numbers empty; static in «Гра»: marks only show', async () => {
    open(sheet());
    await userEvent.click(screen.getByRole('tab', { name: 'Навички' }));
    const block = region('Навички й рятунки');
    expect(within(block).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['СИЛ', 'СПР', 'СТА', 'ІНТ', 'МУД', 'ХАР']);
    expect(within(block).getAllByRole('listitem')).toHaveLength(30);
    expect(within(block).getAllByRole('img', { name: /: без володіння$/ })).toHaveLength(24);
    expect(within(block).getByRole('img', { name: 'Скритність: без володіння' })).toBeInTheDocument();
    expect(changeButtons(within(block).queryAllByRole('button'))).toHaveLength(0);
    expect(within(block).getAllByLabelText('порожньо')).toHaveLength(24);
    expect(within(block).getByText('○ без володіння · ● володіння · ◆ експертиза')).toBeInTheDocument();
  });

  it('P2-04, P2-05 (16): SAV-06: 24 rows → ˅ collapses to «Навички й рятунки · 24», kept on this device only', async () => {
    const s = sheet();
    const view = open(s);
    await userEvent.click(screen.getByRole('tab', { name: 'Навички' }));
    const toggle = within(region('Навички й рятунки')).getByRole('button', { name: 'Згорнути Навички й рятунки' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(toggle);
    expect(region('Навички й рятунки')).toHaveTextContent('Навички й рятунки · 24');
    expect(within(region('Навички й рятунки')).queryAllByRole('listitem')).toHaveLength(0);
    expect(within(region('Навички й рятунки')).getByRole('button', { name: 'Розгорнути Навички й рятунки' })).toHaveAttribute('aria-expanded', 'false');
    view.unmount();
    open(s);
    await userEvent.click(screen.getByRole('tab', { name: 'Навички' }));
    expect(within(region('Навички й рятунки')).queryAllByRole('listitem')).toHaveLength(0);
  });

  it('P2-05: on a device without the stored state the block is expanded; no write to the database', async () => {
    open(sheet());
    await userEvent.click(screen.getByRole('tab', { name: 'Навички' }));
    expect(within(region('Навички й рятунки')).getAllByRole('listitem')).toHaveLength(30);
    await userEvent.click(within(region('Навички й рятунки')).getByRole('button', { name: 'Згорнути Навички й рятунки' }));
    expect(actions.changeBlockData).not.toHaveBeenCalled();
  });

  it('P2-06 (16): a tap on the group header «СИЛ» hides its rows only', async () => {
    open(sheet());
    await userEvent.click(screen.getByRole('tab', { name: 'Навички' }));
    const block = region('Навички й рятунки');
    await userEvent.click(within(block).getByRole('button', { name: 'Згорнути СИЛ' }));
    expect(within(block).queryByText('Атлетика')).not.toBeInTheDocument();
    expect(within(block).queryByText('РЯТУНОК СИЛ')).not.toBeInTheDocument();
    expect(within(block).getByText('Акробатика')).toBeInTheDocument();
    expect(within(block).getByRole('button', { name: 'Розгорнути СИЛ' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('P2 (16): exactly 10 rows — no ˅; the 11th row brings it', async () => {
    const list = (n: number) => (s: PublicSheet) => {
      const id = Object.keys(s.tabs.skills!.blocks)[0]!;
      s.tabs.skills!.blocks[id]!.data = {
        items: Array.from({ length: n }, (_, i) => ({ kind: 'row', mark: null, name: `Р${i + 1}`, value: '' })),
      };
    };
    const view = open(sheet(list(10)));
    await userEvent.click(screen.getByRole('tab', { name: 'Навички' }));
    expect(within(region('Навички й рятунки')).queryByRole('button', { name: 'Згорнути Навички й рятунки' })).not.toBeInTheDocument();
    view.unmount();
    open(sheet(list(11)));
    await userEvent.click(screen.getByRole('tab', { name: 'Навички' }));
    expect(within(region('Навички й рятунки')).getByRole('button', { name: 'Згорнути Навички й рятунки' })).toBeInTheDocument();
  });

  it('LST-3: in «Збірка» a tap on the mark goes ○ → ● and writes the whole list once; the number is kept as typed', async () => {
    const s = sheet();
    open(s, {}, { mode: 'build' });
    await userEvent.click(screen.getByRole('tab', { name: 'Навички' }));
    const block = region('Навички й рятунки');
    await userEvent.click(within(block).getByRole('button', { name: 'Скритність: без володіння' }));
    expect(actions.changeBlockData).toHaveBeenCalledTimes(1);
    const [, ref, written] = vi.mocked(actions.changeBlockData).mock.calls[0]!;
    expect(ref).toEqual(skillsRef(s));
    const items = (written as { items: { name: string; mark?: string }[] }).items;
    expect(items).toHaveLength(30);
    expect(items.find((i) => i.name === 'Скритність')).toEqual({ kind: 'row', mark: 'proficient', name: 'Скритність', value: '' });

    await userEvent.type(within(block).getByRole('textbox', { name: 'Атлетика, число' }), '−1{Enter}');
    const last = vi.mocked(actions.changeBlockData).mock.lastCall![2] as { items: { name: string; value?: string; mark?: string }[] };
    expect(last.items.find((i) => i.name === 'Атлетика')).toEqual({ kind: 'row', mark: 'none', name: 'Атлетика', value: '−1' });
  });

  it('LST-4: a static list locked before 0.3 is edited in «Збірка» (decision 101); a number over 10 characters is cut', async () => {
    open(
      sheet((s) => {
        s.tabs.skills!.blocks = {
          l: { type: 'list', title: 'Рятунки', order: 0, mode: 'static', locked: true, data: { items: [{ kind: 'row', mark: 'expertise', name: 'СИЛ', value: '+5' }] } },
          m: { type: 'list', title: 'Мови', order: 1, mode: 'dynamic', locked: false, data: { items: [{ kind: 'row', mark: null, name: 'Загальна', value: '' }] } },
        };
      }),
      {},
      { mode: 'build' },
    );
    await userEvent.click(screen.getByRole('tab', { name: 'Навички' }));
    expect(within(region('Рятунки')).getAllByRole('textbox').length).toBeGreaterThan(0);
    expect(region('Рятунки')).not.toHaveTextContent('Заблоковано');
    // A row without mark: no mark icon and no hint under the list.
    const langs = region('Мови');
    expect(within(langs).queryByRole('img')).not.toBeInTheDocument();
    expect(within(langs).queryByText(/без володіння/)).not.toBeInTheDocument();
    await userEvent.click(within(langs).getByRole('button', { name: 'Дії: Загальна' }));
    const menu = screen.getByRole('dialog', { name: 'Загальна' });
    expect(within(menu).getByRole('switch', { name: 'Позначка володіння' })).not.toBeChecked();
    await userEvent.click(within(menu).getByRole('button', { name: 'Закрити' }));
    await userEvent.type(within(langs).getByRole('textbox', { name: 'Загальна, число' }), '123456789012{Enter}');
    expect(actions.changeBlockData).toHaveBeenLastCalledWith('c1', expect.anything(), {
      items: [{ kind: 'row', mark: null, name: 'Загальна', value: '1234567890' }],
    });
  });
});

describe('«Вище» / «Нижче» in «Список» (decisions 103, 225)', () => {
  const three = () =>
    sheet((s) => {
      s.tabs.skills!.blocks = {
        l: {
          type: 'list',
          title: 'Мови',
          order: 0,
          mode: 'dynamic',
          locked: false,
          data: {
            items: [
              { kind: 'header', name: 'Рідні' },
              { kind: 'row', mark: null, name: 'Загальна', value: '' },
              { kind: 'row', mark: null, name: 'Ельфійська', value: '' },
            ],
          },
        },
      };
    });

  const menu = async (name: string) => {
    await userEvent.click(within(region('Мови')).getByRole('button', { name: `Дії: ${name}` }));
    return screen.getByRole('dialog', { name });
  };

  it('PT-06 / list with a header and 2 rows / last row «Вище» / one write, rows swapped; «Вище» off on the first, «Нижче» on the last', async () => {
    open(three(), {}, { mode: 'build' });
    await userEvent.click(screen.getByRole('tab', { name: 'Навички' }));
    let m = await menu('Рідні');
    expect(within(m).getByRole('button', { name: 'Вище' })).toBeDisabled();
    expect(within(m).getByRole('button', { name: 'Нижче' })).toBeEnabled();
    await userEvent.click(within(m).getByRole('button', { name: 'Закрити' }));
    m = await menu('Ельфійська');
    expect(within(m).getByRole('button', { name: 'Нижче' })).toBeDisabled();
    await userEvent.click(within(m).getByRole('button', { name: 'Вище' }));
    expect(actions.changeBlockData).toHaveBeenCalledTimes(1);
    expect(actions.changeBlockData).toHaveBeenLastCalledWith('c1', expect.objectContaining({ blockId: 'l' }), {
      items: [
        { kind: 'header', name: 'Рідні' },
        { kind: 'row', mark: null, name: 'Ельфійська', value: '' },
        { kind: 'row', mark: null, name: 'Загальна', value: '' },
      ],
    });
  });

  it('PT-06b / header first / «Нижче» on the header / the header moves down like a row', async () => {
    open(three(), {}, { mode: 'build' });
    await userEvent.click(screen.getByRole('tab', { name: 'Навички' }));
    await userEvent.click(within(await menu('Рідні')).getByRole('button', { name: 'Нижче' }));
    const items = (vi.mocked(actions.changeBlockData).mock.lastCall![2] as { items: { name: string }[] }).items;
    expect(items.map((i) => i.name)).toEqual(['Загальна', 'Рідні', 'Ельфійська']);
  });
});

describe('2 «Збірка» (system blocks)', () => {
  it('BU-1: a new sheet opens in «Збірка»; HP and tiles are typed into fields', async () => {
    open(sheet(), {}, { mode: 'build' });
    expect(screen.getByRole('button', { name: 'Збірка', pressed: true })).toBeInTheDocument();
    expect(screen.getByText('Паладин рів. 3 · Редагувати лист')).toBeInTheDocument();
    const max = screen.getByRole('textbox', { name: 'макс.' });
    await userEvent.clear(max);
    await userEvent.type(max, '40{Enter}');
    expect(actions.changeHp).toHaveBeenLastCalledWith('c1', expect.anything(), { max: 40 });
    const init = screen.getByRole('textbox', { name: 'бонус ініц.' });
    expect(init).toHaveValue('+3');
    await userEvent.clear(init);
    await userEvent.type(init, '−1');
    await userEvent.tab();
    expect(actions.changeSystemValue).toHaveBeenLastCalledWith('c1', 'initiativeBonus', -1);
    expect(init).toHaveValue('−1');
    // No death saves in «Збірка»; «Стани» is the same block.
    expect(screen.getByRole('region', { name: 'Стани' })).toBeInTheDocument();
  });
});

describe('0.1.1 numeric fields: keyboards and max (рішення 9, 11)', () => {
  const hp = (current: number, max: number, temp = 0) =>
    sheet((s) => (s.system.hp.data = { current, max, temp, deathSaves: { successes: 0, failures: 0 } }));

  it('N-01 / HP 31 / 31 / look at «+» / disabled; at 30 / 31 it writes 31', async () => {
    const view = open(hp(30, 31));
    const plus = within(region('ХП')).getByRole('button', { name: 'Плюс 1 ХП' });
    expect(plus).toBeEnabled();
    await userEvent.click(plus);
    expect(actions.changeHp).toHaveBeenLastCalledWith('c1', expect.anything(), { current: 31 });
    view.unmount();
    open(hp(31, 31));
    expect(within(region('ХП')).getByRole('button', { name: 'Плюс 1 ХП' })).toBeDisabled();
  });

  it('N-02 / HP 10 / 31 / type 40 in current / saved 31, field shows 31', async () => {
    open(hp(10, 31));
    await userEvent.click(screen.getByRole('button', { name: /^ХП 10 з 31/ }));
    const exact = screen.getByRole('textbox', { name: 'Поточні ХП' });
    await userEvent.clear(exact);
    await userEvent.type(exact, '40{Enter}');
    expect(actions.changeHp).toHaveBeenLastCalledWith('c1', expect.anything(), { current: 31 });
  });

  it('N-02 / «Збірка», HP 31 / 31 / type 40 in current / nothing written, field shows 31', async () => {
    open(hp(31, 31), {}, { mode: 'build' });
    const current = screen.getByRole('textbox', { name: 'поточні' });
    await userEvent.clear(current);
    await userEvent.type(current, '40{Enter}');
    expect(actions.changeHp).not.toHaveBeenCalled();
    expect(current).toHaveValue('31');
  });

  it('N-03 / HP 30 / 31 / change max to 25 / one changeHp with the max (current lowered in the same batch)', async () => {
    open(hp(30, 31), {}, { mode: 'build' });
    const max = screen.getByRole('textbox', { name: 'макс.' });
    await userEvent.clear(max);
    await userEvent.type(max, '25{Enter}');
    expect(actions.changeHp).toHaveBeenCalledTimes(1);
    expect(actions.changeHp).toHaveBeenLastCalledWith('c1', expect.objectContaining({ current: 30, max: 31 }), { max: 25 });
  });

  it('N-04 / HP 0 / 0 / type 12 in current / saved 12', async () => {
    open(hp(0, 0), {}, { mode: 'build' });
    const current = screen.getByRole('textbox', { name: 'поточні' });
    await userEvent.clear(current);
    await userEvent.type(current, '12{Enter}');
    expect(actions.changeHp).toHaveBeenLastCalledWith('c1', expect.anything(), { current: 12 });
  });

  it('N-05 / resource 2 / 2, slots 3 / 3 / look at «+» / disabled', () => {
    open(
      sheet((s) => {
        s.tabs.combat!.blocks = {
          r: { type: 'resource', title: 'Кі', order: 5, mode: 'dynamic', locked: false, data: { current: 2, max: 2 } },
          s: { type: 'slots', title: 'Слоти заклять', order: 6, mode: 'dynamic', locked: false, data: { '1': { total: 3, used: 0 } } },
        };
      }),
    );
    expect(within(region('Кі')).getByRole('button', { name: 'Кі: плюс 1' })).toBeDisabled();
    expect(within(region('Слоти заклять')).getByRole('button', { name: '1 рівень: повернути комірку' })).toBeDisabled();
    expect(within(region('Слоти заклять')).getByRole('button', { name: '1 рівень: витратити комірку' })).toBeEnabled();
  });

  it('N-05 / resource 1 / 0 (no max) / «+» / enabled; «Збірка» max 3 → 1 at current 2 writes current 1', async () => {
    const view = open(
      sheet((s) => {
        s.tabs.combat!.blocks = { r: { type: 'resource', title: 'Кі', order: 5, mode: 'dynamic', locked: false, data: { current: 1, max: 0 } } };
      }),
    );
    expect(within(region('Кі')).getByRole('button', { name: 'Кі: плюс 1' })).toBeEnabled();
    view.unmount();
    open(
      sheet((s) => {
        s.tabs.combat!.blocks = { r: { type: 'resource', title: 'Кі', order: 5, mode: 'dynamic', locked: false, data: { current: 2, max: 3 } } };
      }),
      {},
      { mode: 'build' },
    );
    const max = within(region('Кі')).getByRole('textbox', { name: /, максимум/ });
    await userEvent.clear(max);
    await userEvent.type(max, '1{Enter}');
    expect(actions.changeBlockData).toHaveBeenLastCalledWith('c1', expect.anything(), { rows: [{ name: '', current: 1, max: 1 }] });
  });

  it('PT-12 / N-07 (110) / initiative bonus 2 / type «+3», «-2», «», «x» / shows «+3», «−2», «0»; «x»: error, old value; no «±»', async () => {
    open(sheet((s) => (s.system.initiativeBonus.data.value = 2)), {}, { mode: 'build' });
    expect(screen.queryByRole('button', { name: 'Змінити знак' })).not.toBeInTheDocument();
    const init = screen.getByRole('textbox', { name: 'бонус ініц.' });
    expect(init).toHaveValue('+2');
    const enter = async (text: string) => {
      await userEvent.clear(init);
      if (text) await userEvent.type(init, text);
      await userEvent.tab();
    };
    await enter('+3');
    expect(actions.changeSystemValue).toHaveBeenLastCalledWith('c1', 'initiativeBonus', 3);
    expect(init).toHaveValue('+3');
    await enter('-2');
    expect(actions.changeSystemValue).toHaveBeenLastCalledWith('c1', 'initiativeBonus', -2);
    expect(init).toHaveValue('−2');
    await enter('');
    expect(actions.changeSystemValue).toHaveBeenLastCalledWith('c1', 'initiativeBonus', 0);
    expect(init).toHaveValue('0');
    const calls = vi.mocked(actions.changeSystemValue).mock.calls.length;
    await enter('x');
    expect(screen.getByRole('alert')).toHaveTextContent('Введіть ціле число');
    expect(init).toHaveAttribute('aria-invalid', 'true');
    expect(init).toHaveValue('0');
    expect(actions.changeSystemValue).toHaveBeenCalledTimes(calls);
  });

  it('N-08 / «Збірка» / HP, КЗ, пас. уваж. / numeric keyboard with digits only; a negative or text is not saved', async () => {
    open(sheet(), {}, { mode: 'build' });
    for (const name of ['поточні', 'макс.', 'тимчасові', 'КЗ', 'пас. уваж.']) {
      const f = screen.getByRole('textbox', { name });
      expect(f).toHaveAttribute('inputmode', 'numeric');
      expect(f).toHaveAttribute('pattern', '[0-9]*');
    }
    const init = screen.getByRole('textbox', { name: 'бонус ініц.' });
    expect(init).toHaveAttribute('inputmode', 'text'); // decision 110: ordinary keyboard
    expect(init).not.toHaveAttribute('pattern');
    const ac = screen.getByRole('textbox', { name: 'КЗ' });
    await userEvent.clear(ac);
    await userEvent.type(ac, '-3{Enter}');
    await userEvent.clear(ac);
    await userEvent.type(ac, '1к6{Enter}');
    expect(actions.changeSystemValue).not.toHaveBeenCalled();
    expect(ac).toHaveValue('16');
  });

  it('N-09 / list row value in «Гра» / focus / text keyboard', async () => {
    open(
      sheet((s) => {
        s.tabs.combat!.blocks = {
          l: { type: 'list', title: 'Мови', order: 5, mode: 'dynamic', locked: false, data: { items: [{ kind: 'row', mark: null, name: 'Ельфійська', value: '' }] } },
        };
      }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Ельфійська, число: порожньо. Змінити' }));
    expect(screen.getByRole('textbox', { name: 'Ельфійська, число' })).toHaveAttribute('inputmode', 'text');
  });

  it('N-10 / temp HP 0, max 31 / type 50 in temp / saved 50', async () => {
    open(hp(31, 31), {}, { mode: 'build' });
    const temp = screen.getByRole('textbox', { name: 'тимчасові' });
    await userEvent.clear(temp);
    await userEvent.type(temp, '50{Enter}');
    expect(actions.changeHp).toHaveBeenLastCalledWith('c1', expect.anything(), { temp: 50 });
  });
});

describe('tap on ⚑ on the own sheet (0.2.1, decisions 73, 79)', () => {
  function withApplied(states: string[], meta: object = {}) {
    data.campaigns.k1 = ready({ id: 'k1', name: 'Тіні Ейрдейлу', settings: {} }, meta);
    data.characters.c1 = ready(character({ campaignId: 'k1' }), meta);
    data.publicSheets.c1 = ready(sheet(), meta);
    data.privateSheets.c1 = { status: 'missing', fromCache: false, pending: false };
    data.appliedStates.k1 = ready(
      states.map((state, i) => ({ id: `s${i}`, characterId: 'c1', ownerUid: 'u1', state, appliedAt: new Date(i) })),
      meta,
    );
    return renderApp(signedIn(), ['/characters/c1']);
  }

  it('APS-21-04: the sheet shows the name only; nothing to remove', async () => {
    withApplied(['Отруєний']);
    const chip = screen.getByRole('button', { name: 'Отруєний, накладений' });
    expect(screen.queryByRole('button', { name: /Прибрати стан Отруєний/ })).toBeNull();
    await userEvent.click(chip);
    const dialog = screen.getByRole('dialog', { name: 'Отруєний' });
    expect(within(dialog).getAllByRole('button')).toHaveLength(1); // only ✕
    expect(dialog.textContent).toBe('Отруєний');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Закрити' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('APS-21-05: the master removes the state while the sheet is open → the sheet closes, the chip is gone', async () => {
    withApplied(['Отруєний', 'Позначений']);
    await userEvent.click(screen.getByRole('button', { name: 'Отруєний, накладений' }));
    expect(screen.getByRole('dialog', { name: 'Отруєний' })).toBeInTheDocument();
    data.appliedStates.k1 = ready([{ id: 's1', characterId: 'c1', ownerUid: 'u1', state: 'Позначений', appliedAt: new Date(1) }]);
    act(() => push());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Отруєний, накладений' })).toBeNull();
  });

  it('APS-21-06: offline from the cache the tap works', async () => {
    setOnline(false);
    try {
      withApplied(['Отруєний'], { fromCache: true });
      await userEvent.click(screen.getByRole('button', { name: 'Отруєний, накладений' }));
      expect(screen.getByRole('dialog', { name: 'Отруєний' })).toBeInTheDocument();
    } finally {
      setOnline(true);
    }
  });
});

describe('«Бонус майстерності» (0.10.4)', () => {
  const field = () => screen.getByRole('textbox', { name: 'бонус майст.' });
  const enter = async (text: string) => {
    await userEvent.clear(field());
    if (text) await userEvent.type(field(), text);
    await userEvent.tab();
  };

  it('PB-01, PB-11: a new sheet has +2, the short caption, the full name for screen readers', () => {
    open();
    expect(region('Бонус майстерності')).toHaveTextContent('Майст.+2');
  });

  it('PB-03, PB-04: an old sheet has no tile in «Гра» and nothing is written; the first value creates the block', async () => {
    const old = () => sheet((s) => { delete s.system.proficiencyBonus; });
    const { unmount } = open(old());
    expect(screen.queryByRole('region', { name: 'Бонус майстерності' })).toBeNull();
    expect(region('Швидкість: не введено')).toBeInTheDocument();
    expect(actions.changeProficiency).not.toHaveBeenCalled();
    unmount();
    const build = open(old(), {}, { mode: 'build' });
    expect(field()).toHaveValue('');
    await enter('3');
    expect(actions.changeProficiency).toHaveBeenLastCalledWith('c1', 3, { tabId: 'combat', order: expect.any(Number) });
    build.unmount();
    open(sheet((s) => (s.system.proficiencyBonus!.data.value = null)));
    expect(screen.queryByRole('region', { name: 'Бонус майстерності' })).toBeNull();
  });

  it('PB-05: a wrong value is an error and keeps the old one; «+4» is 4; empty is null', async () => {
    open(sheet(), {}, { mode: 'build' });
    expect(field()).toHaveValue('+2');
    for (const bad of ['-1', '100', '2,5', 'три']) {
      await enter(bad);
      expect(screen.getByRole('alert')).toHaveTextContent('Ціле число від 0 до 99. Збережено попереднє: +2');
    }
    expect(actions.changeProficiency).not.toHaveBeenCalled();
    await enter('+4');
    expect(actions.changeProficiency).toHaveBeenLastCalledWith('c1', 4, undefined);
    await enter('');
    expect(actions.changeProficiency).toHaveBeenLastCalledWith('c1', null, undefined);
  });
});

describe('temporary HP in «Гра» (0.10.4)', () => {
  const withTemp = (temp: number) => sheet((s) => Object.assign(s.system.hp.data, { current: 20, max: 30, temp }));
  const tap = () => screen.getByRole('button', { name: /^Тимчасові ХП \d+\. Ввести точне значення$/ });
  const field = () => screen.getByRole('textbox', { name: 'Тимчасові ХП' });

  it('PF-13: 20 HP and 5 temporary / a tap, 12, Enter / 12 temporary, the current HP is not in the write', async () => {
    open(withTemp(5));
    await userEvent.click(tap());
    expect(field()).toHaveValue('5');
    expect(field()).toHaveAttribute('inputmode', 'numeric');
    await userEvent.clear(field());
    await userEvent.type(field(), '12{Enter}');
    expect(actions.changeHp).toHaveBeenLastCalledWith('c1', expect.anything(), { temp: 12 });
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('PF-14: empty, letters, −1 / the error under it, nothing is written; the same number and Escape write nothing', async () => {
    open(withTemp(5));
    for (const bad of ['', 'абв', '-1']) {
      await userEvent.click(tap());
      await userEvent.clear(field());
      if (bad) await userEvent.type(field(), bad);
      await userEvent.tab();
      expect(screen.getByRole('alert')).toHaveTextContent('Введіть ціле число від 0');
      expect(tap()).toHaveTextContent('тимчасові ХП: 5');
    }
    await userEvent.click(tap());
    expect(screen.queryByRole('alert')).toBeNull();
    await userEvent.type(field(), '9{Escape}');
    await userEvent.click(tap());
    await userEvent.tab();
    expect(actions.changeHp).not.toHaveBeenCalled();
  });
});

describe('«Швидкість» (0.5)', () => {
  const old = () =>
    sheet((s) => {
      delete s.system.speed;
      delete s.system.proficiencyBonus;
      // Such a sheet has no «Зброя» either.
      for (const [id, b] of Object.entries(s.tabs.combat!.blocks)) if (b.type === 'weapons') delete s.tabs.combat!.blocks[id];
    });
  const field = () => screen.getByRole('textbox', { name: 'Швидкість, м' });
  const enter = async (text: string) => {
    await userEvent.clear(field());
    if (text) await userEvent.type(field(), text);
    await userEvent.tab();
  };

  it('SPD-01, 14: new sheet: «—», not 0; five tiles with short labels, full names for screen readers', () => {
    open();
    const speed = region('Швидкість: не введено');
    expect(speed).toHaveTextContent('Швидк.—');
    expect(region('Ініціатива')).toHaveTextContent('Ініц.');
    expect(region('Пас. уваж.')).toHaveTextContent('Пас. ув.');
    expect(within(speed).getByRole('heading', { name: 'Швидкість' })).toBeInTheDocument();
  });

  it('SPD-02: old sheet: the block is last, three tiles keep the full labels, opening writes nothing; the first value creates it there', async () => {
    const { unmount } = open(old());
    const names = screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'));
    expect(names.at(-1)).toBe('Швидкість: не введено');
    expect(region('Ініціатива')).toHaveTextContent('Ініціатива');
    expect(actions.changeSpeed).not.toHaveBeenCalled();
    expect(actions.placeBlocks).not.toHaveBeenCalled();
    unmount();
    open(old(), {}, { mode: 'build' });
    await enter('7,5');
    expect(actions.changeSpeed).toHaveBeenLastCalledWith('c1', 7.5, { tabId: 'combat', order: 8 });
  });

  it('SPD-03, 04, 05: comma or dot; a wrong value is an error and keeps 9; empty is null', async () => {
    open(sheet((s) => (s.system.speed!.data.value = 9)), {}, { mode: 'build' });
    expect(field()).toHaveValue('9');
    expect(field()).toHaveAttribute('inputmode', 'decimal');
    for (const bad of ['-1', '1000', '9 м', '7,55']) {
      await enter(bad);
      expect(screen.getByRole('alert')).toHaveTextContent('Число від 0 до 999, після коми один знак. Збережено попереднє: 9 м');
      expect(field()).toHaveAttribute('aria-invalid', 'true');
    }
    expect(actions.changeSpeed).not.toHaveBeenCalled();
    await enter('7.5');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(actions.changeSpeed).toHaveBeenLastCalledWith('c1', 7.5, undefined);
    expect(field()).toHaveValue('7,5');
    await enter('');
    expect(actions.changeSpeed).toHaveBeenLastCalledWith('c1', null, undefined);
  });

  it('SPD-06, 10: the campaign gives the unit, the number stays; without a campaign metres', () => {
    const nine = sheet((s) => (s.system.speed!.data.value = 9));
    const { unmount } = open(nine);
    expect(region('Швидкість')).toHaveTextContent('9 м');
    unmount();
    data.campaigns.k1 = ready({ id: 'k1', name: 'Тіні', settings: { distanceUnit: 'ft', conditions: [] } });
    data.characters.c1 = ready(character({ campaignId: 'k1' }));
    renderApp(signedIn(), ['/characters/c1']);
    expect(region('Швидкість')).toHaveTextContent('9 фт');
  });
});
