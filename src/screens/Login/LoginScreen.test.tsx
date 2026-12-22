import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { auth, fbError, gis } from '../../test/mocks';
import { renderApp, setOnline, signedIn, signedOut } from '../../test/session';
import { GOOGLE_RETURN_GRACE_MS } from './useGoogleFlow';

const WRONG = 'Пошта або пароль не підходять. Якщо ви входили через Google, скористайтеся кнопкою вище';
const OFFLINE = 'Вхід потребує інтернету. Підключіться й спробуйте ще раз';

const emailField = () => screen.getByLabelText('Пошта');
const passwordField = () => screen.getByLabelText('Пароль');
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const pending = () => new Promise<void>(() => undefined);

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setOnline(true);
});

describe('LoginScreen (14)', () => {
  it('PW-04, AU-1: offline: banner, buttons off, fields on, the typed email stays', async () => {
    setOnline(false);
    renderApp(signedOut, ['/login']);
    expect(screen.getByText(OFFLINE)).toBeInTheDocument();
    expect(button('Увійти')).toBeDisabled();
    expect(passwordField()).toBeEnabled();
    await userEvent.type(emailField(), 'name@example.com');
    expect(screen.getByTestId('google-note')).toHaveTextContent('Вхід через Google потребує мережі');
    expect(screen.queryByRole('button', { name: 'Google' })).not.toBeInTheDocument();
    expect(gis.load).not.toHaveBeenCalled();
    act(() => setOnline(true));
    expect(emailField()).toHaveValue('name@example.com');
  });

  it('AU-1a: network returns: the Google button loads, «Увійти» is on', async () => {
    setOnline(false);
    renderApp(signedOut, ['/login']);
    act(() => setOnline(true));
    expect(await screen.findByRole('button', { name: 'Google' })).toBeVisible();
    expect(button('Увійти')).toBeEnabled();
    expect(screen.queryByText(OFFLINE)).not.toBeInTheDocument();
  });

  it('AU-2: email without @: error under the field, focus, nothing sent', async () => {
    renderApp(signedOut, ['/login']);
    await userEvent.type(emailField(), 'name.example.com');
    await userEvent.type(passwordField(), 'secret-12');
    await userEvent.click(button('Увійти'));
    expect(screen.getByText('Перевірте адресу: бракує знака @')).toBeInTheDocument();
    expect(emailField()).toHaveAttribute('aria-invalid', 'true');
    expect(emailField()).toHaveFocus();
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it('AU-2a: empty fields: «Введіть пошту», «Введіть пароль», the button stays on', async () => {
    renderApp(signedOut, ['/login']);
    expect(emailField()).not.toHaveFocus();
    await userEvent.click(button('Увійти'));
    expect(screen.getByText('Введіть пошту')).toBeInTheDocument();
    expect(screen.getByText('Введіть пароль')).toBeInTheDocument();
    expect(button('Увійти')).toBeEnabled();
    await userEvent.type(emailField(), 'name@example.com');
    await userEvent.click(button('Увійти'));
    expect(passwordField()).toHaveFocus();
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it('signs in with the email without spaces round it; everything is off, «Входимо…»', async () => {
    auth.signInWithPassword.mockReturnValue(pending());
    renderApp(signedOut, ['/login']);
    await userEvent.type(emailField(), ' name@example.com ');
    // A short old password is not checked here: only a new one has the rule.
    await userEvent.type(passwordField(), ' abc 1');
    await userEvent.click(button('Увійти'));
    expect(auth.signInWithPassword).toHaveBeenCalledWith('name@example.com', ' abc 1');
    expect(button('Входимо…')).toBeDisabled();
    expect(emailField()).toBeDisabled();
    expect(passwordField()).toBeDisabled();
    expect(button('Створити акаунт')).toBeDisabled();
    expect(button('Забули пароль?')).toBeDisabled();
  });

  it('PW-08: a wrong password and an unknown email: the same text under «або», the email stays', async () => {
    renderApp(signedOut, ['/login']);
    await userEvent.type(emailField(), 'name@example.com');
    await userEvent.type(passwordField(), 'secret-12');
    for (const code of ['auth/wrong-password', 'auth/user-not-found', 'auth/invalid-credential']) {
      auth.signInWithPassword.mockRejectedValueOnce(fbError(code));
      await userEvent.click(button('Увійти'));
      const band = await screen.findByRole('alert');
      expect(band).toHaveTextContent(WRONG);
      expect(screen.getByText('або').compareDocumentPosition(band) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(band.compareDocumentPosition(emailField()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(emailField()).toHaveValue('name@example.com');
    }
  });

  it.each([
    ['auth/too-many-requests', 'Забагато спроб. Зачекайте кілька хвилин або задайте новий пароль'],
    ['auth/network-request-failed', OFFLINE],
    ['auth/internal-error', 'Не вдалося увійти. Спробуйте ще раз'],
  ])('refusal %s has its own text, the fields are on again', async (code, text) => {
    auth.signInWithPassword.mockRejectedValue(fbError(code));
    renderApp(signedOut, ['/login']);
    await userEvent.type(emailField(), 'name@example.com');
    await userEvent.type(passwordField(), 'secret-12');
    await userEvent.click(button('Увійти'));
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(emailField()).toBeEnabled();
  });

  it('«Показати пароль» / «Сховати пароль»; the fields suit a password manager', async () => {
    renderApp(signedOut, ['/login']);
    await userEvent.type(passwordField(), 'secret-12');
    expect(passwordField()).toHaveAttribute('type', 'password');
    expect(passwordField()).toHaveAttribute('autocomplete', 'current-password');
    expect(emailField()).toHaveAttribute('autocomplete', 'username');
    await userEvent.click(button('Показати пароль'));
    expect(passwordField()).toHaveAttribute('type', 'text');
    await userEvent.click(button('Сховати пароль'));
    expect(passwordField()).toHaveAttribute('type', 'password');
    expect(passwordField()).toHaveValue('secret-12');
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it('PW-12: an old email link opens the sign-in screen, its code leaves the address', () => {
    const { router } = renderApp(signedOut, ['/login?email=name%40example.com&mode=signIn&oobCode=x&apiKey=k']);
    expect(button('Увійти')).toBeEnabled();
    expect(router.state.location.search).toBe('');
  });

  it('PW-07: the browser of a messenger: a hint with «Скопіювати посилання», Google stays', async () => {
    const telegram = 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 Version/4.0 Chrome/129.0 Mobile Safari/537.36';
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(telegram);
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    renderApp(signedOut, ['/login']);
    expect(
      screen.getByText('Вхід через Google тут може не спрацювати. Відкрийте сторінку в Safari або Chrome чи увійдіть поштою'),
    ).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Google' })).toBeVisible();
    await user.click(button('Скопіювати посилання'));
    expect(write).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('button', { name: 'Скопійовано' })).toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it('PW-07: an ordinary browser has no hint', () => {
    renderApp(signedOut, ['/login']);
    expect(screen.queryByText(/Вхід через Google тут може/)).not.toBeInTheDocument();
  });

  it('AU-8: Google window closed without signing in → Google error, the email stays', async () => {
    renderApp(signedOut, ['/login']);
    fireEvent.change(emailField(), { target: { value: 'name@example.com' } });
    const google = await screen.findByRole('button', { name: 'Google' });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    fireEvent.click(google);
    expect(screen.getByText('Завершіть вхід у вікні Google')).toBeInTheDocument();
    expect(emailField()).toBeDisabled();
    expect(button('Увійти')).toBeDisabled();

    act(() => {
      window.dispatchEvent(new Event('focus'));
      vi.advanceTimersByTime(GOOGLE_RETURN_GRACE_MS);
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Не вдалося увійти через Google. Спробуйте ще раз або увійдіть поштою',
    );
    expect(emailField()).toBeEnabled();
    expect(emailField()).toHaveValue('name@example.com');
  });

  it('AU-8a: Google credential goes to Firebase; a failure shows the Google error', async () => {
    auth.signInWithGoogleIdToken.mockRejectedValue(fbError('auth/invalid-credential'));
    renderApp(signedOut, ['/login']);
    fireEvent.click(await screen.findByRole('button', { name: 'Google' }));
    act(() => gis.credential?.('id-token'));
    expect(auth.signInWithGoogleIdToken).toHaveBeenCalledWith('id-token');
    expect(await screen.findByRole('alert')).toHaveTextContent('Не вдалося увійти через Google');
  });

  it('AU-9: Google library failed to load: note, sign-in with a password still works', async () => {
    gis.load.mockRejectedValue(new Error('blocked'));
    renderApp(signedOut, ['/login']);
    expect(await screen.findByTestId('google-note')).toHaveTextContent(
      'Вхід через Google зараз недоступний. Увійдіть поштою',
    );
    await userEvent.type(emailField(), 'name@example.com');
    await userEvent.type(passwordField(), 'secret-12');
    await userEvent.click(button('Увійти'));
    expect(auth.signInWithPassword).toHaveBeenCalledTimes(1);
  });

  it('AU-15: signed in but the profile cannot be read: error with «Ще раз», not endless «Входимо…»', () => {
    renderApp(signedIn({ status: 'error' }), ['/login']);
    expect(screen.getByRole('alert')).toHaveTextContent('Не вдалося завантажити профіль');
    expect(screen.getByRole('button', { name: 'Ще раз' })).toBeEnabled();
    expect(screen.queryByText('Входимо…')).not.toBeInTheDocument();
  });
});

describe('«Створити акаунт» (login.md)', () => {
  const open = async (email = '') => {
    const app = renderApp(signedOut, ['/login']);
    if (email) await userEvent.type(emailField(), email);
    await userEvent.click(button('Створити акаунт'));
    expect(screen.getByRole('heading', { level: 1, name: 'Створити акаунт' })).toHaveFocus();
    return app;
  };

  it('the email comes along and goes back; hints under both fields', async () => {
    await open('name@example.com');
    expect(emailField()).toHaveValue('name@example.com');
    expect(screen.getByText('Перевірте адресу: на неї прийде лист, якщо забудете пароль')).toBeInTheDocument();
    expect(screen.getByText('Щонайменше 8 символів')).toBeInTheDocument();
    expect(passwordField()).toHaveAttribute('autocomplete', 'new-password');
    await userEvent.type(emailField(), '.ua');
    await userEvent.click(button('Увійти'));
    expect(emailField()).toHaveValue('name@example.com.ua');
    expect(button('Забули пароль?')).toBeInTheDocument();
  });

  it('PW-09: a password of 7 characters, an email without @: errors under the fields, no request', async () => {
    await open('name');
    await userEvent.type(passwordField(), '1234567');
    await userEvent.click(button('Створити акаунт'));
    expect(screen.getByText('Перевірте адресу: бракує знака @')).toBeInTheDocument();
    expect(passwordField()).toHaveAttribute('aria-invalid', 'true');
    expect(passwordField()).toHaveAccessibleDescription(/Щонайменше 8 символів/);
    expect(auth.signUpWithPassword).not.toHaveBeenCalled();
    await userEvent.type(emailField(), '@example.com');
    await userEvent.type(passwordField(), '8');
    await userEvent.click(button('Створити акаунт'));
    expect(auth.signUpWithPassword).toHaveBeenCalledWith('name@example.com', '12345678');
  });

  it('PW-01: «Створюємо…», then the characters, no question about the name', async () => {
    auth.signUpWithPassword.mockReturnValue(pending());
    const { router, setSession } = await open('name@example.com');
    await userEvent.type(passwordField(), '12345678');
    await userEvent.click(button('Створити акаунт'));
    expect(button('Створюємо…')).toBeDisabled();
    expect(emailField()).toBeDisabled();
    setSession(signedIn({ status: 'missing' }));
    expect(button('Створюємо…')).toBeDisabled();
    setSession(signedIn());
    expect(router.state.location.pathname).toBe('/characters');
  });

  it.each([
    ['auth/email-already-in-use', 'Акаунт із цією поштою вже є. Увійдіть паролем або через Google'],
    ['auth/too-many-requests', 'Забагато спроб. Зачекайте кілька хвилин'],
    ['auth/internal-error', 'Не вдалося створити акаунт. Спробуйте ще раз'],
  ])('PW-03: refusal %s: a band, the email stays', async (code, text) => {
    auth.signUpWithPassword.mockRejectedValue(fbError(code));
    await open('name@example.com');
    await userEvent.type(passwordField(), '12345678');
    await userEvent.click(button('Створити акаунт'));
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(emailField()).toHaveValue('name@example.com');
  });

  it('PW-04: offline: the band, the button is off, the fields are on', async () => {
    await open('name@example.com');
    act(() => setOnline(false));
    expect(screen.getByText(OFFLINE)).toBeInTheDocument();
    expect(button('Створити акаунт')).toBeDisabled();
    expect(emailField()).toBeEnabled();
  });
});

describe('«Забули пароль?» (login.md)', () => {
  const SENT = 'Якщо акаунт із цією поштою є, ми надіслали лист. Перевірте також «Спам»';

  it('PW-10: the email is filled in; the letter again only after 60 s', async () => {
    vi.useFakeTimers({
      toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'],
      shouldAdvanceTime: true,
    });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderApp(signedOut, ['/login']);
    await user.type(emailField(), 'name@example.com');
    await user.click(button('Забули пароль?'));
    expect(screen.getByRole('heading', { level: 1, name: 'Забули пароль?' })).toHaveFocus();
    expect(emailField()).toHaveValue('name@example.com');
    await user.click(button('Надіслати лист'));
    expect(auth.sendPasswordReset).toHaveBeenCalledWith('name@example.com');
    expect(await screen.findByText(SENT)).toBeInTheDocument();
    expect(screen.getByText(/^Лист на name@example\.com\. Задайте новий пароль/)).toBeInTheDocument();
    expect(button('Надіслати ще раз · 1:00')).toBeDisabled();
    act(() => vi.advanceTimersByTime(18_000));
    expect(button('Надіслати ще раз · 0:42')).toBeDisabled();

    // Leaving and coming back does not start the letter anew.
    await user.click(button('Повернутися до входу'));
    expect(emailField()).toHaveValue('name@example.com');
    await user.click(button('Забули пароль?'));
    expect(button(/^Надіслати ще раз · 0:4/)).toBeDisabled();

    act(() => vi.advanceTimersByTime(45_000));
    await user.click(button('Надіслати ще раз'));
    expect(auth.sendPasswordReset).toHaveBeenCalledTimes(2);
    expect(await screen.findByRole('button', { name: 'Надіслати ще раз · 1:00' })).toBeDisabled();
  });

  it.each([
    ['auth/quota-exceeded', 'Листи на сьогодні закінчилися. Спробуйте завтра або увійдіть через Google'],
    ['auth/internal-error', 'Не вдалося надіслати лист. Спробуйте ще раз'],
  ])('refusal %s: a band, the email stays, it can be sent again', async (code, text) => {
    auth.sendPasswordReset.mockRejectedValue(fbError(code));
    renderApp(signedOut, ['/login']);
    await userEvent.type(emailField(), 'name@example.com');
    await userEvent.click(button('Забули пароль?'));
    await userEvent.click(button('Надіслати лист'));
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(emailField()).toHaveValue('name@example.com');
    expect(button('Надіслати лист')).toBeEnabled();
    expect(screen.queryByText(SENT)).not.toBeInTheDocument();
  });

  it('an empty email: error under the field, nothing sent', async () => {
    renderApp(signedOut, ['/login']);
    await userEvent.click(button('Забули пароль?'));
    await userEvent.click(button('Надіслати лист'));
    expect(screen.getByText('Введіть пошту')).toBeInTheDocument();
    expect(auth.sendPasswordReset).not.toHaveBeenCalled();
  });
});

describe('LoginScreen ornament «Кам\'яна брама» (spec розд. 20, v26)', () => {
  it('OR-1: vault and wall are shown, hidden from screen readers', () => {
    renderApp(signedOut, ['/login']);
    for (const id of ['ornament-vault', 'ornament-wall']) {
      const el = screen.getByTestId(id);
      expect(el).toHaveAttribute('aria-hidden', 'true');
      expect(el).toHaveAttribute('focusable', 'false');
    }
  });

  it('OR-2: offline the ornament stays and does not hide the offline state', () => {
    setOnline(false);
    renderApp(signedOut, ['/login']);
    expect(screen.getByTestId('ornament-vault')).toBeInTheDocument();
    expect(screen.getByTestId('ornament-wall')).toBeInTheDocument();
    expect(screen.getByText(OFFLINE)).toBeInTheDocument();
    expect(screen.getByTestId('google-note')).toBeInTheDocument();
  });

  it('OR-3: the app name is read once (logo next to it is decorative)', () => {
    renderApp(signedOut, ['/login']);
    expect(screen.getAllByText('Поклик Підземелля')).toHaveLength(1);
    expect(screen.queryByRole('img', { name: 'Поклик Підземелля' })).not.toBeInTheDocument();
  });

  it('OR-4: wall ids are unique per render (no clashes with other SVGs)', () => {
    renderApp(signedOut, ['/login']);
    const wall = screen.getByTestId('ornament-wall');
    const ids = Array.from(wall.querySelectorAll('[id]')).map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => !id.includes(':'))).toBe(true);
  });
});
