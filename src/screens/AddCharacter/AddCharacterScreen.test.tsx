import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { actions, data, ready } from '../../test/mocks';
import { renderApp, setOnline, signedIn } from '../../test/session';

const URL = '/campaigns/k1/players/add';

const codeDoc = (over: object = {}) => ({
  code: 'N4RXK7QM',
  characterId: 'c9',
  ownerUid: 'p1',
  ownerDisplayName: 'Олег',
  preview: { name: 'Нір', className: 'Розбійниця', level: 1 },
  campaignId: null,
  ...over,
});

const field = () => screen.getByRole('textbox', { name: /Код персонажа/ });
const submit = () => screen.getByRole('button', { name: 'Додати в кампанію' });

function setup() {
  data.campaigns.k1 = ready({ id: 'k1', name: 'Загублені копальні', masterUid: 'u1', settings: {} });
  data.members.k1 = ready([]);
  data.campaignCharacters.k1 = ready([]);
}

describe('30 «Додати персонажа»', () => {
  it('ADD-1: the code is fixed while typing and pasting; the same code from any spelling', async () => {
    setup();
    actions.lookupCode.mockResolvedValue({ status: 'notFound' });
    renderApp(signedIn(), [URL]);
    expect(screen.getByRole('heading', { level: 1, name: 'Додати персонажа' })).toBeInTheDocument();
    expect(field()).toHaveAccessibleDescription('8 символів. Гравець бачить код у меню листа ≡ → «Код персонажа» і каже його вам');
    await userEvent.type(field(), 'n4rx k7qm');
    expect(field()).toHaveValue('N4RX-K7QM');
    await userEvent.clear(field());
    await userEvent.click(field());
    await userEvent.paste('N4RX-K7QM');
    expect(field()).toHaveValue('N4RX-K7QM');
    await userEvent.clear(field());
    await userEvent.type(field(), 'N4RXK7QO');
    expect(field()).toHaveValue('N4RX-K7Q0');
    expect(actions.lookupCode.mock.calls.map((c) => c[0].code)).toEqual(['N4RXK7QM', 'N4RXK7QM', 'N4RXK7Q0']);
    expect(actions.lookupCode).toHaveBeenLastCalledWith({ campaignId: 'k1', masterUid: 'u1', code: 'N4RXK7Q0' });
  });

  it('ADD-2: empty and 7 characters: errors under the field, focus, no lookup', async () => {
    setup();
    renderApp(signedIn(), [URL]);
    await userEvent.click(submit());
    expect(field()).toHaveAccessibleDescription('Введіть код персонажа');
    expect(field()).toHaveFocus();
    await userEvent.type(field(), 'N4RXK7Q');
    expect(field()).not.toHaveAttribute('aria-invalid');
    await userEvent.click(submit());
    expect(field()).toHaveAccessibleDescription('Код має 8 символів, як N4RX-K7QM');
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(field()).toHaveFocus();
    expect(actions.lookupCode).not.toHaveBeenCalled();
  });

  it('ADD-3: the search starts by itself; the card; «Додати» adds once and returns to the players', async () => {
    setup();
    let answer: (found: unknown) => void = () => {};
    actions.lookupCode.mockReturnValue(new Promise((r) => (answer = r)));
    let commit = () => {};
    actions.addCharacter.mockReturnValue(new Promise<void>((r) => (commit = r)));
    const { router } = renderApp(signedIn(), [URL]);
    await userEvent.type(field(), 'N4RXK7QM');
    expect(screen.getByRole('status', { name: 'Шукаємо персонажа' })).toBeInTheDocument();
    await act(async () => answer({ status: 'free', code: codeDoc(), replacing: null }));
    const card = screen.getByRole('group', { name: 'Знайдено: Нір, Розбійниця рів. 1, гравець Олег, без кампанії' });
    expect(within(card).getByText('Без кампанії')).toBeInTheDocument();
    expect(within(card).getByText('Олег')).toBeInTheDocument();
    expect(screen.getByText('Перевірте з гравцем, що це той персонаж')).toBeInTheDocument();
    await userEvent.dblClick(submit());
    expect(actions.addCharacter).toHaveBeenCalledTimes(1);
    expect(actions.addCharacter).toHaveBeenCalledWith({ campaignId: 'k1', code: codeDoc(), replacing: undefined });
    expect(screen.getByRole('button', { name: 'Додаємо…' })).toBeDisabled();
    await act(async () => commit());
    expect(router.state.location.pathname).toBe('/campaigns/k1/players');
  });

  it('ADD-4: opened from the dashboard: ✕ and the result go back there', async () => {
    setup();
    actions.lookupCode.mockResolvedValue({ status: 'free', code: codeDoc(), replacing: null });
    const { router } = renderApp(signedIn(), [{ pathname: URL, state: { from: 'dashboard' } }]);
    expect(screen.getByRole('link', { name: 'Закрити' })).toHaveAttribute('href', '/campaigns/k1');
    await userEvent.type(field(), 'N4RXK7QM');
    await screen.findByRole('group', { name: /^Знайдено: Нір/ });
    await userEvent.click(submit());
    expect(router.state.location.pathname).toBe('/campaigns/k1');
  });

  it.each([
    ['notFound', 'Код не знайдено. Перевірте код у гравця'],
    ['taken', 'Персонаж уже в іншій кампанії. Його має прибрати майстер тієї кампанії'],
    ['own', 'Це ваш персонаж: майстер не грає у своїй кампанії'],
    ['alreadyHere', 'Цей персонаж уже в цій кампанії'],
  ])('ADD-5 %s: the error under the field, nothing added, no card', async (status, text) => {
    setup();
    actions.lookupCode.mockResolvedValue({ status, code: codeDoc() });
    renderApp(signedIn(), [URL]);
    await userEvent.type(field(), 'N4RXK7QM');
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('group', { name: /^Знайдено/ })).not.toBeInTheDocument();
    await userEvent.click(submit());
    expect(actions.addCharacter).not.toHaveBeenCalled();
    // Another code clears the error.
    await userEvent.type(field(), '{backspace}');
    expect(field()).not.toHaveAttribute('aria-invalid');
  });

  it('ADD-6: a failed lookup or add is not silent', async () => {
    setup();
    actions.lookupCode.mockRejectedValueOnce(new Error('unavailable'));
    renderApp(signedIn(), [URL]);
    await userEvent.type(field(), 'N4RXK7QM');
    expect(await screen.findByText('Не вдалося перевірити код. Спробуйте ще раз')).toBeInTheDocument();
    actions.lookupCode.mockResolvedValue({ status: 'free', code: codeDoc(), replacing: null });
    actions.addCharacter.mockRejectedValueOnce(new Error('permission-denied'));
    await userEvent.type(field(), '{backspace}M');
    await screen.findByRole('group', { name: /^Знайдено: Нір/ });
    await userEvent.click(submit());
    expect(await screen.findByText('Не вдалося додати персонажа. Спробуйте ще раз')).toBeInTheDocument();
    expect(submit()).toBeEnabled();
  });

  it('ADD-7 (3a): the player already has a character here: «Скасувати» changes nothing, «Замінити» replaces in one call', async () => {
    setup();
    actions.lookupCode.mockResolvedValue({
      status: 'free',
      code: codeDoc(),
      replacing: { characterId: 'c1', characterCode: 'T8PL3VHC', name: 'Торвін' },
    });
    renderApp(signedIn(), [URL]);
    await userEvent.type(field(), 'N4RXK7QM');
    await screen.findByRole('group', { name: /^Знайдено: Нір/ });
    await userEvent.click(submit());
    let sheet = screen.getByRole('dialog', { name: 'Замінити персонажа гравця Олег?' });
    expect(sheet).toHaveTextContent('У цій кампанії вже є його персонаж Торвін. В одній кампанії в гравця один персонаж');
    expect(sheet).toHaveTextContent('Торвін лишиться в гравця Олег без кампанії');
    expect(sheet).toHaveTextContent('Накладені стани персонажа Торвін буде скинуто');
    expect(sheet).toHaveTextContent('Нір стане на місце персонажа Торвін на дашборді');
    expect(within(sheet).getByRole('button', { name: 'Скасувати' })).toHaveFocus();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Скасувати' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(actions.addCharacter).not.toHaveBeenCalled();

    await userEvent.click(submit());
    sheet = screen.getByRole('dialog');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Замінити' }));
    expect(actions.addCharacter).toHaveBeenCalledWith({
      campaignId: 'k1',
      code: codeDoc(),
      replacing: { characterId: 'c1', characterCode: 'T8PL3VHC' },
    });
  });

  it('ADD-8: offline: strip, the button disabled with the reason, no lookup', async () => {
    setOnline(false);
    setup();
    renderApp(signedIn(), [URL]);
    expect(screen.getByText('Щоб знайти персонажа за кодом, потрібен інтернет')).toBeInTheDocument();
    expect(screen.getByText('Додавання потребує інтернету')).toBeInTheDocument();
    await userEvent.type(field(), 'N4RXK7QM');
    expect(submit()).toBeDisabled();
    expect(actions.lookupCode).not.toHaveBeenCalled();
    actions.lookupCode.mockResolvedValue({ status: 'free', code: codeDoc(), replacing: null });
    act(() => setOnline(true));
    expect(await screen.findByRole('group', { name: /^Знайдено: Нір/ })).toBeInTheDocument();
    expect(submit()).toBeEnabled();
  });

  it('ADD-9: the network drops while adding: the button comes back', async () => {
    setup();
    actions.lookupCode.mockResolvedValue({ status: 'free', code: codeDoc(), replacing: null });
    actions.addCharacter.mockReturnValue(new Promise<void>(() => {}));
    renderApp(signedIn(), [URL]);
    await userEvent.type(field(), 'N4RXK7QM');
    await screen.findByRole('group', { name: /^Знайдено: Нір/ });
    await userEvent.click(submit());
    expect(screen.getByRole('button', { name: 'Додаємо…' })).toBeDisabled();
    act(() => setOnline(false));
    expect(submit()).toBeDisabled();
    expect(screen.getByText('Додавання потребує інтернету')).toBeInTheDocument();
  });
});
