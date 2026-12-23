import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { makeBackup } from '../../domain/backup';
import { newPublicSheet } from '../../domain/sheet';
import { actions, data, fbError, ready } from '../../test/mocks';
import { renderApp, setOnline, signedIn } from '../../test/session';

const meta = { name: 'Арін', className: 'Паладин', level: 3, race: 'людина' };
const savedAt = new Date(2026, 11, 12, 21, 40);

function backup(edit?: (f: any) => void): string {
  const f = JSON.parse(JSON.stringify(makeBackup(meta, newPublicSheet(), null, savedAt)));
  edit?.(f);
  return JSON.stringify(f);
}

async function choose(text: string, name = 'arin-2026-12-12.json') {
  const file = new File([text], name, { type: 'application/json' });
  await act(async () => {
    fireEvent.change(screen.getByTestId('restore-file'), { target: { files: [file] } });
  });
}

const dialog = () => screen.getByRole('dialog', { name: 'Створити персонажа з копії?' });

describe('24 «Відновити з файлу»', () => {
  it('RES-1: start: ← «До персонажів», explanation, «Обрати файл .json»', () => {
    renderApp(signedIn(), ['/characters/restore']);
    expect(screen.getByRole('heading', { level: 1, name: 'Відновити з файлу' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'До персонажів' })).toHaveAttribute('href', '/characters');
    expect(screen.getByText(/Оберіть копію листа \(\.json\)/)).toBeInTheDocument();
    expect(screen.getByText('нового персонажа')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Обрати файл .json' })).toBeEnabled();
  });

  it('RES-2: a good file: file card, confirmation with name, class, race and the copy date', async () => {
    renderApp(signedIn(), ['/characters/restore']);
    await choose(backup());
    expect(screen.getByText('arin-2026-12-12.json')).toBeInTheDocument();
    const d = dialog();
    expect(within(d).getByText('Арін')).toBeInTheDocument();
    expect(within(d).getByText('Паладин рів. 3 · людина · копія від 12.12.2026, 21:40')).toBeInTheDocument();
    expect(within(d).getByText("З'явиться новий персонаж з новим кодом, без кампанії")).toBeInTheDocument();
    expect(within(d).getByText('Щоб грати ним у кампанії, скажіть майстру новий код')).toBeInTheDocument();
    expect(within(d).getByText('Наявні персонажі не зміняться')).toBeInTheDocument();
    expect(actions.createCharacter).not.toHaveBeenCalled();
  });

  it('SAV-03 (269): a copy from 0.9 with 18 skills / restore / the list from the file, no saving throws added', async () => {
    actions.createCharacter.mockReturnValue({ id: 'c9', code: 'N4RXK7QM', committed: Promise.resolve() });
    renderApp(signedIn(), ['/characters/restore']);
    let list: { title: string; data: { items: { name: string }[] } } | null = null;
    await choose(
      backup((f) => {
        const block = Object.values(f.public.tabs.skills.blocks)[0] as NonNullable<typeof list>;
        block.title = 'Навички';
        block.data.items = block.data.items.filter((i) => !i.name.startsWith('РЯТУНОК') && i.name !== 'СТА');
        list = block;
      }),
    );
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Створити' }));
    const written = vi.mocked(actions.createCharacter).mock.lastCall as unknown[];
    expect(list!.data.items).toHaveLength(23);
    expect(JSON.stringify(written)).toContain(JSON.stringify(list!.data));
    expect(JSON.stringify(written)).not.toContain('РЯТУНОК');
  });

  it('RES-3: a broken file: error, «Обрати інший файл», nothing created', async () => {
    renderApp(signedIn(), ['/characters/restore']);
    await choose(backup((f) => delete f.public.system.ac));
    expect(screen.getByRole('alert')).toHaveTextContent('Файл пошкоджено або створено не цим застосунком. Персонажа не створено.');
    expect(screen.getByRole('button', { name: 'Обрати інший файл' })).toBeEnabled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await choose('{"hello":1}', 'notes.json');
    expect(screen.getByText('notes.json')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Файл пошкоджено');
    expect(actions.createCharacter).not.toHaveBeenCalled();
  });

  it('RES-4: a copy from a newer version: its own message', async () => {
    renderApp(signedIn(), ['/characters/restore']);
    await choose(backup((f) => (f.formatVersion = 9)));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Копію створено новішою версією застосунку. Оновіть застосунок і спробуйте знову. Персонажа не створено.',
    );
  });

  it('RES-5: «Скасувати» creates nothing; the file can be chosen again', async () => {
    renderApp(signedIn(), ['/characters/restore']);
    await choose(backup());
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Скасувати' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('arin-2026-12-12.json')).toBeInTheDocument();
    await choose(backup());
    expect(dialog()).toBeInTheDocument();
    expect(actions.createCharacter).not.toHaveBeenCalled();
  });

  it('RES-6: «Створити»: one batch with the sheet from the file, then «Персонажі» with the toast', async () => {
    actions.createCharacter.mockReturnValue({ id: 'c9', code: 'N4RXK7QM', committed: Promise.resolve() });
    data.myCharacters = ready([]);
    const { router } = renderApp(signedIn(), ['/characters', '/characters/restore']);
    await choose(backup((f) => delete f.public.system.conditions));
    const create = within(dialog()).getByRole('button', { name: 'Створити' });
    await userEvent.dblClick(create);
    expect(actions.createCharacter).toHaveBeenCalledTimes(1);
    const input = actions.createCharacter.mock.calls[0]![0];
    expect(input).toMatchObject({ uid: 'u1', ownerDisplayName: 'Мукола', meta, privateSheet: null });
    expect(input.publicSheet.system.conditions.data).toEqual({ items: [], exhaustion: 0 });
    expect(await screen.findByRole('status')).toHaveTextContent('Персонажа створено з копії. Новий код у меню листа ≡');
    expect(router.state.location.pathname).toBe('/characters');
    // The toast is not shown again after going back and forth.
    expect(router.state.location.state).toBeNull();
  });

  it('RES-7: the toast goes away by itself after 3 s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      data.myCharacters = ready([]);
      renderApp(signedIn(), [{ pathname: '/characters', state: { restored: true } }]);
      expect(screen.getByText('Персонажа створено з копії. Новий код у меню листа ≡')).toBeInTheDocument();
      await act(async () => {
        vi.advanceTimersByTime(3_100);
      });
      expect(screen.queryByText('Персонажа створено з копії. Новий код у меню листа ≡')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('RES-8: refused by the server online: error in the confirmation, retry possible', async () => {
    actions.createCharacter.mockImplementation(() => ({ id: 'c9', code: 'X', committed: Promise.reject(fbError('permission-denied')) }));
    renderApp(signedIn(), ['/characters/restore']);
    await choose(backup());
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Створити' }));
    expect(await within(dialog()).findByText(/Не вдалося створити персонажа/)).toBeInTheDocument();
    expect(within(dialog()).getByRole('button', { name: 'Спробувати ще раз' })).toBeEnabled();
  });

  it('RES-9: offline: no state of its own, the character is created at once', async () => {
    setOnline(false);
    actions.createCharacter.mockReturnValue({ id: 'c9', code: 'X', committed: new Promise(() => {}) });
    data.myCharacters = ready([]);
    const { router } = renderApp(signedIn(), ['/characters/restore']);
    expect(screen.queryByText(/Немає мережі/)).not.toBeInTheDocument();
    await choose(backup());
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Створити' }));
    expect(router.state.location.pathname).toBe('/characters');
    expect(actions.createCharacter).toHaveBeenCalledTimes(1);
  });
});
