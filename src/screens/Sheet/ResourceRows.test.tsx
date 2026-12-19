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
  it('RR-01 / RR-04 / «Збірка», one row / add «Ки» max 5 and «Золото» without max; type 0 in max / «без межі» in an empty max', async () => {
    live();
    open(sheet({ rows: [{ name: 'Ки', current: 0, max: 5 }] }), 'build');
    await userEvent.click(within(block()).getByRole('button', { name: 'Додати рядок' }));
    expect(lastRows()).toEqual([
      { name: 'Ки', current: 0, max: 5 },
      { name: '', current: 0, max: 0 },
    ]);
    await rerender();
    const items = within(block()).getAllByRole('listitem');
    const name2 = within(items[1]!).getByRole('textbox', { name: 'Рядок 2, назва' });
    await userEvent.type(name2, 'Золото{Enter}');
    expect(lastRows()[1]).toEqual({ name: 'Золото', current: 0, max: 0 });
    await rerender();
    const max2 = within(within(block()).getAllByRole('listitem')[1]!).getByRole('textbox', { name: 'макс.' });
    expect(max2).toHaveValue('');
    expect(max2).toHaveAttribute('placeholder', 'без межі');

    // RR-04: a typed 0 becomes an empty field; the row shows only the number in «Гра».
    const max1 = within(within(block()).getAllByRole('listitem')[0]!).getByRole('textbox', { name: 'макс.' });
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

  it('lowering the max below the current clamps the current in the same write; «▲ / ▼» swaps rows', async () => {
    open(sheet({ rows: [{ name: 'Ки', current: 4, max: 5 }, { name: 'Золото', current: 2, max: 0 }] }), 'build');
    const [ki, gold] = within(block()).getAllByRole('listitem');
    const max = within(ki!).getByRole('textbox', { name: 'макс.' });
    await userEvent.clear(max);
    await userEvent.type(max, '3{Enter}');
    expect(lastRows()[0]).toEqual({ name: 'Ки', current: 3, max: 3 });
    expect(within(ki!).queryByRole('button', { name: 'Вище' })).not.toBeInTheDocument();
    await userEvent.click(within(gold!).getByRole('button', { name: 'Вище' }));
    expect(lastRows().map((r) => r.name)).toEqual(['Золото', 'Ки']);
  });

  it('RR-06 / 20 rows / «+ рядок»; 31-char name / not added, limit text; the name stops at 30', async () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({ name: `Р${i + 1}`, current: 0, max: 0 }));
    open(sheet({ rows }), 'build');
    expect(within(block()).getByRole('button', { name: 'Додати рядок' })).toBeDisabled();
    expect(block()).toHaveTextContent('Не більше 20 рядків');
    const name = within(block()).getByRole('textbox', { name: 'Рядок 1, назва' });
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

  it('the last row has no ×; with two rows × removes one', async () => {
    const view = open(sheet({ rows: [{ name: 'Ки', current: 0, max: 5 }] }), 'build');
    expect(within(block()).queryByRole('button', { name: /^Видалити рядок/ })).not.toBeInTheDocument();
    view.unmount();
    open(sheet({ rows: [{ name: 'Ки', current: 0, max: 5 }, { name: 'Золото', current: 0, max: 0 }] }), 'build');
    await userEvent.click(within(block()).getByRole('button', { name: 'Видалити рядок «Ки»' }));
    expect(lastRows()).toEqual([{ name: 'Золото', current: 0, max: 0 }]);
  });

  it('FX-08 (164) / one row; three rows / ▲▼ at the left with empty slots; ✕ last; the only row has an empty ✕ slot', () => {
    const view = open(sheet({ rows: [{ name: 'Ки', current: 0, max: 5 }] }), 'build');
    const slot = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-move-index]')!;
    expect(within(slot(block())).queryAllByRole('button')).toHaveLength(0);
    expect(within(block()).queryByRole('button', { name: /^Видалити рядок/ })).toBeNull();
    view.unmount();
    open(
      sheet({ rows: [{ name: 'Ки', current: 0, max: 5 }, { name: 'Ману', current: 0, max: 0 }, { name: 'Золото', current: 0, max: 0 }] }),
      'build',
    );
    const rows = within(block()).getAllByRole('listitem');
    const arrows = (el: HTMLElement) => within(slot(el)).queryAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(arrows(rows[0]!)).toEqual(['Нижче']);
    expect(arrows(rows[1]!)).toEqual(['Вище', 'Нижче']);
    expect(arrows(rows[2]!)).toEqual(['Вище']);
    for (const r of rows) {
      const all = within(r).getAllByRole('button');
      expect(all.at(-1)).toHaveAccessibleName(/^Видалити рядок/);
    }
  });

});
