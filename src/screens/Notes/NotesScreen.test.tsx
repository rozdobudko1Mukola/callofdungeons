import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseNote, type Note } from '../../domain/notes';
import { actions, data, fbError, push, ready } from '../../test/mocks';
import { renderApp, setOnline, setViewport, signedIn } from '../../test/session';

const NOW = new Date(2026, 11, 22, 12, 4);
const at = (day: number, hour = 10) => new Date(2026, 11, day, hour, 0);
const make = (id: string, name: string, day: number, more: Record<string, unknown> = {}) =>
  parseNote(id, { name, text: `Текст ${id}`, pinned: false, createdAt: at(1), updatedAt: at(day), ...more });
let store: Note[] = [];
const show = (list: Note[], meta = {}) => {
  store = list;
  data.notes.k1 = ready(list, meta);
};
const snapshot = (list: Note[]) =>
  act(() => {
    show(list);
    push();
  });
/** The device answers every write at once, as Firestore does. */
const echo = () => {
  const put = (list: Note[]) => {
    show(list);
    push();
  };
  actions.createNote.mockImplementation((_c, id, v) => {
    put([...store, parseNote(id, { ...v, pinned: false, createdAt: NOW, updatedAt: NOW })]);
    return Promise.resolve();
  });
  actions.updateNote.mockImplementation((_c, id, v) => {
    put(store.map((n) => (n.id === id ? { ...n, ...v, updatedAt: new Date() } : n)));
    return Promise.resolve();
  });
  actions.pinNote.mockImplementation((_c, id, pinned) => {
    put(store.map((n) => (n.id === id ? { ...n, pinned } : n)));
    return Promise.resolve();
  });
  actions.deleteNote.mockImplementation((_c, id) => {
    put(store.filter((n) => n.id !== id));
    return Promise.resolve();
  });
  actions.restoreNote.mockImplementation((_c, n) => {
    put([...store, n]);
    return Promise.resolve();
  });
};

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true, now: NOW });
  data.campaigns.k1 = ready({ id: 'k1', name: 'Копальні', masterUid: 'u1', settings: { conditions: [] }, createdAt: at(1) });
  data.combats.k1 = { status: 'missing', fromCache: false, pending: false };
  show([make('bar', 'Барон', 20), make('s5', 'Сесія 5', 21), make('nn', '', 19)]);
  echo();
});
afterEach(() => vi.useRealTimers());

const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
const open = (path = '') => renderApp(signedIn(), [`/campaigns/k1/notes${path}`]);
const rows = () => within(screen.getByRole('list', { name: 'Нотатки' })).queryAllByRole('link').map((r) => r.textContent);
const row = (name: RegExp) => within(screen.getByRole('list', { name: 'Нотатки' })).getByRole('link', { name });
const nameField = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'НАЗВА' });
const textField = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'ТЕКСТ' });
const addButton = () => screen.getByRole('button', { name: 'Нотатка' });
const pause = () => act(() => vi.advanceTimersByTimeAsync(800));
const path = (r: ReturnType<typeof open>) => r.router.state.location.pathname;

