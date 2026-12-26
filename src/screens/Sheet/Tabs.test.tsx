// Own tabs in «Збірка» (0.7, spec/tabs.md, decisions 236, 244, 245).
// Test-case format: ID / preconditions / steps / expected.
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { sheetBefore08 } from '../../test/sheets';
import type { TabOrder, TabRemoval } from '../../domain/tabs';
import type { Block, PrivateSheet, PublicSheet } from '../../domain/types';
import { actions, data, push, ready } from '../../test/mocks';
import { renderApp, setViewport, signedIn } from '../../test/session';

const character = {
  id: 'c1',
  ownerUid: 'u1',
  characterCode: 'N4RXK7QM',
  campaignId: null,
  unlinkReason: null,
  name: 'Нір',
  className: '',
  level: 1,
  race: '',
  summary: {},
  lastChangedAt: null,
  createdAt: null,
};
const text = (title: string, order = 0): Block => ({ type: 'text', title, order, mode: 'static', locked: false, data: { text: '' } });

function sheet(edit: (s: PublicSheet) => void = () => {}) {
  const ids = ['abil', 'skills', 'spells'];
  let n = 0;
  const s = sheetBefore08(() => ids[n++]!);
  edit(s);
  return s;
}

/** The fake writes change the sheet at once, as the offline cache does. */
function writesLand() {
  const change = (edit: (pub: PublicSheet, priv: PrivateSheet | null) => void) => {
    const pub = structuredClone(data.publicSheets.c1.data) as PublicSheet;
    const priv = data.privateSheets.c1.status === 'ready' ? (structuredClone(data.privateSheets.c1.data) as PrivateSheet) : null;
    edit(pub, priv);
    data.publicSheets.c1 = ready(pub);
    if (priv) data.privateSheets.c1 = ready(priv);
    act(() => push());
  };
  vi.mocked(actions.createTab).mockImplementation(async (_c, id: string, t: { title: string; order: number }) =>
    change((pub) => (pub.tabs[id] = { ...t, blocks: {} })),
  );
  vi.mocked(actions.renameTab).mockImplementation(async (_c, id: string, title: string) =>
    change((pub, priv) => {
      for (const s of [pub, priv]) if (s?.tabs[id]) s.tabs[id]!.title = title;
    }),
  );
  vi.mocked(actions.orderTabs).mockImplementation(async (_c, changes: readonly TabOrder[]) =>
    change((pub, priv) => {
      for (const s of [pub, priv]) for (const c of changes) if (s?.tabs[c.tabId]) s.tabs[c.tabId]!.order = c.order;
    }),
  );
  vi.mocked(actions.deleteTab).mockImplementation(async (_c, r: TabRemoval) =>
    change((pub, priv) => {
      for (const s of [pub, priv]) if (s) delete s.tabs[r.tabId];
      for (const { key, order } of r.system) Object.assign(pub.system[key]!, { tabId: r.mainTabId, order });
    }),
  );
}

function open(pub = sheet(), { priv = null, mode = 'build', width = 390 }: { priv?: PrivateSheet | null; mode?: 'build' | 'play'; width?: number } = {}) {
  setViewport(width);
  data.characters.c1 = ready(character);
  data.publicSheets.c1 = ready(pub);
  data.privateSheets.c1 = priv ? ready(priv) : { status: 'missing', fromCache: false, pending: false };
  writesLand();
  return renderApp(signedIn(), [{ pathname: '/characters/c1', state: { mode } }]);
}

const button = (name: string) => screen.getByRole('button', { name });
const click = (name: string) => userEvent.click(button(name));
const openTab = (name: string) => userEvent.click(screen.getByRole('tab', { name }));
const tabs = () => screen.getAllByRole('tab').map((x) => x.textContent);
const selected = () => screen.getByRole('tab', { selected: true }).textContent;

