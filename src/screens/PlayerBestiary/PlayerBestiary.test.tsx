import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseCreature } from '../../domain/bestiary';
import { newPublicSheet } from '../../domain/sheet';
import { parseSharedCard } from '../../domain/sharedCreatures';
import { actions, data, fbError, push, ready } from '../../test/mocks';
import { renderApp, setOnline, signedIn } from '../../test/session';

// The player's bestiary (0.9; docs/tasks/0.9-player-bestiary.md, spec/player-bestiary.md «Гравець»).

const T = new Date('2026-12-20T10:00:00Z');
const shownCard = (id: string, name: string, sharedAt = T, over: object = {}) =>
  parseSharedCard(`${id}_c1`, { name, type: 'гуманоїд', hpMax: 7, ac: 15, creatureId: id, characterId: 'c1', ownerUid: 'u1', sharedAt: { toDate: () => sharedAt }, ...over });
const own = (id: string, name: string, over: object = {}) => parseCreature(id, { name, createdAt: { toDate: () => T }, ...over });
const owl = own('o1', 'Сова', { type: 'звір', challenge: '0', hpMax: 1, ac: 11 });

function hero(campaignId: string | null) {
  data.characters.c1 = ready({
    id: 'c1', ownerUid: 'u1', characterCode: 'N4RXK7QM', campaignId, unlinkReason: null, name: 'Лілея', className: 'Чарівниця',
    level: 3, race: '', summary: {}, lastChangedAt: null, createdAt: T,
  });
}

beforeEach(() => {
  data.campaigns.k1 = ready({ id: 'k1', name: 'Тіні', settings: {} });
  data.publicSheets.c1 = ready(newPublicSheet());
  data.privateSheets.c1 = { status: 'missing', fromCache: false, pending: false };
  hero('k1');
  data.mySharedCreatures.k1 = ready([shownCard('gob', 'Гоблін')]);
  data.ownCreatures.c1 = ready([owl]);
});

const open = (path = '') => renderApp(signedIn(), [`/characters/c1/bestiary${path}`]);
const link = (name: string | RegExp) => screen.getByRole('link', { name });
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const group = (name: string) => screen.getByRole('region', { name });
const rows = (name: string) => within(group(name)).getAllByRole('link').map((l) => l.getAttribute('aria-label'));

describe('the sheet: the dot and «Бестіарій»', () => {
  it('PB-07: a new card marks ≡ and the row; opening the list removes both; the badge stays until leaving', async () => {
    const { router } = renderApp(signedIn(), ['/characters/c1']);
    await press('Меню листа, нова картка в бестіарії');
    const row = screen.getByRole('button', { name: /^Бестіарій/ });
    expect(row).toHaveTextContent('Нова картка від майстра');
    await userEvent.click(row);
    expect(router.state.location.pathname).toBe('/characters/c1/bestiary');
    expect(rows('Від майстра · 1')).toEqual(['Гоблін, нове, від майстра, гуманоїд, ХП 7, КЗ 15']);
    await userEvent.click(link(/^Гоблін/));
    await userEvent.click(link('До бестіарію'));
    expect(link(/^Гоблін, нове/)).toBeInTheDocument();
    await userEvent.click(link('До листа'));
    await press('Меню листа');
    expect(screen.getByRole('button', { name: /^Бестіарій/ })).toHaveTextContent('Ваші істоти й картки від майстра');
    await press(/^Бестіарій/);
    expect(link(/^Гоблін, від майстра/)).toBeInTheDocument();
  });

  it('PB-07: a card shown while the sheet is open brings the dot by itself', () => {
    data.mySharedCreatures.k1 = ready([]);
    renderApp(signedIn(), ['/characters/c1']);
    expect(screen.getByRole('button', { name: 'Меню листа' })).toBeInTheDocument();
    act(() => {
      data.mySharedCreatures.k1 = ready([shownCard('gob', 'Гоблін')]);
      push();
    });
    expect(screen.getByRole('button', { name: 'Меню листа, нова картка в бестіарії' })).toBeInTheDocument();
  });

  it('PB-20: hidden and shown again is new, a changed copy is not', () => {
    open().unmount();
    data.mySharedCreatures.k1 = ready([shownCard('gob', 'Гоблін', T, { ac: 16 })]);
    const again = open();
    expect(screen.queryByText('нове')).not.toBeInTheDocument();
    again.unmount();
    data.mySharedCreatures.k1 = ready([shownCard('gob', 'Гоблін', new Date(T.getTime() + 1000))]);
    open();
    expect(screen.getByText('нове')).toBeInTheDocument();
  });

  it('← of the sheet after the bestiary leads to the home list', async () => {
    data.myCharacters = ready([]);
    data.myMemberships = ready([]);
    const { router } = open();
    await userEvent.click(link('До листа'));
    await press('На головний екран');
    expect(router.state.location.pathname).toBe('/characters');
  });

  it('PB-12, 13: until own creatures are known, neither the copy nor the deletion runs', async () => {
    hero(null);
    data.ownCreatures.c1 = { status: 'loading' };
    renderApp(signedIn(), ['/characters/c1']);
    await press('Меню листа');
    for (const name of [/^Зберегти копію/, /^Видалити персонажа/]) {
      const row = screen.getByRole('button', { name });
      expect(row).toHaveAttribute('aria-disabled', 'true');
      expect(row).toHaveTextContent('Бестіарій персонажа ще не завантажено на цей пристрій');
    }
  });

  it('PB-13: the deletion takes own creatures along', async () => {
    data.myCharacters = ready([]);
    data.myMemberships = ready([]);
    hero(null);
    data.ownCreatures.c1 = ready([owl, own('o2', 'Вовк')]);
    renderApp(signedIn(), ['/characters/c1']);
    await press('Меню листа');
    expect(screen.getByRole('button', { name: /^Бестіарій/ })).toHaveTextContent('Ваші істоти');
    await press(/^Видалити персонажа/);
    await press('Видалити');
    expect(actions.deleteCharacter).toHaveBeenCalledWith({ id: 'c1', characterCode: 'N4RXK7QM' }, ['o1', 'o2']);
  });
});

