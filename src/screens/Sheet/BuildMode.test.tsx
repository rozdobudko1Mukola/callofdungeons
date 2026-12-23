// «Збірка» of regular blocks (plan 3b): ⚙ (схема 25), deletion with
// «Повернути» (spec розд. 18).
// Test-case format: ID / preconditions / steps / expected.
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ListItem, ListMark } from '../../domain/blocks';
import { newPublicSheet } from '../../domain/sheet';
import type { Block, PrivateSheet, PublicSheet } from '../../domain/types';
import { actions, data, ready } from '../../test/mocks';
import { renderApp, setOnline, signedIn } from '../../test/session';

const character = {
  id: 'c1',
  ownerUid: 'u1',
  characterCode: 'N4RXK7QM',
  campaignId: null,
  unlinkReason: null,
  name: 'Нір',
  className: 'Розбійниця',
  level: 1,
  race: 'напіврослик',
  summary: {},
  lastChangedAt: null,
  createdAt: null,
};

const ids = ['abil', 'skills'];
function sheet(edit: (s: PublicSheet) => void = () => {}) {
  let n = 0;
  const s = newPublicSheet(() => ids[n++]!);
  edit(s);
  return s;
}

function open(pub = sheet(), priv: PrivateSheet | null = null, mode: 'build' | 'play' = 'build') {
  data.characters.c1 = ready(character);
  data.publicSheets.c1 = ready(pub);
  data.privateSheets.c1 = priv ? ready(priv) : { status: 'missing', fromCache: false, pending: false };
  return renderApp(signedIn(), [{ pathname: '/characters/c1', state: { mode } }]);
}

const region = (name: string) => screen.getByRole('region', { name });
const dialog = () => screen.getByRole('dialog');
const list = (items: ListItem[], over: Partial<Block> = {}): Block => ({
  type: 'list',
  title: 'Спорядження',
  order: 0,
  mode: 'dynamic',
  locked: false,
  data: { items },
  ...over,
});
const row = (name: string, value = '', mark: ListMark | null = null): ListItem => ({
  kind: 'row',
  mark,
  name,
  value,
});

afterEach(() => {
  vi.useRealTimers();
});