describe('own tabs in «Збірка»', () => {
  it('TB-01 / phone / «+», «Інвентар», «Додати» / last, open, empty, the focus on it; one write', async () => {
    open();
    await click('Нова вкладка');
    const d = screen.getByRole('dialog', { name: 'Нова вкладка' });
    // 240: no cursor in the field by itself.
    expect(d).toHaveFocus();
    await userEvent.type(within(d).getByRole('textbox', { name: /Назва/ }), ' Інвентар {Enter}');
    expect(actions.createTab).toHaveBeenCalledTimes(1);
    expect(actions.createTab).toHaveBeenCalledWith('c1', expect.stringMatching(/^t[0-9a-f]{18}$/), { title: 'Інвентар', order: 4 });
    expect(tabs()).toEqual(['Основна', 'Навички', 'Закляття', 'Нотатки', 'Інвентар']);
    expect(selected()).toBe('Інвентар');
    expect(screen.getByRole('tab', { name: 'Інвентар' })).toHaveFocus();
    expect(screen.getByRole('heading', { name: 'У вкладці «Інвентар» ще порожньо' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('TB-02 / «+» / close, scrim key Esc, «Додати» empty and with spaces / nothing written, the error under the field', async () => {
    open();
    await click('Нова вкладка');
    await click('Закрити');
    await click('Нова вкладка');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await click('Нова вкладка');
    await click('Додати');
    expect(screen.getByText('Введіть назву вкладки')).toBeInTheDocument();
    const field = screen.getByRole('textbox', { name: /Назва/ });
    expect(field).toHaveFocus();
    expect(field).toHaveAccessibleDescription('Введіть назву вкладки');
    await userEvent.type(field, '   ');
    await click('Додати');
    expect(screen.getByText('Введіть назву вкладки')).toBeInTheDocument();
    expect(actions.createTab).not.toHaveBeenCalled();
  });

  it('TB-03 / 31 characters; 9 and 10 tabs / type, paste; «+» / 30 stay with the counter; at 10 «+» is off with the reason', async () => {
    const many = (n: number) => sheet((s) => {
      for (let i = 4; i < n; i++) s.tabs[`t${i}`] = { title: `В${i}`, order: i, blocks: {} };
    });
    open(many(9));
    await click('Нова вкладка');
    const field = screen.getByRole('textbox', { name: /Назва/ });
    await userEvent.type(field, 'я'.repeat(31));
    expect(field).toHaveValue('я'.repeat(30));
    expect(screen.getByText('30 / 30')).toBeInTheDocument();
    await userEvent.clear(field);
    await userEvent.click(field);
    await userEvent.paste('ю'.repeat(40));
    expect(field).toHaveValue('ю'.repeat(30));
    expect(screen.queryByText('Не більше 10 вкладок')).not.toBeInTheDocument();
    await click('Додати');
    expect(tabs()).toHaveLength(10);
    expect(button('Нова вкладка')).toBeDisabled();
    expect(button('Нова вкладка')).toHaveAccessibleDescription('Не більше 10 вкладок');
    expect(screen.getByText('Не більше 10 вкладок')).toBeVisible();
  });

  it('TB-04 / «Навички» in both documents / ⋯ → «Перейменувати» / the title in both, blocks unchanged; the same title writes nothing', async () => {
    const priv: PrivateSheet = { schemaVersion: 1, tabs: { skills: { title: 'Навички', order: 1, blocks: { p: text('Таємне', 5) } } } };
    open(sheet(), { priv });
    await openTab('Навички');
    await click('Дії: Навички');
    await click('Перейменувати');
    const d = screen.getByRole('dialog', { name: 'Перейменувати вкладку' });
    const field = within(d).getByRole('textbox', { name: /Назва/ });
    expect(field).toHaveValue('Навички');
    await click('Зберегти');
    expect(actions.renameTab).not.toHaveBeenCalled();
    expect(button('Дії: Навички')).toHaveFocus();

    await click('Дії: Навички');
    await click('Перейменувати');
    await userEvent.clear(screen.getByRole('textbox', { name: /Назва/ }));
    await click('Зберегти');
    expect(screen.getByText('Введіть назву вкладки')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: /Назва/ }), 'Уміння');
    await click('Зберегти');
    expect(actions.renameTab).toHaveBeenCalledWith('c1', 'skills', 'Уміння', ['public', 'private']);
    expect(selected()).toBe('Уміння');
    expect(screen.getByRole('region', { name: 'Таємне' })).toBeInTheDocument();
  });

  it('AX-01 / a tab of your own is open, «Збірка» / read the row / only tabs inside the tablist, ⋯ right after it', async () => {
    open();
    await openTab('Навички');
    const list = screen.getByRole('tablist');
    expect([...list.children].map((e) => e.getAttribute('role'))).toEqual([...list.children].map(() => 'tab'));
    expect(list.nextElementSibling).toContainElement(screen.getByRole('button', { name: 'Дії: Навички' }));
  });

  it('TB-05, TB-21 / «Основна», another tab, «Гра» / look for ⋯ and «+» / ⋯ only next to the open tab, never for «Основна»; «Гра» has neither', async () => {
    open();
    const menus = () => 
      screen
        .queryAllByRole('button', { name: /^Дії: / })
        .filter((b) => b.closest('[data-tab-menu]')) // rows of a grid have their own ⋯
        .map((b) => b.getAttribute('aria-label'));
    expect(menus()).toEqual([]);
    await openTab('Навички');
    expect(menus()).toEqual(['Дії: Навички']);
    await openTab('Нотатки');
    expect(menus()).toEqual(['Дії: Нотатки']);
    await click('Гра');
    expect(menus()).toEqual([]);
    expect(screen.queryByRole('button', { name: 'Нова вкладка' })).not.toBeInTheDocument();
  });

  it('TB-06 / empty «Нотатки» / «Видалити» / no question; «Закляття» on the left opens', async () => {
    open();
    await openTab('Нотатки');
    await click('Дії: Нотатки');
    await click('Видалити');
    expect(actions.deleteTab).toHaveBeenCalledWith('c1', { tabId: 'notes', blocks: 0, system: [], mainTabId: 'combat' }, ['public']);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(tabs()).toEqual(['Основна', 'Навички', 'Закляття']);
    expect(selected()).toBe('Закляття');
    expect(screen.getByRole('tab', { name: 'Закляття' })).toHaveFocus();
  });

  it('TB-07 / 2 visible and 1 private block / «Видалити» / 3 in the warning; «Скасувати», Esc change nothing; «Видалити» takes both documents', async () => {
    const priv: PrivateSheet = { schemaVersion: 1, tabs: { notes: { title: 'Нотатки', order: 2, blocks: { p: text('Таємне', 5) } } } };
    open(sheet((s) => (s.tabs.notes!.blocks = { a: text('А'), b: text('Б', 1) })), { priv });
    await openTab('Нотатки');
    const ask = async () => {
      await click('Дії: Нотатки');
      await click('Видалити');
      return screen.getByRole('dialog', { name: 'Видалити вкладку «Нотатки»?' });
    };
    const d = await ask();
    expect(d).toHaveTextContent('Разом із нею видалиться вся інформація з вкладки: блоків — 3. Повернути її не можна.');
    expect(d).not.toHaveTextContent('системні блоки');
    expect(button('Скасувати')).toHaveFocus();
    await click('Скасувати');
    await ask();
    await userEvent.keyboard('{Escape}');
    expect(actions.deleteTab).not.toHaveBeenCalled();
    expect(tabs()).toContain('Нотатки');
    await userEvent.click(within(await ask()).getByRole('button', { name: 'Видалити' }));
    expect(actions.deleteTab).toHaveBeenCalledWith('c1', expect.objectContaining({ tabId: 'notes', blocks: 3 }), ['public', 'private']);
    expect(tabs()).not.toContain('Нотатки');
  });

  it('TB-08, TB-09 / КЗ in «Навички» with a block, КЗ alone in «Нотатки» / «Видалити» / both sentences with 1; only the system one', async () => {
    const first = open(sheet((s) => Object.assign(s.system.ac, { tabId: 'skills', order: 4 })));
    await openTab('Навички');
    await click('Дії: Навички');
    await click('Видалити');
    let d = screen.getByRole('dialog', { name: 'Видалити вкладку «Навички»?' });
    expect(d).toHaveTextContent('блоків — 1.');
    expect(d).toHaveTextContent('ХП, КЗ та інші системні блоки перейдуть в «Основну».');
    await userEvent.click(within(d).getByRole('button', { name: 'Видалити' }));
    expect(actions.deleteTab).toHaveBeenCalledWith('c1', { tabId: 'skills', blocks: 1, system: [{ key: 'ac', order: 8 }], mainTabId: 'combat' }, ['public']);
    expect(selected()).toBe('Основна');
    expect(screen.getAllByRole('button', { name: /^Перемістити блок/ }).at(-1)).toHaveAccessibleName('Перемістити блок «КЗ»');
    first.unmount();

    open(sheet((s) => Object.assign(s.system.ac, { tabId: 'notes', order: 0 })));
    await openTab('Нотатки');
    await click('Дії: Нотатки');
    await click('Видалити');
    d = screen.getByRole('dialog', { name: 'Видалити вкладку «Нотатки»?' });
    expect(d).toHaveTextContent('системні блоки перейдуть');
    expect(d).not.toHaveTextContent('блоків —');
  });

  it('TB-13 / the warning is open / the tab is deleted on another device / the warning goes, the first tab opens, nothing written', async () => {
    open();
    await openTab('Навички');
    await click('Дії: Навички');
    await click('Видалити');
    data.publicSheets.c1 = ready(sheet((s) => delete s.tabs.skills));
    act(() => push());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(selected()).toBe('Основна');
    expect(actions.deleteTab).not.toHaveBeenCalled();
  });

  it('TB-07c / a block has just been deleted, «Повернути» is shown / the tab is deleted / «Повернути» goes with it', async () => {
    open(sheet((s) => (s.tabs.notes!.blocks = { a: text('А'), b: text('Б', 1) })));
    await openTab('Нотатки');
    await click('Видалити блок «А»');
    expect(button('Повернути')).toBeInTheDocument();
    await click('Дії: Нотатки');
    await click('Видалити');
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Видалити' }));
    expect(screen.queryByRole('button', { name: 'Повернути' })).not.toBeInTheDocument();
  });

  it('TB-07d / the hidden part is not on the device yet / ⋯ / rename and delete are off with the reason', async () => {
    open();
    data.privateSheets.c1 = { status: 'loading' };
    act(() => push());
    await openTab('Навички');
    await click('Дії: Навички');
    expect(button('Перейменувати')).toBeDisabled();
    expect(button('Видалити')).toBeDisabled();
    expect(screen.getByText('Лист ще завантажується з пристрою')).toBeInTheDocument();
  });

  it('TB-17 / tablet, only «Основна» / «Збірка», «Гра» / empty state with «Нова вкладка»; in «Гра» «Перейти в «Збірку»»', async () => {
    open(sheet((s) => {
      delete s.tabs.skills;
      delete s.tabs.spells;
      delete s.tabs.notes;
    }), { width: 1180, mode: 'play' });
    expect(screen.getByRole('heading', { name: 'Інших вкладок немає' })).toBeInTheDocument();
    expect(screen.getByText('Додайте вкладку для навичок, заклять чи нотаток.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Нова вкладка' })).not.toBeInTheDocument();
    await click('Перейти в «Збірку»');
    // «+» in the row and the button of the empty state.
    const both = screen.getAllByRole('button', { name: 'Нова вкладка' });
    expect(both).toHaveLength(2);
    await userEvent.click(both[1]!);
    await userEvent.type(screen.getByRole('textbox', { name: /Назва/ }), 'Інвентар{Enter}');
    expect(tabs()).toEqual(['Інвентар']);
    expect(screen.queryByRole('heading', { name: 'Інших вкладок немає' })).not.toBeInTheDocument();
  });

  it('TB-18 / desktop / ⋯ by the keyboard / a menu named after the tab; Esc returns the focus to ⋯', async () => {
    open(sheet(), { width: 1280 });
    button('Дії: Навички').focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('dialog', { name: 'Навички' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(button('Дії: Навички')).toHaveFocus();
  });

  it('MT-01, MT-02, MT-18 / phone, «Нотатки» last / ⋯, «Лівіше» twice / first; the menu stays with the place read aloud; the focus on «Правіше» at the edge', async () => {
    open();
    await openTab('Нотатки');
    await click('Дії: Нотатки');
    expect(button('Правіше')).toBeDisabled();
    expect(screen.getByText('Місце 3 з 3')).toBeInTheDocument();
    await click('Лівіше');
    expect(screen.getByText('Нотатки: місце 2 з 3')).toBeInTheDocument();
    await click('Лівіше');
    expect(tabs()).toEqual(['Основна', 'Нотатки', 'Навички', 'Закляття']);
    expect(selected()).toBe('Нотатки');
    expect(screen.getByRole('dialog', { name: 'Нотатки' })).toBeInTheDocument();
    expect(screen.getByText('Місце 1 з 3')).toBeInTheDocument();
    expect(button('Лівіше')).toBeDisabled();
    expect(button('Правіше')).toHaveFocus();
    expect(actions.orderTabs).toHaveBeenCalledTimes(2);
    await click('Гра');
    expect(tabs()).toEqual(['Основна', 'Нотатки', 'Навички', 'Закляття']);
  });

  it('MT-03 / «Навички», the first after «Основна» / ⋯ / «Лівіше» is off, place 1', async () => {
    open();
    await openTab('Навички');
    await click('Дії: Навички');
    expect(button('Лівіше')).toBeDisabled();
    expect(button('Правіше')).toBeEnabled();
    expect(screen.getByText('Місце 1 з 3')).toBeInTheDocument();
  });

  it('MT-08 / «Навички» in both documents / desktop, «Правіше» / one write, each tab with the documents that have it', async () => {
    const priv: PrivateSheet = { schemaVersion: 1, tabs: { skills: { title: 'Навички', order: 1, blocks: { p: text('Таємне', 5) } } } };
    open(sheet(), { priv, width: 1280 });
    await click('Дії: Навички');
    await click('Правіше');
    expect(actions.orderTabs).toHaveBeenCalledTimes(1);
    expect(actions.orderTabs).toHaveBeenCalledWith('c1', [
      { tabId: 'spells', order: 1, sheets: ['public'] },
      { tabId: 'skills', order: 2, sheets: ['public', 'private'] },
    ]);
    expect(tabs()).toEqual(['Закляття', 'Навички', 'Нотатки']);
  });

  it('MT-17 / the hidden part is not on the device yet / ⋯ / both moves are off with the reason', async () => {
    open();
    data.privateSheets.c1 = { status: 'loading' };
    act(() => push());
    await openTab('Закляття');
    await click('Дії: Закляття');
    expect(button('Лівіше')).toBeDisabled();
    expect(button('Правіше')).toBeDisabled();
    expect(screen.getByText('Лист ще завантажується з пристрою')).toBeInTheDocument();
  });
});
