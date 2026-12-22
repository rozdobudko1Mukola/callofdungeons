import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '../../app/ErrorBoundary';
import { data, fbError, reload } from '../../test/mocks';
import { renderApp, setViewport, signedIn } from '../../test/session';
import { CRASH_AGAIN_MS } from './crashMark';

const HINT = /^Знову не вийшло\?/;
const heading = () => screen.getByRole('heading', { level: 1, name: 'Щось зламалося' });

/** A list state the screen cannot read: it throws while rendering. */
const breakCharacters = () => {
  data.myCharacters = { status: 'ready', data: null };
};

beforeEach(() => {
  sessionStorage.clear();
  // React writes the caught error to the console: expected here.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('«Щось зламалося» (0.5)', () => {
  it('CR-01: a screen that throws shows the message, focus on the heading, the error in the console', () => {
    breakCharacters();
    renderApp(signedIn(), ['/characters']);
    expect(heading()).toHaveFocus();
    expect(screen.getByText(/^Це помилка застосунку, не ваша\./)).toBeInTheDocument();
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
    expect(console.error).toHaveBeenCalled();
  });

  it('CR-02: «Перезавантажити» reloads the same address once and says so', async () => {
    breakCharacters();
    renderApp(signedIn(), ['/characters']);
    await userEvent.click(screen.getByRole('button', { name: 'Перезавантажити' }));
    await userEvent.click(screen.getByRole('button', { name: 'Перезавантажуємо…' }));
    expect(reload.reloadPage).toHaveBeenCalledTimes(1);
  });

  it('CR-03: the same address crashing right after the reload shows the second hint; much later it does not', async () => {
    breakCharacters();
    const first = renderApp(signedIn(), ['/characters']);
    await userEvent.click(screen.getByRole('button', { name: 'Перезавантажити' }));
    first.unmount();
    const second = renderApp(signedIn(), ['/characters']);
    expect(screen.getByRole('status')).toHaveTextContent(HINT);
    second.unmount();
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + CRASH_AGAIN_MS + 1);
    renderApp(signedIn(), ['/characters']);
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
  });

  it('CR-04: «На головний екран» opens «Персонажі» with a full load', async () => {
    breakCharacters();
    renderApp(signedIn(), ['/characters']);
    await userEvent.click(screen.getByRole('button', { name: 'На головний екран' }));
    expect(reload.openPage).toHaveBeenCalledWith('/characters');
  });

  it('CR-07: a network or server error keeps the usual state', () => {
    data.myCharacters = { status: 'error', error: fbError('unavailable') };
    renderApp(signedIn(), ['/characters']);
    expect(screen.queryByText('Щось зламалося')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Персонажі' })).toBeInTheDocument();
  });

  it('CR-08: an error outside the router is caught too', () => {
    const Broken = () => {
      throw new Error('layout');
    };
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    );
    expect(heading()).toBeInTheDocument();
  });

  it('CR-10: blocked storage — the screen and the reload work, only without the second hint', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const Broken = () => {
      throw new Error('screen');
    };
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    );
    expect(heading()).toBeInTheDocument();
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Перезавантажити' }));
    expect(reload.reloadPage).toHaveBeenCalled();
  });

  it('CR-11: the same screen on a desktop', () => {
    setViewport(1280, { hover: true });
    breakCharacters();
    renderApp(signedIn(), ['/characters']);
    expect(heading()).toBeInTheDocument();
  });
});
