// «Збірка», plan 3c: the palette «Додати блок», «Перейти до гри» without
// a lock (decision 101), grid cells and slot levels of new blocks.
// Test-case format: ID / preconditions / steps / expected.
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { sheetBefore08 } from '../../test/sheets';
import type { BlockRef } from '../../domain/blocks';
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
  const s = sheetBefore08(() => ids[n++]!);
  edit(s);
  return s;
}

function open(pub = sheet(), priv: PrivateSheet | null = null, mode: 'build' | 'play' = 'build') {
  data.characters.c1 = ready(character);
  data.publicSheets.c1 = ready(pub);
  data.privateSheets.c1 = priv ? ready(priv) : { status: 'missing', fromCache: false, pending: false };
  return renderApp(signedIn(), [{ pathname: '/characters/c1', state: { mode } }]);
}

const PALETTE = ['Число', 'Ресурс ±', 'Комірки', 'Сітка', 'Текст', 'Список', 'Закляття', 'Зброя'];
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
  it('PAL-1 / «Збірка» / open «Бій» / eight types as buttons, nothing grey (248); «Гра» has no palette', async () => {
    open();
    const palette = region('Додати блок');
    const buttons = within(palette).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(PALETTE);
    expect(within(palette).getAllByRole('listitem')).toHaveLength(PALETTE.length);
    await userEvent.click(screen.getByRole('button', { name: 'Гра' }));
    expect(screen.queryByRole('region', { name: 'Додати блок' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Перейти до гри' })).not.toBeInTheDocument();
  });

  it('PAL-2 / «Бій» with blocks at order 0–6 / «Ресурс ±» / public block at the end, title «Ресурс», dynamic, unlocked, empty; ⚙ opens for it', async () => {
    addLands();
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Додати блок «Ресурс ±»' }));
    expect(actions.addBlock).toHaveBeenCalledWith(
      'c1',
      { sheet: 'public', tabId: 'combat', blockId: expect.stringMatching(/^b[0-9a-f]{18}$/) },
      { title: 'Основна', order: 0 },
      { type: 'resource', title: 'Ресурс', order: 7, mode: 'dynamic', locked: false, data: { rows: [{ name: '', current: 0, max: 0 }] } },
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

  it('PT-08 (104), FX-16, FX-19 (170) / «Збірка» / palette «Число» → «Готово»; then ⚙ of an existing block / toast «Блок «Число» додано»; no ✕, «Готово» for an old block too', async () => {
    addLands();
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Додати блок «Число»' }));
    await userEvent.click(screen.getByRole('button', { name: 'Гра' }));
    await userEvent.click(screen.getByRole('button', { name: 'Збірка' }));
    const d = screen.getByRole('dialog');
    expect(within(d).queryByRole('button', { name: 'Скасувати' })).not.toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: 'Готово' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Блок «Число» додано')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Налаштування блока «Характеристики»' }));
    expect(within(screen.getByRole('dialog')).queryByRole('button', { name: 'Закрити' })).not.toBeInTheDocument();
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Готово' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('PT-08b (104) / new block, renamed / Esc / toast with the new name', async () => {
    addLands();
    vi.mocked(actions.changeBlockProps).mockImplementation(async (_c, ref: BlockRef, props) => {
      const pub = structuredClone(data.publicSheets.c1.data) as PublicSheet;
      Object.assign(pub.tabs[ref.tabId]!.blocks[ref.blockId]!, props);
      data.publicSheets.c1 = ready(pub);
    });
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Додати блок «Текст»' }));
    await userEvent.click(screen.getByRole('button', { name: 'Гра' }));
    await userEvent.click(screen.getByRole('button', { name: 'Збірка' }));
    const name = within(screen.getByRole('dialog')).getByRole('textbox', { name: 'Назва' });
    await userEvent.clear(name);
    await userEvent.type(name, 'Нотатки бою');
    await userEvent.keyboard('{Escape}');
    expect(screen.getByText('Блок «Нотатки бою» додано')).toBeInTheDocument();
  });

  it('PAL-3 / any tab / every type / defaults by type: resource and slots dynamic, the rest static; empty values', async () => {
    open();
    const expected: [string, Partial<Block>][] = [
      ['Число', { type: 'number', title: 'Число', mode: 'static', data: { value: 0 } }],
      ['Комірки', { type: 'slots', title: 'Комірки', mode: 'dynamic', data: {} }],
      ['Сітка', { type: 'grid', title: 'Сітка', mode: 'static', data: { cells: [] } }],
      ['Текст', { type: 'text', title: 'Текст', mode: 'static', data: { text: '' } }],
      ['Список', { type: 'list', title: 'Список', mode: 'static', data: { items: [] } }],
      ['Зброя', { type: 'weapons', title: 'Зброя', mode: 'static', data: { items: {} } }],
    ];
    for (const [chip, b] of expected) {
      await userEvent.click(screen.getByRole('button', { name: `Додати блок «${chip}»` }));
      expect(vi.mocked(actions.addBlock).mock.lastCall![3]).toEqual({ order: 7, locked: false, ...b });
      await userEvent.keyboard('{Escape}');
    }
  });

  it('PAL-4 / TB-16 (245) / empty «Нотатки», offline / «Список» / the same types as in «Навички»; written at order 0 (queued offline)', async () => {
    setOnline(false);
    open();
    await userEvent.click(screen.getByRole('tab', { name: 'Нотатки' }));
    expect(screen.getByText('Додайте блок')).toBeInTheDocument();
    const palette = region('Додати блок');
    expect(within(palette).getAllByRole('button').map((b) => b.textContent)).toEqual(PALETTE);
    await userEvent.click(screen.getByRole('button', { name: 'Додати блок «Список»' }));
    expect(actions.addBlock).toHaveBeenCalledWith(
      'c1',
      expect.objectContaining({ sheet: 'public', tabId: 'notes' }),
      { title: 'Нотатки', order: 3 },
      expect.objectContaining({ type: 'list', order: 0 }),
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

describe('no lock since 0.3 (decision 101)', () => {
  it('PT-03 / blocks locked before 0.3 / «Збірка» / no lock icon, fields editable, the edit is saved', async () => {
    open(
      sheet((s) => {
        s.tabs.combat!.blocks.abil!.locked = true;
        s.system.ac.locked = true;
        s.system.initiativeBonus.locked = true;
        s.system.passivePerception.locked = true;
      }),
    );
    expect(screen.queryByRole('button', { name: /Заблокувати|Розблокувати/ })).not.toBeInTheDocument();
    const tiles = region('КЗ · Ініціатива · Пас. уваж. · Швидкість');
    const ac = within(tiles).getAllByRole('textbox')[0]!;
    await userEvent.clear(ac);
    await userEvent.type(ac, '16{Enter}');
    expect(actions.changeSystemValue).toHaveBeenLastCalledWith('c1', 'ac', 16);
    expect(within(region('Характеристики')).getAllByRole('textbox').length).toBeGreaterThan(0);
  });

  it('PT-04 / «Збірка», online and offline / «Перейти до гри» / «Гра», nothing written', async () => {
    const { unmount } = open();
    await userEvent.click(screen.getByRole('button', { name: 'Перейти до гри' }));
    expect(screen.getByRole('button', { name: 'Гра', pressed: true })).toBeInTheDocument();
    expect(actions.changeBlockProps).not.toHaveBeenCalled();
    unmount();
    setOnline(false);
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Перейти до гри' }));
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

  it('SLT-1 / new «Комірки» block / «+ рівень», × / level 1 with 0 slots; next is the level after the highest; × removes a level; 9 is the last', async () => {
    const pub = sheet((s) => {
      s.tabs.combat!.blocks.sl = block({ type: 'slots', title: 'Комірки', order: 6, mode: 'dynamic', data: {} });
    });
    const { unmount } = open(pub);
    const slots = region('Комірки');
    expect(slots).toHaveTextContent('Рівнів комірок ще немає');
    await userEvent.click(within(slots).getByRole('button', { name: 'Додати рівень комірок' }));
    expect(actions.changeBlockData).toHaveBeenLastCalledWith('c1', expect.objectContaining({ blockId: 'sl' }), { '1': { total: 0, used: 0 } });
    unmount();

    const full = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [String(i + 1), { total: 2, used: 1 }]));
    open(sheet((s) => (s.tabs.combat!.blocks.sl = block({ type: 'slots', title: 'Комірки', order: 6, mode: 'dynamic', data: full }))));
    const s9 = region('Комірки');
    expect(within(s9).getByRole('button', { name: 'Додати рівень комірок' })).toBeDisabled();
    expect(s9).toHaveTextContent('Не більше 9 рівнів');
    await userEvent.click(within(s9).getByRole('button', { name: 'Видалити 3 рівень комірок' }));
    const left = vi.mocked(actions.changeBlockData).mock.lastCall![2] as Record<string, unknown>;
    expect(Object.keys(left).sort()).toEqual(['1', '2', '4', '5', '6', '7', '8', '9']);
    expect(left['4']).toEqual({ total: 2, used: 1 });
  });
});
