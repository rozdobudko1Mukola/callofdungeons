// «Збірка», plan 3c part 2: the grip ⠿ and its menu «Вище», «Нижче»,
// «На початок», «В кінець», «В іншу вкладку…» (owner's decision 17.12.2026;
// DATA_MODEL розд. 3: `order`, system `tabId`).
// Test-case format: ID / preconditions / steps / expected.
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { sheetBefore08 } from '../../test/sheets';
import type { OrderChange } from '../../domain/blocks';
import type { PrivateSheet, PublicSheet } from '../../domain/types';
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

function sheet() {
  const ids = ['abil', 'skills'];
  let n = 0;
  return sheetBefore08(() => ids[n++]!);
}

function open(pub: PublicSheet = sheet(), priv: PrivateSheet | null = null, mode: 'build' | 'play' = 'build') {
  data.characters.c1 = ready(character);
  data.publicSheets.c1 = ready(pub);
  data.privateSheets.c1 = priv ? ready(priv) : { status: 'missing', fromCache: false, pending: false };
  return renderApp(signedIn(), [{ pathname: '/characters/c1', state: { mode } }]);
}

/** The fake write applies new orders inside a tab, as the offline cache does at once. */
function ordersLand() {
  vi.mocked(actions.placeBlocks).mockImplementation(async (_c, changes: readonly OrderChange[]) => {
    const pub = structuredClone(data.publicSheets.c1.data) as PublicSheet;
    for (const c of changes) {
      if (c.kind === 'system') pub.system[c.key]!.order = c.order;
      else pub.tabs[c.ref.tabId]!.blocks[c.ref.blockId]!.order = c.order;
    }
    data.publicSheets.c1 = ready(pub);
  });
}

/** The fake hooks are not live: a mode round trip re-renders as the next snapshot would. */
async function rerender() {
  await userEvent.click(screen.getByRole('button', { name: 'Гра' }));
  await userEvent.click(screen.getByRole('button', { name: 'Збірка' }));
}

/** Blocks of the open tab in screen order, by their grips. */
const blockNames = () =>
  screen.getAllByRole('button', { name: /^Перемістити блок/ }).map((b) => b.getAttribute('aria-label')!.slice(18, -1));

