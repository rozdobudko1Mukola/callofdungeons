// @vitest-environment-options {"url":"https://callofdungeons.web.app/"}
// The production address: here the statistics are sent (spec/analytics.md), to a fake `fetch`.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Landing } from '../landing/Landing';
import { newPublicSheet } from '../domain/sheet';
import { actions, auth, data, fbError, ready } from '../test/mocks';
import { renderApp, setOnline, signedIn, signedOut } from '../test/session';

type Sent = { api_key: string; event: string; distinct_id: string; properties: Record<string, unknown> };

const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(new Response()));
const bodies = () => fetchMock.mock.calls.map((c) => String((c[1] as RequestInit).body));
const sent = (event?: string) => bodies().map((b) => JSON.parse(b) as Sent).filter((e) => !event || e.event === event);
const button = (name: string | RegExp) => screen.getByRole('button', { name });

let analytics: typeof import('./analytics');
let visibility: DocumentVisibilityState = 'visible';

/** The module keeps the opening in memory; the visit starts with the given address. */
async function open(address = '/') {
  window.history.replaceState(null, '', address);
  analytics = await import('./analytics');
  analytics.resetAnalyticsForTests();
  analytics.startAnalytics();
}
const show = (state: DocumentVisibilityState) => {
  visibility = state;
  document.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(async () => {
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
  visibility = 'visible';
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
  await open();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('sending', () => {
  it('the body, the options of the request, no profile and no place', () => {
    analytics.trackScreen('Вхід');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://eu.i.posthog.com/i/v0/e/');
    expect(init).toMatchObject({ method: 'POST', keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer' });
    expect(sent()).toEqual([
      {
        api_key: 'phc_test',
        event: 'Відкриття',
        distinct_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        properties: {
          версія: 'test',
          екран: 'Вхід',
          пристрій: 'телефон',
          відкрито: 'браузер',
          вхід: 'без входу',
          звідки: 'без мітки',
          $process_person_profile: false,
          $geoip_disable: true,
        },
      },
      expect.objectContaining({ event: 'Екран' }),
    ]);
  });

  it('AN-01: the label is taken and leaves the address, the rest of it stays', async () => {
    await open('/login?utm_source=dnd-ua&hero=mirko#x');
    analytics.trackScreen('Вхід');
    expect(window.location.pathname + window.location.search + window.location.hash).toBe('/login?hero=mirko#x');
    expect(sent().map((e) => e.properties['звідки'])).toEqual(['dnd-ua', 'dnd-ua']);
  });

  it.each([
    ['?utm_source=%3Cscript%3E', 'інше'],
    [`?utm_source=${'a'.repeat(40)}`, 'інше'],
    ['?utm_source=Me@example.com', 'інше'],
    [`?utm_source=${'a'.repeat(30)}`, 'a'.repeat(30)],
    ['?utm_medium=x', 'без мітки'],
    ['', 'без мітки'],
  ])('AN-02: %s → %s', (search, source) => {
    expect(analytics.sourceOf(search)).toBe(source);
  });

  it('AN-05: off: nothing is sent, also after a reload; on again: it is', async () => {
    analytics.setAnalyticsOn(false);
    analytics.trackScreen('Вхід');
    await open('/');
    analytics.track('Бій почато');
    expect(fetchMock).not.toHaveBeenCalled();
    analytics.setAnalyticsOn(true);
    expect(localStorage.length).toBe(0);
    analytics.track('Бій почато');
    expect(sent().map((e) => e.event)).toEqual(['Відкриття', 'Бій почато']);
  });

  it('AN-06, AN-07: a refused or a throwing request is silent and is not repeated', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('blocked'));
    fetchMock.mockImplementationOnce(() => {
      throw new Error('no fetch');
    });
    expect(() => analytics.trackScreen('Вхід')).not.toThrow();
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('AN-08: hidden 31 minutes: a new number and «Відкриття» without the label; 5 minutes: the same', async () => {
    await open('/?utm_source=dnd-ua');
    vi.useFakeTimers({ toFake: ['Date'] });
    analytics.trackScreen('Персонажі');
    const first = sent()[0]!.distinct_id;
    show('hidden');
    vi.setSystemTime(Date.now() + 5 * 60_000);
    show('visible');
    analytics.track('Лист: Гра');
    analytics.track('Лист: Гра');
    expect(sent('Лист: Гра').map((e) => e.distinct_id)).toEqual([first]);
    show('hidden');
    vi.setSystemTime(Date.now() + 31 * 60_000);
    show('visible');
    analytics.track('Лист: Гра');
    const [, again] = sent('Відкриття');
    expect(again!.distinct_id).not.toBe(first);
    expect(again!.properties['звідки']).toBe('без мітки');
    expect(sent('Лист: Гра').at(-1)!.distinct_id).toBe(again!.distinct_id);
  });

  it('AN-12: blocked storage: nothing is sent, nothing breaks', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(analytics.isAnalyticsOn()).toBe(false);
    analytics.trackScreen('Вхід');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('events of the app', () => {
  it('AN-03: landing → sign-in → character: one number', async () => {
    analytics.trackScreen('Лендінг');
    const landing = render(<Landing />);
    fireEvent.click(screen.getByRole('link', { name: 'Увійти й узяти: Ратибор' }));
    fireEvent.click(screen.getAllByRole('link', { name: 'Увійти' })[0]!);
    landing.unmount();
    const { router, setSession } = renderApp(signedOut, ['/login']);
    auth.signInWithPassword.mockResolvedValue(undefined);
    await userEvent.type(screen.getByLabelText('Пошта'), 'taiemna@example.com');
    await userEvent.type(screen.getByLabelText('Пароль'), 'parol-12');
    await userEvent.click(button('Увійти'));
    await waitFor(() => expect(sent('Вхід: вдалося')).toHaveLength(1));
    expect(sent('Вхід: вдалося')[0]!.properties).toMatchObject({ спосіб: 'пошта', вхід: 'з входом' });
    setSession(signedIn());
    await act(() => router.navigate('/characters/new'));
    actions.createCharacter.mockReturnValue({ id: 'c-secret', committed: Promise.resolve() });
    await userEvent.type(screen.getByRole('textbox', { name: /Ім'я/ }), 'Секрет');
    // AN-09: two quick presses.
    fireEvent.click(button('Створити персонажа'));
    fireEvent.click(screen.getByRole('button', { name: /Створ/ }));
    await waitFor(() => expect(sent('Персонажа створено')).toHaveLength(1));
    expect(sent('Лендінг: увійти').map((e) => e.properties['кнопка'])).toEqual(['Увійти й узяти', 'Увійти']);
    expect(new Set(sent().map((e) => e.distinct_id)).size).toBe(1);
    expect(sent('Відкриття')).toHaveLength(1);
    // AN-04: nothing typed, no account and no id in any request.
    expect(bodies().join()).not.toMatch(/Секрет|taiemna|example\.com|parol|c-secret|u1\b|Мукола/);
  });

  it('AN-10: an empty name: the form and the field, no «Персонажа створено»', async () => {
    renderApp(signedIn(), ['/characters/new']);
    await userEvent.click(button('Створити персонажа'));
    expect(sent('Помилка у формі').map((e) => e.properties)).toEqual([
      expect.objectContaining({ форма: 'Новий персонаж', поле: "Ім'я" }),
    ]);
    expect(sent('Персонажа створено')).toEqual([]);
  });

  it('AN-14: the creation is refused: no «Персонажа створено»', async () => {
    actions.createCharacter.mockImplementation(() => ({ id: 'c9', committed: Promise.reject(fbError('permission-denied')) }));
    renderApp(signedIn(), ['/characters/new']);
    await userEvent.type(screen.getByRole('textbox', { name: /Ім'я/ }), 'Секрет');
    await userEvent.click(button('Створити персонажа'));
    await screen.findByText(/Не вдалося створити персонажа/);
    expect(sent('Персонажа створено')).toEqual([]);
  });

  it('AN-04: every screen by its name from the list, no ids of the address', async () => {
    const { paths } = await import('../app/paths');
    const { router } = renderApp(signedIn(), ['/characters']);
    for (const path of Object.values(paths)) {
      if (path === paths.login) continue;
      await act(() => router.navigate(path.replace(/:(\w+)/g, 'taiemne-$1')));
    }
    await act(() => router.navigate('/taiemne/address'));
    const names = sent('Екран').map((e) => e.properties['екран']);
    expect(names).toContain('Лист для читання');
    expect(names).toContain('НПС у бою');
    expect(names.at(-1)).toBe('Не знайдено');
    expect(bodies().join()).not.toMatch(/taiemne/);
  });

  it('a deep link without a session: only «Вхід», not the screen behind it', () => {
    renderApp(signedOut, ['/campaigns/k1']);
    expect(sent('Екран').map((e) => e.properties['екран'])).toEqual(['Вхід']);
  });

  it('AN-04: a sheet with a secret name and block: «Гра», «Збірка», the type of the added block', async () => {
    const pub = newPublicSheet();
    Object.values(pub.tabs.combat!.blocks)[0]!.title = 'Таємниця';
    data.characters['c-secret'] = ready({
      id: 'c-secret',
      ownerUid: 'u1',
      characterCode: 'N4RXK7QM',
      campaignId: null,
      unlinkReason: null,
      name: 'Секрет',
      className: '',
      level: 1,
      race: '',
      summary: {},
      lastChangedAt: null,
      createdAt: null,
    });
    data.publicSheets['c-secret'] = ready(pub);
    data.privateSheets['c-secret'] = { status: 'missing', fromCache: false, pending: false };
    renderApp(signedIn(), ['/characters/c-secret']);
    await userEvent.click(screen.getByRole('button', { name: 'Збірка' }));
    await userEvent.click(screen.getAllByRole('button', { name: /^Додати блок «Ресурс ±»/ })[0]!);
    expect(sent().map((e) => e.event)).toEqual(['Відкриття', 'Екран', 'Лист: Гра', 'Лист: Збірка', 'Лист: блок додано']);
    expect(sent('Лист: блок додано')[0]!.properties['блок']).toBe('Ресурс ±');
    expect(bodies().join()).not.toMatch(/Секрет|Таємниця|c-secret/);
  });

  it('a refused sign-in: the kind of the error, not its text', async () => {
    auth.signInWithPassword.mockRejectedValue(fbError('auth/wrong-password'));
    renderApp(signedOut, ['/login']);
    await userEvent.type(screen.getByLabelText('Пошта'), 'taiemna@example.com');
    await userEvent.type(screen.getByLabelText('Пароль'), 'parol-12');
    await userEvent.click(button('Увійти'));
    await screen.findByRole('alert');
    expect(sent('Вхід: помилка').map((e) => e.properties)).toEqual([
      expect.objectContaining({ спосіб: 'пошта', помилка: 'пошта або пароль не підходять' }),
    ]);
    expect(bodies().join()).not.toMatch(/taiemna|parol|auth\//);
  });

  it('«Щось зламалося» with the screen that crashed', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    data.myCharacters = { status: 'ready', data: null } as never;
    renderApp(signedIn(), ['/characters']);
    expect(sent('Щось зламалося').map((e) => e.properties['екран'])).toEqual(['Персонажі']);
  });

  it('the landing: a demo once, a part once when it is seen', async () => {
    const seen: (() => void)[] = [];
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
          seen.push(() => callback([{ isIntersecting: true }]));
        }
        observe() {}
        disconnect() {}
      },
    );
    render(<Landing />);
    expect(seen).toHaveLength(9);
    for (const see of [...seen, ...seen]) see();
    expect(sent('Лендінг: частина').map((e) => e.properties['частина']).sort()).toEqual(
      ['Вступ', 'Герої', 'Блоки', 'Закляття', 'Бій', 'Істота', 'Нотатки', 'Папір', 'Як почати'].sort(),
    );
    await userEvent.click(button('Наступний хід'));
    await userEvent.click(button('Наступний хід'));
    await userEvent.click(button('Плюс 1 ХП'));
    expect(sent('Лендінг: демо').map((e) => e.properties['демо'])).toEqual(['Бій', 'Герої']);
  });
});

describe('the switch in the profile', () => {
  it('AN-05, AN-15: above «Джерела», on by default, acts at once, also offline', async () => {
    setOnline(false);
    renderApp(signedIn(), ['/profile']);
    const toggle = screen.getByRole('switch', { name: 'Анонімна статистика' });
    expect(toggle).toBeChecked();
    expect(toggle).toHaveAccessibleDescription(
      'Які екрани відкривають і які кнопки натискають. Без імен, пошти й вмісту листів',
    );
    expect(toggle.compareDocumentPosition(button('Джерела')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fetchMock.mockClear();
    await userEvent.click(toggle);
    expect(toggle).not.toBeChecked();
    analytics.track('Бій почато');
    expect(fetchMock).not.toHaveBeenCalled();
    await userEvent.click(toggle);
    expect(toggle).toBeChecked();
    setOnline(true);
  });

  it('AN-13: the choice outlives clearing the device on sign-out', async () => {
    const { forgetDeviceKeys, finishForgetting } = await import('./deviceKeys');
    analytics.setAnalyticsOn(false);
    localStorage.setItem('cod.signedIn', '1');
    forgetDeviceKeys();
    finishForgetting();
    expect(localStorage.getItem('cod.signedIn')).toBeNull();
    expect(analytics.isAnalyticsOn()).toBe(false);
  });
});
