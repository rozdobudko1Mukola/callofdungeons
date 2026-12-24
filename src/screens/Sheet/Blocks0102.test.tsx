import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { newBlock, setSlotTotal } from '../../domain/blocks';
import { newPublicSheet } from '../../domain/sheet';
import type { Block, BlockType, PublicSheet } from '../../domain/types';
import { actions, data, ready } from '../../test/mocks';
import { renderApp, signedIn } from '../../test/session';

// 0.10.2, part B (docs/tasks/0.10.2-break-ui-fixes.md): decisions 277, 279, 280.

const block = (type: BlockType, title: string, order: number, over: Partial<Block> = {}): Block => ({ ...newBlock(type, title, order), ...over });

function open(blocks: Record<string, Block>, mode: 'play' | 'build' = 'play', edit: (s: PublicSheet) => void = () => {}) {
  const pub = newPublicSheet();
  pub.tabs = { combat: { ...pub.tabs.combat!, blocks } };
  edit(pub);
  data.characters.c1 = ready({
    id: 'c1',
    ownerUid: 'u1',
    characterCode: 'N4RXK7QM',
    campaignId: null,
    unlinkReason: null,
    name: 'Нір',
    className: 'Бард',
    level: 1,
    race: '',
    summary: {},
    lastChangedAt: null,
    createdAt: null,
  });
  data.publicSheets.c1 = ready(pub);
  data.privateSheets.c1 = { status: 'missing', fromCache: false, pending: false };
  renderApp(signedIn(), [{ pathname: '/characters/c1', state: { mode } }]);
}
const region = (name: string) => within(screen.getByRole('region', { name }));
const saved = () => actions.changeBlockData.mock.calls.at(-1)?.[2];

describe('«Комірки» up to 99 (279)', () => {
  const slots = (total: number, used = 0) => ({ s: block('slots', 'Комірки', 0, { data: { '1': { total, used } } }) });
  const diamonds = () => screen.getByRole('region', { name: 'Комірки' }).querySelectorAll('i').length;

  it('SLT-01, SLT-02: 10 — ten diamonds, 11 — only the counter and the buttons', () => {
    open({ s: block('slots', 'Комірки', 0, { data: { '1': { total: 10, used: 1 }, '2': { total: 11, used: 0 } } }) });
    expect(diamonds()).toBe(10);
    expect(region('Комірки').getByText('9/10')).toBeInTheDocument();
    expect(region('Комірки').getByText('11/11')).toHaveAccessibleName('2 рівень: доступно 11 з 11');
    expect(region('Комірки').getByRole('button', { name: '2 рівень: витратити комірку' })).toBeEnabled();
  });

  it('SLT-03: 4444 typed — 99 saved and shown, also when 99 was there', async () => {
    open(slots(99), 'build');
    const field = region('Комірки').getByRole('textbox', { name: '1 рів.' });
    await userEvent.clear(field);
    await userEvent.type(field, '4444{Enter}');
    expect(field).toHaveValue('99');
    expect(actions.changeBlockData).not.toHaveBeenCalled();
    expect(setSlotTotal({}, '1', 4444)).toEqual({ '1': { total: 99, used: 0 } });
  });

  it('SLT-04: 444 in the database is shown and not rewritten by opening or leaving its field; «−» gives 443/444', async () => {
    open(slots(444));
    expect(diamonds()).toBe(0);
    expect(region('Комірки').getByText('444/444')).toBeInTheDocument();
    await userEvent.click(region('Комірки').getByRole('button', { name: '1 рівень: витратити комірку' }));
    expect(saved()).toEqual({ '1': { total: 444, used: 1 } });

    actions.changeBlockData.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'Збірка' }));
    const field = region('Комірки').getByRole('textbox', { name: '1 рів.' });
    await userEvent.click(field);
    await userEvent.tab();
    expect(field).toHaveValue('444');
    expect(actions.changeBlockData).not.toHaveBeenCalled();
    await userEvent.clear(field);
    await userEvent.type(field, '300{Enter}');
    expect(saved()).toEqual({ '1': { total: 99, used: 0 } });
  });
});

describe('«Порожньо» (280)', () => {
  const TITLES = ['Список', 'Сітка', 'Комірки', 'Текст'];
  const empty = () => ({
    l: block('list', 'Список', 0),
    g: block('grid', 'Сітка', 1),
    s: block('slots', 'Комірки', 2),
    t: block('text', 'Текст', 3),
  });

  it('EMP-01: four empty blocks say it; not in «Збірка»', async () => {
    open(empty());
    for (const title of TITLES) expect(region(title).getByText('Порожньо')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Збірка' }));
    expect(screen.queryByText('Порожньо')).toBeNull();
  });

  it('EMP-04: not for a list with a header only, a dynamic text, spells and weapons', () => {
    open({
      l: block('list', 'Список', 0, { data: { items: [{ kind: 'header', name: 'СИЛ' }] } }),
      t: block('text', 'Текст', 1, { mode: 'dynamic' }),
      p: block('spells', 'Закляття', 2),
      w: block('weapons', 'Зброя', 3),
    });
    expect(screen.queryByText('Порожньо')).toBeNull();
    expect(region('Текст').getByRole('textbox')).toBeInTheDocument();
  });

  it('EMP-05: while the sheet is loading there is no «Порожньо»', () => {
    open(empty());
    expect(screen.getAllByText('Порожньо')).toHaveLength(4);
    document.body.innerHTML = '';
    data.publicSheets.c1 = { status: 'loading' };
    renderApp(signedIn(), ['/characters/c1']);
    expect(screen.queryByText('Порожньо')).toBeNull();
  });
});

it('SPD-01: the unit is apart from the number, one text for screen readers', () => {
  open({}, 'play', (s) => (s.system.speed!.data.value = 10.5));
  expect(region('Швидкість').getByText('м')).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Швидкість' })).toHaveTextContent('10,5 м');
});