describe('grip ⠿', () => {
  it('MOV-1 / «Збірка», new sheet / look at «Бій» / a grip on ХП, the tiles (one), «Стани», «Характеристики»; none in «Гра»', async () => {
    open();
    for (const name of ['ХП', 'КЗ · Ініц. · Пас. ув. · Швидк. · Майст.', 'Стани', 'Характеристики']) {
      expect(screen.getByRole('button', { name: `Перемістити блок «${name}»` })).toBeInTheDocument();
    }
    expect(screen.getAllByRole('button', { name: /^Перемістити блок/ })).toHaveLength(4);
    await userEvent.click(screen.getByRole('button', { name: 'Гра' }));
    expect(screen.queryByRole('button', { name: /^Перемістити блок/ })).not.toBeInTheDocument();
  });

  it('MOV-2 / ХП first / open its menu / place «1 з 4», «Вище» and «На початок» disabled, the rest enabled', async () => {
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Перемістити блок «ХП»' }));
    const d = screen.getByRole('dialog', { name: 'ХП' });
    expect(within(d).getByText('Місце 1 з 4 у вкладці «Основна»')).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: 'Вище' })).toBeDisabled();
    expect(within(d).getByRole('button', { name: 'На початок' })).toBeDisabled();
    expect(within(d).getByRole('button', { name: 'Нижче' })).toBeEnabled();
    expect(within(d).getByRole('button', { name: 'В кінець' })).toBeEnabled();
    expect(within(d).getByRole('button', { name: 'В іншу вкладку…' })).toBeEnabled();
  });

  it('MOV-3 / offline, «Характеристики» last / «Вище» / one write with new orders (queued offline), menu stays open with the new place', async () => {
    setOnline(false);
    ordersLand();
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Перемістити блок «Характеристики»' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Вище' }));
    expect(actions.placeBlocks).toHaveBeenCalledTimes(1);
    expect(vi.mocked(actions.placeBlocks).mock.lastCall![1]).toEqual([
      { kind: 'block', ref: { sheet: 'public', tabId: 'combat', blockId: 'abil' }, block: expect.objectContaining({ title: 'Характеристики' }), order: 6 },
      { kind: 'system', key: 'conditions', order: 7 },
    ]);
    expect(screen.getByRole('dialog', { name: 'Характеристики' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await rerender();
    expect(blockNames().indexOf('Характеристики')).toBeLessThan(blockNames().indexOf('Стани'));
  });

  it('MOV-4 / tiles in the middle / «В кінець» / the five tiles written together after «Характеристики»; the menu closes', async () => {
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Перемістити блок «КЗ · Ініц. · Пас. ув. · Швидк. · Майст.»' }));
    expect(screen.getByText('Місце 2 з 4 у вкладці «Основна»')).toBeInTheDocument();
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'В кінець' }));
    const changes = vi.mocked(actions.placeBlocks).mock.lastCall![1] as OrderChange[];
    const order = Object.fromEntries(changes.map((c) => [c.kind === 'system' ? c.key : c.ref.blockId, c.order]));
    expect(order).toEqual({ conditions: 1, abil: 2, ac: 3, initiativeBonus: 4, passivePerception: 5, speed: 6, proficiencyBonus: 7 });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('MOV-5 / «Стани» / «В іншу вкладку…» → «Навички» / every other tab listed; system block to the end of «Навички» in one write; toast names the tab', async () => {
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Перемістити блок «Стани»' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'В іншу вкладку…' }));
    const d = screen.getByRole('dialog', { name: 'В іншу вкладку' });
    expect(within(d).getByText('Блок стане в кінець вкладки')).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: 'Основна' })).not.toBeInTheDocument();
    expect(within(d).getByRole('button', { name: 'Нотатки' })).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: 'Навички' }));
    expect(actions.placeBlocks).toHaveBeenCalledWith(
      'c1',
      // «Навички» gets its columns written with the move (decision 92); «Стани» at the bottom of the right one.
      [
        expect.objectContaining({ kind: 'block', ref: expect.objectContaining({ blockId: 'skills' }), order: 0, column: 1 }),
        { kind: 'system', key: 'conditions', order: 1, column: 2, tabId: 'skills' },
      ],
      { fromTabId: 'combat', toTabId: 'skills', plan: { addTab: {}, dropPublicTab: null } },
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('«Стани» перенесено у вкладку «Навички»');
  });

  it('TB-20 (245) / «Характеристики» in «Бій», offline / «В іншу вкладку…» → «Нотатки» / one write into «Нотатки»', async () => {
    setOnline(false);
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Перемістити блок «Характеристики»' }));
    await userEvent.click(screen.getByRole('button', { name: 'В іншу вкладку…' }));
    const d = screen.getByRole('dialog', { name: 'В іншу вкладку' });
    await userEvent.click(within(d).getByRole('button', { name: 'Нотатки' }));
    expect(actions.placeBlocks).toHaveBeenCalledTimes(1);
    expect(actions.placeBlocks).toHaveBeenCalledWith(
      'c1',
      [expect.objectContaining({ kind: 'block', ref: expect.objectContaining({ blockId: 'abil' }), tabId: 'notes' })],
      expect.objectContaining({ fromTabId: 'combat', toTabId: 'notes' }),
    );
  });

  it('NT-03 / text block in «Бій» / «В іншу вкладку…» → «Нотатки» / listed; block moves to the end of «Нотатки»', async () => {
    const pub = sheet();
    pub.tabs.combat!.blocks.t1 = { type: 'text', title: 'План', order: 9, mode: 'static', locked: false, data: { text: '' } };
    open(pub);
    await userEvent.click(screen.getByRole('button', { name: 'Перемістити блок «План»' }));
    await userEvent.click(screen.getByRole('button', { name: 'В іншу вкладку…' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: 'В іншу вкладку' })).getByRole('button', { name: 'Нотатки' }));
    expect(actions.placeBlocks).toHaveBeenCalledWith(
      'c1',
      [{ kind: 'block', ref: { sheet: 'public', tabId: 'combat', blockId: 't1' }, block: expect.objectContaining({ title: 'План' }), order: 0, column: 1, tabId: 'notes' }],
      expect.objectContaining({ fromTabId: 'combat', toTabId: 'notes' }),
    );
  });

  it('NT-04 / old sheet: grid block in «Нотатки» / open it, «В іншу вкладку…» → «Бій» / shown with its grip; moves out of «Нотатки»', async () => {
    const pub = sheet();
    pub.tabs.notes!.blocks.g1 = { type: 'grid', title: 'Старе', order: 0, mode: 'static', locked: false, data: { cells: [] } };
    open(pub);
    await userEvent.click(screen.getByRole('tab', { name: 'Нотатки' }));
    expect(blockNames()).toEqual(['Старе']);
    await userEvent.click(screen.getByRole('button', { name: 'Перемістити блок «Старе»' }));
    await userEvent.click(screen.getByRole('button', { name: 'В іншу вкладку…' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: 'В іншу вкладку' })).getByRole('button', { name: 'Основна' }));
    expect(actions.placeBlocks).toHaveBeenCalledWith(
      'c1',
      [expect.objectContaining({ kind: 'block', ref: { sheet: 'public', tabId: 'notes', blockId: 'g1' } })],
      expect.objectContaining({ fromTabId: 'notes', toTabId: 'combat' }),
    );
  });

  it('MOV-6 / tab list / «Назад» / back to the menu without a write', async () => {
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Перемістити блок «ХП»' }));
    await userEvent.click(screen.getByRole('button', { name: 'В іншу вкладку…' }));
    await userEvent.click(screen.getByRole('button', { name: 'Назад' }));
    expect(screen.getByRole('dialog', { name: 'ХП' })).toBeInTheDocument();
    expect(actions.placeBlocks).not.toHaveBeenCalled();
  });

  it('MOV-7 / private block in «Нотатки», tab only in the private sheet / to «Навички» / stays private, private sheet gets the tab', async () => {
    const priv: PrivateSheet = {
      schemaVersion: 1,
      tabs: { notes: { title: 'Нотатки', order: 2, blocks: { p1: { type: 'text', title: 'Борги', order: 0, mode: 'static', locked: false, data: { text: '' } } } } },
    };
    const pub = sheet();
    delete pub.tabs.notes;
    open(pub, priv);
    await userEvent.click(screen.getByRole('tab', { name: 'Нотатки' }));
    await userEvent.click(screen.getByRole('button', { name: 'Перемістити блок «Борги»' }));
    expect(screen.getByText('Місце 1 з 1 у вкладці «Нотатки»')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'В іншу вкладку…' }));
    await userEvent.click(screen.getByRole('button', { name: 'Навички' }));
    expect(actions.placeBlocks).toHaveBeenCalledWith(
      'c1',
      [
        expect.objectContaining({ kind: 'block', ref: expect.objectContaining({ blockId: 'skills' }), order: 0, column: 1 }),
        { kind: 'block', ref: { sheet: 'private', tabId: 'notes', blockId: 'p1' }, block: expect.objectContaining({ title: 'Борги' }), order: 1, column: 2, tabId: 'skills' },
      ],
      { fromTabId: 'notes', toTabId: 'skills', plan: { addTab: { private: { tabId: 'skills', title: 'Навички', order: 1 } }, dropPublicTab: null } },
    );
  });

  it('MOV-8 / a refused write / «Нижче» / the error strip shows (never silent)', async () => {
    vi.mocked(actions.placeBlocks).mockRejectedValue(new Error('permission-denied'));
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Перемістити блок «ХП»' }));
    await userEvent.click(screen.getByRole('button', { name: 'Нижче' }));
    await userEvent.keyboard('{Escape}');
    expect(await screen.findByText(/Не вдалося зберегти|не збережено/i)).toBeInTheDocument();
  });
});
