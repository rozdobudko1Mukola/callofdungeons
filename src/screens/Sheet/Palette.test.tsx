// «Збірка», plan 3c: the palette «Додати блок», lock icons and
// «Заблокувати статичні дані й перейти до гри» (spec розд. 3; DATA_MODEL
// розд. 3 «Замок»), grid cells and slot levels of new blocks.
// Test-case format: ID / preconditions / steps / expected.
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { BlockRef } from '../../domain/blocks';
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
const block = (over: Partial<Block>): Block => ({
  type: 'text',
  title: 'Блок',
  order: 0,
  mode: 'static',
  locked: false,
  data: {},
  ...over,
});

/** The fake write puts the new block into the sheet, as the offline cache does at once (a new snapshot object). */
function addLands() {
  vi.mocked(actions.addBlock).mockImplementation(async (_c, ref: BlockRef, tab, b: Block) => {
    const pub = structuredClone(data.publicSheets.c1.data) as PublicSheet;
    const t = (pub.tabs[ref.tabId] ??= { title: tab.title, order: tab.order, blocks: {} });
    t.blocks[ref.blockId] = b;
    data.publicSheets.c1 = ready(pub);
  });
}

describe('palette «Додати блок»', () => {
  it('PAL-1 / «Збірка» / open «Бій» / six types as buttons, «Список записів · з 0.5» grey and not a button; «Гра» has no palette', async () => {
    open();
    const palette = region('Додати блок');
    const buttons = within(palette).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['Число', 'Ресурс ±', 'Слоти', 'Сітка', 'Текст', 'Список']);
    expect(within(palette).getByText('Список записів · з 0.5').tagName).toBe('SPAN');
    await userEvent.click(screen.getByRole('button', { name: 'Гра' }));
    expect(screen.queryByRole('region', { name: 'Додати блок' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Заблокувати статичні дані й перейти до гри' })).not.toBeInTheDocument();
  });

  it('PAL-2 / «Бій» with blocks at order 0–5 / «Ресурс ±» / public block at the end, title «Ресурс», dynamic, unlocked, empty; ⚙ opens for it', async () => {
    addLands();
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Додати блок «Ресурс ±»' }));
    expect(actions.addBlock).toHaveBeenCalledWith(
      'c1',
      { sheet: 'public', tabId: 'combat', blockId: expect.stringMatching(/^b[0-9a-f]{18}$/) },
      { title: 'Бій', order: 0 },
      { type: 'resource', title: 'Ресурс', order: 6, mode: 'dynamic', locked: false, data: { current: 0, max: 0 } },
    );
    // The fake hooks are not live: a mode round trip re-renders the screen as the next snapshot would.
    await userEvent.click(screen.getByRole('button', { name: 'Гра' }));
    await userEvent.click(screen.getByRole('button', { name: 'Збірка' }));
    const d = screen.getByRole('dialog');
    expect(within(d).getByRole('heading', { name: 'Ресурс' })).toBeInTheDocument();
    expect(within(d).getByRole('textbox', { name: 'Назва' })).toHaveValue('Ресурс');
    expect(within(d).getByRole('button', { name: 'Динамічний', pressed: true })).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: 'Так', pressed: true })).toBeInTheDocument();
  });

  it('PAL-3 / any tab / every type / defaults by type: resource and slots dynamic, the rest static; empty values', async () => {
    open();
    const expected: [string, Partial<Block>][] = [
      ['Число', { type: 'number', title: 'Число', mode: 'static', data: { value: 0 } }],
      ['Слоти', { type: 'slots', title: 'Слоти', mode: 'dynamic', data: {} }],
      ['Сітка', { type: 'grid', title: 'Сітка', mode: 'static', data: { cells: [] } }],
      ['Текст', { type: 'text', title: 'Текст', mode: 'static', data: { text: '' } }],
      ['Список', { type: 'list', title: 'Список', mode: 'static', data: { items: [] } }],
    ];
    for (const [chip, b] of expected) {
      await userEvent.click(screen.getByRole('button', { name: `Додати блок «${chip}»` }));
      expect(vi.mocked(actions.addBlock).mock.lastCall![3]).toEqual({ order: 6, locked: false, ...b });
      await userEvent.keyboard('{Escape}');
    }
  });

  it('PAL-4 / NT-01 / NT-05 / empty «Нотатки», offline / «Текст» / only «Текст» offered; written at order 0 (queued offline)', async () => {
    setOnline(false);
    open();
    await userEvent.click(screen.getByRole('tab', { name: 'Нотатки' }));
    expect(screen.getByText('Додайте блок')).toBeInTheDocument();
    const palette = region('Додати блок');
    expect(within(palette).getAllByRole('button').map((b) => b.textContent)).toEqual(['Текст']);
    expect(within(palette).queryByText('Список записів · з 0.5')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Додати блок «Текст»' }));
    expect(actions.addBlock).toHaveBeenCalledWith(
      'c1',
      expect.objectContaining({ sheet: 'public', tabId: 'notes' }),
      { title: 'Нотатки', order: 2 },
      expect.objectContaining({ order: 0 }),
    );
  });

  it('PAL-5 / tab «Секрети» only in the private sheet / «Число» / public block written with the tab title and order', async () => {
    const priv: PrivateSheet = {
      schemaVersion: 1,
      tabs: { secret: { title: 'Секрети', order: 3, blocks: { p1: block({ title: 'Борги', order: 4 }) } } },
    };
    open(sheet(), priv);
    await userEvent.click(screen.getByRole('tab', { name: 'Секрети' }));
    await userEvent.click(screen.getByRole('button', { name: 'Додати блок «Число»' }));
    expect(actions.addBlock).toHaveBeenCalledWith(
      'c1',
      expect.objectContaining({ sheet: 'public', tabId: 'secret' }),
      { title: 'Секрети', order: 3 },
      expect.objectContaining({ order: 5 }),
    );
  });
});

