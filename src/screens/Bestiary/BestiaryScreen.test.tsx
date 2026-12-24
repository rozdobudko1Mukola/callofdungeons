import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { parseCreature } from '../../domain/bestiary';
import { actions, data, push, ready } from '../../test/mocks';
import { renderApp, setOnline, setViewport, signedIn } from '../../test/session';

const created = new Date('2026-12-01T10:00:00Z');
const goblin = {
  name: 'Гоблін',
  hpMax: 7,
  hpFormula: '2к6',
  ac: 15,
  acNote: 'щит',
  speed: '6 м',
  size: 'маленький',
  type: 'гуманоїд',
  challenge: '1/4 (50)',
  abilities: ['8 (−1)', '14 (+2)', '10', '10', '8', '8'],
  skills: 'Скритність +6',
  actions: 'Шабля.\n\nЛук.',
  notes: 'боягузи',
  createdAt: created,
};
const wolf = { name: 'Вовк', type: 'звір', challenge: '1/8', createdAt: created };

const bestiary = (list: Record<string, unknown>[], meta = {}) =>
  ready(
    list.map((d, i) => parseCreature((d.id as string) ?? `c${i}`, d)),
    meta,
  );

beforeEach(() => {
  data.campaigns.k1 = ready({ id: 'k1', name: 'Копальні', masterUid: 'u1', settings: { conditions: [] } });
  data.combats.k1 = { status: 'missing', fromCache: false, pending: false };
  data.bestiary = bestiary([
    { id: 'gob', ...goblin },
    { id: 'wolf', ...wolf },
  ]);
});

const open = (path = '') => renderApp(signedIn(), [`/campaigns/k1/bestiary${path}`]);
const rows = () => within(screen.getByRole('list', { name: 'Істоти' })).getAllByRole('link');
const field = (name: RegExp | string) => screen.getByRole('textbox', { name });
const saveButton = () => screen.getByRole('button', { name: 'Зберегти' });
const change = (list: Record<string, unknown>[]) =>
  act(() => {
    data.bestiary = bestiary(list);
    push();
  });