describe('BuildBlock: ⚙ and × (схема 25)', () => {
  it('BLD-1 / new sheet / «Збірка» / regular blocks have ⚙ and ×; «Гра» has neither', async () => {
    open();
    const abil = region('Характеристики');
    expect(within(abil).getByRole('button', { name: 'Налаштування блока «Характеристики»' })).toBeInTheDocument();
    expect(within(abil).getByRole('button', { name: 'Видалити блок «Характеристики»' })).toBeInTheDocument();
    // System blocks: ⚙ only.
    expect(within(region('ХП')).getByRole('button', { name: 'Налаштування блока «ХП»' })).toBeInTheDocument();
    expect(within(region('ХП')).queryByRole('button', { name: /Видалити/ })).not.toBeInTheDocument();
    expect(within(region('Стани')).getByRole('button', { name: 'Налаштування блока «Стани»' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Гра' }));
    expect(screen.queryByRole('button', { name: /Налаштування блока|Видалити блок/ })).not.toBeInTheDocument();
  });

  it('BN-04 / regular and system blocks / «Збірка» / no type and no lock in the head; the type and the mode in ⚙; the lock in «Гра»', async () => {
    open();
    const LOCK = 'Статичний: у грі не змінюється';
    const abil = region('Характеристики');
    expect(within(abil).getByRole('heading')).toHaveTextContent(/^Характеристики$/);
    expect(screen.queryByRole('img', { name: LOCK })).not.toBeInTheDocument();
    const hp = region('ХП');
    expect(within(hp).getByRole('heading')).toHaveTextContent(/^ХП$/);
    for (const text of [/ · (статичний|динамічний)/, 'ресурс ±', 'числа']) expect(screen.queryByText(text)).not.toBeInTheDocument();
    await userEvent.click(within(abil).getByRole('button', { name: 'Налаштування блока «Характеристики»' }));
    const dialog = screen.getByRole('dialog', { name: 'Характеристики' });
    expect(dialog).toHaveTextContent('Тип: сітка');
    expect(within(dialog).getByRole('button', { name: 'Статичний' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Готово' }));
    await userEvent.click(screen.getByRole('button', { name: 'Гра' }));
    expect(within(region('Характеристики')).getByRole('img', { name: LOCK })).toBeInTheDocument();
  });

  it('BLD-2 / «Характеристики» / ⚙, rename / title trimmed and written once; empty keeps the old title with an error; 31st character not typed', async () => {
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Налаштування блока «Характеристики»' }));
    const d = dialog();
    expect(within(d).getByRole('heading', { name: 'Характеристики' })).toBeInTheDocument();
    expect(d).toHaveTextContent('Тип: сітка');
    expect(within(d).getByRole('button', { name: 'Статичний', pressed: true })).toBeInTheDocument();
    expect(d).toHaveTextContent('У грі лише показ');
    expect(within(d).getByRole('button', { name: 'Так', pressed: true })).toBeInTheDocument();
    expect(d).not.toHaveTextContent('Замок');
    expect(within(d).queryByRole('switch')).not.toBeInTheDocument();

    const name = within(d).getByRole('textbox', { name: 'Назва' });
    await userEvent.clear(name);
    await userEvent.type(name, '  Атрибути  {Enter}');
    expect(actions.changeBlockProps).toHaveBeenCalledTimes(1);
    expect(actions.changeBlockProps).toHaveBeenLastCalledWith('c1', { sheet: 'public', tabId: 'combat', blockId: 'abil' }, { title: 'Атрибути' });

    await userEvent.clear(name);
    await userEvent.tab();
    expect(within(d).getByText('Введіть назву блока')).toBeInTheDocument();
    expect(actions.changeBlockProps).toHaveBeenCalledTimes(1);

    await userEvent.type(name, 'а'.repeat(31));
    expect(name).toHaveValue('а'.repeat(30));
  });

  it('BLD-3 / static block locked before 0.3 / mode «Динамічний» / editable; mode and `locked: false` in one write (rules)', async () => {
    open(sheet((s) => (s.tabs.combat!.blocks.abil!.locked = true)));
    expect(within(region('Характеристики')).getAllByRole('textbox').length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: 'Налаштування блока «Характеристики»' }));
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Динамічний' }));
    expect(actions.changeBlockProps).toHaveBeenLastCalledWith('c1', expect.objectContaining({ blockId: 'abil' }), {
      mode: 'dynamic',
      locked: false,
    });
  });

  it('BLD-4 / public blocks / «Видно майстру: Ні» / moved in one batch; the tab leaves the public sheet only when nothing stays in it', async () => {
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Налаштування блока «Характеристики»' }));
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Ні' }));
    expect(actions.moveBlock).toHaveBeenLastCalledWith('c1', {
      ref: { sheet: 'public', tabId: 'combat', blockId: 'abil' },
      block: expect.objectContaining({ title: 'Характеристики', type: 'grid' }),
      tab: { title: 'Основна', order: 0 },
      dropPublicTab: false, // system blocks stay in «Основна»
    });
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Готово' }));

    await userEvent.click(screen.getByRole('tab', { name: 'Навички' }));
    await userEvent.click(screen.getByRole('button', { name: 'Налаштування блока «Навички й рятунки»' }));
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Ні' }));
    expect(actions.moveBlock).toHaveBeenLastCalledWith('c1', expect.objectContaining({ tab: { title: 'Навички', order: 1 }, dropPublicTab: true }));
  });

  it('BLD-5 / private block in «Нотатки» / ⚙ / «Ні», private info; «Так» moves it back', async () => {
    const priv: PrivateSheet = {
      schemaVersion: 1,
      tabs: { notes: { title: 'Нотатки', order: 2, blocks: { p1: { type: 'text', title: 'Особисті нотатки', order: 0, mode: 'static', locked: false, data: { text: 'Борг Кайлу 20 зм.' } } } } },
    };
    open(sheet(), priv);
    await userEvent.click(screen.getByRole('tab', { name: 'Нотатки' }));
    const block = region('Особисті нотатки');
    expect(within(block).getByRole('img', { name: 'Приховано від майстра' })).toBeInTheDocument();
    expect(within(block).getByRole('textbox', { name: 'Особисті нотатки' })).toHaveValue('Борг Кайлу 20 зм.');
    await userEvent.click(within(block).getByRole('button', { name: 'Налаштування блока «Особисті нотатки»' }));
    const d = dialog();
    expect(within(d).getByRole('button', { name: 'Ні', pressed: true })).toBeInTheDocument();
    expect(d).toHaveTextContent('Майстер не бачить цей блок');
    expect(d).toHaveTextContent('Блок приватний: його немає на пристрої майстра. Вкладку, де всі блоки приватні, майстер не бачить.');
    await userEvent.click(within(d).getByRole('button', { name: 'Так' }));
    expect(actions.moveBlock).toHaveBeenLastCalledWith('c1', {
      ref: { sheet: 'private', tabId: 'notes', blockId: 'p1' },
      block: expect.objectContaining({ title: 'Особисті нотатки' }),
      tab: { title: 'Нотатки', order: 3 },
      dropPublicTab: false,
    });
  });

  it('BLD-6 / system block ХП / ⚙ / name, mode and visibility locked, no delete', async () => {
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Налаштування блока «ХП»' }));
    const d = dialog();
    expect(d).toHaveTextContent('Тип: ресурс ±');
    expect(d).toHaveTextContent('НазваХПзаблок.');
    expect(d).toHaveTextContent('Режимдинамічнийзаблок.');
    expect(d).toHaveTextContent('Видно майструзавждизаблок.');
    expect(within(d).queryByRole('textbox')).not.toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: 'Видалити блок' })).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Налаштування блока «КЗ · Ініціатива · Пас. уваж. · Швидкість»' }));
    expect(dialog()).toHaveTextContent('Режимстатичнийзаблок.');
  });
});

describe('deleting a block with «Повернути»', () => {
  it('BLD-7 / «Навички» / × / deleted at once, toast; «Повернути» restores the same block in the same place', async () => {
    const s = sheet();
    open(s);
    await userEvent.click(screen.getByRole('tab', { name: 'Навички' }));
    await userEvent.click(screen.getByRole('button', { name: 'Видалити блок «Навички й рятунки»' }));
    const ref = { sheet: 'public', tabId: 'skills', blockId: 'skills' };
    expect(actions.deleteBlock).toHaveBeenCalledWith('c1', ref);
    const toast = screen.getByRole('status', { name: '' });
    expect(toast).toHaveTextContent('Блок «Навички й рятунки» видалено');
    await userEvent.click(within(toast).getByRole('button', { name: 'Повернути' }));
    expect(actions.restoreBlock).toHaveBeenCalledWith('c1', ref, s.tabs.skills!.blocks.skills);
    expect(screen.queryByText('Блок «Навички й рятунки» видалено')).not.toBeInTheDocument();
  });

  it('BLD-8 / «Характеристики», offline / «Видалити блок» in ⚙ / sheet closes, deleted; after 5 s no «Повернути»', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setOnline(false);
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Налаштування блока «Характеристики»' }));
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Видалити блок' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(actions.deleteBlock).toHaveBeenCalledWith('c1', { sheet: 'public', tabId: 'combat', blockId: 'abil' });
    expect(screen.getByRole('button', { name: 'Повернути' })).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(4900));
    expect(screen.getByRole('button', { name: 'Повернути' })).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(200));
    expect(screen.queryByRole('button', { name: 'Повернути' })).not.toBeInTheDocument();
    expect(actions.restoreBlock).not.toHaveBeenCalled();
  });

  it('BLD-9 / last block of «Навички» deleted (snapshot empty) / tab stays with «Додайте блок»', async () => {
    open(sheet((s) => (s.tabs.skills!.blocks = {})));
    await userEvent.click(screen.getByRole('tab', { name: 'Навички' }));
    expect(screen.getByText('У вкладці «Навички» ще порожньо')).toBeInTheDocument();
    expect(screen.getByText('Додайте блок')).toBeInTheDocument();
  });
});