describe('the list', () => {
  it('two groups; search over both, a group without matches is hidden, counts stay', async () => {
    open();
    expect(rows('Мої · 1')).toEqual(['Сова, звір · небезп. 0, ХП 1, КЗ 11']);
    const search = screen.getByRole('textbox', { name: 'Пошук за назвою' });
    await userEvent.type(search, 'сов');
    expect(screen.queryByRole('region', { name: /^Від майстра/ })).not.toBeInTheDocument();
    expect(group('Мої · 1')).toBeInTheDocument();
    await userEvent.type(search, 'x');
    expect(screen.getByText('Перевірте назву.')).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Очистити пошук' }).at(-1)!);
    expect(group('Від майстра · 1')).toBeInTheDocument();
  });

  it('hints of an empty group; both empty in a campaign', () => {
    data.mySharedCreatures.k1 = ready([]);
    const first = open();
    expect(group('Від майстра')).toHaveTextContent('Майстер ще не показав жодної істоти');
    first.unmount();
    data.ownCreatures.c1 = ready([]);
    open();
    expect(screen.getByRole('heading', { name: 'Майстер ще не показав жодної істоти' })).toBeInTheDocument();
    expect(screen.getByText(/Своїх можна додати самому/)).toBeInTheDocument();
  });

  it('PB-08, 09: without a campaign there is no «Від майстра», «Мої» stay', () => {
    hero(null);
    const first = open();
    expect(screen.queryByRole('region', { name: /^Від майстра/ })).not.toBeInTheDocument();
    expect(link(/^Сова/)).toBeInTheDocument();
    first.unmount();
    data.ownCreatures.c1 = ready([]);
    open();
    expect(screen.getByRole('heading', { name: 'Істот ще немає' })).toBeInTheDocument();
  });

  it('PB-10: at 50 «+» is grey with the reason and does nothing', async () => {
    data.ownCreatures.c1 = ready(Array.from({ length: 50 }, (_, i) => own(`z${i}`, `Щур ${i}`)));
    const { router } = open();
    const add = screen.getByRole('button', { name: 'Додати істоту' });
    expect(add).toHaveAttribute('aria-disabled', 'true');
    expect(group('Мої · 50')).toHaveTextContent('Не більше 50 на персонажа. Щоб додати нову, видаліть якусь.');
    await userEvent.click(add);
    expect(router.state.location.pathname).toBe('/characters/c1/bestiary');
  });

  it('loading, error with a retry, never loaded offline, offline with a copy', () => {
    data.ownCreatures.c1 = { status: 'loading' };
    const a = open();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    a.unmount();
    data.ownCreatures.c1 = { status: 'error', error: fbError('permission-denied') };
    const b = open();
    expect(screen.getByRole('button', { name: 'Спробувати ще раз' })).toBeInTheDocument();
    b.unmount();
    setOnline(false);
    const c = open();
    expect(screen.getByText("Завантажиться, коли з'явиться мережа.")).toBeInTheDocument();
    c.unmount();
    data.ownCreatures.c1 = ready([owl]);
    open();
    expect(screen.getByText('Зміни збережуться на пристрої й надішлються пізніше.')).toBeInTheDocument();
  });

  it('a character that is gone: the sheet says so', () => {
    data.characters.c1 = { status: 'missing', fromCache: false, pending: false };
    expect(open().router.state.location.pathname).toBe('/characters/c1');
  });
});

