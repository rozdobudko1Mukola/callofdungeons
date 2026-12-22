// Menu ⋯ of the rows in «Збірка» (decision 225; tasks/0.6-row-menu.md).
// Test-case format: ID / preconditions / steps / expected.
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BlockRef, ListItem, ListMark, ResourceRow } from '../../domain/blocks';
import { newPublicSheet } from '../../domain/sheet';
import type { Block, PublicSheet } from '../../domain/types';
import { actions, data, push, ready } from '../../test/mocks';
import { renderApp, setOnline, setViewport, signedIn } from '../../test/session';

const character = {
  id: 'c1',
  ownerUid: 'u1',
  characterCode: 'N4RXK7QM',
  campaignId: null,
  unlinkReason: null,
  name: 'Нір',
  className: 'Розбійниця',
  level: 1,
  race: '',
  summary: {},
  lastChangedAt: null,
  createdAt: null,
};
const row = (name: string, value = '', mark: ListMark | null = null): ListItem => ({ kind: 'row', mark, name, value });
const header = (name: string): ListItem => ({ kind: 'header', name });
const SKILLS = [
  header('СИЛ'),
  row('Атлетика', '', 'none'),
  header('СПР'),
  row('Акробатика', '', 'none'),
  row('Скритність', '+7', 'proficient'),
  header('ІНТ'),
  row('Аналіз', '+1', 'none'),
];

/** Puts `rows` of the block into the sheet, as a snapshot does. */
function put(blockData: Record<string, unknown>) {
  const pub = structuredClone(data.publicSheets.c1.data) as PublicSheet;
  pub.tabs.combat!.blocks.b!.data = blockData;
  data.publicSheets.c1 = ready(pub);
}
/** Another device changed the block. */
const elsewhere = (blockData: Record<string, unknown>) => {
  put(blockData);
  act(() => push());
};
const stored = () => (data.publicSheets.c1.data as PublicSheet).tabs.combat!.blocks.b!.data as { items: ListItem[]; rows: ResourceRow[] };
const names = () => (stored().items ?? stored().rows).map((x) => x.name);

function open(type: 'list' | 'resource', blockData: Record<string, unknown>, mode: 'build' | 'play' = 'build') {
  const pub = newPublicSheet(() => 'abil');
  pub.tabs.combat!.blocks = { b: { type, title: 'Блок', order: 6, mode: 'dynamic', locked: false, data: blockData } as Block };
  pub.tabs.skills!.blocks = {};
  data.characters.c1 = ready(character);
  data.publicSheets.c1 = ready(pub);
  data.privateSheets.c1 = { status: 'missing', fromCache: false, pending: false };
  return renderApp(signedIn(), [{ pathname: '/characters/c1', state: { mode } }]);
}
const block = () => screen.getByRole('region', { name: 'Блок' });
const more = (name: string) => within(block()).getByRole('button', { name: `Дії: ${name}` });
const menu = () => screen.getByRole('dialog');
const openMenu = async (name: string) => {
  await userEvent.click(more(name));
  return menu();
};
const press = (name: string) => userEvent.click(within(menu()).getByRole('button', { name }));
const nameField = () => within(menu()).getByRole('textbox', { name: 'Назва' });
const undo = () => userEvent.click(screen.getByRole('button', { name: 'Повернути' }));
const writes = () => vi.mocked(actions.changeBlockData).mock.calls.length;

beforeEach(() => {
  // Like the local write of Firestore: the snapshot shows it at once.
  vi.mocked(actions.changeBlockData).mockImplementation(async (_c, _ref: BlockRef, d) => {
    put(d);
    act(() => push());
  });
});
afterEach(() => {
  vi.useRealTimers();
});

