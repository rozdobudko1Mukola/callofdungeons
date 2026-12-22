import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { READY_CHARACTERS } from '../../domain/readyCharacters';
import { actions, data, fbError, ready } from '../../test/mocks';
import { renderApp, setOnline, signedIn, signedOut } from '../../test/session';

const created = { id: 'c9', code: 'N4RXK7QM', committed: Promise.resolve() };
const aeliria = READY_CHARACTERS[2]!;
const NOTICE = 'Персонажа взято. Код для майстра в меню листа ≡';

async function open(path = '/characters/ready', before: string[] = []) {
  const app = renderApp(signedIn(), [...before, path]);
  await screen.findByRole('heading', { level: 1, name: 'Готові персонажі' });
  return app;
}
const hero = (name: RegExp) => screen.getByRole('radio', { name });
const button = (name: string) => screen.getByRole('button', { name });

afterEach(() => {
  vi.useRealTimers();
  setOnline(true);
});

describe('«Готові персонажі» (268)', () => {
  it('LP-08: four cards with a class, a sentence and numbers; nobody is chosen, no cursor', async () => {
    await open();
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    expect(screen.getByText('5 рівень, лист уже заповнений. Далі це ваш персонаж: змінюйте в ньому що завгодно.')).toBeInTheDocument();
    for (const [name, meta, numbers] of [
      ['Ратибор Незламний', 'Боєць · людина', 'ХП 44 · КЗ 19'],
      ["Дорнар Кам'яна Клятва", 'Жрець · пагорбний дверг', 'ХП 43 · КЗ 18 · 19 заклять'],
      ["Аелірія Зоряне Полум'я", 'Чарівниця · вища ельфійка', 'ХП 27 · КЗ 13 · 14 заклять'],
      ['Мірко Тиха Тінь', 'Спритник · легконогий напіврослик', 'ХП 38 · КЗ 15'],
    ] as const) {
      const card = hero(new RegExp(`^${name}`)).closest('label')!;
      expect(card).toHaveTextContent(meta);
      expect(card).toHaveTextContent(new RegExp(`${numbers}$`));
      expect(hero(new RegExp(`^${name}`))).not.toBeChecked();
    }
    expect(screen.getByRole('link', { name: 'До персонажів' })).toHaveAttribute('href', '/characters');
    expect(document.body).toHaveFocus();
  });

  it('RC-01: nobody chosen: «Оберіть одного з чотирьох», nothing is created; a choice takes the error away', async () => {
    await open();
    await userEvent.click(button('Взяти персонажа'));
    expect(screen.getByRole('alert')).toHaveTextContent('Оберіть одного з чотирьох');
    expect(actions.createCharacter).not.toHaveBeenCalled();
    await userEvent.click(hero(/^Мірко/));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(button('Взяти Мірка')).toBeEnabled();
  });

  it('RC-02, RC-04: two quick presses: one batch with the approved sheet; the sheet opens in «Гра» with the notice once', async () => {
    actions.createCharacter.mockReturnValue(created);
    data.characters = {
      c9: ready({ id: 'c9', ownerUid: 'u1', characterCode: 'N4RXK7QM', campaignId: null, unlinkReason: null, ...aeliria.meta }),
    };
    data.publicSheets = { c9: ready(aeliria.publicSheet) };
    data.privateSheets = { c9: { status: 'missing', fromCache: false, pending: false } };
    const { router } = await open('/characters/ready', ['/characters']);
    await userEvent.click(hero(/^Аелірія/));
    await userEvent.dblClick(button('Взяти Аелірію'));
    expect(actions.createCharacter).toHaveBeenCalledTimes(1);
    expect(actions.createCharacter).toHaveBeenCalledWith({
      uid: 'u1',
      ownerDisplayName: 'Мукола',
      meta: aeliria.meta,
      publicSheet: aeliria.publicSheet,
    });
    expect(await screen.findByText(NOTICE)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/characters/c9');
    expect(screen.getByRole('button', { name: 'Гра' })).toHaveAttribute('aria-pressed', 'true');
    // Neither a reload nor «Назад» shows it again.
    expect(router.state.location.state).toBeNull();
  });

  it('while it is being created the button and the choice are off', async () => {
    actions.createCharacter.mockReturnValue({ ...created, committed: new Promise(() => {}) });
    await open();
    await userEvent.click(hero(/^Ратибор/));
    await userEvent.click(button('Взяти Ратибора'));
    expect(button('Створюємо…')).toBeDisabled();
    expect(hero(/^Мірко/)).toBeDisabled();
  });

  it('RC-03: the server refuses: the error, the choice stays, the second try creates one character', async () => {
    const refused = Promise.reject(fbError('permission-denied'));
    refused.catch(() => undefined);
    actions.createCharacter.mockReturnValueOnce({ id: 'c8', code: 'X', committed: refused }).mockReturnValueOnce(created);
    const { router } = await open();
    await userEvent.click(hero(/^Аелірія/));
    await userEvent.click(button('Взяти Аелірію'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Не вдалося створити персонажа. Спробуйте ще раз');
    expect(hero(/^Аелірія/)).toBeChecked();
    await userEvent.click(button('Взяти Аелірію'));
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/characters/c9'));
    expect(actions.createCharacter).toHaveBeenCalledTimes(2);
  });

  it('LP-10: offline: the strip, the character is created at once', async () => {
    setOnline(false);
    actions.createCharacter.mockReturnValue({ ...created, committed: new Promise(() => {}) });
    const { router } = await open();
    expect(screen.getByText('Немає мережі.').parentElement).toHaveTextContent(
      "Персонажа можна взяти зараз, код запрацює, коли з'явиться мережа",
    );
    await userEvent.click(hero(/^Дорнар/));
    await userEvent.click(button('Взяти Дорнара'));
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/characters/c9'));
  });

  it('from the landing: ?hero= marks one and creates nothing; an unknown one marks nobody', async () => {
    const { unmount } = await open('/characters/ready?hero=dornar');
    expect(hero(/^Дорнар/)).toBeChecked();
    expect(button('Взяти Дорнара')).toBeEnabled();
    expect(actions.createCharacter).not.toHaveBeenCalled();
    unmount();
    await open('/characters/ready?hero=nobody');
    expect(button('Взяти персонажа')).toBeEnabled();
  });

  it('the choice survives the sign-in', async () => {
    const { router, setSession } = renderApp(signedOut, ['/characters/ready?hero=mirko']);
    expect(router.state.location.pathname).toBe('/login');
    act(() => setSession(signedIn()));
    expect(await screen.findByRole('radio', { name: /^Мірко/ })).toBeChecked();
  });
});
