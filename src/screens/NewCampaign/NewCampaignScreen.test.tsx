import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { readPending } from '../../data/syncFailures';
import { actions, fbError } from '../../test/mocks';
import { renderApp, setOnline, signedIn } from '../../test/session';

function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const submit = () => userEvent.click(screen.getByRole('button', { name: /Створити кампанію|Спробувати ще раз/ }));
const field = () => screen.getByRole('textbox', { name: /Назва/ });

describe('20 «Нова кампанія»', () => {
  it('NC-1: empty or only spaces: error under the field, focus, no write', async () => {
    renderApp(signedIn(), ['/campaigns/new']);
    await submit();
    expect(screen.getByText('Введіть назву кампанії')).toBeInTheDocument();
    expect(field()).toHaveFocus();
    await userEvent.type(field(), '   ');
    await submit();
    expect(actions.createCampaign).not.toHaveBeenCalled();
  });

  it('NC-2: online: «Створюємо…», trimmed name, then the empty dashboard', async () => {
    const d = deferred();
    actions.createCampaign.mockReturnValue({ id: 'k9', committed: d.promise });
    const { router } = renderApp(signedIn(), ['/campaigns/new']);
    await userEvent.type(field(), '  Загублені копальні  ');
    await submit();
    expect(actions.createCampaign).toHaveBeenCalledWith({ uid: 'u1', displayName: 'Мукола', name: 'Загублені копальні', examples: true });
    expect(screen.getByRole('button', { name: 'Створюємо…' })).toBeDisabled();
    expect(readPending()).toEqual([{ uid: 'u1', kind: 'campaign', path: 'campaigns/k9', name: 'Загублені копальні' }]);
    d.resolve();
    await screen.findByRole('navigation', { name: 'Меню кампанії' });
    expect(router.state.location.pathname).toBe('/campaigns/k9');
    expect(readPending()).toEqual([]);
  });

  it('NC-3: refused by the server: strip, name kept, «Спробувати ще раз»', async () => {
    actions.createCampaign.mockImplementation(() => ({ id: 'k9', committed: Promise.reject(fbError('permission-denied')) }));
    renderApp(signedIn(), ['/campaigns/new']);
    await userEvent.type(field(), 'Копальні');
    await submit();
    expect(await screen.findByText('Не вдалося створити кампанію.')).toBeInTheDocument();
    expect(screen.getByText('Назву збережено, спробуйте ще раз')).toBeInTheDocument();
    expect(field()).toHaveValue('Копальні');
    expect(screen.getByRole('button', { name: 'Спробувати ще раз' })).toBeEnabled();
  });

  it('NC-4: offline: strip, button active, the dashboard opens at once', async () => {
    setOnline(false);
    actions.createCampaign.mockReturnValue({ id: 'k9', committed: new Promise(() => {}) });
    const { router } = renderApp(signedIn(), ['/campaigns/new']);
    expect(screen.getByText("Кампанію збережемо на пристрої й синхронізуємо, коли з'явиться інтернет")).toBeInTheDocument();
    await userEvent.type(field(), 'Копальні');
    await submit();
    await screen.findByRole('navigation', { name: 'Меню кампанії' });
    expect(router.state.location.pathname).toBe('/campaigns/k9');
    expect(readPending()).toHaveLength(1);
  });

  it('NC-5: a 61st character cannot be typed; counter near the limit', async () => {
    renderApp(signedIn(), ['/campaigns/new']);
    await userEvent.type(field(), 'К'.repeat(62));
    expect(field()).toHaveValue('К'.repeat(60));
    expect(screen.getByText('60 / 60')).toBeInTheDocument();
  });

  it('NC-6: double tap creates once', async () => {
    actions.createCampaign.mockReturnValue({ id: 'k9', committed: new Promise(() => {}) });
    renderApp(signedIn(), ['/campaigns/new']);
    await userEvent.type(field(), 'Копальні');
    await userEvent.dblClick(screen.getByRole('button', { name: 'Створити кампанію' }));
    expect(actions.createCampaign).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['added before', { status: 'ready', profile: { displayName: 'М', email: 'm@example.com', examplesAdded: true } }],
    ['profile not on this device', { status: 'unknown' }],
  ] as const)('EX-02, EX-03 / examples %s / create / the campaign only', async (_, profile) => {
    actions.createCampaign.mockReturnValue({ id: 'k9', committed: new Promise(() => {}) });
    renderApp(signedIn(profile), ['/campaigns/new']);
    await userEvent.type(field(), 'Копальні');
    await submit();
    expect(actions.createCampaign).toHaveBeenCalledWith(expect.objectContaining({ examples: false }));
  });

  it('NC-7: ✕ «Закрити» returns to «Кампанії»', async () => {
    const { router } = renderApp(signedIn(), ['/campaigns/new']);
    await userEvent.click(screen.getByRole('link', { name: 'Закрити' }));
    expect(router.state.location.pathname).toBe('/campaigns');
  });
});
