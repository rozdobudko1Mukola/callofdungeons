// «Ресурс ±» with rows (decisions 102, 116; tasks/0.3-resource-rows.md).
// Test-case format: ID / preconditions / steps / expected.
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { BlockRef, ResourceRow } from '../../domain/blocks';
import { newPublicSheet } from '../../domain/sheet';
import type { PublicSheet } from '../../domain/types';
import { actions, data, ready } from '../../test/mocks';
import { renderApp, setOnline, signedIn } from '../../test/session';

const character = {
  id: 'c1',
  ownerUid: 'u1',
  characterCode: 'N4RXK7QM',
  campaignId: null,
  unlinkReason: null,
  name: 'Нір',
  className: 'Монах',
  level: 3,
  race: '',
  summary: {},
  lastChangedAt: null,
  createdAt: null,
};

function sheet(resource: Record<string, unknown>) {
  let n = 0;
  const ids = ['abil', 'skills'];
  const s = newPublicSheet(() => ids[n++]!);
  s.tabs.combat!.blocks.r = { type: 'resource', title: 'Ресурси', order: 6, mode: 'dynamic', locked: false, data: resource };
  return s;
}

function open(pub: PublicSheet, mode: 'build' | 'play') {
  data.characters.c1 = ready(character);
  data.publicSheets.c1 = ready(pub);
  data.privateSheets.c1 = { status: 'missing', fromCache: false, pending: false };
  return renderApp(signedIn(), [{ pathname: '/characters/c1', state: { mode } }]);
}

/** Makes `changeBlockData` act like the local write: the next render shows it. */
function live() {
  vi.mocked(actions.changeBlockData).mockImplementation(async (_c, ref: BlockRef, d) => {
    const pub = structuredClone(data.publicSheets.c1.data) as PublicSheet;
    pub.tabs[ref.tabId]!.blocks[ref.blockId]!.data = d;
    data.publicSheets.c1 = ready(pub);
  });
}

const block = () => screen.getByRole('region', { name: 'Ресурси' });
const lastRows = () => (vi.mocked(actions.changeBlockData).mock.lastCall![2] as { rows: ResourceRow[] }).rows;
const rerender = async () => {
  // The fake hooks are not live: a mode round trip re-renders as the next snapshot would.
  const now = screen.queryByRole('button', { name: 'Збірка', pressed: true }) ? 'Збірка' : 'Гра';
  await userEvent.click(screen.getByRole('button', { name: now === 'Збірка' ? 'Гра' : 'Збірка' }));
  await userEvent.click(screen.getByRole('button', { name: now }));
};

