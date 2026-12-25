import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { parseCreature, type CreatureInput } from '../../domain/bestiary';
import { newCombatData, parseCombat, type NpcEntry } from '../../domain/combat';
import { actions, data, push, ready } from '../../test/mocks';
import { renderApp, setOnline, setViewport, signedIn } from '../../test/session';

const goblin = { name: 'Гоблін', hpMax: 7, ac: 15, speed: '6 м', type: 'гуманоїд', challenge: '1/4', actions: 'Шабля.' };
const creatures = (list: Record<string, unknown>[]) => ready(list.map((d) => parseCreature(d.id as string, d)));
const all = [
  { id: 'gob', ...goblin },
  { id: 'skel', name: 'Скелет', type: 'нежить', challenge: '1/4' },
  { id: 'wolf', name: 'Вовк', type: 'звір', challenge: '1/8' },
];

/** One master, no players: the document as Firestore holds it. */
let current: Record<string, unknown>;
const showCombat = () => {
  data.combats.k1 = ready(parseCombat(structuredClone(current)));
};
const npc = (name: string, order: number, over: object = {}) => ({
  kind: 'npc',
  order,
  initiative: null,
  name,
  hp: 7,
  hpMax: 7,
  ac: 15,
  conditions: { items: [], exhaustion: 0 },
  notes: '',
  group: null,
  groupIndex: null,
  ...over,
});
const combat = (participants: Record<string, unknown> = {}, over: object = {}) => {
  current = { ...newCombatData([]), ...over, participants };
  showCombat();
};
const entries = () => parseCombat(structuredClone(current)).entries as NpcEntry[];

beforeEach(() => {
  data.campaigns.k1 = ready({ id: 'k1', name: 'Копальні', masterUid: 'u1', settings: { conditions: [] } });
  data.members.k1 = ready([
    { id: 'k1_u1', campaignId: 'k1', uid: 'u1', role: 'master', displayName: 'М', characterId: null, joinedAt: null, lastSeenAt: null },
  ]);
  data.campaignCharacters.k1 = ready([]);
  data.bestiary = creatures(all);
  combat();
  // `updateCombat` like Firestore: the update lands in the document at once.
  actions.updateCombat.mockImplementation((_id: string, update: Record<string, unknown>) => {
    for (const [path, value] of Object.entries(update)) {
      const keys = path.split('.');
      let at = current;
      for (const k of keys.slice(0, -1)) at = at[k] as Record<string, unknown>;
      at[keys.at(-1)!] = structuredClone(value);
    }
    showCombat();
    push();
    return Promise.resolve();
  });
});

const open = (path = '') => renderApp(signedIn(), [`/campaigns/k1/combat${path}`]);
const pick = async () => {
  await userEvent.click(screen.getByRole('button', { name: /^Додати (в бій|учасників)$/ }));
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Додати в бій' })).getByRole('button', { name: 'З бестіарію' }));
  return screen.getByRole('dialog', { name: 'З бестіарію' });
};
const form = () => screen.getByRole('dialog', { name: /^(Додати НПС|Створити НПС або монстра)$/ });
const field = (name: string) => within(form()).getByRole('textbox', { name });
const more = async (times: number) => {
  for (let i = 0; i < times; i++) await userEvent.click(within(form()).getByRole('button', { name: 'Більше' }));
};
const NPC_FIELDS = ['Назва', 'ХП макс.', 'Формула ХП', 'КЗ', 'Примітка до КЗ', 'Швидкість', 'Ініціатива'];
const card = () => screen.queryByRole('region', { name: 'Картка з бестіарію' });

