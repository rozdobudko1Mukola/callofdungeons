import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { auth } from '../../test/mocks';
import { renderApp, signedIn, signedOut } from '../../test/session';

function nameField() {
  return screen.getByRole('textbox', { name: 'Як вас звати?' });
}

describe('LoginNameScreen (15C)', () => {
  it('AU-5: empty or spaces only: «Введіть ім\'я», focus, button stays enabled', async () => {
    const user = userEvent.setup();
    renderApp(signedIn({ status: 'missing' }), ['/login/name']);
    await user.type(nameField(), '   ');
    await user.click(screen.getByRole('button', { name: 'Далі' }));
    expect(screen.getByText("Введіть ім'я")).toBeInTheDocument();
    expect(nameField()).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Далі' })).toBeEnabled();
    expect(auth.createProfile).not.toHaveBeenCalled();
  });

  it('AU-5a: no more than 40 characters, also when pasted; counter near the limit', async () => {
    const user = userEvent.setup();
    renderApp(signedIn({ status: 'missing' }), ['/login/name']);
    await user.click(nameField());
    await user.paste('ж'.repeat(45));
    expect(nameField()).toHaveValue('ж'.repeat(40));
    expect(screen.getByText('40 / 40')).toBeInTheDocument();
  });

  it('AU-5b: name is trimmed and saved with the account email', async () => {
    const user = userEvent.setup();
    renderApp(signedIn({ status: 'missing' }), ['/login/name']);
    await user.type(nameField(), '  Мукола  ');
    await user.click(screen.getByRole('button', { name: 'Далі' }));
    expect(auth.createProfile).toHaveBeenCalledWith('u1', 'm@example.com', 'Мукола');
  });

  it('AU-5c: once the profile exists the home screen «Персонажі» opens', () => {
    const { router } = renderApp(signedIn(), ['/login/name']);
    expect(router.state.location.pathname).toBe('/characters');
  });

  it('AU-5d: rejected write shows a message and keeps the name', async () => {
    auth.createProfile.mockRejectedValue(new Error('permission-denied'));
    const user = userEvent.setup();
    renderApp(signedIn({ status: 'missing' }), ['/login/name']);
    await user.type(nameField(), 'Мукола');
    await user.click(screen.getByRole('button', { name: 'Далі' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("Не вдалося зберегти ім'я");
    expect(nameField()).toHaveValue('Мукола');
  });

  it('AU-5e: not signed in → login', () => {
    const { router } = renderApp(signedOut, ['/login/name']);
    expect(router.state.location.pathname).toBe('/login');
  });
});