describe('the card and the form', () => {
  it('a shown card is read-only, also by the address of the form', () => {
    data.mySharedCreatures.k1 = ready([shownCard('gob', 'Гоблін', T, { type: undefined, hpMax: null, ac: null })]);
    const first = open('/gob_c1');
    expect(screen.getByText('Від майстра · лише читання')).toBeInTheDocument();
    expect(screen.getByText('Поки лише назва. Решту майстер ще не заповнив.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Змінити' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Видалити' })).not.toBeInTheDocument();
    first.unmount();
    open('/gob_c1/edit');
    expect(screen.queryByRole('button', { name: 'Зберегти' })).not.toBeInTheDocument();
  });

  it('PB-19: the master hides the open card: «Картки вже немає», back to the list; an own one gone elsewhere', async () => {
    const { router, unmount } = open('/gob_c1');
    act(() => {
      data.mySharedCreatures.k1 = ready([]);
      push();
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Картки вже немаєМайстер її прибрав.');
    await press('До бестіарію');
    expect(router.state.location.pathname).toBe('/characters/c1/bestiary');
    unmount();
    open('/gone');
    expect(screen.getByRole('alert')).toHaveTextContent('Істоти вже немаєЇї видалено на іншому пристрої.');
  });

  it('PB-09: add: no master\'s notes in the form; the card opens at once', async () => {
    const { router } = open();
    await press('Додати істоту');
    expect(screen.getByRole('button', { name: /^Бій/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Нотатки/ })).not.toBeInTheDocument();
    await press('Зберегти');
    expect(actions.saveOwnCreature).not.toHaveBeenCalled();
    await userEvent.type(screen.getByRole('textbox', { name: /^Назва/ }), 'Кінь');
    await press('Зберегти');
    expect(actions.saveOwnCreature).toHaveBeenCalledWith('c1', expect.objectContaining({ name: 'Кінь' }), undefined);
    expect(router.state.location.pathname).toBe('/characters/c1/bestiary/new1');
    expect(screen.getByText('Поки лише назва. Решту можна дописати будь-коли.')).toBeInTheDocument();
  });

  it('PB-09: change; leaving with changes asks', async () => {
    const { router } = open('/o1');
    await userEvent.click(link('Змінити'));
    await userEvent.type(screen.getByRole('textbox', { name: 'Швидкість' }), '3 м');
    await userEvent.click(link('Закрити'));
    await press('Лишитися');
    await press('Зберегти');
    expect(actions.saveOwnCreature).toHaveBeenCalledWith('c1', expect.objectContaining({ name: 'Сова', speed: '3 м' }), { id: 'o1', createdAt: T });
    expect(router.state.location.pathname).toBe('/characters/c1/bestiary/o1');
  });

  it('PB-10: the 50th came from another device while the form was open: the 51st is not added', async () => {
    open('/new');
    await userEvent.type(screen.getByRole('textbox', { name: /^Назва/ }), 'Кінь');
    act(() => {
      data.ownCreatures.c1 = ready(Array.from({ length: 50 }, (_, i) => own(`z${i}`, `Щур ${i}`)));
      push();
    });
    await press('Зберегти');
    expect(actions.saveOwnCreature).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Не більше 50 на персонажа.');
    expect(screen.getByRole('textbox', { name: /^Назва/ })).toHaveValue('Кінь');
  });

  it('PB-09: delete asks, then the toast; a refused write says so', async () => {
    actions.deleteOwnCreature.mockRejectedValueOnce(fbError('permission-denied'));
    const { router } = open('/o1');
    await press('Видалити');
    const dialog = screen.getByRole('dialog', { name: 'Видалити істоту «Сова»?' });
    expect(dialog).toHaveTextContent('Повернути не можна.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Видалити' }));
    expect(actions.deleteOwnCreature).toHaveBeenCalledWith('c1', 'o1');
    expect(router.state.location.pathname).toBe('/characters/c1/bestiary');
    await vi.waitFor(() => expect(screen.getByText('Не вдалося зберегти зміну.', { exact: false })).toBeInTheDocument());
  });
});