describe('lock icon on the block', () => {
  it('LCK-1 / static «Характеристики», dynamic list / lock icon / static: lock-open, tap locks; locked: tap unlocks; dynamic and ХП, «Стани»: no lock', async () => {
    const pub = sheet((s) => {
      s.tabs.combat!.blocks.dyn = block({ type: 'list', title: 'Спорядження', order: 6, mode: 'dynamic', data: { items: [] } });
    });
    const { unmount } = open(pub);
    await userEvent.click(within(region('Характеристики')).getByRole('button', { name: 'Заблокувати «Характеристики»' }));
    expect(actions.changeBlockProps).toHaveBeenLastCalledWith('c1', { sheet: 'public', tabId: 'combat', blockId: 'abil' }, { locked: true });
    expect(within(region('Спорядження')).queryByRole('button', { name: /Заблокувати|Розблокувати/ })).not.toBeInTheDocument();
    expect(within(region('ХП')).queryByRole('button', { name: /Заблокувати|Розблокувати/ })).not.toBeInTheDocument();
    expect(within(region('Стани')).queryByRole('button', { name: /Заблокувати|Розблокувати/ })).not.toBeInTheDocument();
    unmount();

    open(sheet((s) => (s.tabs.combat!.blocks.abil!.locked = true)));
    await userEvent.click(within(region('Характеристики')).getByRole('button', { name: 'Розблокувати «Характеристики»' }));
    expect(actions.changeBlockProps).toHaveBeenLastCalledWith('c1', expect.objectContaining({ blockId: 'abil' }), { locked: false });
  });

  it('LCK-2 / КЗ · Ініціатива · Пас. уваж. / one lock icon / locks all three; locked: values only, note, tap unlocks', async () => {
    const { unmount } = open();
    const title = 'КЗ · Ініціатива · Пас. уваж.';
    await userEvent.click(within(region(title)).getByRole('button', { name: `Заблокувати «${title}»` }));
    expect(actions.setSystemLocked).toHaveBeenLastCalledWith('c1', ['ac', 'initiativeBonus', 'passivePerception'], true);
    unmount();

    open(
      sheet((s) => {
        s.system.ac.locked = true;
        s.system.initiativeBonus.locked = true;
        s.system.passivePerception.locked = true;
        s.system.ac.data.value = 16;
      }),
    );
    const tiles = region(title);
    expect(within(tiles).queryByRole('textbox')).not.toBeInTheDocument();
    expect(tiles).toHaveTextContent('16');
    expect(tiles).toHaveTextContent('Заблоковано: розблокуйте, щоб змінити');
    await userEvent.click(within(tiles).getByRole('button', { name: `Розблокувати «${title}»` }));
    expect(actions.setSystemLocked).toHaveBeenLastCalledWith('c1', ['ac', 'initiativeBonus', 'passivePerception'], false);
  });
});

