import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { EXAMPLES_CHANGES, EXAMPLES_SOURCE } from '../../domain/exampleCreatures';
import { actions, auth } from '../../test/mocks';
import { renderApp, setOnline, signedIn } from '../../test/session';

const open = (method: 'google' | 'email' = 'email') => {
  const session = signedIn({ status: 'ready', profile: { displayName: 'Мукола', email: 'name@example.com' } });
  if (session.status === 'signedIn') session.user.method = method;
  return renderApp(session, ['/profile']);
};

const nameField = () => screen.getByRole('textbox', { name: /Ім'я/ });

describe('22 «Профіль»', () => {
  it('PRF-1: header ← home, head with the letter, name and email; «Акаунт» with name, email and method', async () => {
    const { router } = open('google');
    expect(screen.getByRole('heading', { level: 1, name: 'Профіль' })).toBeInTheDocument();
    expect(screen.getByText('М')).toBeInTheDocument();
    expect(nameField()).toHaveValue('Мукола');
    expect(screen.getByText("Зберігається автоматично. Ім'я бачать майстри й гравці ваших кампаній")).toBeInTheDocument();
    expect(screen.getAllByText('name@example.com')).toHaveLength(2);
    expect(screen.getByText('Спосіб входу').nextSibling).toHaveTextContent('Google');
    expect(screen.getByText('Персонажі й кампанії лишаються в акаунті')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'На головний екран' }));
    expect(router.state.location.pathname).toBe('/characters');
  });

  it('PRF-2: the name is saved on blur, trimmed, in one batch (scenario 12); unchanged is not written', async () => {
    open();
    await userEvent.click(nameField());
    await userEvent.tab();
    expect(actions.changeDisplayName).not.toHaveBeenCalled();

    await userEvent.clear(nameField());
    await userEvent.type(nameField(), '  Микола  ');
    await userEvent.tab();
    expect(actions.changeDisplayName).toHaveBeenCalledWith('u1', 'Микола');
    expect(nameField()).toHaveValue('Микола');
  });

  it('PRF-3: empty and spaces only are not saved: «Введіть ім\'я. Збережено попереднє»', async () => {
    open();
    await userEvent.clear(nameField());
    await userEvent.type(nameField(), '   ');
    await userEvent.tab();
    expect(actions.changeDisplayName).not.toHaveBeenCalled();
    expect(screen.getByText("Введіть ім'я. Збережено попереднє: «Мукола»")).toBeInTheDocument();
    expect(nameField()).toHaveAttribute('aria-invalid', 'true');
  });

  it('PRF-4: a refused write: «Не вдалося зберегти ім\'я…»; 41 characters are cut to 40', async () => {
    actions.changeDisplayName.mockRejectedValue(new Error('unavailable'));
    open();
    await userEvent.clear(nameField());
    await userEvent.type(nameField(), 'Я'.repeat(41));
    expect(nameField()).toHaveValue('Я'.repeat(40));
    await userEvent.tab();
    expect(await screen.findByText("Не вдалося зберегти ім'я. Збережено попереднє: «Мукола». Спробуйте ще раз")).toBeInTheDocument();
  });

  it('PRF-5: offline: strip, the name field is off with the reason, «Вийти» works', () => {
    setOnline(false);
    open();
    expect(screen.getByRole('status')).toHaveTextContent("Немає мережі. Зміни в листах надішлються, коли вона з'явиться");
    expect(nameField()).toBeDisabled();
    expect(nameField()).toHaveAccessibleDescription("Ім'я можна змінити, коли з'явиться мережа");
    expect(screen.getByRole('button', { name: 'Вийти' })).toBeEnabled();
  });

  it('EX-15: offline / «Джерела» / the attribution word for word and the changes, spells named (0.7)', async () => {
    setOnline(false);
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Джерела' }));
    const sheet = screen.getByRole('dialog', { name: 'Джерела' });
    expect(within(sheet).getByText(EXAMPLES_SOURCE)).toBeInTheDocument();
    expect(within(sheet).getByText(`Приклади істот і заклять, готові персонажі. ${EXAMPLES_CHANGES}`)).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Закрити' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('PRF-6: «Вийти» always asks; «Скасувати» changes nothing; «Вийти» in the sheet signs out', async () => {
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Вийти' }));
    let dialog = await screen.findByRole('dialog', { name: 'Вийти з акаунта?' });
    expect(dialog).toHaveTextContent('Персонажі й кампанії лишаться в акаунті. Щоб повернутися, увійдіть знову.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Скасувати' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(auth.signOutAndForget).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Вийти' }));
    dialog = await screen.findByRole('dialog', { name: 'Вийти з акаунта?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Вийти' }));
    expect(auth.signOutAndForget).toHaveBeenCalledTimes(1);
  });

  it('PRF-7: unsent changes on the device: «Вийти без мережі?» with «Все одно вийти»', async () => {
    setOnline(false);
    auth.hasUnsentWrites.mockResolvedValue(true);
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Вийти' }));
    const dialog = await screen.findByRole('dialog', { name: 'Вийти без мережі?' });
    expect(dialog).toHaveTextContent('Частину змін ще не надіслано. Якщо вийти зараз, вони пропадуть з цього пристрою.');
    expect(dialog).toHaveTextContent('Краще дочекатися мережі: зміни надішлються самі.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Все одно вийти' }));
    expect(auth.signOutAndForget).toHaveBeenCalledTimes(1);
  });

  it('PRF-8: a failed sign-out keeps the sheet with an error; the password method is named', async () => {
    auth.signOutAndForget.mockRejectedValue(new Error('x'));
    open('email');
    expect(screen.getByText('Спосіб входу').nextSibling).toHaveTextContent('Пошта й пароль');
    await userEvent.click(screen.getByRole('button', { name: 'Вийти' }));
    const dialog = await screen.findByRole('dialog', { name: 'Вийти з акаунта?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Вийти' }));
    await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent('Не вдалося вийти. Спробуйте ще раз'));
  });
});