describe('«Ресурс ±» with rows', () => {
  it('RR-01 / RR-04 / «Збірка», one row / add «Ки» max 5 and «Золото» without max; type 0 in max / «∞» in an empty max', async () => {
    live();
    open(sheet({ rows: [{ name: 'Ки', current: 0, max: 5 }] }), 'build');
    await userEvent.click(within(block()).getByRole('button', { name: 'Додати рядок' }));
    expect(lastRows()).toEqual([
      { name: 'Ки', current: 0, max: 5 },
      { name: '', current: 0, max: 0 },
    ]);
    expect(within(block()).getAllByRole('listitem')[1]).toHaveTextContent('Рядок 2');
    const menu = screen.getByRole('dialog', { name: 'Рядок 2' });
    await userEvent.type(within(menu).getByRole('textbox', { name: 'Назва' }), 'Золото{Enter}');
    expect(lastRows()[1]).toEqual({ name: 'Золото', current: 0, max: 0 });
    await rerender();
    const max2 = within(within(block()).getAllByRole('listitem')[1]!).getByRole('textbox', { name: /, максимум/ });
    expect(max2).toHaveValue('');
    expect(max2).toHaveAttribute('placeholder', '∞');

    // RR-04: a typed 0 becomes an empty field; the row shows only the number in «Гра».
    const max1 = within(within(block()).getAllByRole('listitem')[0]!).getByRole('textbox', { name: /, максимум/ });
    await userEvent.clear(max1);
    await userEvent.type(max1, '0{Enter}');
    expect(lastRows()[0]).toEqual({ name: 'Ки', current: 0, max: 0 });
    expect(max1).toHaveValue('');
  });

  it('RR-02 / «Гра», Ки 4 / 5 and Золото 2 without max / «+» on each / Ки 5 / 5, «+» off; Золото 3, no «/»', async () => {
    live();
    open(sheet({ rows: [{ name: 'Ки', current: 4, max: 5 }, { name: 'Золото', current: 2, max: 0 }] }), 'play');
    await userEvent.click(screen.getByRole('button', { name: 'Ки: плюс 1' }));
    expect(lastRows()).toEqual([
      { name: 'Ки', current: 5, max: 5 },
      { name: 'Золото', current: 2, max: 0 },
    ]);
    await rerender();
    await userEvent.click(screen.getByRole('button', { name: 'Золото: плюс 1' }));
    expect(lastRows()[1]).toEqual({ name: 'Золото', current: 3, max: 0 });
    await rerender();
    const [ki, gold] = within(block()).getAllByRole('listitem');
    expect(ki).toHaveTextContent('Ки5 / 5');
    expect(within(ki!).getByRole('button', { name: 'Ки: плюс 1' })).toBeDisabled();
    expect(gold).toHaveTextContent('Золото3');
    expect(gold).not.toHaveTextContent('/');
    expect(within(gold!).getByRole('button', { name: 'Золото: плюс 1' })).toBeEnabled();
  });

  it('RR-03 / old block {current: 2, max: 4} / open in «Гра» and «Збірка» / one row 2 / 4; the first edit writes the rows shape', async () => {
    open(sheet({ current: 2, max: 4 }), 'play');
    expect(block()).toHaveTextContent('2 / 4');
    await userEvent.click(screen.getByRole('button', { name: 'Ресурси: мінус 1' }));
    expect(actions.changeBlockData).toHaveBeenLastCalledWith('c1', expect.objectContaining({ blockId: 'r' }), {
      rows: [{ name: '', current: 1, max: 4 }],
    });
  });

  it('lowering the max below the current clamps the current in the same write; «Вище» swaps rows', async () => {
    open(sheet({ rows: [{ name: 'Ки', current: 4, max: 5 }, { name: 'Золото', current: 2, max: 0 }] }), 'build');
    const [ki, gold] = within(block()).getAllByRole('listitem');
    const max = within(ki!).getByRole('textbox', { name: /, максимум/ });
    await userEvent.clear(max);
    await userEvent.type(max, '3{Enter}');
    expect(lastRows()[0]).toEqual({ name: 'Ки', current: 3, max: 3 });
    await userEvent.click(within(gold!).getByRole('button', { name: 'Дії: Золото' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Вище' }));
    expect(lastRows().map((r) => r.name)).toEqual(['Золото', 'Ки']);
  });

  it('RR-06 / 20 rows / «+ рядок»; 31-char name / not added, limit text; the name stops at 30', async () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({ name: `Р${i + 1}`, current: 0, max: 0 }));
    open(sheet({ rows }), 'build');
    expect(within(block()).getByRole('button', { name: 'Додати рядок' })).toBeDisabled();
    expect(block()).toHaveTextContent('Не більше 20 рядків');
    await userEvent.click(within(block()).getByRole('button', { name: 'Дії: Р1' }));
    const name = within(screen.getByRole('dialog')).getByRole('textbox', { name: 'Назва' });
    await userEvent.clear(name);
    await userEvent.type(name, 'а'.repeat(31));
    expect(name).toHaveValue('а'.repeat(30));
  });

  it('RR-05 / offline / «−» / written (queued), shown at once', async () => {
    setOnline(false);
    live();
    open(sheet({ rows: [{ name: 'Ки', current: 2, max: 5 }] }), 'play');
    await userEvent.click(screen.getByRole('button', { name: 'Ки: мінус 1' }));
    expect(lastRows()).toEqual([{ name: 'Ки', current: 1, max: 5 }]);
  });
});

describe('«Ресурс ±» in «Гра» (0.8, decisions 249, 255)', () => {
  const rows = [
    { name: 'Ки', current: 3, max: 5 },
    { name: 'Золото', current: 135, max: 0 },
    { name: '', current: 2, max: 0 },
  ];
  const number = (name: string | RegExp) => screen.getByRole('button', { name });
  const field = (name: string) => screen.getByRole('textbox', { name });

  it('RP-03 / the last of three rows without a name / look, screen reader / «Рядок 3» seen and read in the buttons', () => {
    open(sheet({ rows }), 'play');
    expect(within(block()).getAllByRole('listitem')[2]).toHaveTextContent('Рядок 32');
    for (const x of ['Рядок 3: мінус 1', 'Рядок 3: плюс 1', 'Рядок 3, число: 2. Змінити']) expect(number(x)).toBeInTheDocument();
    expect(number('Ки, число: 3 з 5. Змінити')).toHaveTextContent('3 / 5');
  });

  it('RP-04 / one row without a name / look / no caption, read by the title of the block', () => {
    open(sheet({ rows: [rows[2]] }), 'play');
    expect(block()).not.toHaveTextContent('Рядок');
    expect(number('Ресурси: мінус 1')).toBeInTheDocument();
    expect(number('Ресурси, число: 2. Змінити')).toBeInTheDocument();
  });

  it('RP-05 / «Золото» 135 without a max / press the number, type 95 / one write, the other rows whole', async () => {
    open(sheet({ rows }), 'play');
    await userEvent.click(number(/^Золото, число/));
    expect(field('Золото, число')).toHaveFocus();
    // The old number is selected: typing replaces it.
    await userEvent.keyboard('95{Enter}');
    expect(actions.changeBlockData).toHaveBeenCalledTimes(1);
    expect(lastRows()).toEqual([rows[0], { ...rows[1], current: 95 }, rows[2]]);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('RP-06 / 3 / 5 / type 9 / 5 is saved, «+» inactive', async () => {
    live();
    open(sheet({ rows }), 'play');
    await userEvent.click(number(/^Ки, число/));
    await userEvent.keyboard('9{Enter}');
    expect(lastRows()[0]).toEqual({ name: 'Ки', current: 5, max: 5 });
    await rerender();
    expect(number('Ки: плюс 1')).toBeDisabled();
  });

  it('RP-07 / 3 / 5 / empty the field; letters; Esc / 3 stays, nothing written', async () => {
    open(sheet({ rows }), 'play');
    for (const typed of ['{Backspace}{Enter}', 'три{Enter}', '4{Escape}']) {
      await userEvent.click(number(/^Ки, число/));
      await userEvent.keyboard(typed);
      expect(screen.queryByRole('textbox')).toBeNull();
      expect(number(/^Ки, число/)).toHaveTextContent('3 / 5');
    }
    expect(actions.changeBlockData).not.toHaveBeenCalled();
  });

  it('RP-08 / static block / press the number / no buttons, nothing opens', async () => {
    const pub = sheet({ rows });
    pub.tabs.combat!.blocks.r!.mode = 'static';
    open(pub, 'play');
    expect(within(block()).queryByRole('button')).toBeNull();
    await userEvent.click(within(block()).getByText('135'));
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});
