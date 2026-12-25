import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newPublicSheet } from '../../domain/sheet';
import { actions, data, ready } from '../../test/mocks';
import { renderApp, setOnline, signedIn } from '../../test/session';
import { COPIED_MS } from './SheetMenu';

const character = (over: object = {}) => ({
  id: 'c1',
  ownerUid: 'u1',
  characterCode: 'N4RXK7QM',
  campaignId: null,
  unlinkReason: null,
  name: 'Арін',
  className: 'Паладин',
  level: 3,
  race: 'людина',
  summary: {},
  lastChangedAt: null,
  createdAt: null,
  ...over,
});

const privateSheet = { schemaVersion: 1, tabs: { secret: { title: 'Таємне', order: 3, blocks: {} } } };

function open(over: object = {}, priv: object = { status: 'missing', fromCache: false, pending: false }) {
  data.characters.c1 = ready(character(over));
  data.publicSheets.c1 = ready(newPublicSheet());
  data.privateSheets.c1 = priv;
  return renderApp(signedIn(), ['/characters/c1']);
}

/** The fake hooks are not live: a mode round trip re-renders as the next snapshot would. */
async function rerender() {
  await userEvent.click(screen.getByRole('button', { name: 'Збірка', hidden: true }));
  await userEvent.click(screen.getByRole('button', { name: 'Гра', hidden: true }));
}

const menu = () => screen.getByRole('dialog', { name: 'Арін' });

// Download: capture the file instead of touching the browser.
let saved: { name: string; blob: Blob }[] = [];
beforeEach(() => {
  saved = [];
  URL.createObjectURL = vi.fn((blob: Blob) => {
    saved.push({ name: '', blob });
    return 'blob:test';
  });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    saved[saved.length - 1]!.name = this.download;
  });
});
afterEach(() => vi.restoreAllMocks());

