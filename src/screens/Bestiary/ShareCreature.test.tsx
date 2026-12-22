import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { parseCreature } from '../../domain/bestiary';
import { newCombatData, parseCombat } from '../../domain/combat';
import { parseSharedCard, shownData } from '../../domain/sharedCreatures';
import { actions, data, fbError, push, ready } from '../../test/mocks';
import { renderApp, setOnline, signedIn } from '../../test/session';

// «Показати гравцям» (0.9, decisions 250, 259; docs/tasks/0.9-player-bestiary.md).

const T = new Date('2026-12-20T10:00:00Z');
const goblin = parseCreature('gob', { name: 'Гоблін', type: 'гуманоїд', hpMax: 7, ac: 15, notes: 'Знає, де ключ' });
const NAMES = { arin: 'Арін', gwen: 'Гвен', lil: 'Лілея', tarn: 'Тарн' };
type Id = keyof typeof NAMES;
const ALL: Id[] = ['arin', 'gwen', 'lil', 'tarn'];

const team = (ids: Id[]) => {
  data.members.k1 = ready([
    { id: 'k1_u1', campaignId: 'k1', uid: 'u1', role: 'master', displayName: 'Майстер', characterId: null, joinedAt: T, lastSeenAt: T },
    ...ids.map((id) => ({ id: `k1_u-${id}`, campaignId: 'k1', uid: `u-${id}`, role: 'player', displayName: 'Олег', characterId: id, joinedAt: T, lastSeenAt: T })),
  ]);
  data.campaignCharacters.k1 = ready(
    ids.map((id) => ({ id, ownerUid: `u-${id}`, characterCode: 'QWERTY', campaignId: 'k1', name: NAMES[id], className: 'Паладин', level: 3, race: '', summary: {} })),
  );
};
const cardFor = (id: Id, creature = goblin) =>
  parseSharedCard(`gob_${id}`, { ...shownData(creature), creatureId: 'gob', characterId: id, ownerUid: `u-${id}`, sharedAt: { toDate: () => T } });
const shownTo = (ids: Id[], creature = goblin) => {
  data.sharedCreatures.k1 = ready(ids.map((id) => cardFor(id, creature)));
};

beforeEach(() => {
  data.campaigns.k1 = ready({ id: 'k1', name: 'Копальні', masterUid: 'u1', createdAt: T, settings: { conditions: [], cardOrder: ALL.map((id) => `u-${id}`) } });
  data.combats.k1 = { status: 'missing', fromCache: false, pending: false };
  data.bestiary = ready([goblin]);
  team(ALL);
});

const open = (path = '/bestiary/gob') => renderApp(signedIn(), [`/campaigns/k1${path}`]);
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const showButton = () => screen.getByRole('button', { name: 'Показати гравцям' });
const sheet = () => screen.getByRole('dialog', { name: 'Показати гравцям' });
const box = (name: RegExp) => within(sheet()).getByRole('checkbox', { name });
const checked = () => within(sheet()).getAllByRole('checkbox', { checked: true }).map((b) => b.textContent);
const plan = () => actions.shareCreature.mock.lastCall?.[2];
const who = () => screen.getByRole('region', { name: 'Кому показано' });

