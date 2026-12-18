import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { auth, fbError, gis } from '../../test/mocks';
import { renderApp, setOnline, signedIn, signedOut } from '../../test/session';
import { markLinkSwitch } from '../../data/linkSwitch';
import { GOOGLE_RETURN_GRACE_MS } from './LoginScreen';

const SEND = 'Надіслати посилання для входу';

function emailField() {
  return screen.getByLabelText('Пошта');
}

afterEach(() => {
  vi.useRealTimers();
  sessionStorage.clear();
  setOnline(true);
});

describe('LoginScreen (14, 15A–15E)', () => {
  it('AU-1: offline first sign-in: banner, both buttons off, email field on', async () => {
    setOnline(false);
    renderApp(signedOut, ['/login']);
    expect(screen.getByText('Вхід потребує інтернету. Підключіться й спробуйте ще раз')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: SEND })).toBeDisabled();
    expect(emailField()).toBeEnabled();
    expect(screen.getByTestId('google-note')).toHaveTextContent('Вхід через Google потребує мережі');
    expect(screen.queryByRole('button', { name: 'Google' })).not.toBeInTheDocument();
    expect(gis.load).not.toHaveBeenCalled();
  });

  it('AU-1a: network returns: Google button loads, send button enabled', async () => {
    setOnline(false);
    renderApp(signedOut, ['/login']);
    act(() => setOnline(true));
    expect(await screen.findByRole('button', { name: 'Google' })).toBeVisible();
    expect(screen.getByRole('button', { name: SEND })).toBeEnabled();
    expect(screen.queryByText(/Вхід потребує інтернету/)).not.toBeInTheDocument();
  });

  it('AU-2: email without @: error under the field, focus, nothing sent', async () => {
    const user = userEvent.setup();
    renderApp(signedOut, ['/login']);
    await user.type(emailField(), 'name.example.com');
    await user.click(screen.getByRole('button', { name: SEND }));
    expect(screen.getByText('Перевірте адресу: бракує знака @')).toBeInTheDocument();
    expect(emailField()).toHaveAttribute('aria-invalid', 'true');
    expect(emailField()).toHaveFocus();
    expect(auth.sendSignInLink).not.toHaveBeenCalled();
  });

  it('AU-2a: empty email: «Введіть пошту», button stays enabled', async () => {
    const user = userEvent.setup();
    renderApp(signedOut, ['/login']);
    await user.click(screen.getByRole('button', { name: SEND }));
    expect(screen.getByText('Введіть пошту')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: SEND })).toBeEnabled();
  });

  it('AU-3: link sent: 15A with 60 s timer, then resend; «Змінити пошту» keeps the email', async () => {
    vi.useFakeTimers({
      toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'],
      shouldAdvanceTime: true,
    });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderApp(signedOut, ['/login']);
    await user.type(emailField(), ' name@example.com ');
    await user.click(screen.getByRole('button', { name: SEND }));

    expect(auth.sendSignInLink).toHaveBeenCalledWith('name@example.com');
    expect(await screen.findByRole('heading', { level: 1, name: 'Перевірте пошту' })).toBeInTheDocument();
    expect(screen.getByText(/Ми надіслали посилання на name@example.com/)).toBeInTheDocument();
    expect(screen.getByText(/Спам/)).toBeInTheDocument();
    const resend = screen.getByRole('button', { name: /Надіслати ще раз/ });
    expect(resend).toBeDisabled();
    expect(resend).toHaveTextContent('Надіслати ще раз · 1:00');

    act(() => vi.advanceTimersByTime(18_000));
    expect(resend).toHaveTextContent('Надіслати ще раз · 0:42');
    act(() => vi.advanceTimersByTime(42_000));
    expect(screen.getByRole('button', { name: 'Надіслати ще раз' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Надіслати ще раз' }));
    expect(auth.sendSignInLink).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: /Надіслати ще раз · 1:00/ })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Змінити пошту' }));
    expect(emailField()).toHaveValue('name@example.com');
  });

  it('AU-3a: send fails: error strip, email kept', async () => {
    auth.sendSignInLink.mockRejectedValue(fbError('auth/quota-exceeded'));
    const user = userEvent.setup();
    renderApp(signedOut, ['/login']);
    await user.type(emailField(), 'name@example.com');
    await user.click(screen.getByRole('button', { name: SEND }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Не вдалося надіслати посилання');
    expect(emailField()).toHaveValue('name@example.com');
  });

  it('AU-4, AL-01, AL-02: link on the same device shows «Увійти як …»; the code is spent only on «Увійти»', async () => {
    auth.isSignInLink.mockReturnValue(true);
    auth.storedSignInEmail.mockReturnValue('name@example.com');
    auth.completeLinkSignIn.mockReturnValue(new Promise(() => undefined));
    const user = userEvent.setup();
    renderApp(signedOut, ['/login']);
    expect(screen.getByRole('heading', { level: 1, name: 'Увійти як name@example.com' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Повернутися до входу' })).toBeEnabled();
    expect(auth.completeLinkSignIn).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Увійти' }));
    expect(auth.completeLinkSignIn).toHaveBeenCalledTimes(1);
    expect(auth.completeLinkSignIn.mock.calls[0]?.[1]).toBe('name@example.com');
    expect(auth.completeLinkSignIn.mock.calls[0]?.[2]).toBe(false);
    expect(screen.getByRole('button', { name: 'Входимо…' })).toBeDisabled();
  });

  it('AL-01: a long email is truncated by CSS; the heading keeps the full text', () => {
    auth.isSignInLink.mockReturnValue(true);
    const long = `${'a'.repeat(60)}@example.com`;
    auth.storedSignInEmail.mockReturnValue(long);
    renderApp(signedOut, ['/login']);
    const heading = screen.getByRole('heading', { level: 1, name: `Увійти як ${long}` });
    expect(heading.className).toMatch(/truncate/);
  });

  it('AL-06: offline — «Увійти» off under «Вхід потребує інтернету», nothing spent; on with the network back', async () => {
    setOnline(false);
    auth.isSignInLink.mockReturnValue(true);
    auth.storedSignInEmail.mockReturnValue('name@example.com');
    renderApp(signedOut, ['/login']);
    expect(screen.getByText('Вхід потребує інтернету. Підключіться й спробуйте ще раз')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Увійти' })).toBeDisabled();
    act(() => setOnline(true));
    await userEvent.click(screen.getByRole('button', { name: 'Увійти' }));
    expect(auth.completeLinkSignIn).toHaveBeenCalledTimes(1);
  });

  it('network error on «Увійти»: the same screen with the error, the link can be tried again', async () => {
    auth.isSignInLink.mockReturnValue(true);
    auth.storedSignInEmail.mockReturnValue('name@example.com');
    auth.completeLinkSignIn.mockRejectedValueOnce(fbError('auth/network-request-failed'));
    renderApp(signedOut, ['/login?mode=signIn&oobCode=x']);
    await userEvent.click(screen.getByRole('button', { name: 'Увійти' }));
    expect(await screen.findByText(/Не вдалося увійти: немає зв'язку/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Увійти як name@example.com' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Увійти' }));
    expect(auth.completeLinkSignIn).toHaveBeenCalledTimes(2);
  });

  it('«Повернутися до входу» leaves the link without spending it', async () => {
    auth.isSignInLink.mockReturnValue(true);
    auth.storedSignInEmail.mockReturnValue('name@example.com');
    const { router } = renderApp(signedOut, ['/login?mode=signIn&oobCode=x']);
    await userEvent.click(screen.getByRole('button', { name: 'Повернутися до входу' }));
    expect(router.state.location.search).toBe('');
    expect(screen.getByRole('button', { name: SEND })).toBeInTheDocument();
    expect(auth.completeLinkSignIn).not.toHaveBeenCalled();
  });

  it('already signed in as the same account: the link goes home, nothing asked or spent', () => {
    auth.isSignInLink.mockReturnValue(true);
    auth.storedSignInEmail.mockReturnValue('M@example.com');
    const { router } = renderApp(signedIn(), ['/login?mode=signIn&oobCode=x']);
    expect(router.state.location.pathname).not.toMatch(/^\/login/);
    expect(screen.queryByRole('heading', { name: /^Увійти як/ })).toBeNull();
    expect(auth.completeLinkSignIn).not.toHaveBeenCalled();
  });

  it('signed in as another account: «Увійти як …»; the switch happens only after the tap', async () => {
    auth.isSignInLink.mockReturnValue(true);
    auth.storedSignInEmail.mockReturnValue('name@example.com');
    const { router } = renderApp(signedIn(), ['/login?mode=signIn&oobCode=x']);
    expect(screen.getByRole('heading', { level: 1, name: 'Увійти як name@example.com' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(auth.switchAccountWithLink).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Увійти' }));
    await waitFor(() => expect(auth.switchAccountWithLink).toHaveBeenCalledWith(window.location.href, 'name@example.com'));
    expect(auth.completeLinkSignIn).not.toHaveBeenCalled();
  });

  it('signed in as another account with unsent changes: «Вийти без мережі?» first', async () => {
    auth.isSignInLink.mockReturnValue(true);
    auth.storedSignInEmail.mockReturnValue('name@example.com');
    auth.hasUnsentWrites.mockResolvedValue(true);
    renderApp(signedIn(), ['/login?mode=signIn&oobCode=x']);
    await userEvent.click(screen.getByRole('button', { name: 'Увійти' }));
    const sheet = await screen.findByRole('dialog', { name: 'Вийти без мережі?' });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Скасувати' }));
    expect(auth.switchAccountWithLink).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Увійти' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Все одно вийти' }));
    expect(auth.switchAccountWithLink).toHaveBeenCalledTimes(1);
  });

  it('the reload after a tapped switch completes the sign-in at once', async () => {
    auth.isSignInLink.mockReturnValue(true);
    markLinkSwitch(window.location.href, 'name@example.com');
    renderApp(signedOut, ['/login']);
    await waitFor(() => expect(auth.completeLinkSignIn).toHaveBeenCalledWith(window.location.href, 'name@example.com', false));
    expect(screen.getByRole('status')).toHaveTextContent('Входимо…');
  });

  it('AU-6: link on another device (15E): wrong email shows an error and does not sign in', async () => {
    auth.isSignInLink.mockReturnValue(true);
    auth.completeLinkSignIn.mockRejectedValue(fbError('app/email-mismatch'));
    const user = userEvent.setup();
    renderApp(signedOut, ['/login']);
    expect(await screen.findByRole('heading', { level: 1, name: 'Підтвердьте пошту' })).toBeInTheDocument();
    await user.type(emailField(), 'other@example.com');
    await user.click(screen.getByRole('button', { name: 'Увійти' }));
    expect(auth.completeLinkSignIn.mock.calls[0]?.[1]).toBe('other@example.com');
    expect(auth.completeLinkSignIn.mock.calls[0]?.[2]).toBe(true);
    expect(await screen.findByText('Ця пошта не збігається з тією, на яку надіслано посилання')).toBeInTheDocument();
    expect(emailField()).toHaveFocus();
    expect(emailField()).toHaveValue('other@example.com');
  });

  it('AU-7: expired or used link (15D) → back to login, a new link can be sent', async () => {
    auth.isSignInLink.mockReturnValue(true);
    auth.storedSignInEmail.mockReturnValue('name@example.com');
    auth.completeLinkSignIn.mockRejectedValue(fbError('auth/invalid-action-code'));
    const user = userEvent.setup();
    const { router } = renderApp(signedOut, ['/login?mode=signIn&oobCode=x']);
    await user.click(screen.getByRole('button', { name: 'Увійти' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Посилання не спрацювало' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Повернутися до входу' }));
    expect(router.state.location.search).toBe('');
    await user.type(emailField(), 'name@example.com');
    await user.click(screen.getByRole('button', { name: SEND }));
    expect(auth.sendSignInLink).toHaveBeenCalledWith('name@example.com');
  });

  it('A-02: the email in the link signs in with nothing stored (link opened in another browser)', async () => {
    auth.isSignInLink.mockReturnValue(true);
    window.history.replaceState(null, '', '/login?email=name%40example.com&mode=signIn&oobCode=x');
    try {
      renderApp(signedOut, ['/login?email=name%40example.com&mode=signIn&oobCode=x']);
      expect(screen.getByRole('heading', { level: 1, name: 'Увійти як name@example.com' })).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Увійти' }));
      await waitFor(() => expect(auth.completeLinkSignIn).toHaveBeenCalledTimes(1));
      expect(auth.completeLinkSignIn.mock.calls[0]?.[1]).toBe('name@example.com');
      expect(auth.completeLinkSignIn.mock.calls[0]?.[2]).toBe(false);
      expect(screen.queryByRole('heading', { name: 'Підтвердьте пошту' })).not.toBeInTheDocument();
    } finally {
      window.history.replaceState(null, '', '/');
    }
  });

  it('A-05: link email differs from the stored one → 15E', async () => {
    auth.isSignInLink.mockReturnValue(true);
    auth.storedSignInEmail.mockReturnValue('other@example.com');
    window.history.replaceState(null, '', '/login?email=name%40example.com&mode=signIn&oobCode=x');
    try {
      renderApp(signedOut, ['/login']);
      expect(await screen.findByRole('heading', { level: 1, name: 'Підтвердьте пошту' })).toBeInTheDocument();
      expect(auth.completeLinkSignIn).not.toHaveBeenCalled();
    } finally {
      window.history.replaceState(null, '', '/');
    }
  });

  it('A-03: used link: new text, «Надіслати ще раз» waits for the 60 s timer, then sends and shows 15A', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const start = new Date('2026-12-17T10:00:00Z').getTime();
    vi.setSystemTime(start);
    auth.isSignInLink.mockReturnValue(true);
    auth.storedSignInEmail.mockReturnValue('name@example.com');
    auth.storedSentAt.mockReturnValue(start - 20_000);
    auth.completeLinkSignIn.mockRejectedValue(fbError('auth/invalid-action-code'));
    const { router } = renderApp(signedOut, ['/login?mode=signIn&oobCode=x']);
    fireEvent.click(screen.getByRole('button', { name: 'Увійти' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Посилання не спрацювало' })).toBeInTheDocument();
    expect(
      screen.getByText('Посилання вже використано або застаріло. Можливо, його відкрила ваша поштова служба. Надішліть нове'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Надіслати ще раз · 0:40' })).toBeDisabled();
    // Let the timer effect start before the clock moves (slow CI runners).
    await act(async () => undefined);
    act(() => vi.advanceTimersByTime(40_000));
    const resend = screen.getByRole('button', { name: 'Надіслати ще раз' });
    expect(resend).toBeEnabled();
    fireEvent.click(resend);
    await waitFor(() => expect(auth.sendSignInLink).toHaveBeenCalledWith('name@example.com'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Перевірте пошту' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('');
  });

  it('A-03a: expired link after 15E: a new link goes to the typed email', async () => {
    auth.isSignInLink.mockReturnValue(true);
    auth.completeLinkSignIn.mockRejectedValue(fbError('auth/expired-action-code'));
    const user = userEvent.setup();
    renderApp(signedOut, ['/login?mode=signIn&oobCode=x']);
    await user.type(await screen.findByLabelText('Пошта'), 'name@example.com');
    await user.click(screen.getByRole('button', { name: 'Увійти' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Посилання не спрацювало' })).toBeInTheDocument();
    // The typed email is known now: a new link can go to it.
    expect(screen.getByRole('button', { name: 'Надіслати ще раз' })).toBeEnabled();
  });

  it('AU-8: Google window closed without signing in → Google error, email kept', async () => {
    renderApp(signedOut, ['/login']);
    fireEvent.change(emailField(), { target: { value: 'name@example.com' } });
    const google = await screen.findByRole('button', { name: 'Google' });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    fireEvent.click(google);
    expect(screen.getByText('Входимо…')).toBeInTheDocument();
    expect(screen.getByText('Завершіть вхід у вікні Google')).toBeInTheDocument();
    expect(emailField()).toBeDisabled();
    expect(screen.getByRole('button', { name: SEND })).toBeDisabled();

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

  it('AU-9: Google library failed to load: note, email sign-in still works', async () => {
    gis.load.mockRejectedValue(new Error('blocked'));
    const user = userEvent.setup();
    renderApp(signedOut, ['/login']);
    expect(await screen.findByTestId('google-note')).toHaveTextContent(
      'Вхід через Google зараз недоступний. Увійдіть поштою',
    );
    await user.type(emailField(), 'name@example.com');
    await user.click(screen.getByRole('button', { name: SEND }));
    expect(auth.sendSignInLink).toHaveBeenCalledWith('name@example.com');
  });

  it('AU-15: signed in but the profile cannot be read: error with «Ще раз», not endless «Входимо…»', () => {
    renderApp(signedIn({ status: 'error' }), ['/login']);
    expect(screen.getByRole('alert')).toHaveTextContent('Не вдалося завантажити профіль');
    expect(screen.getByRole('button', { name: 'Ще раз' })).toBeEnabled();
    expect(screen.queryByText('Входимо…')).not.toBeInTheDocument();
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
    expect(screen.getByText('Вхід потребує інтернету. Підключіться й спробуйте ще раз')).toBeInTheDocument();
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