for (const width of [390, 820, 1280]) {
  describe(`rows of «Список», ${width} px`, () => {
    beforeEach(() => setViewport(width));

    it('RM-02 / «Атлетика» / type «+5», tap the mark twice / saved without the menu, ◆ and +5', async () => {
      open('list', { items: SKILLS });
      await userEvent.type(within(block()).getByRole('textbox', { name: 'Атлетика, число' }), '+5');
      await userEvent.click(within(block()).getByRole('button', { name: 'Атлетика: без володіння' }));
      await userEvent.click(within(block()).getByRole('button', { name: 'Атлетика: володіння' }));
      expect(stored().items[1]).toEqual(row('Атлетика', '+5', 'expertise'));
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('RM-03, RM-04, RM-19 / «Скритність» / ⋯ → «Вище» twice / the menu stays, the place changes, one write each; edges off', async () => {
      open('list', { items: SKILLS });
      const m = await openMenu('Скритність');
      expect(m).toHaveAccessibleName('Скритність');
      expect(m).toHaveFocus();
      expect(within(m).getByText('Місце 5 з 7')).toBeInTheDocument();
      await press('Вище');
      await press('Вище');
      expect(writes()).toBe(2);
      expect(within(menu()).getByText('Місце 3 з 7')).toBeInTheDocument();
      expect(names()).toEqual(['СИЛ', 'Атлетика', 'Скритність', 'СПР', 'Акробатика', 'ІНТ', 'Аналіз']);
      await press('Вище');
      await press('Вище');
      expect(within(menu()).getByRole('button', { name: 'Вище' })).toBeDisabled();
      expect(within(menu()).getByRole('button', { name: 'Нижче' })).toHaveFocus();
      await userEvent.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(more('Скритність')).toHaveFocus();
      await openMenu('Аналіз');
      expect(within(menu()).getByRole('button', { name: 'Нижче' })).toBeDisabled();
    });

    it('RM-05, RM-19 / delete «Скритність», change «Аналіз», «Повернути» / back in its place with ● and +7; the new number stays', async () => {
      open('list', { items: SKILLS });
      await openMenu('Скритність');
      await press('Видалити');
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(more('ІНТ')).toHaveFocus();
      expect(screen.getByText('«Скритність» видалено')).toBeInTheDocument();
      const number = within(block()).getByRole('textbox', { name: 'Аналіз, число' });
      await userEvent.clear(number);
      await userEvent.type(number, '+9{Enter}');
      await undo();
      expect(stored().items).toEqual(SKILLS.map((x) => (x.name === 'Аналіз' ? row('Аналіз', '+9', 'none') : x)));
      expect(screen.queryByRole('button', { name: 'Повернути' })).toBeNull();
    });

    it('RM-08, RM-24 / «СПР» ⋯ → «+ рядок у цю групу» / right before «ІНТ» once named; without a name nothing is written', async () => {
      open('list', { items: SKILLS });
      await openMenu('СПР');
      await press('+ рядок у цю групу');
      expect(menu()).toHaveAccessibleName('Новий рядок');
      expect(menu()).toHaveFocus();
      await userEvent.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(writes()).toBe(0);
      expect(within(block()).getAllByRole('listitem')).toHaveLength(7);
      expect(more('СПР')).toHaveFocus();

      await openMenu('СПР');
      await press('+ рядок у цю групу');
      await userEvent.type(nameField(), ' Спритність рук ');
      await userEvent.click(document.querySelector('[aria-hidden="true"][class*="scrim"], [aria-hidden="true"][class*="outside"]')!);
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(writes()).toBe(1);
      expect(names()).toEqual(['СИЛ', 'Атлетика', 'СПР', 'Акробатика', 'Скритність', 'Спритність рук', 'ІНТ', 'Аналіз']);
      expect(stored().items[5]).toEqual(row('Спритність рук', '', 'none'));
      expect(more('Спритність рук')).toHaveFocus();
    });

    it('RM-17 / a name is being typed / the app is killed / nothing is written: the old name, other rows intact', async () => {
      const view = open('list', { items: SKILLS });
      await openMenu('Скритність');
      await userEvent.type(nameField(), ' 2');
      view.unmount();
      expect(writes()).toBe(0);
      expect(stored().items).toEqual(SKILLS);
    });

    it('RM-18 / the menu is open / the row is deleted on another device / the menu closes, nothing is written', async () => {
      open('list', { items: SKILLS });
      await openMenu('Скритність');
      await userEvent.type(nameField(), ' 2');
      elsewhere({ items: SKILLS.filter((x) => x.name !== 'Скритність') });
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(writes()).toBe(0);
    });
  });
}

describe('rows of «Список»', () => {
  it('RM-06 / deleted / 5 s / the toast is gone, the row stays deleted', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    open('list', { items: SKILLS });
    await openMenu('Скритність');
    await press('Видалити');
    act(() => void vi.advanceTimersByTime(5000));
    expect(screen.queryByRole('button', { name: 'Повернути' })).toBeNull();
    expect(names()).not.toContain('Скритність');
  });

  it('RM-07 / 50 items, offline / both «+» off; delete one, add one, «Повернути» / still 50, «Не більше 50 рядків»', async () => {
    setOnline(false);
    open('list', { items: Array.from({ length: 50 }, (_, i) => row(`Р${i + 1}`)) });
    const add = within(block()).getByRole('button', { name: 'Додати рядок' });
    expect(add).toBeDisabled();
    expect(add).toHaveAccessibleDescription('Не більше 50 рядків');
    expect(within(block()).getByRole('button', { name: 'Додати заголовок' })).toBeDisabled();
    await openMenu('Р1');
    await press('Видалити');
    await userEvent.click(within(block()).getByRole('button', { name: 'Додати рядок' }));
    await userEvent.type(nameField(), 'Новий{Enter}');
    await press('Закрити');
    await undo();
    expect(stored().items).toHaveLength(50);
    expect(names()).not.toContain('Р1');
    expect(screen.getAllByRole('status').some((el) => el.textContent?.includes('Не більше 50 рядків'))).toBe(true);
  });

  it('RM-08 / 50 items / ⋯ of a header / «+ рядок у цю групу» off with the reason', async () => {
    open('list', { items: [header('СИЛ'), ...Array.from({ length: 49 }, (_, i) => row(`Р${i + 1}`))] });
    await openMenu('СИЛ');
    const here = within(menu()).getByRole('button', { name: '+ рядок у цю групу' });
    expect(here).toBeDisabled();
    expect(here).toHaveAccessibleDescription('Не більше 50 рядків');
  });

  it('RM-09 / header «СПР» / delete, «Повернути» / its rows stay; the header is back', async () => {
    open('list', { items: SKILLS });
    await openMenu('СПР');
    expect(within(menu()).queryByRole('switch')).toBeNull();
    await press('Видалити');
    expect(names()).toEqual(['СИЛ', 'Атлетика', 'Акробатика', 'Скритність', 'ІНТ', 'Аналіз']);
    await undo();
    expect(stored().items).toEqual(SKILLS);
  });

  it('RM-10 / ◆ and a number / switch off, on / no mark, the number stays; ○', async () => {
    open('list', { items: [row('Скритність', '+7', 'expertise')] });
    await openMenu('Скритність');
    const mark = within(menu()).getByRole('switch', { name: 'Позначка володіння' });
    expect(mark).toBeChecked();
    await userEvent.click(mark);
    expect(stored().items).toEqual([row('Скритність', '+7', null)]);
    expect(within(block()).queryByRole('button', { name: /^Скритність: / })).toBeNull();
    await userEvent.click(mark);
    expect(stored().items).toEqual([row('Скритність', '+7', 'none')]);
  });

  it('RM-11 / any row / name cleared; 31 characters; number of 11 / the old name stays; cut to 30 and 10', async () => {
    open('list', { items: [row('Стріли', '18')] });
    await openMenu('Стріли');
    await userEvent.clear(nameField());
    await press('Закрити');
    expect(writes()).toBe(0);
    await openMenu('Стріли');
    expect(nameField()).toHaveValue('Стріли');
    await userEvent.clear(nameField());
    await userEvent.type(nameField(), 'б'.repeat(31));
    await press('Закрити');
    expect(names()).toEqual(['б'.repeat(30)]);
    const number = within(block()).getByRole('textbox', { name: /, число$/ });
    await userEvent.clear(number);
    await userEvent.type(number, '12345678901{Enter}');
    expect(stored().items).toEqual([row('б'.repeat(30), '1234567890')]);
  });

  it('RM-24 / «+ рядок», «+ заголовок» / the menu has the focus, not «Назва»; the mark as in the block; closed without a name → nothing', async () => {
    open('list', { items: SKILLS });
    for (const [button, title] of [['Додати рядок', 'Новий рядок'], ['Додати заголовок', 'Новий заголовок']]) {
      await userEvent.click(within(block()).getByRole('button', { name: button }));
      expect(menu()).toHaveAccessibleName(title);
      expect(menu()).toHaveFocus();
      await userEvent.type(nameField(), '   ');
      await press('Закрити');
      expect(writes()).toBe(0);
      expect(within(block()).getByRole('button', { name: 'Додати рядок' })).toHaveFocus();
    }
    await userEvent.click(within(block()).getByRole('button', { name: 'Додати рядок' }));
    // Moved and marked before it has a name: still one write, in the new place.
    await press('Вище');
    await userEvent.click(within(menu()).getByRole('switch'));
    await userEvent.type(nameField(), 'Магія{Enter}');
    expect(writes()).toBe(1);
    expect(stored().items.slice(-2)).toEqual([row('Магія'), row('Аналіз', '+1', 'none')]);
    // Named now: a regular row with the menu still open.
    await press('Видалити');
    expect(stored().items).toEqual(SKILLS);
  });

  it('RM-16 / offline / rename, move, delete, «Повернути» / each is written and shown at once', async () => {
    setOnline(false);
    open('list', { items: SKILLS });
    await openMenu('Аналіз');
    await userEvent.type(nameField(), ' сцени');
    await press('Вище');
    expect(names().slice(-2)).toEqual(['Аналіз сцени', 'ІНТ']);
    await press('Видалити');
    await undo();
    expect(names().slice(-2)).toEqual(['Аналіз сцени', 'ІНТ']);
  });

  it('RM-18 / the menu of a row / another device deletes the row above it / the menu follows its row', async () => {
    open('list', { items: SKILLS });
    await openMenu('Скритність');
    elsewhere({ items: SKILLS.filter((x) => x.name !== 'Акробатика') });
    expect(within(menu()).getByText('Місце 4 з 6')).toBeInTheDocument();
    await press('Вище');
    expect(names()).toEqual(['СИЛ', 'Атлетика', 'Скритність', 'СПР', 'ІНТ', 'Аналіз']);
  });

  it('RM-05 / the block became private meanwhile / «Повернути» / the row goes where the block is now', async () => {
    open('list', { items: SKILLS });
    await openMenu('Скритність');
    await press('Видалити');
    const pub = structuredClone(data.publicSheets.c1.data) as PublicSheet;
    const moved = pub.tabs.combat!.blocks.b!;
    delete pub.tabs.combat!.blocks.b;
    data.publicSheets.c1 = ready(pub);
    data.privateSheets.c1 = ready({ tabs: { combat: { title: 'Основна', order: 0, blocks: { b: moved } } } });
    act(() => push());
    vi.mocked(actions.changeBlockData).mockResolvedValue(undefined);
    await undo();
    expect(actions.changeBlockData).toHaveBeenLastCalledWith('c1', { sheet: 'private', tabId: 'combat', blockId: 'b' }, { items: SKILLS });
  });
});

describe('rows of «Ресурс ±»', () => {
  const KI = { name: 'Ки', current: 3, max: 5 };
  const GOLD = { name: 'Золото', current: 12500, max: 0 };

  it('RM-12 / one row / ⋯ / «Видалити» off, «Останній рядок не видаляється»', async () => {
    open('resource', { rows: [KI] });
    await openMenu('Ки');
    const remove = within(menu()).getByRole('button', { name: 'Видалити' });
    expect(remove).toBeDisabled();
    expect(remove).toHaveAccessibleDescription('Останній рядок не видаляється');
    expect(within(menu()).queryByRole('switch')).toBeNull();
  });

  it('RM-13 / «Золото» 12500, empty max / look / «∞», read as «без межі»', () => {
    open('resource', { rows: [KI, GOLD] });
    expect(within(block()).getByRole('textbox', { name: 'Золото, зараз' })).toHaveValue('12500');
    const max = within(block()).getByRole('textbox', { name: 'Золото, максимум, порожнє — без межі' });
    expect(max).toHaveValue('');
    expect(max).toHaveAttribute('placeholder', '∞');
  });

  it('RM-14 / «Ки» 3 / 5 / delete, «Повернути» / name, 3 and 5 are back in the same place', async () => {
    open('resource', { rows: [KI, GOLD] });
    await openMenu('Ки');
    await press('Видалити');
    expect(stored().rows).toEqual([GOLD]);
    expect(more('Золото')).toHaveFocus();
    await undo();
    expect(stored().rows).toEqual([KI, GOLD]);
  });

  it('RM-15 / «Ки» 3 / 5 / max 2 / current 2, one write', async () => {
    open('resource', { rows: [KI, GOLD] });
    const max = within(block()).getByRole('textbox', { name: /^Ки, максимум/ });
    await userEvent.clear(max);
    await userEvent.type(max, '2{Enter}');
    expect(writes()).toBe(1);
    expect(stored().rows[0]).toEqual({ name: 'Ки', current: 2, max: 2 });
  });

  it('RM-24 / «+ рядок» / written at once, the menu «Рядок 2» without the cursor; deleted unnamed → «Рядок 2» in the toast', async () => {
    open('resource', { rows: [KI] });
    await userEvent.click(within(block()).getByRole('button', { name: 'Додати рядок' }));
    expect(stored().rows).toEqual([KI, { name: '', current: 0, max: 0 }]);
    expect(menu()).toHaveAccessibleName('Рядок 2');
    expect(menu()).toHaveFocus();
    await press('Видалити');
    expect(screen.getByText('«Рядок 2» видалено')).toBeInTheDocument();
  });
});