describe('«Нотатки»: list', () => {
  it('rows: name or creation date, «Змінено …», the last changed first; the header and the menu item', () => {
    open();
    expect(rows()).toEqual(['Сесія 5 Змінено вчора, 10:00', 'Барон Змінено 20 грудня', '1 грудня Змінено 19 грудня']);
    expect(screen.getByText('Копальні · 3 нотатки')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Меню кампанії' });
    expect(within(nav).getByRole('link', { name: 'Нотатки' })).toHaveAttribute('aria-current', 'page');
  });

  it('NT-04, NT-23: pin from ⋯: first, the date does not change, read as pinned; the focus is back on ⋯', async () => {
    const u = user();
    open();
    await u.click(screen.getByRole('button', { name: 'Дії: 1 грудня' }));
    expect(screen.getByRole('dialog', { name: '1 грудня' })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Закріпити' }));
    expect(actions.pinNote).toHaveBeenCalledWith('k1', 'nn', true);
    expect(rows()[0]).toBe('1 грудня Змінено 19 грудня закріплено');
    expect(screen.getByRole('button', { name: 'Дії: 1 грудня' })).toHaveFocus();
    await u.click(screen.getByRole('button', { name: 'Дії: 1 грудня' }));
    await u.click(screen.getByRole('button', { name: 'Відкріпити' }));
    expect(rows()[2]).toBe('1 грудня Змінено 19 грудня');
  });

  it('NT-05, NT-06: search by the name only; nothing found and back', async () => {
    const u = user();
    open();
    await u.type(screen.getByRole('textbox', { name: 'Пошук за назвою' }), '  бАР ');
    expect(rows()).toHaveLength(1);
    await u.clear(screen.getByRole('textbox', { name: 'Пошук за назвою' }));
    await u.type(screen.getByRole('textbox', { name: 'Пошук за назвою' }), 'Текст');
    expect(screen.getByText('Шукаємо лише в назвах, не в тексті нотаток.')).toBeInTheDocument();
    await u.click(screen.getAllByRole('button', { name: 'Очистити пошук' }).at(-1)!);
    expect(rows()).toHaveLength(3);
  });

  it('NT-07, NT-08: deleted at once; «Повернути» gives the same note back; the toast goes after 5 s', async () => {
    const u = user();
    const pinned = make('bar', 'Барон', 20, { pinned: true });
    show([pinned, make('s5', 'Сесія 5', 21)]);
    open();
    await u.click(screen.getByRole('button', { name: 'Дії: Барон' }));
    await u.click(screen.getByRole('button', { name: 'Видалити' }));
    expect(actions.deleteNote).toHaveBeenCalledWith('k1', 'bar');
    expect(rows()).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Дії: Сесія 5' })).toHaveFocus();
    await u.click(screen.getByRole('button', { name: 'Повернути' }));
    expect(actions.restoreNote).toHaveBeenCalledWith('k1', pinned);
    expect(rows()[0]).toBe('Барон Змінено 20 грудня закріплено');
    await u.click(screen.getByRole('button', { name: 'Дії: Барон' }));
    await u.click(screen.getByRole('button', { name: 'Видалити' }));
    await act(() => vi.advanceTimersByTimeAsync(5_000));
    expect(screen.queryByRole('button', { name: 'Повернути' })).toBeNull();
  });

  it('NT-10: 200 notes: «+ Нотатка» off with the reason; delete and «Повернути» give 200 again', async () => {
    const u = user();
    show(Array.from({ length: 200 }, (_, i) => make(`n${i}`, `Н ${i}`, 1 + (i % 20))));
    open();
    expect(addButton()).toBeDisabled();
    expect(addButton()).toHaveAccessibleDescription('Не більше 200 нотаток');
    await u.click(screen.getByRole('button', { name: 'Дії: Н 7' }));
    await u.click(screen.getByRole('button', { name: 'Видалити' }));
    expect(addButton()).toBeEnabled();
    await u.click(screen.getByRole('button', { name: 'Повернути' }));
    expect(store).toHaveLength(200);
    expect(addButton()).toBeDisabled();
  });

  it('states: loading, empty, error with «До гравців», offline', async () => {
    const u = user();
    data.notes.k1 = { status: 'loading' };
    const view = open();
    expect(screen.getByText('Завантажуємо нотатки')).toBeInTheDocument();
    snapshot([]);
    expect(screen.getByRole('heading', { name: 'Нотаток ще немає' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Нотатка' })).toHaveLength(1);
    act(() => setOnline(false));
    expect(screen.getByText(/Нотатки зберігаються на пристрої й надішлються/)).toBeInTheDocument();
    view.unmount();

    localStorage.clear();
    data.notes.k1 = { status: 'error', error: fbError('unavailable') };
    act(() => setOnline(true));
    const again = open();
    expect(screen.getByRole('alert')).toHaveTextContent('Не вдалося завантажити нотатки');
    await u.click(screen.getByRole('button', { name: 'До гравців' }));
    expect(path(again)).toBe('/campaigns/k1');
  });

  it('offline: a campaign made here and not sent yet opens empty, another never loaded one asks for the network', () => {
    act(() => setOnline(false));
    show([], { fromCache: true });
    const view = open();
    expect(screen.getByRole('alert')).toHaveTextContent('Не вдалося завантажити нотатки');
    view.unmount();
    data.campaigns.k1 = ready({ id: 'k1', name: 'Копальні', masterUid: 'u1', settings: { conditions: [] }, createdAt: null }, { fromCache: true, pending: true });
    open();
    expect(screen.getByRole('heading', { name: 'Нотаток ще немає' })).toBeInTheDocument();
  });
});

describe('«Нотатка»: autosave', () => {
  it('NT-01, NT-30, NT-31, NT-38: new note: no cursor, focus on the heading, no bottom menu; written with the first character; the search is cleared', async () => {
    const u = user();
    const view = open();
    await u.type(screen.getByRole('textbox', { name: 'Пошук за назвою' }), 'бар');
    await u.click(addButton());
    expect(screen.getByRole('heading', { name: 'Нотатка' })).toHaveFocus();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.getByText('Зберігається автоматично')).toBeInTheDocument();
    expect(screen.getByText('Без назви у списку буде дата: 22 грудня')).toBeInTheDocument();
    expect(nameField()).toHaveAttribute('placeholder', '22 грудня');
    await u.click(nameField());
    await u.keyboard('С');
    expect(actions.createNote).toHaveBeenCalledWith('k1', 'new1', { name: 'С', text: '' });
    await u.keyboard('есія 6{Enter}');
    expect(textField()).toHaveFocus();
    await u.keyboard('Міст');
    expect(screen.getByText('Зберігаємо…')).toBeInTheDocument();
    await pause();
    expect(screen.getByText('Збережено')).toBeInTheDocument();
    expect(actions.createNote).toHaveBeenCalledTimes(1);
    expect(actions.updateNote.mock.calls).toEqual([
      ['k1', 'new1', { name: 'Сесія 6' }],
      ['k1', 'new1', { text: 'Міст' }],
    ]);
    await u.click(screen.getByRole('link', { name: 'До нотаток' }));
    expect(path(view)).toBe('/campaigns/k1/notes');
    expect(rows()).toHaveLength(4);
    expect(rows()[0]).toBe('Сесія 6 Змінено сьогодні, 12:04');
    expect(screen.getByRole('textbox', { name: 'Пошук за назвою' })).toHaveValue('');
  });

  it('NT-02, NT-37: nothing or only spaces: nothing is written', async () => {
    const u = user();
    open();
    await u.click(addButton());
    await u.type(nameField(), '   ');
    await u.type(textField(), '  {Enter} ');
    await pause();
    await u.click(screen.getByRole('link', { name: 'До нотаток' }));
    expect(actions.createNote).not.toHaveBeenCalled();
    expect(rows()).toHaveLength(3);
  });

  it('NT-03, NT-15: only a text, then everything cleared: the note stays with its date', async () => {
    const u = user();
    open('/bar');
    await u.clear(nameField());
    await u.clear(textField());
    await u.click(screen.getByRole('link', { name: 'До нотаток' }));
    expect(store.find((n) => n.id === 'bar')).toMatchObject({ name: '', text: '' });
    expect(rows()[0]).toBe('1 грудня Змінено сьогодні, 12:04');
  });

  it('NT-36, NT-37: «Барон » is written trimmed, the space stays while typing and goes on leaving the field', async () => {
    const u = user();
    open('/s5');
    await u.clear(nameField());
    await u.type(nameField(), 'Барон ');
    await pause();
    expect(actions.updateNote).toHaveBeenLastCalledWith('k1', 's5', { name: 'Барон' });
    expect(nameField()).toHaveValue('Барон ');
    await u.keyboard('фон Штрад ');
    await pause();
    expect(nameField()).toHaveValue('Барон фон Штрад ');
    await u.click(textField());
    expect(nameField()).toHaveValue('Барон фон Штрад');
    expect(store.find((n) => n.id === 's5')!.name).toBe('Барон фон Штрад');
  });

  it('NT-09, NT-33: limits and counters', async () => {
    const u = user();
    show([make('a', 'н'.repeat(49), 20, { text: 'т'.repeat(9_499) })]);
    open('/a');
    expect(screen.queryByText(/\/ 60/)).toBeNull();
    await u.click(nameField());
    await u.keyboard('н');
    expect(screen.getByText('50 / 60')).toBeInTheDocument();
    await u.paste('п'.repeat(11));
    expect(nameField().value).toHaveLength(60);
    expect(screen.queryByText(/000$/)).toBeNull();
    await u.click(textField());
    await u.paste('т');
    expect(screen.getByText(/^9\s500 \/ 10\s000$/)).toBeInTheDocument();
    fireEvent.change(textField(), { target: { value: 'т'.repeat(10_001) } });
    expect(textField().value).toHaveLength(10_000);
  });

  it('NT-14: hiding the app saves at once', async () => {
    const u = user();
    open('/bar');
    await u.type(textField(), '!');
    expect(actions.updateNote).not.toHaveBeenCalled();
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    fireEvent(document, new Event('visibilitychange'));
    hidden.mockRestore();
    expect(actions.updateNote).toHaveBeenCalledWith('k1', 'bar', { text: 'Текст bar!' });
  });

  it('NT-32: online waits for the server, offline tells about the device', async () => {
    const u = user();
    open('/bar');
    let accept = () => {};
    actions.updateNote.mockImplementation(() => new Promise<void>((r) => (accept = r)));
    await u.type(textField(), 'а');
    await pause();
    expect(screen.getByText('Зберігаємо…')).toBeInTheDocument();
    await act(async () => accept());
    expect(screen.getByText('Збережено')).toBeInTheDocument();
    act(() => setOnline(false));
    await u.type(textField(), 'б');
    expect(screen.getByText('Зберігаємо…')).toBeInTheDocument();
    await pause();
    expect(screen.getByText('Збережено на пристрої')).toBeInTheDocument();
  });

  it('241: another device: the field without the cursor changes, the one with it waits until it is left, a typed one wins', async () => {
    const u = user();
    open('/bar');
    await u.click(nameField());
    snapshot(store.map((n) => (n.id === 'bar' ? { ...n, name: 'Граф', text: 'Новий' } : n)));
    expect(nameField()).toHaveValue('Барон');
    expect(textField()).toHaveValue('Новий');
    await u.click(textField());
    expect(nameField()).toHaveValue('Граф');
    expect(actions.updateNote).not.toHaveBeenCalled();
    await u.keyboard('!');
    snapshot(store.map((n) => (n.id === 'bar' ? { ...n, text: 'Чужий' } : n)));
    await pause();
    expect(textField()).toHaveValue('Новий!');
    expect(actions.updateNote).toHaveBeenLastCalledWith('k1', 'bar', { text: 'Новий!' });
  });

  it('NT-13: deleted on another device while typing: the message, nothing is created again', async () => {
    const u = user();
    const view = open('/bar');
    await u.type(textField(), 'ще');
    actions.updateNote.mockRejectedValue(fbError('not-found'));
    snapshot(store.filter((n) => n.id !== 'bar'));
    expect(screen.getByRole('alert')).toHaveTextContent('Цієї нотатки вже немає');
    await pause();
    expect(actions.createNote).not.toHaveBeenCalled();
    expect(actions.restoreNote).not.toHaveBeenCalled();
    expect(screen.queryByText(/Не вдалося зберегти/)).toBeNull();
    await u.click(screen.getByRole('button', { name: 'До нотаток' }));
    expect(path(view)).toBe('/campaigns/k1/notes');
  });

  it('a refused change stays in the field, is told and goes with the next save', async () => {
    const u = user();
    open('/bar');
    actions.updateNote.mockImplementationOnce(() => Promise.reject(fbError('permission-denied')));
    await u.type(textField(), '1');
    await pause();
    expect(screen.getByRole('alert')).toHaveTextContent('Не вдалося зберегти зміну.');
    expect(textField()).toHaveValue('Текст bar1');
    await u.type(textField(), '2');
    await pause();
    expect(actions.updateNote).toHaveBeenLastCalledWith('k1', 'bar', { text: 'Текст bar12' });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a refused new note keeps what is typed', async () => {
    const u = user();
    show([]);
    actions.createNote.mockImplementationOnce(() => Promise.reject(fbError('permission-denied')));
    open();
    await u.click(addButton());
    await u.type(textField(), 'а');
    expect(screen.getByRole('alert')).toHaveTextContent('Не вдалося зберегти зміну.');
    await u.type(textField(), 'б');
    expect(store).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(textField()).toHaveValue('аб');
  });
});

describe('side by side, from 1024 px (231)', () => {
  beforeEach(() => setViewport(1280));

  it('NT-24: nothing chosen; a row opens on the right and is current', async () => {
    const u = user();
    open();
    expect(screen.getByText('Виберіть нотатку зі списку')).toBeInTheDocument();
    await u.click(row(/^Барон/));
    expect(nameField()).toHaveValue('Барон');
    expect(row(/^Барон/)).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('navigation', { name: 'Меню кампанії' })).toBeInTheDocument();
  });

  it('NT-25: the row rises while typing, the cursor stays in the text', async () => {
    const u = user();
    open('/bar');
    await u.type(textField(), ' раз');
    await pause();
    expect(rows()[0]).toMatch(/^Барон/);
    expect(textField()).toHaveFocus();
    await u.keyboard(' два');
    expect(textField()).toHaveValue('Текст bar раз два');
  });

  it('NT-26: the open note is deleted and returned with what was just typed; it opens again', async () => {
    const u = user();
    const view = open('/bar');
    await u.type(textField(), '!');
    await u.click(screen.getByRole('button', { name: 'Дії: Барон' }));
    await u.click(screen.getByRole('button', { name: 'Видалити' }));
    expect(screen.getByText('Виберіть нотатку зі списку')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Повернути' }));
    expect(path(view)).toBe('/campaigns/k1/notes/bar');
    expect(textField()).toHaveValue('Текст bar!');
  });

  it('NT-27: another note opened meanwhile stays open', async () => {
    const u = user();
    const view = open('/bar');
    await u.click(screen.getByRole('button', { name: 'Дії: Барон' }));
    await u.click(screen.getByRole('button', { name: 'Видалити' }));
    await u.click(row(/^Сесія 5/));
    await u.click(screen.getByRole('button', { name: 'Повернути' }));
    expect(path(view)).toBe('/campaigns/k1/notes/s5');
    expect(rows()).toHaveLength(3);
  });

  it('NT-28: turning the tablet keeps the same field, its cursor and the text', async () => {
    const u = user();
    open('/bar');
    await u.type(textField(), ' ще');
    const input = textField();
    act(() => setViewport(800));
    expect(textField()).toBe(input);
    expect(input).toHaveFocus();
    act(() => setViewport(1280));
    expect(textField()).toBe(input);
    expect(input).toHaveValue('Текст bar ще');
  });

  it('NT-35: deleted elsewhere: the message on the right, the list stays, «Гаразд» → nothing chosen', async () => {
    const u = user();
    open('/bar');
    snapshot(store.filter((n) => n.id !== 'bar'));
    expect(rows()).toHaveLength(2);
    await u.click(screen.getByRole('button', { name: 'Гаразд' }));
    expect(screen.getByText('Виберіть нотатку зі списку')).toBeInTheDocument();
  });
});

it('NT-29: portrait tablet: separate screens, the bottom menu on both, the menu ⋯ by the button', async () => {
  const u = user();
  setViewport(768);
  open();
  await u.click(screen.getByRole('button', { name: 'Дії: Барон' }));
  expect(screen.getByRole('dialog', { name: 'Барон' })).toBeInTheDocument();
  await u.keyboard('{Escape}');
  await u.click(row(/^Барон/));
  expect(screen.queryByRole('list', { name: 'Нотатки' })).toBeNull();
  expect(screen.getByRole('navigation', { name: 'Меню кампанії' })).toBeInTheDocument();
});