describe('23 sheet menu ≡', () => {
  it('MENU-1: ≡ opens the menu: code as N4RX-K7QM, save and delete rows; ✕ closes it', async () => {
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Меню листа' }));
    expect(within(menu()).getByText('N4RX-K7QM')).toBeInTheDocument();
    expect(within(menu()).getByText('Скажіть код майстру, щоб він додав персонажа в кампанію')).toBeInTheDocument();
    expect(within(menu()).getByRole('button', { name: /Зберегти копію/ })).toBeInTheDocument();
    const del = within(menu()).getByRole('button', { name: /Видалити персонажа/ });
    expect(del).not.toHaveAttribute('aria-disabled');
    expect(del).toHaveTextContent('Назавжди, з підтвердженням');
    expect(screen.queryByText(/Немає мережі/)).not.toBeInTheDocument();
    await userEvent.click(within(menu()).getByRole('button', { name: 'Закрити меню' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('MENU-2: «Копіювати» puts N4RX-K7QM on the clipboard, «Скопійовано» for 2 s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    open();
    await user.click(screen.getByRole('button', { name: 'Меню листа' }));
    await user.click(within(menu()).getByRole('button', { name: 'Копіювати' }));
    expect(writeText).toHaveBeenCalledWith('N4RX-K7QM');
    expect(within(menu()).getByRole('button', { name: 'Скопійовано' })).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(COPIED_MS));
    expect(within(menu()).getByRole('button', { name: 'Копіювати' })).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('MENU-3 (28A): in a campaign the delete row is grey, says why, and does nothing', async () => {
    data.campaigns.k1 = ready({ id: 'k1', name: 'Тіні', settings: {} });
    open({ campaignId: 'k1' });
    await userEvent.click(screen.getByRole('button', { name: 'Меню листа' }));
    const del = within(menu()).getByRole('button', { name: /Видалити персонажа, недоступно/ });
    expect(del).toHaveAttribute('aria-disabled', 'true');
    expect(del).toHaveTextContent('Персонаж у кампанії. Попросіть майстра прибрати вас');
    await userEvent.click(del);
    expect(menu()).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: /назавжди/ })).not.toBeInTheDocument();
    expect(actions.deleteCharacter).not.toHaveBeenCalled();
  });

  it('MENU-4: when the master removes the character, the delete row becomes active without a restart', async () => {
    data.campaigns.k1 = ready({ id: 'k1', name: 'Тіні', settings: {} });
    open({ campaignId: 'k1' });
    await userEvent.click(screen.getByRole('button', { name: 'Меню листа' }));
    expect(within(menu()).getByRole('button', { name: /Видалити персонажа/ })).toHaveAttribute('aria-disabled', 'true');
    data.characters.c1 = ready(character({ campaignId: null, unlinkReason: 'removed' }));
    await rerender();
    expect(within(menu()).getByRole('button', { name: /Видалити персонажа/ })).not.toHaveAttribute('aria-disabled');
  });

  it('MENU-5: offline everything works, with the note under the title', async () => {
    setOnline(false);
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Меню листа' }));
    expect(within(menu()).getByText('Немає мережі. Копію можна зберегти, зміни листа надішлються пізніше')).toBeInTheDocument();
    expect(within(menu()).getByRole('button', { name: /Зберегти копію/ })).not.toHaveAttribute('aria-disabled');
    expect(within(menu()).getByRole('button', { name: /Видалити персонажа/ })).not.toHaveAttribute('aria-disabled');
  });
});

describe('23 «Зберегти копію»', () => {
  it('SAVE-1: saves arin-YYYY-MM-DD.json with both sheet parts, closes the menu, shows the file name', async () => {
    open({}, ready(privateSheet));
    await userEvent.click(screen.getByRole('button', { name: 'Меню листа' }));
    await userEvent.click(within(menu()).getByRole('button', { name: /Зберегти копію/ }));
    expect(saved).toHaveLength(1);
    expect(saved[0]!.name).toMatch(/^arin-\d{4}-\d{2}-\d{2}\.json$/);
    const file = JSON.parse(await saved[0]!.blob.text());
    expect(file.format).toBe('callofdungeons.character');
    expect(file.character).toEqual({ name: 'Арін', className: 'Паладин', level: 3, race: 'людина' });
    expect(Object.keys(file.public.system).sort()).toEqual(['ac', 'conditions', 'hp', 'initiativeBonus', 'passivePerception', 'proficiencyBonus', 'speed']);
    expect(file.private).toEqual(privateSheet);
    expect(JSON.stringify(file)).not.toContain('N4RXK7QM');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(`Копію збережено: ${saved[0]!.name}`);
  });

  it('SAVE-2: while the private part is still loading, saving is grey (the copy would miss hidden blocks)', async () => {
    open({}, { status: 'loading' });
    await userEvent.click(screen.getByRole('button', { name: 'Меню листа' }));
    const row = within(menu()).getByRole('button', { name: /Зберегти копію/ });
    expect(row).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(row);
    expect(saved).toHaveLength(0);
  });
});

describe('28B delete a character', () => {
  it('DEL-1: confirmation with the three points; «Скасувати» changes nothing', async () => {
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Меню листа' }));
    await userEvent.click(within(menu()).getByRole('button', { name: /Видалити персонажа/ }));
    const confirm = screen.getByRole('dialog', { name: 'Видалити «Арін» назавжди?' });
    expect(within(confirm).getByText('Лист, усі вкладки й значення зникнуть')).toBeInTheDocument();
    expect(within(confirm).getByText('Код персонажа перестане працювати')).toBeInTheDocument();
    expect(within(confirm).getByText('Повернути можна лише з копії файлом')).toBeInTheDocument();
    expect(within(confirm).queryByRole('button', { name: 'Закрити' })).not.toBeInTheDocument();
    await userEvent.click(within(confirm).getByRole('button', { name: 'Скасувати' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(actions.deleteCharacter).not.toHaveBeenCalled();
  });

  it('DEL-2: «Спершу зберегти копію» saves the file and keeps the confirmation open', async () => {
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Меню листа' }));
    await userEvent.click(within(menu()).getByRole('button', { name: /Видалити персонажа/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Спершу зберегти копію' }));
    expect(saved).toHaveLength(1);
    expect(screen.getByRole('dialog', { name: 'Видалити «Арін» назавжди?' })).toBeInTheDocument();
  });

  it('DEL-3: «Видалити» runs one delete batch and opens «Персонажі»; a double tap deletes once', async () => {
    data.myCharacters = ready([]);
    data.myMemberships = ready([]);
    const { router } = open();
    await userEvent.click(screen.getByRole('button', { name: 'Меню листа' }));
    await userEvent.click(within(menu()).getByRole('button', { name: /Видалити персонажа/ }));
    const button = screen.getByRole('button', { name: 'Видалити' });
    await userEvent.dblClick(button);
    expect(actions.deleteCharacter).toHaveBeenCalledTimes(1);
    expect(actions.deleteCharacter).toHaveBeenCalledWith({ id: 'c1', characterCode: 'N4RXK7QM' }, []);
    expect(router.state.location.pathname).toBe('/characters');
  });

  it('DEL-4: the master adds the character while the confirmation is open: it closes, nothing is deleted', async () => {
    open();
    await userEvent.click(screen.getByRole('button', { name: 'Меню листа' }));
    await userEvent.click(within(menu()).getByRole('button', { name: /Видалити персонажа/ }));
    data.campaigns.k1 = ready({ id: 'k1', name: 'Тіні', settings: {} });
    data.characters.c1 = ready(character({ campaignId: 'k1' }));
    await rerender();
    expect(screen.queryByRole('dialog', { name: /назавжди/ })).not.toBeInTheDocument();
    expect(actions.deleteCharacter).not.toHaveBeenCalled();
  });
});