describe('«Бестіарій»: list', () => {
  it('rows in alphabetical order with the kind, the challenge, HP and AC; the menu item is current', () => {
    open();
    expect(screen.getByText('2 істоти · один на всі ваші кампанії')).toBeInTheDocument();
    expect(rows().map((r) => r.textContent)).toEqual([
      'Вовк звір · небезп. 1/8 ХП — КЗ —',
      'Гоблін гуманоїд · небезп. 1/4 ХП 7 КЗ 15',
    ]);
    const nav = screen.getByRole('navigation', { name: 'Меню кампанії' });
    expect(within(nav).getByRole('link', { name: 'Бестіарій' })).toHaveAttribute('aria-current', 'page');
  });

  it('BST-01 / empty bestiary / open / «Істот ще немає», «Додати істоту» opens the form', async () => {
    data.bestiary = bestiary([]);
    open();
    expect(screen.getByRole('heading', { name: 'Істот ще немає' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Додати істоту' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Нова істота' })).toBeInTheDocument();
  });

  it('BST-05 / «гоб» finds «Гоблін»; «ґґґ» → «Нічого не знайдено» with a reset', async () => {
    open();
    await userEvent.type(field('Пошук за назвою'), 'гоб');
    expect(rows()).toHaveLength(1);
    await userEvent.clear(field('Пошук за назвою'));
    await userEvent.type(field('Пошук за назвою'), 'ґґґ');
    expect(screen.getByRole('heading', { name: 'Нічого не знайдено' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Скинути пошук і фільтри' }));
    expect(rows()).toHaveLength(2);
  });

  it('BST-06, 19 / the challenge filter: numeric order, several values, «Показати N», «Скинути»; kept after a card', async () => {
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Небезпечність' }));
    const sheet = screen.getByRole('dialog', { name: 'Небезпечність' });
    const options = within(sheet).getAllByRole('button', { pressed: false });
    expect(options.map((o) => o.textContent)).toEqual(['1/8', '1/4']);
    await userEvent.click(options[1]!);
    expect(within(sheet).getByRole('button', { name: 'Показати 1' })).toBeInTheDocument();
    await userEvent.click(options[0]!);
    await userEvent.click(within(sheet).getByRole('button', { name: 'Показати 2' }));
    const chip = screen.getByRole('button', { name: 'Небезп.: 1/8, 1/4' });
    await userEvent.click(screen.getByRole('link', { name: /^Гоблін/ }));
    await userEvent.click(screen.getByRole('link', { name: 'До бестіарію' }));
    await userEvent.click(screen.getByRole('button', { name: chip.textContent! }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Скинути' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Показати 2' }));
    expect(screen.getByRole('button', { name: 'Небезпечність' })).toBeInTheDocument();
  });

  it('BST-11 / offline, never loaded / waits for the network, not «Істот ще немає»', () => {
    data.bestiary = bestiary([], { fromCache: true });
    setOnline(false);
    open();
    expect(screen.getByRole('heading', { name: 'Бестіарій ще не завантажено' })).toBeInTheDocument();
    expect(screen.queryByText('Істот ще немає')).not.toBeInTheDocument();
  });

  it('BST-10 / offline with a copy / the list and the strip; loading and error states', () => {
    data.bestiary = bestiary([{ id: 'gob', ...goblin }], { fromCache: true });
    setOnline(false);
    open();
    expect(rows()).toHaveLength(1);
    expect(screen.getByText(/Зміни збережуться на пристрої/)).toBeInTheDocument();
  });

  it('error → «Спробувати ще раз»; loading → skeleton', () => {
    data.bestiary = { status: 'loading' };
    open();
    expect(screen.getByText('Завантажуємо бестіарій')).toBeInTheDocument();
    act(() => {
      data.bestiary = { status: 'error', error: new Error('x') };
      push();
    });
    expect(screen.getByRole('heading', { name: 'Не вдалося завантажити бестіарій' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Спробувати ще раз' })).toBeInTheDocument();
  });
});

describe('«Бестіарій»: card', () => {
  it('shows what is filled in, actions before the rest, the notes last', () => {
    open('/gob');
    expect(screen.getByRole('heading', { level: 1, name: 'Гоблін' })).toBeInTheDocument();
    expect(screen.getByText('Маленький гуманоїд · небезпечність 1/4 (50)')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'ХП' })).toHaveTextContent('ХП72к6');
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Вчинки', 'Особливості та вміння', 'Нотатки майстра']);
  });

  it('BST-12 / card open / deleted on another device / «Істоти вже немає» and the way back', async () => {
    const { router } = open('/gob');
    change([{ id: 'wolf', ...wolf }]);
    expect(screen.getByRole('heading', { name: 'Істоти вже немає' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'До бестіарію' }));
    expect(router.state.location.pathname).toBe('/campaigns/k1/bestiary');
  });

  it('BST-15 / in the current combat / «Видалити» / the question mentions the combat; toast after', async () => {
    data.combats.k1 = ready({
      phase: 'active',
      round: 1,
      turn: null,
      out: [],
      entries: [{ kind: 'npc', id: 'n1', name: 'Гоблін 1', creatureId: 'gob' }],
    });
    const { router } = open('/gob');
    await userEvent.click(screen.getByRole('button', { name: 'Меню істоти' }));
    await userEvent.click(screen.getByRole('button', { name: 'Видалити' }));
    const ask = screen.getByRole('dialog', { name: 'Видалити істоту «Гоблін»?' });
    expect(ask).toHaveTextContent('Ця істота зараз у бою.');
    await userEvent.click(within(ask).getByRole('button', { name: 'Видалити' }));
    expect(actions.deleteCreature).toHaveBeenCalledWith('u1', 'gob', expect.objectContaining({ here: { campaignId: 'k1', cardIds: [] } }));
    expect(router.state.location.pathname).toBe('/campaigns/k1/bestiary');
    expect(screen.getByText('Істоту «Гоблін» видалено')).toBeInTheDocument();
  });

  it('not in combat / the question says nothing about it; «Ні» keeps the creature', async () => {
    open('/gob');
    await userEvent.click(screen.getByRole('button', { name: 'Меню істоти' }));
    await userEvent.click(screen.getByRole('button', { name: 'Видалити' }));
    expect(screen.queryByText(/зараз у бою/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ні' }));
    expect(actions.deleteCreature).not.toHaveBeenCalled();
  });
});

describe('«Бестіарій»: form', () => {
  it('BST-02, 16 / name only, double tap / one creature; its card has no empty sections', async () => {
    const { router } = open('/new');
    await userEvent.type(field(/^Назва/), ' Упир ');
    const button = saveButton();
    act(() => {
      fireEvent.click(button);
      fireEvent.click(button);
    });
    expect(actions.saveCreature).toHaveBeenCalledTimes(1);
    expect(actions.saveCreature.mock.calls[0]![1]).toMatchObject({ name: 'Упир', hpMax: null });
    await waitFor(() => expect(router.state.location.pathname).toBe('/campaigns/k1/bestiary/new1'));
    expect(screen.getByRole('heading', { level: 1, name: 'Упир' })).toBeInTheDocument();
    expect(screen.getByText('Поки лише назва. Решту можна дописати будь-коли.')).toBeInTheDocument();
    expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0);
  });

  it('BST-03 / empty name / error under the field with focus, nothing written', async () => {
    open('/new');
    await userEvent.click(saveButton());
    expect(screen.getByText('Введіть назву')).toBeInTheDocument();
    expect(screen.getByText('Не збережено. Перевірте поля з червоною рамкою.')).toBeInTheDocument();
    expect(field(/^Назва/)).toHaveFocus();
    expect(actions.saveCreature).not.toHaveBeenCalled();
  });

  it('BST-14 / 5001 characters in «Вчинки» / not cut, an error, the closed group opens on «Зберегти»', async () => {
    open('/gob/edit');
    await userEvent.click(screen.getByRole('button', { name: /^Бій/ }));
    fireEvent.change(field('Вчинки'), { target: { value: 'я'.repeat(5001) } });
    expect(field('Вчинки')).toHaveValue('я'.repeat(5001));
    await userEvent.click(screen.getByRole('button', { name: /^Бій/ }));
    expect(screen.queryByRole('textbox', { name: 'Вчинки' })).not.toBeInTheDocument();
    await userEvent.click(saveButton());
    expect(field('Вчинки')).toHaveAccessibleDescription('Забагато на 1. Не більше 5000 знаків');
    expect(actions.saveCreature).not.toHaveBeenCalled();
  });

  it('groups show how much is filled in', () => {
    open('/gob/edit');
    expect(screen.getByRole('button', { name: 'Опис 3 з 4' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Характеристики 6 з 6' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Нотатки майстра є текст' })).toBeInTheDocument();
  });

  it('BST-09 / changes / leaving asks; «Лишитися» keeps the text, «Вийти» leaves', async () => {
    const { router } = open('/gob/edit');
    await userEvent.type(field(/^Назва/), '!');
    await userEvent.click(screen.getByRole('link', { name: 'Закрити' }));
    await userEvent.click(screen.getByRole('button', { name: 'Лишитися' }));
    expect(field(/^Назва/)).toHaveValue('Гоблін!');
    await userEvent.click(screen.getByRole('link', { name: 'Закрити' }));
    await userEvent.click(screen.getByRole('button', { name: 'Вийти' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/campaigns/k1/bestiary/gob'));
    expect(actions.saveCreature).not.toHaveBeenCalled();
  });

  it('BST-07, 08 / «Дублювати» / leaving writes nothing; saving makes a second creature', async () => {
    const { router } = open('/gob');
    await userEvent.click(screen.getByRole('button', { name: 'Меню істоти' }));
    await userEvent.click(screen.getByRole('button', { name: 'Дублювати' }));
    expect(field(/^Назва/)).toHaveValue('Гоблін');
    await userEvent.click(screen.getByRole('link', { name: 'Закрити' }));
    expect(router.state.location.pathname).toBe('/campaigns/k1/bestiary/gob');
    expect(actions.saveCreature).not.toHaveBeenCalled();
    await act(() => router.navigate('/campaigns/k1/bestiary/new?copy=gob'));
    await userEvent.type(field(/^Назва/), ' ватажок');
    await userEvent.click(saveButton());
    expect(actions.saveCreature).toHaveBeenCalledWith('u1', expect.objectContaining({ name: 'Гоблін ватажок', hpMax: 7 }), undefined);
  });

  it('edit, deleted elsewhere / the text stays; «Зберегти» writes the same creature again', async () => {
    open('/gob/edit');
    await userEvent.type(field(/^Назва/), '!');
    change([]);
    expect(field(/^Назва/)).toHaveValue('Гоблін!');
    await userEvent.click(saveButton());
    expect(actions.saveCreature).toHaveBeenCalledWith('u1', expect.objectContaining({ name: 'Гоблін!' }), { id: 'gob', createdAt: created });
  });

  it('refused by the server / the strip says so', async () => {
    actions.saveCreature.mockImplementation(() => ({ id: 'new1', committed: Promise.reject(new Error('permission-denied')) }));
    open('/new');
    await userEvent.type(field(/^Назва/), 'Упир');
    await userEvent.click(saveButton());
    expect(await screen.findByText('Не вдалося зберегти зміну.')).toBeInTheDocument();
  });
});

describe('«Бестіарій»: landscape tablet and desktop (212)', () => {
  beforeEach(() => setViewport(1280, { hover: true }));

  it('the list on the left, «Виберіть істоту зі списку», then the card with the row lit', async () => {
    open();
    expect(screen.getByText('Виберіть істоту зі списку')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: /^Гоблін/ }));
    expect(rows()).toHaveLength(2);
    expect(screen.getByRole('link', { name: /^Гоблін/ })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('heading', { level: 2, name: 'Гоблін' })).toBeInTheDocument();
  });

  it('BST-20 / unsaved form / another row / asks; «Лишитися» keeps the text; so does turning the tablet', async () => {
    const { router } = open('/new');
    await userEvent.type(field(/^Назва/), 'Упир');
    await userEvent.click(screen.getByRole('link', { name: /^Вовк/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Лишитися' }));
    expect(field(/^Назва/)).toHaveValue('Упир');
    act(() => setViewport(820));
    expect(field(/^Назва/)).toHaveValue('Упир');
    act(() => setViewport(1280));
    await userEvent.click(screen.getByRole('link', { name: /^Вовк/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Вийти' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/campaigns/k1/bestiary/wolf'));
  });
});