describe('«З бестіарію» in combat (0.5)', () => {
  for (const width of [390, 800, 1280]) {
    it(`BC-01, BC-12 / ${width} px / «Гоблін» ×3 / the form is filled in; three NPCs in one write`, async () => {
      setViewport(width);
      open();
      const sheet = await pick();
      expect(sheet).toHaveFocus(); // AC-04: no cursor in the search
      await userEvent.click(within(sheet).getByRole('button', { name: /^Гоблін/ }));
      expect(form()).toHaveFocus();
      expect(field('Назва')).toHaveValue('Гоблін');
      expect(field('ХП макс.')).toHaveValue('7');
      expect(field('КЗ')).toHaveValue('15');
      expect(field('Швидкість')).toHaveValue('6 м');
      // The same fields in the same order as «Створити» (291).
      expect(within(form()).getAllByRole('textbox').map((el) => (el as HTMLInputElement).labels?.[0]?.textContent?.replace(/\s*\*$/, ''))).toEqual(NPC_FIELDS);
      expect(field('Ініціатива')).toHaveValue('');
      expect(within(form()).getByText(/^Зміни діють лише в цьому бою, картка в бестіарії лишиться як є\. Порожні поля/)).toBeInTheDocument();
      await more(2);
      await userEvent.click(within(form()).getByRole('button', { name: 'Додати 3' }));
      expect(actions.updateCombat).toHaveBeenCalledTimes(1);
      expect(entries().map((e) => [e.name, e.hp, e.hpMax, e.ac, e.speed, e.creatureId])).toEqual(
        [1, 2, 3].map((n) => [`Гоблін ${n}`, 7, 7, 15, '6 м', 'gob']),
      );
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  }

  it('BC-02, BC-03 / an NPC at 3 HP / the creature changes / own values stay, the read-only card is the current one', () => {
    combat({ n_1: npc('Гоблін 1', 1, { hp: 3, speed: '6 м', creatureId: 'gob' }) });
    open('/npc/n_1');
    expect(within(card()!).getByText('Шабля.')).toBeInTheDocument();
    expect(within(card()!).queryByRole('textbox')).toBeNull();
    act(() => {
      data.bestiary = creatures([{ id: 'gob', ...goblin, hpMax: 10, actions: 'Спис.' }]);
      push();
    });
    expect(within(card()!).getByText('Спис.')).toBeInTheDocument();
    expect(entries()[0]).toMatchObject({ hp: 3, hpMax: 7 });
    expect(actions.updateCombat).not.toHaveBeenCalled();
  });

  it('BC-02 / desktop / the panel shows the card too', () => {
    setViewport(1280);
    combat({ n_1: npc('Гоблін 1', 1, { creatureId: 'gob' }) }, { turn: 'n_1' });
    open();
    expect(within(screen.getByRole('region', { name: 'Вибрана картка' })).getByText('Шабля.')).toBeInTheDocument();
  });

  it('BC-04 / the creature is deleted / the NPC keeps its values; «Картку видалено з бестіарію»', () => {
    combat({ n_1: npc('Гоблін 1', 1, { creatureId: 'gob', speed: '6 м' }) });
    data.bestiary = creatures([]);
    open('/npc/n_1');
    expect(screen.getByText('Картку видалено з бестіарію')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Швидкість' })).toHaveTextContent('6 м');
    expect(card()).toBeNull();
  });

  it('BC-05 / creature without HP, AC, speed / add / empty, as for a manual NPC', async () => {
    open();
    await userEvent.click(within(await pick()).getByRole('button', { name: /^Вовк/ }));
    await userEvent.click(within(form()).getByRole('button', { name: 'Додати 1' }));
    expect(entries()[0]).toMatchObject({ name: 'Вовк', hp: null, hpMax: null, ac: null, creatureId: 'wolf' });
    expect(entries()[0]!.speed).toBeUndefined();
  });

  it('BC-06, BC-07 / an NPC without creatureId and speed / no card, no message; the speed can be set and cleared', async () => {
    combat({ n_1: npc('Бандит', 1) });
    open('/npc/n_1');
    expect(card()).toBeNull();
    expect(screen.queryByText(/Картк[ау] (видалено|завантажиться)/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Змінити' }));
    const speed = screen.getByRole('textbox', { name: 'Швидкість' });
    expect(speed).toHaveValue('');
    await userEvent.type(speed, ' 9 м ');
    await userEvent.tab();
    expect(actions.updateCombat).toHaveBeenLastCalledWith('k1', { 'participants.n_1.speed': '9 м' });
  });

  it('BC-09 / offline, no bestiary on this device / «завантажиться», not «видалено»; the sheet says so too', async () => {
    setOnline(false);
    data.bestiary = ready([], { fromCache: true });
    combat({ n_1: npc('Гоблін 1', 1, { creatureId: 'gob' }) });
    const view = open('/npc/n_1');
    expect(screen.getByText("Картка завантажиться, коли з'явиться мережа")).toBeInTheDocument();
    expect(screen.queryByText('Картку видалено з бестіарію')).toBeNull();
    view.unmount();
    open();
    expect(within(await pick()).getByText(/Бестіарій завантажиться, коли з'явиться мережа\./)).toBeInTheDocument();
  });

  for (const from of ['bestiary', 'manual'] as const) {
    it(`BC-10 / 98 participants, ${from} / add 3 / the limit message, nothing added; 2 fit`, async () => {
      combat(Object.fromEntries(Array.from({ length: 98 }, (_, i) => [`n_${i}`, npc(`Н${i}`, i + 1)])));
      open();
      if (from === 'bestiary') await userEvent.click(within(await pick()).getByRole('button', { name: /^Гоблін/ }));
      else {
        await userEvent.click(screen.getByRole('button', { name: /^Додати (в бій|учасників)$/ }));
        await userEvent.click(screen.getByRole('button', { name: 'Створити НПС або монстра' }));
        await userEvent.type(field('Назва'), 'Бандит');
      }
      await more(2);
      await userEvent.click(within(form()).getByRole('button', { name: 'Додати 3' }));
      expect(within(form()).getByRole('alert')).toHaveTextContent('У бою не більше 100 учасників, зараз 98');
      expect(actions.updateCombat).not.toHaveBeenCalled();
      await userEvent.click(within(form()).getByRole('button', { name: 'Менше' }));
      await userEvent.click(within(form()).getByRole('button', { name: 'Додати 2' }));
      expect(entries()).toHaveLength(100);
    });
  }

  // ---------- 0.10.3: «Створити НПС або монстра» ----------

  const create = async () => {
    await userEvent.click(screen.getByRole('button', { name: /^Додати (в бій|учасників)$/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Створити НПС або монстра' }));
  };
  const saved = () => actions.createCreatureInCombat.mock.calls.map((call) => call[2] as CreatureInput);

  it('CN-01 / a name the bestiary has not / «Додати 2» / one creature and two NPCs linked to it, in one call', async () => {
    open();
    await create();
    expect(within(form()).queryByText('Докладніше')).toBeNull();
    expect(within(form()).getAllByRole('textbox').map((el) => (el as HTMLInputElement).labels?.[0]?.textContent?.replace(/\s*\*$/, ''))).toEqual(NPC_FIELDS);
    await userEvent.type(field('Назва'), ' Бандит ');
    await userEvent.type(field('ХП макс.'), '11');
    await userEvent.type(field('Формула ХП'), '2к8');
    await userEvent.type(field('КЗ'), '12');
    await userEvent.type(field('Примітка до КЗ'), 'обладунок');
    await userEvent.type(field('Швидкість'), '6 м');
    await userEvent.type(field('Ініціатива'), '14');
    await more(1);
    await userEvent.click(within(form()).getByRole('button', { name: 'Додати 2' }));
    expect(saved()).toHaveLength(1);
    expect(saved()[0]).toMatchObject({ name: 'Бандит', hpMax: 11, hpFormula: '2к8', ac: 12, acNote: 'обладунок', speed: '6 м' });
    expect(actions.createCreatureInCombat.mock.calls[0]!.slice(0, 2)).toEqual(['u1', 'k1']);
    expect(entries().map((e) => [e.name, e.hp, e.ac, e.speed, e.initiative, e.creatureId])).toEqual(
      [1, 2].map((n) => [`Бандит ${n}`, 11, 12, '6 м', 14, 'new-creature']),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('CN-02 / « гоблін » exists / «Додати» / a question with exactly two buttons, nothing written; «Взяти з бестіарію» keeps count and initiative', async () => {
    open();
    await create();
    await userEvent.type(field('Назва'), ' гоблін ');
    await userEvent.type(field('Ініціатива'), '9');
    await more(1);
    await userEvent.click(within(form()).getByRole('button', { name: 'Додати 2' }));
    const alert = within(form()).getByRole('alert');
    expect(alert).toHaveTextContent('У бестіарії вже є така картка.');
    expect(alert).toHaveFocus();
    expect(within(form()).queryByRole('button', { name: /^Додати/ })).toBeNull();
    expect(actions.createCreatureInCombat).not.toHaveBeenCalled();
    await userEvent.click(within(form()).getByRole('button', { name: 'Взяти з бестіарію' }));
    expect(field('Назва')).toHaveValue('Гоблін');
    expect(field('ХП макс.')).toHaveValue('7');
    expect(field('Ініціатива')).toHaveValue('9');
    await userEvent.click(within(form()).getByRole('button', { name: 'Додати 2' }));
    expect(entries().map((e) => [e.name, e.initiative, e.creatureId])).toEqual([['Гоблін 1', 9, 'gob'], ['Гоблін 2', 9, 'gob']]);
    expect(actions.createCreatureInCombat).not.toHaveBeenCalled();
  });

  it('CN-03 / the question / «Створити» makes a second card; another name takes the question away', async () => {
    open();
    await create();
    await userEvent.type(field('Назва'), 'Гоблін');
    await userEvent.click(within(form()).getByRole('button', { name: 'Додати 1' }));
    await userEvent.type(field('Назва'), '2');
    expect(within(form()).queryByRole('alert')).toBeNull();
    expect(within(form()).getByRole('button', { name: 'Додати 1' })).toBeInTheDocument();
    await userEvent.type(field('Назва'), '{Backspace}');
    await userEvent.click(within(form()).getByRole('button', { name: 'Додати 1' }));
    await userEvent.click(within(form()).getByRole('button', { name: 'Створити' }));
    expect(saved().map((c) => c.name)).toEqual(['Гоблін']);
    expect(entries()[0]).toMatchObject({ name: 'Гоблін', creatureId: 'new-creature' });
  });

  it('CN-04 / two cards «Гоблін» / «Взяти з бестіарію» / the list with that name to choose from', async () => {
    data.bestiary = creatures([...all, { id: 'gob2', ...goblin, hpMax: 21 }]);
    open();
    await create();
    await userEvent.type(field('Назва'), 'Гоблін');
    await more(1);
    await userEvent.click(within(form()).getByRole('button', { name: 'Додати 2' }));
    await userEvent.click(within(form()).getByRole('button', { name: 'Взяти з бестіарію' }));
    const list = screen.getByRole('dialog', { name: 'З бестіарію' });
    expect(within(list).getByRole('textbox')).toHaveValue('Гоблін');
    await userEvent.click(within(list).getByRole('button', { name: /ХП 21/ }));
    await userEvent.click(within(form()).getByRole('button', { name: 'Додати 2' }));
    expect(entries().map((e) => e.creatureId)).toEqual(['gob2', 'gob2']);
  });

  it('CN-05 / offline, no bestiary on this device / create / added without a question', async () => {
    setOnline(false);
    data.bestiary = ready([], { fromCache: true });
    open();
    await create();
    await userEvent.type(field('Назва'), 'Гоблін');
    await userEvent.click(within(form()).getByRole('button', { name: 'Додати 1' }));
    expect(entries()).toHaveLength(1);
  });

  it('CN-06 / the server refuses / create / the message about the change that was not saved', async () => {
    actions.createCreatureInCombat.mockRejectedValue(new Error('permission-denied'));
    open();
    await create();
    await userEvent.type(field('Назва'), 'Бандит');
    await userEvent.click(within(form()).getByRole('button', { name: 'Додати 1' }));
    expect(await screen.findByText('Не вдалося зберегти зміну.')).toBeInTheDocument();
  });

  it('CN-07 / «З бестіарію» → «Гоблін» / the card is closed, opens with everything filled in; a card with only a name has none', async () => {
    data.bestiary = creatures([{ id: 'gob', ...goblin, acNote: 'щит', notes: 'Торгується.' }, { id: 'x', name: 'Тінь' }]);
    open();
    await userEvent.click(within(await pick()).getByRole('button', { name: /^Гоблін/ }));
    const head = within(form()).getByRole('button', { name: 'Картка з бестіарію' });
    expect(head).toHaveAttribute('aria-expanded', 'false');
    expect(within(form()).queryByText('Шабля.')).toBeNull();
    await userEvent.click(head);
    for (const value of ['Шабля.', 'щит', 'Торгується.']) expect(within(form()).getByText(value)).toBeInTheDocument();
    await userEvent.click(within(form()).getByRole('button', { name: 'Закрити' }));
    await userEvent.click(within(await pick()).getByRole('button', { name: /^Тінь/ }));
    expect(within(form()).queryByRole('button', { name: 'Картка з бестіарію' })).toBeNull();
  });

  it('BC-14, BC-15 / filter «нежить», then a search with no match / only undead; reset; the next opening is unfiltered', async () => {
    open();
    let sheet = await pick();
    const names = () => within(sheet).queryAllByRole('button', { name: /ХП/ }).map((el) => el.textContent?.split(' ')[0]);
    expect(names()).toHaveLength(3);
    await userEvent.click(within(sheet).getByRole('button', { name: /^Вид/ }));
    await userEvent.click(screen.getByRole('button', { name: 'нежить' }));
    await userEvent.click(screen.getByRole('button', { name: 'Показати 1' }));
    sheet = screen.getByRole('dialog', { name: 'З бестіарію' });
    expect(names()).toEqual(['Скелет']);
    await userEvent.type(within(sheet).getByRole('textbox'), 'гоблін');
    expect(within(sheet).getByText('Нічого не знайдено')).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Скинути пошук і фільтри' }));
    expect(names()).toHaveLength(3);
    // The sheet's filters are its own: after a reopening and on the «Бестіарій» screen nothing is filtered.
    await userEvent.type(within(sheet).getByRole('textbox'), 'вовк');
    expect(names()).toEqual(['Вовк']);
    await userEvent.click(within(sheet).getByRole('button', { name: 'Закрити' }));
    sheet = await pick();
    expect(names()).toHaveLength(3);
    await userEvent.click(within(sheet).getByRole('button', { name: 'Закрити' }));
    await userEvent.click(screen.getByRole('link', { name: 'Бестіарій' }));
    expect(within(screen.getByRole('list', { name: 'Істоти' })).getAllByRole('link')).toHaveLength(3);
  });

  it('empty bestiary / «З бестіарію» / where to add creatures', async () => {
    data.bestiary = creatures([]);
    open();
    const sheet = await pick();
    expect(within(sheet).getByText(/Істот ще немає\./)).toHaveTextContent('Додайте їх у «Бестіарії» в нижньому меню.');
    expect(within(sheet).queryByRole('textbox')).toBeNull();
  });

  it('PF-16 / «З бестіарію», AC 15 → 17 and the note / «Додати 2» / both NPCs have the new ones, the bestiary is not written; an emptied note stays empty', async () => {
    data.bestiary = creatures([{ id: 'gob', ...goblin, hpFormula: '2к6', acNote: 'шкіряний обладунок' }]);
    open();
    await userEvent.click(within(await pick()).getByRole('button', { name: /^Гоблін/ }));
    expect(field('Формула ХП')).toHaveValue('2к6');
    await userEvent.clear(field('КЗ'));
    await userEvent.type(field('КЗ'), '17');
    await userEvent.clear(field('Примітка до КЗ'));
    await userEvent.type(field('Примітка до КЗ'), ' щит ');
    await more(1);
    await userEvent.click(within(form()).getByRole('button', { name: 'Додати 2' }));
    expect(entries().map((e) => [e.ac, e.acNote, e.hpFormula, e.creatureId])).toEqual([[17, 'щит', '2к6', 'gob'], [17, 'щит', '2к6', 'gob']]);
    expect(actions.createCreatureInCombat).not.toHaveBeenCalled();
    combat({ n_1: npc('Гоблін', 1, { creatureId: 'gob', acNote: '', hpFormula: '3к6' }) });
    open('/npc/n_1');
    expect(screen.getByRole('region', { name: 'КЗ' })).not.toHaveTextContent('шкіряний');
    expect(screen.getByRole('region', { name: 'ХП' })).toHaveTextContent('3к6');
  });

  it('PF-17, PF-18 / the creature is deleted; an NPC added before 0.10.4 / its own note stays; the old one shows the creature\'s while the AC is the same', () => {
    data.bestiary = creatures([]);
    combat({ n_1: npc('Гоблін', 1, { creatureId: 'gob', acNote: 'щит' }) });
    const view = open('/npc/n_1');
    expect(screen.getByRole('region', { name: 'КЗ' })).toHaveTextContent('щит');
    view.unmount();
    data.bestiary = creatures([{ id: 'gob', ...goblin, acNote: 'шкіряний обладунок' }]);
    combat({ n_1: npc('Гоблін', 1, { creatureId: 'gob' }), n_2: npc('Гоблін 2', 2, { creatureId: 'gob', ac: 18 }) });
    const old = open('/npc/n_1');
    expect(screen.getByRole('region', { name: 'КЗ' })).toHaveTextContent('шкіряний обладунок');
    old.unmount();
    open('/npc/n_2');
    expect(screen.getByRole('region', { name: 'КЗ' })).not.toHaveTextContent('шкіряний');
  });

  it('the form «Змінити» saves the formula and the note of this NPC', async () => {
    combat({ n_1: npc('Гоблін', 1, { creatureId: 'gob', acNote: 'щит' }) });
    open('/npc/n_1');
    await userEvent.click(screen.getByRole('button', { name: 'Змінити' }));
    await userEvent.clear(screen.getByRole('textbox', { name: 'Примітка до КЗ' }));
    await userEvent.tab();
    expect(actions.updateCombat).toHaveBeenLastCalledWith('k1', { 'participants.n_1.acNote': '' });
    await userEvent.type(screen.getByRole('textbox', { name: 'Формула ХП' }), '2к6');
    await userEvent.tab();
    expect(actions.updateCombat).toHaveBeenLastCalledWith('k1', { 'participants.n_1.hpFormula': '2к6' });
  });

  it('BC-13 / preparation / add, «Почати бій» / creatureId and speed are kept', async () => {
    combat({}, { phase: 'prep', round: 0, turn: null });
    open();
    await userEvent.click(within(await pick()).getByRole('button', { name: /^Гоблін/ }));
    await userEvent.click(within(form()).getByRole('button', { name: 'Додати 1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Почати бій' }));
    expect(current.phase).toBe('active');
    expect(entries()[0]).toMatchObject({ creatureId: 'gob', speed: '6 м' });
  });
});