describe('«Заблокувати статичні дані й перейти до гри»', () => {
  it('LCK-3 / static blocks in both sheets, one already locked, one dynamic / the button / one batch with the unlocked static ones, then «Гра»', async () => {
    const pub = sheet((s) => {
      s.tabs.combat!.blocks.abil!.locked = true;
      s.tabs.combat!.blocks.dyn = block({ type: 'resource', title: 'Ки', order: 6, mode: 'dynamic', data: { current: 1, max: 2 } });
    });
    const priv: PrivateSheet = {
      schemaVersion: 1,
      tabs: { notes: { title: 'Нотатки', order: 2, blocks: { p1: block({ title: 'Особисті нотатки' }) } } },
    };
    open(pub, priv);
    await userEvent.click(screen.getByRole('button', { name: 'Заблокувати статичні дані й перейти до гри' }));
    expect(actions.lockStatic).toHaveBeenCalledTimes(1);
    const targets = vi.mocked(actions.lockStatic).mock.lastCall![1];
    expect([...targets.system].sort()).toEqual(['ac', 'initiativeBonus', 'passivePerception']);
    expect(targets.regular).toEqual(
      expect.arrayContaining([
        { sheet: 'public', tabId: 'skills', blockId: 'skills' },
        { sheet: 'private', tabId: 'notes', blockId: 'p1' },
      ]),
    );
    expect(targets.regular).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Гра', pressed: true })).toBeInTheDocument();
  });

  it('LCK-4 / offline / the button / batch still sent (queued), «Гра» opens', async () => {
    setOnline(false);
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Заблокувати статичні дані й перейти до гри' }));
    expect(actions.lockStatic).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Гра', pressed: true })).toBeInTheDocument();
  });
});

describe('grid cells and slot levels in «Збірка»', () => {
  it('GRD-1 / «Характеристики» with 6 cells / «+ клітинка», × / cell «Клітинка 7» added; × removes one; at 12 «+» is off with the limit', async () => {
    const { unmount } = open();
    const abil = region('Характеристики');
    await userEvent.click(within(abil).getByRole('button', { name: 'Додати клітинку' }));
    const cells = (vi.mocked(actions.changeBlockData).mock.lastCall![2] as { cells: { name: string }[] }).cells;
    expect(cells.map((c) => c.name)).toEqual(['СИЛ', 'СПР', 'СТА', 'ІНТ', 'МУД', 'ХАР', 'Клітинка 7']);
    await userEvent.click(within(abil).getByRole('button', { name: 'Видалити клітинку «СТА»' }));
    const after = (vi.mocked(actions.changeBlockData).mock.lastCall![2] as { cells: { name: string }[] }).cells;
    expect(after.map((c) => c.name)).toEqual(['СИЛ', 'СПР', 'ІНТ', 'МУД', 'ХАР']);
    unmount();

    open(
      sheet((s) => {
        const d = s.tabs.combat!.blocks.abil!.data as { cells: unknown[] };
        d.cells = Array.from({ length: 12 }, (_, i) => ({ name: `К${i}`, value: '', note: '' }));
      }),
    );
    expect(within(region('Характеристики')).getByRole('button', { name: 'Додати клітинку' })).toBeDisabled();
    expect(region('Характеристики')).toHaveTextContent('Не більше 12 клітинок');
  });

  it('SLT-1 / new «Слоти» block / «+ рівень», × / level 1 with 0 slots; next is the level after the highest; × removes a level; 9 is the last', async () => {
    const pub = sheet((s) => {
      s.tabs.combat!.blocks.sl = block({ type: 'slots', title: 'Слоти', order: 6, mode: 'dynamic', data: {} });
    });
    const { unmount } = open(pub);
    const slots = region('Слоти');
    expect(slots).toHaveTextContent('Рівнів слотів ще немає');
    await userEvent.click(within(slots).getByRole('button', { name: 'Додати рівень слотів' }));
    expect(actions.changeBlockData).toHaveBeenLastCalledWith('c1', expect.objectContaining({ blockId: 'sl' }), { '1': { total: 0, used: 0 } });
    unmount();

    const full = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [String(i + 1), { total: 2, used: 1 }]));
    open(sheet((s) => (s.tabs.combat!.blocks.sl = block({ type: 'slots', title: 'Слоти', order: 6, mode: 'dynamic', data: full }))));
    const s9 = region('Слоти');
    expect(within(s9).getByRole('button', { name: 'Додати рівень слотів' })).toBeDisabled();
    expect(s9).toHaveTextContent('Не більше 9 рівнів');
    await userEvent.click(within(s9).getByRole('button', { name: 'Видалити 3 рівень слотів' }));
    const left = vi.mocked(actions.changeBlockData).mock.lastCall![2] as Record<string, unknown>;
    expect(Object.keys(left).sort()).toEqual(['1', '2', '4', '5', '6', '7', '8', '9']);
    expect(left['4']).toEqual({ total: 2, used: 1 });
  });
});
