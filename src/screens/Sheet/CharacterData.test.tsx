// 0.1.1 «Дані персонажа» (docs/tasks/0.1.1-character-data.md, spec/sheet.md).
// Test-case format: ID / preconditions / steps / expected.
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { newPublicSheet } from '../../domain/sheet';
import { actions, data, ready } from '../../test/mocks';
import { renderApp, setOnline, signedIn } from '../../test/session';

const character = (over: object = {}) => ({
  id: 'c1',
  ownerUid: 'u1',
  characterCode: 'N4RXK7QM',
  campaignId: 'k1',
  unlinkReason: null,
  name: 'Арін',
  className: 'Паладин',
  level: 4,
  race: 'людина',
  summary: {},
  lastChangedAt: null,
  createdAt: null,
  ...over,
});

function open(mode: 'build' | 'play' = 'build', over: object = {}) {
  data.characters.c1 = ready(character(over));
  data.publicSheets.c1 = ready(newPublicSheet());
  data.privateSheets.c1 = { status: 'missing', fromCache: false, pending: false };
  return renderApp(signedIn(), [{ pathname: '/characters/c1', state: { mode } }]);
}

const header = () => screen.getByRole('button', { name: "Арін. Змінити ім'я, клас, рівень і расу" });
const dialog = () => screen.getByRole('dialog', { name: 'Дані персонажа' });
const field = (name: string) => within(dialog()).getByRole('textbox', { name: new RegExp(`^${name}`) });

describe('«Дані персонажа» in «Збірка»', () => {
  it('C-01 / level 4, in a campaign / header → level 5 → «Зберегти» / one batch: character + code preview, sheet closes', async () => {
    open();
    await userEvent.click(header());
    expect(field("Ім'я")).toHaveValue('Арін');
    expect(field('Клас')).toHaveValue('Паладин');
    expect(field('Раса')).toHaveValue('людина');
    await userEvent.clear(field('Рівень'));
    await userEvent.type(field('Рівень'), '5');
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Зберегти' }));
    expect(actions.updateCharacterMeta).toHaveBeenCalledTimes(1);
    expect(actions.updateCharacterMeta).toHaveBeenCalledWith(
      { id: 'c1', characterCode: 'N4RXK7QM' },
      { name: 'Арін', className: 'Паладин', level: 5, race: 'людина' },
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('C-01b / saved character with level 5 / open the sheet / header shows «Паладин · 5 рівень»', () => {
    open('play', { level: 5 });
    expect(screen.getByRole('heading', { level: 1, name: 'Арін' })).toBeInTheDocument();
    expect(screen.getByText(/Паладин/)).toHaveTextContent('5');
  });

  it('C-02 / — / empty name → «Зберегти» / error under the field, the other fields keep what was typed, nothing written', async () => {
    open();
    await userEvent.click(header());
    await userEvent.clear(field("Ім'я"));
    await userEvent.type(field("Ім'я"), '   ');
    await userEvent.clear(field('Клас'));
    await userEvent.type(field('Клас'), 'Жрець');
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Зберегти' }));
    expect(within(dialog()).getByText("Введіть ім'я персонажа")).toBeInTheDocument();
    expect(field("Ім'я")).toHaveFocus();
    expect(field('Клас')).toHaveValue('Жрець');
    expect(actions.updateCharacterMeta).not.toHaveBeenCalled();
  });

  it.each([
    ['21', 'Рівень від 1 до 20'],
    ['0', 'Рівень від 1 до 20'],
    ['2.5', 'Введіть ціле число'],
  ])('C-03 / — / level %s → «Зберегти» / «%s», nothing written', async (level, error) => {
    open();
    await userEvent.click(header());
    await userEvent.clear(field('Рівень'));
    await userEvent.type(field('Рівень'), level);
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Зберегти' }));
    expect(within(dialog()).getByText(error)).toBeInTheDocument();
    expect(actions.updateCharacterMeta).not.toHaveBeenCalled();
  });

  it('C-04 / offline, the write stays queued / change class → «Зберегти» / the sheet closes at once, no error', async () => {
    setOnline(false);
    vi.mocked(actions.updateCharacterMeta).mockReturnValue(new Promise(() => undefined));
    open();
    await userEvent.click(header());
    await userEvent.clear(field('Клас'));
    await userEvent.type(field('Клас'), '  Жрець  ');
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Зберегти' }));
    expect(actions.updateCharacterMeta).toHaveBeenCalledWith(
      { id: 'c1', characterCode: 'N4RXK7QM' },
      { name: 'Арін', className: 'Жрець', level: 4, race: 'людина' },
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText(/Не вдалося зберегти зміну/)).not.toBeInTheDocument();
  });

  it('C-05 / «Гра» / the header / is not a button, nothing opens', async () => {
    open('play');
    expect(screen.queryByRole('button', { name: /Змінити ім'я/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('heading', { level: 1, name: 'Арін' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('C-09 / — / «Зберегти» without changes / nothing written; ✕ closes without writing', async () => {
    open();
    await userEvent.click(header());
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Зберегти' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(header());
    await userEvent.type(field('Раса'), 'x');
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Закрити' }));
    expect(actions.updateCharacterMeta).not.toHaveBeenCalled();
  });

  it('C-10 / the server refuses the write / «Зберегти» / «Не вдалося зберегти зміну» strip', async () => {
    vi.mocked(actions.updateCharacterMeta).mockRejectedValue(new Error('permission-denied'));
    open();
    await userEvent.click(header());
    await userEvent.type(field("Ім'я"), 'а');
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Зберегти' }));
    expect(await screen.findByText(/Не вдалося зберегти зміну/)).toBeInTheDocument();
  });
});
