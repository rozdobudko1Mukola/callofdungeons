// Plan 0.1, п. 3d: the player sheet on a tablet (spec розд. 3 «Планшет і
// десктоп», DESIGN_SYSTEM розд. 8; artboards «A. Уся вкладка «Бій» ліворуч»,
// «Збірка на планшеті», «Вертикально: колонки»).
// Test-case format: ID / preconditions / steps / expected.
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { sheetBefore08 } from '../../test/sheets';
import type { PrivateSheet, PublicSheet } from '../../domain/types';
import { actions, data, ready } from '../../test/mocks';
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

function open(width: number, mode: 'build' | 'play' = 'play', pub: PublicSheet = sheet(), priv: PrivateSheet | null = null) {
  setViewport(width);
  data.characters.c1 = ready(character);
  data.publicSheets.c1 = ready(pub);
  data.privateSheets.c1 = priv ? ready(priv) : { status: 'missing', fromCache: false, pending: false };
  return renderApp(signedIn(), [{ pathname: '/characters/c1', state: { mode } }]);
}

const left = () => screen.getByRole('region', { name: 'Колонка «Основна»' });
const tabs = () => screen.queryAllByRole('tab').map((t) => t.textContent);
const columnsClass = () => left().parentElement!.className;

describe('sheet on a tablet', () => {
  it('TAB-1 / landscape 1180 px, new sheet / «Гра» / «Бій» in the left column (HP, tiles, «Стани», «Характеристики», death saves at 0 HP); tabs on the right without «Бій», «Навички» open in two columns', () => {
    open(1180);
    const col = left();
    expect(within(col).getByRole('region', { name: 'ХП' })).toBeInTheDocument();
    expect(within(col).getByRole('region', { name: 'КЗ' })).toBeInTheDocument();
    expect(within(col).getByRole('region', { name: 'Стани' })).toBeInTheDocument();
    expect(within(col).getByRole('region', { name: 'Характеристики' })).toBeInTheDocument();
    expect(within(col).getByRole('region', { name: 'Смерть-рятунки' })).toBeInTheDocument();
    expect(tabs()).toEqual(['Навички', 'Закляття', 'Нотатки']);
    expect(screen.getByRole('tab', { name: 'Навички' })).toHaveAttribute('aria-selected', 'true');
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getByRole('region', { name: 'Навички й рятунки' })).toBeInTheDocument();
    expect(within(panel).queryByRole('region', { name: 'ХП' })).not.toBeInTheDocument();
    expect(columnsClass()).toMatch(/landscape/);
    // In «Гра» the column has no visible label and no palette.
    expect(within(col).queryByText('Колонка «Основна»')).not.toBeInTheDocument();
  });

  it('TAB-2 / portrait 820 px / open / same columns, portrait class (left 320 px, one column); phone 390 px keeps tabs with «Бій»', () => {
    const { unmount } = open(820);
    expect(columnsClass()).toMatch(/portrait/);
    expect(tabs()).toEqual(['Навички', 'Закляття', 'Нотатки']);
    unmount();
    open(390);
    expect(screen.queryByRole('region', { name: 'Колонка «Основна»' })).not.toBeInTheDocument();
    expect(tabs()).toEqual(['Основна', 'Навички', 'Закляття', 'Нотатки']);
  });

  it('TAB-3 / landscape / switch to «Нотатки» / the right part changes, «Бій» stays on the left', async () => {
    open(1180);
    await userEvent.click(screen.getByRole('tab', { name: 'Нотатки' }));
    expect(screen.getByRole('tab', { name: 'Нотатки' })).toHaveAttribute('aria-selected', 'true');
    expect(within(left()).getByRole('region', { name: 'ХП' })).toBeInTheDocument();
    // «Нотатки» is empty in the minimal set.
    expect(within(screen.getByRole('tabpanel')).getByText('У вкладці «Нотатки» ще порожньо')).toBeInTheDocument();
  });

  it('TAB-4 / landscape, «Гра» → «Збірка» / the left column is editable too: grips, ⚙, fields, its own palette; lock button at the bottom on the right', async () => {
    open(1180, 'build');
    const col = left();
    expect(within(col).getByText('Колонка «Основна»')).toBeInTheDocument();
    expect(within(col).getByRole('button', { name: 'Перемістити блок «ХП»' })).toBeInTheDocument();
    expect(within(col).getByRole('textbox', { name: 'макс.' })).toBeInTheDocument();
    expect(within(col).getByRole('region', { name: 'Додати блок у «Основна»' })).toBeInTheDocument();
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getByRole('region', { name: 'Додати блок у «Навички»' })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Перемістити блок «Навички й рятунки»' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Перейти до гри' })).toBeInTheDocument();
  });

  it('TAB-5 / landscape, «Збірка», offline / «Текст» from each palette / the block goes to the end of that palette\'s tab', async () => {
    setOnline(false);
    open(1180, 'build');
    await userEvent.click(screen.getByRole('button', { name: 'Додати блок «Текст» у «Основна»' }));
    expect(actions.addBlock).toHaveBeenLastCalledWith(
      'c1',
      expect.objectContaining({ sheet: 'public', tabId: 'combat' }),
      { title: 'Основна', order: 0 },
      expect.objectContaining({ type: 'text', order: 8 }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Додати блок «Текст» у «Навички»' }));
    expect(actions.addBlock).toHaveBeenLastCalledWith(
      'c1',
      expect.objectContaining({ sheet: 'public', tabId: 'skills' }),
      { title: 'Навички', order: 1 },
      expect.objectContaining({ type: 'text', order: 1 }),
    );
  });

  it('TAB-6 / landscape, «Збірка» / move «Стани» to «Навички» / the menu lists every other tab (245); one write', async () => {
    vi.mocked(actions.placeBlocks).mockResolvedValue(undefined);
    open(1180, 'build');
    await userEvent.click(within(left()).getByRole('button', { name: 'Перемістити блок «Стани»' }));
    await userEvent.click(screen.getByRole('button', { name: 'В іншу вкладку…' }));
    const step = screen.getByRole('dialog', { name: 'В іншу вкладку' });
    const names = within(step).getAllByRole('button').map((b) => b.textContent);
    expect(names).toEqual(expect.arrayContaining(['Навички', 'Нотатки']));
    await userEvent.click(within(step).getByRole('button', { name: 'Навички' }));
    expect(actions.placeBlocks).toHaveBeenCalledTimes(1);
  });

  it('TAB-7 / phone 390 px, «Навички» open / turn to landscape 1180 px / columns appear, «Навички» stays open; back to the phone, tabs again', async () => {
    open(390);
    await userEvent.click(screen.getByRole('tab', { name: 'Навички' }));
    act(() => setViewport(1180));
    expect(left()).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Навички' })).toHaveAttribute('aria-selected', 'true');
    act(() => setViewport(390));
    expect(screen.queryByRole('region', { name: 'Колонка «Основна»' })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Навички' })).toHaveAttribute('aria-selected', 'true');
  });
  it.each([
    ['landscape', 1180],
    ['portrait', 820],
  ])('C-08 / %s, «Збірка» / a right-side tab / «+ Додати блок» at the top, above the tab\'s blocks; phone keeps it at the bottom', (_, width) => {
    open(width, 'build');
    const panel = screen.getByRole('tabpanel');
    const palette = within(panel).getByRole('region', { name: 'Додати блок у «Навички»' });
    const block = within(panel).getByRole('region', { name: 'Навички й рятунки' });
    expect(palette.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The left column «Бій» keeps its palette at the bottom.
    const col = left();
    const combatPalette = within(col).getByRole('region', { name: 'Додати блок у «Основна»' });
    const hp = within(col).getByRole('region', { name: 'ХП' });
    expect(combatPalette.compareDocumentPosition(hp) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
  });

  it('C-08 / phone 390 px, «Збірка» / «Навички» / «Додати блок» stays below the blocks', async () => {
    open(390, 'build');
    await userEvent.click(screen.getByRole('tab', { name: 'Навички' }));
    const panel = screen.getByRole('tabpanel');
    const palette = within(panel).getByRole('region', { name: 'Додати блок' });
    const block = within(panel).getByRole('region', { name: 'Навички й рятунки' });
    expect(palette.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
  });

  it('DL-06 / DL-07 / landscape, «Збірка» / grip of «Навички» / place in its column, «У ліву колонку» off; «У праву колонку» writes the column', async () => {
    vi.mocked(actions.placeBlocks).mockResolvedValue(undefined);
    open(1180, 'build');
    await userEvent.click(screen.getByRole('button', { name: 'Перемістити блок «Навички й рятунки»' }));
    const menu = screen.getByRole('dialog', { name: 'Навички й рятунки' });
    expect(within(menu).getByText('Ліва колонка, місце 1 з 1 у вкладці «Навички»')).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: 'У ліву колонку' })).toBeDisabled();
    await userEvent.click(within(menu).getByRole('button', { name: 'У праву колонку' }));
    expect(actions.placeBlocks).toHaveBeenCalledWith('c1', [
      expect.objectContaining({ kind: 'block', ref: expect.objectContaining({ blockId: 'skills' }), order: 0, column: 2 }),
    ]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('DL-06b / «Бій» on the left, portrait tablet, phone / grip menu / no column items; the place is in the tab', async () => {
    const { unmount } = open(1180, 'build');
    await userEvent.click(within(left()).getByRole('button', { name: 'Перемістити блок «ХП»' }));
    expect(screen.getByText('Місце 1 з 4 у вкладці «Основна»')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'У праву колонку' })).not.toBeInTheDocument();
    unmount();
    const second = open(820, 'build');
    await userEvent.click(screen.getByRole('button', { name: 'Перемістити блок «Навички й рятунки»' }));
    expect(screen.queryByRole('button', { name: 'У праву колонку' })).not.toBeInTheDocument();
    second.unmount();
    open(390, 'build');
    await userEvent.click(screen.getByRole('button', { name: 'Перемістити блок «ХП»' }));
    expect(screen.queryByRole('button', { name: 'У ліву колонку' })).not.toBeInTheDocument();
  });

  it('DL-16 / «Навички» with one block on the left / «+ Текст» / written with `column: 2` at the bottom', async () => {
    open(1180, 'build');
    await userEvent.click(screen.getByRole('button', { name: 'Додати блок «Текст» у «Навички»' }));
    expect(vi.mocked(actions.addBlock).mock.lastCall![3]).toMatchObject({ type: 'text', order: 1, column: 2 });
  });

  it('DL-01 / DL-17 / landscape, blocks with columns / «Гра» / each block in its column, no grips', () => {
    const pub = sheet();
    pub.tabs.skills!.blocks.t1 = { type: 'text', title: 'Т1', order: 1, mode: 'static', locked: false, column: 1, data: { text: '' } };
    pub.tabs.skills!.blocks.t2 = { type: 'text', title: 'Т2', order: 2, mode: 'static', locked: false, data: { text: '' } };
    open(1180, 'play', pub);
    const panel = screen.getByRole('tabpanel');
    const col = (name: string) => within(panel).getByRole('region', { name }).closest('[class*="column"]');
    // «Навички» (1st) and Т1 (`column: 1`) left; Т2 without a column, 3rd → left too.
    expect(col('Навички й рятунки')).toBe(col('Т1'));
    expect(col('Т2')).toBe(col('Т1'));
    expect(screen.queryAllByRole('button', { name: /^Перемістити блок/ })).toEqual([]);
  });
});
