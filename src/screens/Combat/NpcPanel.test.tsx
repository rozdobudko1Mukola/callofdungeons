import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { parseCreature } from '../../domain/bestiary';
import { DELETE, newCombatData, parseCombat } from '../../domain/combat';
import { actions, data, push, ready } from '../../test/mocks';
import { renderApp, setViewport, signedIn } from '../../test/session';

// NPC panel for reading and the form «Змінити» (0.5.1, decision 223; docs/tasks/0.5.1-npc-panel.md).

const goblin = {
  name: 'Гоблін',
  hpMax: 7,
  hpFormula: '2к6',
  ac: 15,
  acNote: 'шкіряний, щит',
  speed: '6 м',
  size: 'маленький',
  type: 'гуманоїд',
  challenge: '1/4',
  abilities: ['8 (−1)', '14 (+2)', '10', '10', '8 (−1)', '8 (−1)'],
  actions: 'Шабля.',
  notes: 'Боягузливі.',
};

let current: Record<string, unknown>;
const show = () => {
  data.combats.k1 = ready(parseCombat(structuredClone(current)));
};
const npc = (name: string, order: number, over: object = {}) => ({
  kind: 'npc',
  order,
  initiative: 12,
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
const fromGoblin = { creatureId: 'gob', speed: '6 м' };
const combat = (participants: Record<string, unknown>, over: object = {}) => {
  current = { ...newCombatData([]), turn: 'n_1', ...over, participants };
  show();
};
const two = () => combat({ n_1: npc('Гоблін 1', 1, fromGoblin), n_2: npc('Гоблін 2', 2, fromGoblin) });
const stored = (id: string) => (current.participants as Record<string, Record<string, unknown>>)[id];

beforeEach(() => {
  data.campaigns.k1 = ready({ id: 'k1', name: 'Копальні', masterUid: 'u1', settings: { conditions: ['Отруєний'] } });
  data.members.k1 = ready([
    { id: 'k1_u1', campaignId: 'k1', uid: 'u1', role: 'master', displayName: 'М', characterId: null, joinedAt: null, lastSeenAt: null },
  ]);
  data.campaignCharacters.k1 = ready([]);
  data.bestiary = ready([parseCreature('gob', goblin)]);
  actions.updateCombat.mockImplementation((_id: string, update: Record<string, unknown>) => {
    for (const [path, value] of Object.entries(update)) {
      const keys = path.split('.');
      let at = current;
      for (const k of keys.slice(0, -1)) at = at[k] as Record<string, unknown>;
      if (value === DELETE) delete at[keys.at(-1)!];
      else at[keys.at(-1)!] = structuredClone(value);
    }
    show();
    push();
    return Promise.resolve();
  });
});

const open = (path = '') => renderApp(signedIn(), [`/campaigns/k1/combat${path}`]);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = (name: string | RegExp) => userEvent.click(button(name));
const field = (name: string | RegExp) => screen.getByRole('textbox', { name });
const type = async (name: string, text: string) => {
  await userEvent.clear(field(name));
  if (text) await userEvent.type(field(name), text);
};
const box = (name: string) => screen.getByRole('region', { name });
const panel = () => within(box('Вибрана картка'));

describe('NPC panel and «Змінити» (0.5.1)', () => {
  it('NP-01 / from the bestiary, desktop / open / AC, HP and speed once, the sections, no input fields; the order', () => {
    setViewport(1280);
    combat({ n_1: npc('Гоблін 1', 1, { ...fromGoblin, notes: 'Знає пароль.' }) });
    open();
    expect(panel().getAllByRole('region', { name: 'КЗ' })).toHaveLength(1);
    expect(panel().getAllByRole('region', { name: 'ХП' })).toHaveLength(1);
    expect(panel().getAllByRole('region', { name: 'Швидкість' })).toHaveLength(1);
    expect(box('КЗ')).toHaveTextContent('КЗ15шкіряний, щит');
    expect(panel().queryByText('2к6')).toBeNull();
    expect(panel().queryByRole('textbox')).toBeNull();
    const text = box('Вибрана картка').textContent!;
    const places = ['НПС · ініціатива 12', 'Стани', 'шкіряний, щит', '6 м', 'Маленький гуманоїд', '14 (+2)', 'Шабля.', 'Боягузливі.', 'Знає пароль.'].map(
      (s) => text.indexOf(s),
    );
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    // The creature's name is not repeated.
    expect(within(box('Картка з бестіарію')).queryByText('Гоблін')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Нотатки майстра про вид' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Нотатки майстра' })).toBeInTheDocument();
  });

  it('NP-02 / «−» twice, a state on and off / saved at once, the queue card follows', async () => {
    setViewport(1280);
    two();
    open();
    await press('Мінус 1 ХП');
    await press('Мінус 1 ХП');
    expect(button(/^Гоблін 1, .*ХП 5 \/ 7/)).toBeInTheDocument();
    await press('Стан');
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Отруєний' }));
    expect(button(/^Гоблін 1, .*Отруєний/)).toBeInTheDocument();
    if (screen.queryByRole('dialog')) await userEvent.keyboard('{Escape}');
    await press('Зняти стан Отруєний');
    expect(stored('n_1')).toMatchObject({ hp: 5, conditions: { items: [] } });
  });

  it('NP-03 / AC 17, «Готово» / the panel 17 without the note, «Гоблін 2» and the bestiary 15', async () => {
    setViewport(1280);
    two();
    open();
    await press('Змінити');
    await type('КЗ', '17');
    await press('Готово');
    expect(panel().queryByRole('textbox')).toBeNull();
    expect(box('КЗ')).toHaveTextContent(/^КЗ17$/);
    await press(/^Гоблін 2, /);
    expect(box('КЗ')).toHaveTextContent('КЗ15шкіряний, щит');
    expect(actions.updateCombat).toHaveBeenCalledTimes(1);
  });

  it('nothing changed in the form / «Готово» / nothing is written', async () => {
    two();
    open('/npc/n_1');
    await press('Змінити');
    for (let i = 0; i < 6; i++) await userEvent.tab();
    await press('Готово');
    expect(button('Змінити')).toBeInTheDocument();
    expect(actions.updateCombat).not.toHaveBeenCalled();
  });

  it('NP-04 / empty name, a bad number / «Готово» shows the error first, the stored value stays; the second press closes', async () => {
    two();
    open('/npc/n_1');
    await press('Змінити');
    await type('Назва', '');
    await press('Готово');
    expect(screen.getByText('Назва не може бути порожньою. Збережено стару: «Гоблін 1»')).toBeInTheDocument();
    await type('Назва', 'Ватажок');
    await type('КЗ', 'аб');
    await press('Готово');
    expect(screen.getByText('Ціле число від 0 до 999')).toBeInTheDocument();
    expect(stored('n_1')).toMatchObject({ name: 'Ватажок', ac: 15 });
    await press('Готово');
    expect(screen.getByRole('heading', { level: 1, name: 'Ватажок' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('NP-05 / HP 7 / 7, max 5 / the panel 5 / 5, one write', async () => {
    two();
    open('/npc/n_1');
    await press('Змінити');
    await type('ХП макс.', '5');
    await press('Готово');
    expect(button('ХП 5 з 5. Ввести точне значення')).toBeInTheDocument();
    expect(actions.updateCombat).toHaveBeenCalledTimes(1);
  });

  it('NP-06 / a manual NPC without AC, speed, notes / AC «—», nothing empty, no message about a card', () => {
    combat({ n_1: npc('Бандит', 1, { ac: null, hp: null, hpMax: null }) });
    open('/npc/n_1');
    expect(box('КЗ')).toHaveTextContent(/^КЗ—$/);
    expect(box('ХП')).toHaveTextContent('— / —');
    for (const name of ['Швидкість', 'Картка з бестіарію', 'Нотатки майстра']) expect(screen.queryByRole('region', { name })).toBeNull();
    expect(screen.queryByText(/Картк[ау] (видалено|завантажиться)/)).toBeNull();
  });

  it('a creature with only the name and numbers / no empty section under the NPC', () => {
    data.bestiary = ready([parseCreature('gob', { name: 'Гоблін', hpMax: 7, ac: 15 })]);
    two();
    open('/npc/n_1');
    expect(screen.queryByRole('region', { name: 'Картка з бестіарію' })).toBeNull();
    expect(screen.queryByText(/Поки лише назва/)).toBeNull();
  });

  it('NP-09 / the form is open, the NPC removed on another device / phone: gone; desktop: the panel of whose turn it is', async () => {
    const remove = () =>
      act(() => {
        delete (current.participants as Record<string, unknown>).n_2;
        show();
        push();
      });
    two();
    const view = open('/npc/n_2');
    await press('Змінити');
    await type('Назва', 'Щось');
    remove();
    expect(screen.getByRole('heading', { name: 'Цього учасника вже немає в бою' })).toBeInTheDocument();
    expect(actions.updateCombat).not.toHaveBeenCalled();
    view.unmount();

    setViewport(1280);
    two();
    open();
    await press(/^Гоблін 2, /);
    await press('Змінити');
    await type('Назва', 'Щось');
    remove();
    expect(panel().getByRole('heading', { name: 'Гоблін 1' })).toBeInTheDocument();
    expect(panel().queryByRole('textbox')).toBeNull();
    expect(actions.updateCombat).not.toHaveBeenCalled();
  });

  it('NP-10 / the form is open, tablet / another card / the typed value is saved, its panel opens; coming back shows the panel', async () => {
    setViewport(800);
    two();
    open();
    await press('Змінити');
    await type('КЗ', '18');
    await press(/^Гоблін 2, /);
    expect(stored('n_1')).toMatchObject({ ac: 18 });
    expect(panel().getByRole('heading', { name: 'Гоблін 2' })).toBeInTheDocument();
    expect(panel().queryByRole('textbox')).toBeNull();
    await press(/^Гоблін 1, /);
    expect(panel().queryByRole('textbox')).toBeNull();
  });

  it('NP-12 / HP 0 / «0 ХП» and the hint about «Наступний хід»', () => {
    combat({ n_1: npc('Гоблін 1', 1, { hp: 0 }) });
    open('/npc/n_1');
    expect(within(box('ХП')).getByText('0 ХП')).toBeInTheDocument();
    expect(screen.getByText(/«Наступний хід» пропускає цього НПС/)).toBeInTheDocument();
  });

  for (const width of [390, 800, 1280]) {
    it(`NP-13 / preparation, ${width} px / open an NPC / the same panel and form, no ⋮`, async () => {
      setViewport(width);
      combat({ n_1: npc('Гоблін 1', 1, fromGoblin) }, { phase: 'prep', round: 0, turn: null });
      open();
      await press(/^Гоблін 1, /);
      expect(screen.queryByRole('button', { name: 'Меню НПС' })).toBeNull();
      expect(screen.getByText('Шабля.')).toBeInTheDocument();
      await press('Змінити');
      expect(screen.getByRole('group', { name: 'Змінити' })).toHaveFocus();
      await type('КЗ', '17');
      await press('Готово');
      expect(box('КЗ')).toHaveTextContent(/^КЗ17$/);
      expect(button('Змінити')).toHaveFocus();
    });
  }

  it('NP-14, NP-15 / phone / «Змінити» focuses the form, not a field (AC-02); «Назад» → the panel with focus on «Змінити», then the queue', async () => {
    two();
    const { router } = open('/npc/n_1');
    await press('Змінити');
    expect(screen.getByRole('group', { name: 'Змінити' })).toHaveFocus();
    await userEvent.clear(field('Назва'));
    await userEvent.type(field('Назва'), 'Ватажок');
    await press('Назад');
    expect(stored('n_1')).toMatchObject({ name: 'Ватажок' });
    expect(button('Змінити')).toHaveFocus();
    expect(router.state.location.pathname).toBe('/campaigns/k1/combat/npc/n_1');
    await press('Назад');
    expect(router.state.location.pathname).toBe('/campaigns/k1/combat');
  });
});
