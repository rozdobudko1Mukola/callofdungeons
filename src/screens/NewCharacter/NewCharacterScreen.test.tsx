import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { actions, fbError } from '../../test/mocks';
import { renderApp, setOnline, signedIn } from '../../test/session';

const submit = () => userEvent.click(screen.getByRole('button', { name: /Створити персонажа|Спробувати ще раз/ }));
const box = (name: RegExp) => screen.getByRole('textbox', { name });

describe('21 «Новий персонаж»', () => {
  it('NCH-1: only the name is required; empty level gives 1; edge spaces trimmed', async () => {
    actions.createCharacter.mockReturnValue({ id: 'c9', code: 'N4RXK7QM', committed: Promise.resolve() });
    const { router } = renderApp(signedIn(), ['/characters/new']);
    await submit();
    expect(screen.getByText("Введіть ім'я персонажа")).toBeInTheDocument();
    expect(box(/Ім'я/)).toHaveFocus();
    await userEvent.type(box(/Ім'я/), '  Арін  ');
    await userEvent.type(box(/Клас/), ' Паладин ');
    await submit();
    expect(actions.createCharacter).toHaveBeenCalledWith({
      uid: 'u1',
      ownerDisplayName: 'Мукола',
      meta: { name: 'Арін', className: 'Паладин', level: 1, race: '' },
    });
    await screen.findByRole('heading', { level: 1, name: 'Лист персонажа' });
    expect(router.state.location.pathname).toBe('/characters/c9');
    expect(router.state.location.state).toEqual({ mode: 'build' });
  });

  it.each([
    ['-1', 'Рівень від 1 до 20'],
    ['0', 'Рівень від 1 до 20'],
    ['21', 'Рівень від 1 до 20'],
    ['2.5', 'Введіть ціле число'],
  ])('NCH-2: level %s is refused with «%s», focus on level, other input kept', async (level, message) => {
    renderApp(signedIn(), ['/characters/new']);
    await userEvent.type(box(/Ім'я/), 'Арін');
    await userEvent.type(box(/Рівень/), level);
    await submit();
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(box(/Рівень/)).toHaveFocus();
    expect(box(/Ім'я/)).toHaveValue('Арін');
    expect(actions.createCharacter).not.toHaveBeenCalled();
  });

  it('NCH-3: level 20 accepted', async () => {
    actions.createCharacter.mockReturnValue({ id: 'c9', code: 'N4RXK7QM', committed: Promise.resolve() });
    renderApp(signedIn(), ['/characters/new']);
    await userEvent.type(box(/Ім'я/), 'Арін');
    await userEvent.type(box(/Рівень/), '20');
    await submit();
    expect(actions.createCharacter.mock.calls[0]?.[0].meta.level).toBe(20);
  });

  it('NCH-4: limits: name 40 with counter, race 30', async () => {
    renderApp(signedIn(), ['/characters/new']);
    await userEvent.type(box(/Ім'я/), 'и'.repeat(39));
    expect(screen.getByText('39 / 40')).toBeInTheDocument();
    await userEvent.type(box(/Ім'я/), 'ии');
    expect(box(/Ім'я/)).toHaveValue('и'.repeat(40));
    await userEvent.type(box(/Раса/), 'р'.repeat(31));
    expect(box(/Раса/)).toHaveValue('р'.repeat(30));
  });

  it('NCH-5: refused: strip, input kept', async () => {
    actions.createCharacter.mockImplementation(() => ({ id: 'c9', code: 'X', committed: Promise.reject(fbError('permission-denied')) }));
    renderApp(signedIn(), ['/characters/new']);
    await userEvent.type(box(/Ім'я/), 'Арін');
    await submit();
    expect(await screen.findByText('Не вдалося створити персонажа.')).toBeInTheDocument();
    expect(box(/Ім'я/)).toHaveValue('Арін');
  });

  it('NCH-6: offline: strip, the sheet opens at once', async () => {
    setOnline(false);
    actions.createCharacter.mockReturnValue({ id: 'c9', code: 'X', committed: new Promise(() => {}) });
    const { router } = renderApp(signedIn(), ['/characters/new']);
    expect(screen.getByText("Персонажа збережено на пристрої, він синхронізується, коли з'явиться інтернет")).toBeInTheDocument();
    await userEvent.type(box(/Ім'я/), 'Арін');
    await submit();
    await screen.findByRole('heading', { level: 1, name: 'Лист персонажа' });
    expect(router.state.location.pathname).toBe('/characters/c9');
  });
});