describe('«Показати гравцям»', () => {
  it('PB-01 / 4 players, not shown / the button, all marked in the master\'s order, «Показати» / one write for all', async () => {
    open();
    expect(screen.queryByRole('region', { name: 'Кому показано' })).not.toBeInTheDocument();
    await userEvent.click(showButton());
    expect(sheet()).toHaveTextContent('Позначені бачать усю картку «Гоблін», крім ваших нотаток.');
    expect(sheet()).not.toHaveTextContent('Зніміть позначку');
    expect(checked()).toEqual(ALL.map((id) => `${NAMES[id]} Паладин рів. 3 · гравець Олег`));
    await press('Показати');
    expect(actions.shareCreature).toHaveBeenCalledTimes(1);
    expect(actions.shareCreature).toHaveBeenCalledWith('k1', goblin, expect.anything());
    expect(plan().set.map((s: { characterId: string }) => s.characterId)).toEqual(ALL);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('PB-14 / nobody marked / «Показати» / an explanation, nothing written', async () => {
    open();
    await userEvent.click(showButton());
    await press('Зняти всіх');
    await press('Показати');
    expect(within(sheet()).getByRole('alert')).toHaveTextContent('Виберіть хоча б одного гравця');
    expect(actions.shareCreature).not.toHaveBeenCalled();
    await press('Позначити всіх');
    expect(within(sheet()).queryByRole('alert')).not.toBeInTheDocument();
    expect(checked()).toHaveLength(4);
  });

  it('PB-16 / shown to three of four / those marked; unmark one, mark the fourth, «Готово» / one write', async () => {
    shownTo(['arin', 'gwen', 'lil']);
    open();
    expect(who()).toHaveTextContent('Бачать: Арін, Гвен, Лілея');
    await userEvent.click(showButton());
    expect(sheet()).toHaveTextContent('Зніміть позначку, щоб сховати.');
    expect(checked()).toHaveLength(3);
    await userEvent.click(box(/^Арін/));
    await userEvent.click(box(/^Тарн/));
    await press('Готово');
    expect(actions.shareCreature).toHaveBeenCalledTimes(1);
    expect(plan()).toEqual({ set: [{ characterId: 'tarn', ownerUid: 'u-tarn', sharedAt: null }], remove: ['gob_arin'] });
  });

  it('PB-15 / shown / unmark all / «Сховати від усіх» hides all', async () => {
    shownTo(['arin', 'gwen', 'lil']);
    open();
    await userEvent.click(showButton());
    for (const name of [/^Арін/, /^Гвен/, /^Лілея/]) await userEvent.click(box(name));
    await press('Сховати від усіх');
    expect(plan()).toEqual({ set: [], remove: ['gob_arin', 'gob_gwen', 'gob_lil'] });
  });

  it('PB-18 / change marks, close with ✕ / nothing written; the marks start again', async () => {
    shownTo(['arin']);
    open();
    expect(who()).toHaveTextContent('Бачить: Арін');
    await userEvent.click(showButton());
    await userEvent.click(box(/^Гвен/));
    await press('Закрити');
    expect(actions.shareCreature).not.toHaveBeenCalled();
    await userEvent.click(showButton());
    expect(checked()).toHaveLength(1);
  });

  it('PB-17 / shown to all, AC changed / the hint and the main button; only the notes changed / no hint', () => {
    shownTo(ALL, { ...goblin, ac: 14 });
    open();
    expect(who()).toHaveTextContent('Бачать усі: Арін, Гвен, Лілея, Тарн');
    expect(who()).toHaveTextContent('Після показу картку змінено.');
    expect(showButton()).toHaveClass('primary');
    act(() => {
      shownTo(ALL, { ...goblin, notes: 'Інше' });
      push();
    });
    expect(who()).not.toHaveTextContent('Після показу картку змінено.');
    expect(showButton()).toHaveClass('secondary');
  });

  it('PB-21 / no players / an explanation without a button; two players / no «Зняти всіх»', async () => {
    team([]);
    open();
    await userEvent.click(showButton());
    expect(sheet()).toHaveTextContent('У кампанії ще немає гравців. Додайте їх у «Кампанія» → «Гравці кампанії».');
    expect(within(sheet()).getAllByRole('button')).toHaveLength(1);
    act(() => {
      team(['arin', 'gwen']);
      push();
    });
    expect(within(sheet()).queryByRole('button', { name: /всіх/ })).not.toBeInTheDocument();
  });

  it('a player removed while the list is open / leaves the list; the card is shown to the rest', async () => {
    open();
    await userEvent.click(showButton());
    act(() => {
      team(['arin', 'gwen', 'lil']);
      push();
    });
    expect(within(sheet()).queryByRole('checkbox', { name: /^Тарн/ })).not.toBeInTheDocument();
    await press('Показати');
    expect(plan().set).toHaveLength(3);
  });

  it('refused by the server / said on the card', async () => {
    actions.shareCreature.mockRejectedValue(fbError('permission-denied'));
    open();
    await userEvent.click(showButton());
    await press('Показати');
    expect(await screen.findByRole('alert')).toHaveTextContent('Не вдалося зберегти, кому показано');
  });

  it('offline: known cards work; never loaded here / no button that could hide a card by mistake', async () => {
    setOnline(false);
    data.sharedCreatures.k1 = ready([], { fromCache: true });
    const { unmount } = open();
    expect(screen.queryByRole('button', { name: 'Показати гравцям' })).not.toBeInTheDocument();
    expect(screen.getByText(/Показати гравцям можна буде, коли з'явиться мережа/)).toBeInTheDocument();
    unmount();
    data.sharedCreatures.k1 = ready([cardFor('arin')], { fromCache: true });
    open();
    expect(who()).toHaveTextContent('Бачить: Арін');
    expect(showButton()).toBeInTheDocument();
  });

  it('PB-05 / shown / «Видалити» / the question names the players; the cards here go with the creature', async () => {
    shownTo(['arin', 'gwen']);
    open();
    await press('Меню істоти');
    await press('Видалити');
    const ask = screen.getByRole('dialog', { name: 'Видалити істоту «Гоблін»?' });
    expect(ask).toHaveTextContent('Гравці, яким ви її показали, теж більше її не бачитимуть.');
    await userEvent.click(within(ask).getByRole('button', { name: 'Видалити' }));
    expect(actions.deleteCreature).toHaveBeenCalledWith(
      'u1',
      'gob',
      expect.objectContaining({ here: { campaignId: 'k1', cardIds: ['gob_arin', 'gob_gwen'] } }),
    );
  });

  it('shown only in another campaign / «Видалити» / the same warning; not shown at all / none', async () => {
    actions.findShown.mockResolvedValue([{ campaignId: 'k2', cardIds: ['gob_x'] }]);
    const { unmount } = open();
    await press('Меню істоти');
    await press('Видалити');
    expect(await screen.findByText(/Гравці, яким ви її показали/)).toBeInTheDocument();
    unmount();
    actions.findShown.mockResolvedValue([]);
    open();
    await press('Меню істоти');
    await press('Видалити');
    expect(screen.queryByText(/Гравці, яким ви її показали/)).not.toBeInTheDocument();
  });
});

describe('PB-06 / «Показати гравцям» on an NPC', () => {
  const npc = (name: string, over = {}) => ({
    kind: 'npc', order: 0, initiative: 12, name, hp: 7, hpMax: 7, ac: 15, conditions: { items: [], exhaustion: 0 }, notes: '', group: null, groupIndex: null, ...over,
  });
  beforeEach(() => {
    data.combats.k1 = ready(
      parseCombat({ ...newCombatData([]), participants: { n1: npc('Гоблін 2', { creatureId: 'gob', speed: '6 м' }), n2: npc('Візник', { order: 1 }) } }),
    );
  });

  it('from the bestiary: the card of the creature under its own name; by hand: no button', async () => {
    const { unmount } = open('/combat/npc/n1');
    await userEvent.click(showButton());
    expect(sheet()).toHaveTextContent('картку «Гоблін»,');
    unmount();
    open('/combat/npc/n2');
    expect(screen.getByRole('heading', { name: 'Візник' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Показати гравцям' })).not.toBeInTheDocument();
  });
});