describe('values of regular blocks in «Збірка»', () => {
  it('BLD-10 / «Характеристики» / type СИЛ value and note, rename a cell / whole grid written; empty name keeps the old one', async () => {
    open();
    const abil = region('Характеристики');
    await userEvent.type(within(abil).getByRole('textbox', { name: 'СИЛ, значення' }), '16{Enter}');
    let cells = (vi.mocked(actions.changeBlockData).mock.lastCall![2] as { cells: { name: string; value: string; note: string }[] }).cells;
    expect(cells[0]).toEqual({ name: 'СИЛ', value: '16', note: '' });
    expect(cells).toHaveLength(6);
    await userEvent.type(within(abil).getByRole('textbox', { name: 'СИЛ, примітка' }), '+3 рятунок дуже довгий текст понад межу{Enter}');
    cells = (vi.mocked(actions.changeBlockData).mock.lastCall![2] as { cells: { note: string }[] }).cells as never;
    expect(Array.from(cells[0]!.note)).toHaveLength(30);
    const calls = vi.mocked(actions.changeBlockData).mock.calls.length;
    const cellName = within(abil).getByRole('textbox', { name: 'Клітинка 2, назва' });
    await userEvent.clear(cellName);
    await userEvent.tab();
    expect(cellName).toHaveValue('СПР');
    expect(actions.changeBlockData).toHaveBeenCalledTimes(calls);
  });

  it('BLD-11 / number, resource, slots, text / typed in «Збірка» / each writes its data', async () => {
    open(
      sheet((s) => {
        s.tabs.notes!.blocks = {
          n: { type: 'number', title: 'Швидкість', order: 0, mode: 'static', locked: false, data: { value: 9 } },
          r: { type: 'resource', title: 'Кі', order: 1, mode: 'dynamic', locked: false, data: { current: 2, max: 3 } },
          s: { type: 'slots', title: 'Слоти заклять', order: 2, mode: 'dynamic', locked: false, data: { '1': { total: 4, used: 3 } } },
          t: { type: 'text', title: 'Нотатки', order: 3, mode: 'static', locked: false, data: { text: '' } },
        };
      }),
    );
    await userEvent.click(screen.getByRole('tab', { name: 'Нотатки' }));
    const num = within(region('Швидкість')).getByRole('textbox', { name: 'значення' });
    await userEvent.clear(num);
    await userEvent.type(num, '12{Enter}');
    expect(actions.changeBlockData).toHaveBeenLastCalledWith('c1', expect.objectContaining({ blockId: 'n' }), { value: 12 });
    const max = within(region('Кі')).getByRole('textbox', { name: 'Рядок 1, максимум, порожнє — без межі' });
    await userEvent.clear(max);
    await userEvent.type(max, '5{Enter}');
    // An old {current, max} block is one row; the edit writes the new shape (decision 102).
    expect(actions.changeBlockData).toHaveBeenLastCalledWith('c1', expect.objectContaining({ blockId: 'r' }), {
      rows: [{ name: '', current: 2, max: 5 }],
    });
    const lvl1 = within(region('Слоти заклять')).getByRole('textbox', { name: '1 рів.' });
    await userEvent.clear(lvl1);
    await userEvent.type(lvl1, '2{Enter}');
    expect(actions.changeBlockData).toHaveBeenLastCalledWith('c1', expect.objectContaining({ blockId: 's' }), { '1': { total: 2, used: 2 } });
    await userEvent.type(within(region('Нотатки')).getByRole('textbox', { name: 'Нотатки' }), 'Борг');
    await userEvent.tab();
    expect(actions.changeBlockData).toHaveBeenLastCalledWith('c1', expect.objectContaining({ blockId: 't' }), { text: 'Борг' });
  });
});

// The rows of «Збірка» and their menu ⋯: RowMenu.test.tsx.
describe('«Список» in «Гра»', () => {
  const withList = (b: Block) => sheet((s) => (s.tabs.notes!.blocks = { l: b }));
  it('LBU-8 / dynamic list / «Гра» / no menu ⋯, switch or «+» (RM-21); only the number', async () => {
    open(withList(list([row('Стріли', '18')])), null, 'play');
    await userEvent.click(screen.getByRole('tab', { name: 'Нотатки' }));
    const block = region('Спорядження');
    expect(within(block).queryByRole('textbox')).not.toBeInTheDocument();
    expect(within(block).queryByRole('switch')).not.toBeInTheDocument();
    expect(within(block).queryByRole('button', { name: /Додати|Видалити|Дії/ })).not.toBeInTheDocument();
    expect(within(block).getByRole('button', { name: 'Стріли, число: 18. Змінити' })).toBeInTheDocument();
  });
});
