import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { DELETE, parseCombat, newCombatData } from '../../domain/combat';
import { newPublicSheet } from '../../domain/sheet';
import { actions, data, push, ready } from '../../test/mocks';
import { renderApp, setViewport, signedIn } from '../../test/session';

const NOW = Date.now();

const member = (uid: string, characterId: string) => ({
  id: `k1_${uid}`,
  campaignId: 'k1',
  uid,
  role: 'player',
  displayName: uid,
  characterId,
  joinedAt: new Date(NOW - 60_000),
  lastSeenAt: new Date(NOW - 30_000),
});

const character = (id: string, name: string, className = 'Паладин') => ({
  id,
  ownerUid: id,
  characterCode: 'N4RXK7QM',
  campaignId: 'k1',
  unlinkReason: null,
  name,
  className,
  level: 3,
  race: '',
  summary: { hp: 24, hpMax: 31, ac: 16, passivePerception: 13, initiativeBonus: 2 },
  lastChangedAt: null,
  createdAt: null,
});

const master = { id: 'k1_u1', campaignId: 'k1', uid: 'u1', role: 'master', displayName: 'М', characterId: null, joinedAt: null, lastSeenAt: null };

function setup(
  combat: Record<string, unknown> | null,
  players: ReadonlyArray<readonly [string, string]> = [['arin', 'Арін'], ['borin', 'Борін']],
) {
  data.campaigns.k1 = ready({
    id: 'k1',
    name: 'Копальні',
    masterUid: 'u1',
    settings: { distanceUnit: 'm', weightUnit: 'kg', abilityNames: [], conditions: ['Отруєний', 'Позначений'] },
  });
  data.members.k1 = ready([master, ...players.map(([uid]) => member(uid, `ch_${uid}`))]);
  data.campaignCharacters.k1 = ready(players.map(([uid, name]) => character(`ch_${uid}`, name)));
  data.combats.k1 = combat ? ready(parseCombat(combat)) : { status: 'missing', fromCache: false, pending: false };
}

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

const started = (over: Record<string, unknown> = {}) => {
  const d = newCombatData([{ uid: 'arin' }, { uid: 'borin' }]);
  return { ...d, ...over } as Record<string, unknown> & { participants: Record<string, unknown> };
};

/**
 * Makes `updateCombat` act like Firestore with latency compensation: the
 * update is applied to the stored document and the snapshot fires at once.
 */
function liveCombat(doc: Record<string, unknown>) {
  let current = structuredClone(doc);
  actions.updateCombat.mockImplementation((_id: string, update: Record<string, unknown>) => {
    const next = structuredClone(current);
    for (const [path, value] of Object.entries(update)) {
      const keys = path.split('.');
      let at = next;
      for (const k of keys.slice(0, -1)) {
        if (!at[k] || typeof at[k] !== 'object') at[k] = {};
        at = at[k] as Record<string, unknown>;
      }
      const last = keys[keys.length - 1] ?? '';
      if (value === DELETE) delete at[last];
      else at[last] = structuredClone(value);
    }
    current = next;
    data.combats.k1 = ready(parseCombat(current));
    push();
    return Promise.resolve();
  });
  return {
    /** A change made on another device. */
    remote: (update: Record<string, unknown>) => act(() => void actions.updateCombat(null, update)),
    get: () => parseCombat(current),
  };
}

const lastUpdate = () => actions.updateCombat.mock.calls.at(-1)?.[1] as Record<string, unknown>;

describe('Combat manager (0.2)', () => {
  it('CMB-12: no combat — «Бою немає» with «Почати бій»; start sends all players', async () => {
    setup(null);
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    expect(screen.getByRole('heading', { name: 'Бою немає' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Меню кампанії' });
    expect(within(nav).getByRole('link', { name: 'Бій' })).toHaveAttribute('aria-current', 'page');
    await userEvent.click(screen.getByRole('button', { name: 'Почати бій' }));
    expect(actions.startCombat).toHaveBeenCalledWith('k1', [{ uid: 'arin' }, { uid: 'borin' }]);
  });

  it('CMB-01, CMB-30, CMB-23: round 1, player cards with «—» initiative, «ХІД» on the first, separator at the end; marker «Іде бій»', () => {
    setup(started());
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    expect(screen.getByRole('heading', { name: 'Раунд 1' })).toBeInTheDocument();
    expect(screen.getByText(/2 учасники · введіть ініціативу гравців/)).toBeInTheDocument();
    const cards = screen.getAllByTestId('queue-card');
    expect(cards).toHaveLength(2);
    expect(within(cards[0]!).getByText('ХІД')).toBeInTheDocument();
    expect(within(cards[0]!).getByRole('button', { name: 'Ініціатива Арін: не введено' })).toHaveTextContent('—');
    const separator = screen.getByRole('separator', { name: 'Далі раунд 2' });
    expect(separator).toHaveTextContent('РАУНД 2');
    // At the start of combat the separator is at the end.
    expect(cards[1]!.compareDocumentPosition(separator) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Бій, іде бій' })).toBeInTheDocument();
  });

  it('player initiative entered on the card', async () => {
    setup(started());
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: 'Ініціатива Борін: не введено' }));
    const input = screen.getByRole('textbox', { name: 'Ініціатива Борін' });
    await userEvent.type(input, '15{Enter}');
    expect(lastUpdate()).toEqual({ 'participants.p_borin.initiative': 15 });
  });

  it('«Наступний хід» announces whose turn it is', async () => {
    setup(started());
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: 'Наступний хід' }));
    expect(lastUpdate()).toEqual({ turn: 'p_borin' });
    expect(screen.getByText('Хід: Борін')).toBeInTheDocument();
  });

  it('CMB-11, CMB-02: card menu — «Вище» off on the first card; remove with «Повернути»', async () => {
    setup(started());
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: 'Меню: Арін' }));
    const sheet = screen.getByRole('dialog', { name: 'Арін' });
    expect(within(sheet).getByRole('button', { name: 'Вище' })).toBeDisabled();
    expect(within(sheet).getByRole('button', { name: 'Нижче' })).toBeEnabled();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Прибрати з бою' }));
    expect(lastUpdate()).toMatchObject({ 'out.arin': true, turn: 'p_borin' });
  });

  const threePlayers = [['a', 'А'], ['b', 'Б'], ['v', 'В']] as const;
  const round2 = () => ({ ...newCombatData([{ uid: 'a' }, { uid: 'b' }, { uid: 'v' }]), round: 2 });

  it('FIX-02: remove the current card, «Повернути» at once → turn and round back', async () => {
    const doc = round2();
    setup(doc, threePlayers);
    const live = liveCombat(doc);
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: 'Меню: А' }));
    await userEvent.click(screen.getByRole('button', { name: 'Прибрати з бою' }));
    expect(live.get().turn).toBe('p_b');
    await userEvent.click(screen.getByRole('button', { name: 'Повернути' }));
    expect(lastUpdate()).toMatchObject({ turn: 'p_a', round: 2, 'participants.p_a': { kind: 'player', uid: 'a', order: 1 } });
    expect(live.get().turn).toBe('p_a');
  });

  it('FIX-01: remove the current card, «Наступний хід», «Повернути» → card back, turn stays on В, round 2', async () => {
    const doc = round2();
    setup(doc, threePlayers);
    const live = liveCombat(doc);
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: 'Меню: А' }));
    await userEvent.click(screen.getByRole('button', { name: 'Прибрати з бою' }));
    await userEvent.click(screen.getByRole('button', { name: 'Наступний хід' }));
    await userEvent.click(screen.getByRole('button', { name: 'Повернути' }));
    const c = live.get();
    expect(c.entries.map((e) => e.id)).toEqual(['p_a', 'p_b', 'p_v']);
    expect(c.turn).toBe('p_v');
    expect(c.round).toBe(2);
    expect(lastUpdate().turn).toBeUndefined();
  });

  it('turn changed on another device during the 5 s → «Повернути» keeps that turn', async () => {
    const doc = round2();
    setup(doc, threePlayers);
    const live = liveCombat(doc);
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: 'Меню: А' }));
    await userEvent.click(screen.getByRole('button', { name: 'Прибрати з бою' }));
    live.remote({ turn: 'p_v' });
    await userEvent.click(screen.getByRole('button', { name: 'Повернути' }));
    expect(live.get().turn).toBe('p_v');
    expect(live.get().entries).toHaveLength(3);
  });

  it('FIX-04: «Нижче» ×3 keeps the menu open; at the end «Нижче» is off and focus is on «Вище»', async () => {
    const five = [['a', 'А'], ['b', 'Б'], ['v', 'В'], ['g', 'Г'], ['d', 'Д']] as const;
    const doc = newCombatData(five.map(([uid]) => ({ uid })));
    setup(doc, five);
    const live = liveCombat(doc);
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: 'Меню: Б' }));
    const sheet = screen.getByRole('dialog', { name: 'Б' });
    for (let i = 0; i < 3; i++) await userEvent.click(within(sheet).getByRole('button', { name: 'Нижче' }));
    expect(live.get().entries.map((e) => e.id)).toEqual(['p_a', 'p_v', 'p_g', 'p_d', 'p_b']);
    expect(screen.getByRole('dialog', { name: 'Б' })).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Нижче' })).toBeDisabled();
    expect(within(sheet).getByRole('button', { name: 'Вище' })).toHaveFocus();
    // The queue under the sheet changed at once.
    const cards = screen.getAllByTestId('queue-card');
    expect(cards.at(-1)).toHaveTextContent('Б');
  });

  it('FIX-05: NPC screen — «Вище» changes the order, the menu stays open', async () => {
    const doc = started({ participants: { ...started().participants, n1: npc('Гоблін', 3) } });
    setup(doc);
    const live = liveCombat(doc);
    renderApp(signedIn(), ['/campaigns/k1/combat/npc/n1']);
    await userEvent.click(screen.getByRole('button', { name: 'Меню НПС' }));
    const sheet = screen.getByRole('dialog', { name: 'Гоблін' });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Вище' }));
    expect(live.get().entries.map((e) => e.id)).toEqual(['p_arin', 'n1', 'p_borin']);
    expect(screen.getByRole('dialog', { name: 'Гоблін' })).toBeInTheDocument();
  });

  it('CMB-28, CMB-26, CMB-27: «+» — only «Створити НПС або монстра» when all players are in; empty name is an error; «Додати 3»', async () => {
    setup(started());
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: 'Додати в бій' }));
    const add = screen.getByRole('dialog', { name: 'Додати в бій' });
    expect(within(add).queryByText('Гравці поза боєм')).toBeNull();
    await userEvent.click(within(add).getByRole('button', { name: 'Створити НПС або монстра' }));
    const form = screen.getByRole('dialog', { name: 'Створити НПС або монстра' });
    expect(form).toHaveFocus(); // AC-01
    await userEvent.click(within(form).getByRole('button', { name: 'Додати 1' }));
    expect(within(form).getByText('Введіть назву')).toBeInTheDocument();
    expect(within(form).getByRole('textbox', { name: 'Назва' })).toHaveFocus(); // AC-06
    expect(actions.updateCombat).not.toHaveBeenCalled();
    await userEvent.type(within(form).getByRole('textbox', { name: 'Назва' }), 'Гоблін');
    await userEvent.click(within(form).getByRole('button', { name: 'Більше' }));
    await userEvent.click(within(form).getByRole('button', { name: 'Більше' }));
    await userEvent.type(within(form).getByRole('textbox', { name: 'ХП макс.' }), '7');
    expect(within(form).getByText(/«Гоблін 1», «Гоблін 2», «Гоблін 3»/)).toBeInTheDocument();
    await userEvent.click(within(form).getByRole('button', { name: 'Додати 3' }));
    const update = lastUpdate();
    const values = Object.values(update) as { name: string; hp: number; hpMax: number }[];
    expect(values.map((v) => v.name)).toEqual(['Гоблін 1', 'Гоблін 2', 'Гоблін 3']);
    expect(values.every((v) => v.hp === 7 && v.hpMax === 7)).toBe(true);
  });

  it('CMB-03: a player out of combat is offered in «Додати в бій»', async () => {
    const d = started();
    const { p_arin: _, ...rest } = d.participants;
    setup({ ...d, participants: rest, out: { arin: true }, turn: 'p_borin' });
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: 'Додати в бій' }));
    await userEvent.click(screen.getByRole('button', { name: /Арін/ }));
    expect(lastUpdate()).toMatchObject({ 'participants.p_arin': { initiative: null, order: 3 } });
  });

  it('CMB-07: «Завершити бій» → «Ні» changes nothing; «Так, завершити» deletes', async () => {
    setup(started());
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: 'Завершити бій' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ні' }));
    expect(actions.endCombat).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Завершити бій' }));
    await userEvent.click(screen.getByRole('button', { name: 'Так, завершити' }));
    expect(actions.endCombat).toHaveBeenCalledWith('k1');
  });

  it('combat ended on another device while «Завершити бій?» is open: the dialog closes, «Бою немає»', async () => {
    setup(started());
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: 'Завершити бій' }));
    data.combats.k1 = { status: 'missing', fromCache: false, pending: false };
    push();
    expect(await screen.findByRole('heading', { name: 'Бою немає' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('CMB-05, CMB-06: NPC at 0 HP — «0 ХП» on the card, «Наступний хід» skips it', async () => {
    setup(started({ participants: { ...started().participants, n1: npc('Гоблін 2', 3, { hp: 0 }), n2: npc('Гоблін 3', 4) }, turn: 'p_borin' }));
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    expect(screen.getByRole('button', { name: /^Гоблін 2, НПС, 0 ХП/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Наступний хід' }));
    expect(lastUpdate()).toEqual({ turn: 'n2' });
  });

  it('CMB-16, CMB-18, CMB-19: phone — NPC card opens the NPC screen; AC saved by itself; empty name keeps the old one', async () => {
    setup(started({ participants: { ...started().participants, n1: npc('Гоблін 1', 3) } }));
    const { router } = renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: /^Гоблін 1, НПС/ }));
    expect(router.state.location.pathname).toBe('/campaigns/k1/combat/npc/n1');
    await userEvent.click(screen.getByRole('button', { name: 'Змінити' }));
    const ac = screen.getByRole('textbox', { name: 'КЗ' });
    await userEvent.clear(ac);
    await userEvent.type(ac, '15{Enter}');
    // Same value: nothing written.
    expect(actions.updateCombat).not.toHaveBeenCalled();
    await userEvent.clear(ac);
    await userEvent.type(ac, '16{Enter}');
    expect(lastUpdate()).toEqual({ 'participants.n1.ac': 16 });
    const name = screen.getByRole('textbox', { name: 'Назва' });
    await userEvent.clear(name);
    await userEvent.tab();
    expect(screen.getByText('Назва не може бути порожньою. Збережено стару: «Гоблін 1»')).toBeInTheDocument();
    expect(actions.updateCombat).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Назад' }));
    expect(router.state.location.pathname).toBe('/campaigns/k1/combat/npc/n1');
    await userEvent.click(screen.getByRole('button', { name: 'Плюс 1 ХП' }));
    expect(screen.getByRole('button', { name: 'Плюс 1 ХП' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Мінус 1 ХП' }));
    expect(lastUpdate()).toEqual({ 'participants.n1.hp': 6 });
    await userEvent.click(screen.getByRole('button', { name: 'Назад' }));
    expect(router.state.location.pathname).toBe('/campaigns/k1/combat');
  });

  it('CMB-20: NPC removed on another device — «Цього учасника вже немає в бою» with «До бою»', async () => {
    setup(started());
    const { router } = renderApp(signedIn(), ['/campaigns/k1/combat/npc/n9']);
    expect(screen.getByRole('heading', { name: 'Цього учасника вже немає в бою' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'До бою' }));
    expect(router.state.location.pathname).toBe('/campaigns/k1/combat');
  });

  it('CMB-17: phone — a player card opens the read-only sheet; ← returns to the queue', async () => {
    setup(started());
    const { router } = renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: /^Арін, Паладин рів\. 3/ }));
    expect(router.state.location.pathname).toBe('/campaigns/k1/characters/ch_arin');
  });

  it('CMB-21, CMB-25: «Стани ⚑» applies and removes a campaign state; applied ⚑ shows on the card', async () => {
    setup(started());
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: 'Меню: Борін' }));
    await userEvent.click(screen.getByRole('button', { name: 'Стани ⚑' }));
    const sheet = screen.getByRole('dialog', { name: 'Стани ⚑ · Борін' });
    await userEvent.click(within(sheet).getByRole('checkbox', { name: 'Позначений' }));
    expect(actions.applyState).toHaveBeenCalledWith({
      campaignId: 'k1',
      characterId: 'ch_borin',
      ownerUid: 'borin',
      state: 'Позначений',
      masterUid: 'u1',
    });
    data.appliedStates.k1 = ready([{ id: 's1', characterId: 'ch_borin', ownerUid: 'borin', state: 'Позначений', appliedAt: new Date() }]);
    push();
    expect(await within(sheet).findByRole('checkbox', { name: 'Позначений', checked: true })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Борін, .*Позначений \(накладений\)/ })).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('checkbox', { name: 'Позначений' }));
    expect(actions.removeAppliedState).toHaveBeenCalledWith('k1', 's1');
  });

  it('CMB-14, CMB-22: tablet — the panel shows whose turn it is; a tap selects another card', async () => {
    setViewport(1180);
    setup(started({ participants: { ...started().participants, n1: npc('Ватажок', 3) }, turn: 'n1' }));
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    const panel = screen.getByRole('region', { name: 'Вибрана картка' });
    expect(within(panel).getByRole('heading', { name: 'Ватажок' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Арін, Паладин рів\. 3/ }));
    expect(within(panel).queryByRole('heading', { name: 'Ватажок' })).toBeNull();
  });
});

describe('0.3 playtest fixes in combat (99, 105, 106, 111)', () => {
  it('PT-01 / PT-02 (99) / NPC 100 / 100 / tap HP, 50; 70; 120; «аб» / 50, 70, 100 (clamped); letters: error, nothing written', async () => {
    const doc = started({ participants: { ...started().participants, n1: npc('Огр', 3, { hp: 100, hpMax: 100 }) } });
    setup(doc);
    const live = liveCombat(doc);
    renderApp(signedIn(), ['/campaigns/k1/combat/npc/n1']);
    const typeHp = async (text: string) => {
      await userEvent.click(screen.getByRole('button', { name: /^ХП \d+ з 100\. Ввести точне значення$/ }));
      const f = screen.getByRole('textbox', { name: 'Поточні ХП' });
      expect(f).toHaveAttribute('inputmode', 'numeric');
      await userEvent.clear(f);
      await userEvent.type(f, `${text}{Enter}`);
    };
    await typeHp('50');
    expect(live.get().entries.find((e) => e.id === 'n1')).toMatchObject({ hp: 50, hpMax: 100 });
    await typeHp('70');
    expect(live.get().entries.find((e) => e.id === 'n1')).toMatchObject({ hp: 70 });
    await typeHp('120');
    expect(live.get().entries.find((e) => e.id === 'n1')).toMatchObject({ hp: 100, hpMax: 100 });
    const calls = actions.updateCombat.mock.calls.length;
    await typeHp('аб');
    expect(screen.getByRole('alert')).toHaveTextContent('Введіть ціле число');
    expect(actions.updateCombat).toHaveBeenCalledTimes(calls);
    // The max is in the form (223).
    expect(screen.queryByRole('textbox', { name: 'ХП макс.' })).toBeNull();
  });

  it('PT-10 (106) / NPC screen / trash «Прибрати з бою» / removed, queue with «Повернути»; NPC ⋮ has no «Прибрати з бою»; queue card ⋮ has it', async () => {
    const doc = started({ participants: { ...started().participants, n1: npc('Гоблін', 3) } });
    setup(doc);
    const live = liveCombat(doc);
    const { router } = renderApp(signedIn(), ['/campaigns/k1/combat/npc/n1']);
    await userEvent.click(screen.getByRole('button', { name: 'Меню НПС' }));
    const menu = screen.getByRole('dialog', { name: 'Гоблін' });
    expect(within(menu).queryByRole('button', { name: 'Прибрати з бою' })).not.toBeInTheDocument();
    expect(menu).not.toHaveTextContent('Повернути можна 5 с.');
    await userEvent.click(within(menu).getByRole('button', { name: 'Закрити' }));
    await userEvent.click(screen.getByRole('button', { name: 'Прибрати з бою' }));
    expect(router.state.location.pathname).toBe('/campaigns/k1/combat');
    expect(live.get().entries.map((e) => e.id)).not.toContain('n1');
    expect(screen.getByRole('button', { name: 'Повернути' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Меню: Арін' }));
    expect(within(screen.getByRole('dialog', { name: 'Арін' })).getByRole('button', { name: 'Прибрати з бою' })).toBeInTheDocument();
  });

  it('PT-09 (105) / queue out of order / sort / moved cards lit, no toast, SR text; sorted queue: no light', async () => {
    const doc = started({
      participants: { ...started().participants, n1: npc('Гоблін', 3, { initiative: 20 }) },
    });
    setup(doc);
    liveCombat(doc);
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: 'Сортувати за ініціативою' }));
    const cards = screen.getAllByTestId('queue-card');
    const lit = cards.filter((c) => c.className.includes('sortLit'));
    expect(lit.length).toBeGreaterThan(0);
    expect(screen.getByText('Чергу відсортовано за ініціативою')).toHaveClass('visually-hidden');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('PT-14 (111) / queue / look / the initiative plate says «ІНІЦ»', () => {
    setup(started({ participants: { ...started().participants, n1: npc('Гоблін', 3) } }));
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    expect(screen.getAllByText('ІНІЦ').length).toBeGreaterThan(0);
  });
});

describe('combat preparation (0.4, 149, 150, 167)', () => {
  const prepared = (over: Record<string, unknown> = {}) => {
    const d = newCombatData([{ uid: 'arin' }, { uid: 'borin' }], 'prep');
    return { ...d, ...over } as Record<string, unknown> & { participants: Record<string, Record<string, unknown>> };
  };

  it('CP-01 / no fight / «Підготувати бій» / startCombat with phase prep; the caption under the button', async () => {
    setup(null);
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    const prepare = screen.getByRole('button', { name: 'Підготувати бій' });
    expect(prepare).toHaveAccessibleDescription('Додайте монстрів та ініціативу заздалегідь, раунд 1 почнеться пізніше');
    await userEvent.click(prepare);
    expect(actions.startCombat).toHaveBeenCalledWith('k1', [{ uid: 'arin' }, { uid: 'borin' }], 'prep');
  });

  it('CP-01 / prep / look / «Підготовка бою», «ініціатива K з N», no round, turn, «ХІД», separator, «Наступний хід», no red dot', () => {
    const d = prepared();
    d.participants.p_arin!.initiative = 15;
    setup(d);
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    expect(screen.getByRole('heading', { name: 'Підготовка бою' })).toBeInTheDocument();
    expect(screen.getByText('2 учасники · ініціатива 1 з 2')).toBeInTheDocument();
    expect(screen.queryByText('ХІД')).toBeNull();
    expect(screen.queryByRole('separator')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Наступний хід' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Бій, іде бій' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Почати бій' })).toHaveAccessibleDescription(
      'Гравці не бачать підготовки. «Почати бій» відсортує чергу за ініціативою й почне раунд 1.',
    );
    expect(screen.getByRole('button', { name: 'Скасувати' })).toBeInTheDocument();
  });

  it('CP-02 / prep, 15 and 12 for players, two goblins 14 / «Почати бій» / one write: 15, 14, 14, 12; round 1, turn on the first', async () => {
    const d = prepared({
      participants: {
        ...prepared().participants,
        n1: npc('Гоблін 1', 3, { initiative: 14 }),
        n2: npc('Гоблін 2', 4, { initiative: 14 }),
      },
    });
    d.participants.p_arin!.initiative = 12;
    d.participants.p_borin!.initiative = 15;
    setup(d);
    const live = liveCombat(d);
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: 'Почати бій' }));
    expect(actions.updateCombat).toHaveBeenCalledTimes(1);
    expect(lastUpdate()).toMatchObject({ phase: 'active', round: 1, turn: 'p_borin' });
    expect(live.get().entries.map((e) => e.id)).toEqual(['p_borin', 'n1', 'n2', 'p_arin']);
    expect(await screen.findByRole('heading', { name: 'Раунд 1' })).toBeInTheDocument();
    expect(within(screen.getAllByTestId('queue-card')[0]!).getByText('ХІД')).toBeInTheDocument();
  });

  it('CP-04 / prep / «Скасувати» → confirm / endCombat', async () => {
    setup(prepared());
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: 'Скасувати' }));
    const dialog = screen.getByRole('dialog', { name: 'Скасувати підготовку?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Ні' }));
    expect(actions.endCombat).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Скасувати' }));
    await userEvent.click(screen.getByRole('button', { name: 'Так, скасувати' }));
    expect(actions.endCombat).toHaveBeenCalledWith('k1');
  });

  const sheetOf = (items: string[] = []) => {
    const pub = newPublicSheet();
    pub.system.conditions = { ...pub.system.conditions, data: { items, exhaustion: 0 } };
    return ready(pub);
  };
  const who = () => screen.getByRole('region', { name: 'Хто буде в бою' });
  const cardNames = () => screen.getAllByTestId('who-card').map((el) => el.querySelector('[class*="nm"]')?.textContent);
  const withGoblins = () => {
    const d = prepared();
    Object.assign(d.participants, { n1: npc('Гоблін 1', 3, { initiative: 14 }), n2: npc('Гоблін 2', 4, { initiative: 14 }) });
    return d;
  };

  for (const [device, width] of [['phone', 390], ['portrait tablet', 800], ['desktop', 1280]] as const) {
    it(`CP1-01, CP1-14 / no fight, ${device} / look, tap a card / read-only cards with ⚑, no fields, no «+», no write`, async () => {
      setViewport(width);
      setup(null);
      data.appliedStates.k1 = ready([
        { id: 'a1', characterId: 'ch_arin', ownerUid: 'arin', state: 'Отруєний', appliedBy: 'u1', appliedAt: null },
      ] as never);
      renderApp(signedIn(), ['/campaigns/k1/combat']);
      expect(within(who()).getByText('2 гравці · лише для перегляду')).toBeInTheDocument();
      const arin = within(who()).getByRole('listitem', { name: /^Арін, Паладин рів\. 3, онлайн, .*Отруєний \(накладений\)$/ });
      expect(within(who()).getAllByRole('listitem')).toHaveLength(2);
      expect(within(who()).queryByRole('button')).toBeNull();
      expect(within(who()).queryByRole('textbox')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Додати в бій' })).toBeNull();
      await userEvent.click(arin);
      expect(who()).toBeInTheDocument();
      expect(actions.startCombat).not.toHaveBeenCalled();
    });

    it(`CP1-15 / campaign without players, ${device} / open «Бій» / «Гравців ще немає»`, () => {
      setViewport(width);
      setup(null, []);
      renderApp(signedIn(), ['/campaigns/k1/combat']);
      expect(within(who()).getByText('Гравців ще немає')).toBeInTheDocument();
    });

    it(`CP1-02, CP1-05 / prep, ${device} / look / fields and «+»; no order buttons, no ⋮, no queue`, () => {
      setViewport(width);
      setup(withGoblins());
      renderApp(signedIn(), ['/campaigns/k1/combat']);
      expect(within(who()).getByText('натисніть картку, щоб відкрити')).toBeInTheDocument();
      expect(within(who()).getAllByRole('textbox').map((el) => el.getAttribute('aria-label'))).toEqual([
        'Ініціатива Арін',
        'Ініціатива Борін',
        'Ініціатива Гоблін 1',
        'Ініціатива Гоблін 2',
      ]);
      expect(screen.getByRole('button', { name: 'Додати в бій' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: width >= 1024 ? 'Скасувати підготовку' : 'Скасувати' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Бою немає' })).toBeNull();
      expect(screen.queryByRole('button', { name: /Сортувати|Вище|Нижче|Меню|Закрити панель/ })).toBeNull();
      expect(screen.queryByRole('list', { name: 'Черга бою' })).toBeNull();
      expect(screen.queryAllByTestId('queue-card')).toHaveLength(0);
    });
  }

  it('CP1-03, CP1-04, CP1-11 / prep, desktop / «+» → two goblins 14; 15 and 12 for players; «Почати бій» / at the end; one sorted write; queue left', async () => {
    setViewport(1280);
    const d = prepared();
    setup(d, [['arin', 'Арін'], ['borin', 'Борін']]);
    const live = liveCombat(d);
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: 'Додати в бій' }));
    const add = screen.getByRole('dialog', { name: 'Додати в бій' });
    expect(within(add).getByRole('button', { name: 'З бестіарію' })).toBeEnabled();
    await userEvent.click(within(add).getByRole('button', { name: 'Створити НПС або монстра' }));
    const form = screen.getByRole('dialog', { name: 'Створити НПС або монстра' });
    await userEvent.type(within(form).getByRole('textbox', { name: 'Назва' }), 'Гоблін');
    await userEvent.click(within(form).getByRole('button', { name: 'Більше' }));
    await userEvent.type(within(form).getByRole('textbox', { name: 'Ініціатива' }), '14');
    await userEvent.click(within(form).getByRole('button', { name: 'Додати 2' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(cardNames()).toEqual(['Арін', 'Борін', 'Гоблін 1', 'Гоблін 2']);

    await userEvent.type(screen.getByRole('textbox', { name: 'Ініціатива Арін' }), '12{Enter}');
    await userEvent.type(screen.getByRole('textbox', { name: 'Ініціатива Борін' }), '15');
    // Entering initiative sorts nothing (183).
    expect(cardNames()).toEqual(['Арін', 'Борін', 'Гоблін 1', 'Гоблін 2']);
    await userEvent.click(screen.getByRole('button', { name: 'Почати бій' }));
    expect(lastUpdate()).toMatchObject({ phase: 'active', round: 1, turn: 'p_borin' });
    expect(live.get().entries.map((e) => [e.kind === 'npc' ? e.name : e.uid, e.initiative])).toEqual([
      ['borin', 15],
      ['Гоблін 1', 14],
      ['Гоблін 2', 14],
      ['arin', 12],
    ]);
    expect(await screen.findByRole('heading', { name: 'Раунд 1' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Черга бою' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Вибрана картка' })).toBeInTheDocument();
  });

  it('prep / «Почати бій» right after typing, before the snapshot / sorts by the typed value', async () => {
    setup(prepared());
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.type(screen.getByRole('textbox', { name: 'Ініціатива Борін' }), '15');
    await userEvent.click(screen.getByRole('button', { name: 'Почати бій' }));
    expect(actions.updateCombat.mock.calls.map((call) => call[1])).toEqual([
      { 'participants.p_borin.initiative': 15 },
      expect.objectContaining({ phase: 'active', turn: 'p_borin' }),
    ]);
  });

  it('prep / initiative field: letters and Esc / nothing is saved, the stored value returns; cleared / null', async () => {
    const d = prepared();
    d.participants.p_arin!.initiative = 7;
    setup(d);
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    const field = screen.getByRole('textbox', { name: 'Ініціатива Арін' });
    await userEvent.clear(field);
    await userEvent.type(field, 'абв{Enter}');
    expect(field).toHaveValue('7');
    await userEvent.clear(field);
    await userEvent.type(field, '9{Escape}');
    expect(field).toHaveValue('7');
    expect(actions.updateCombat).not.toHaveBeenCalled();
    await userEvent.clear(field);
    await userEvent.tab();
    expect(lastUpdate()).toEqual({ 'participants.p_arin.initiative': null });
  });

  it('CP1-06, CP1-16 / prep, desktop / tap «Гоблін 1» / drawer with the editor; ✕, scrim and Esc close; the typed initiative stays', async () => {
    setViewport(1280);
    const d = withGoblins();
    setup(d);
    const live = liveCombat(d);
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    const open = async () => {
      await userEvent.click(screen.getByRole('button', { name: /^Гоблін 1, НПС/ }));
      return screen.getByRole('dialog', { name: 'Гоблін 1' });
    };
    let drawer = await open();
    expect(within(drawer).getByRole('button', { name: 'Прибрати з бою' })).toBeInTheDocument();
    expect(within(drawer).queryByRole('button', { name: 'Меню НПС' })).toBeNull();
    expect(drawer).toHaveFocus();
    await userEvent.click(within(drawer).getByRole('button', { name: 'Закрити' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    drawer = await open();
    await userEvent.click(drawer.previousElementSibling!);
    expect(screen.queryByRole('dialog')).toBeNull();

    drawer = await open();
    await userEvent.click(within(drawer).getByRole('button', { name: 'Змінити' }));
    const field = within(drawer).getByRole('textbox', { name: 'Ініціатива' });
    await userEvent.clear(field);
    await userEvent.type(field, '19{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(live.get().entries.find((e) => e.id === 'n1')?.initiative).toBe(19);
    expect(screen.getByRole('textbox', { name: 'Ініціатива Гоблін 1' })).toHaveValue('19');

    // «Стан» opens over the drawer: Esc closes only the upper one.
    drawer = await open();
    await userEvent.click(within(drawer).getByRole('button', { name: 'Стан' }));
    expect(screen.getAllByRole('dialog')).toHaveLength(2);
    await userEvent.keyboard('{Escape}');
    expect(screen.getAllByRole('dialog')).toEqual([drawer]);

    // The trash; «Повернути» brings it back to its place.
    await userEvent.click(within(drawer).getByRole('button', { name: 'Прибрати з бою' }));
    expect(cardNames()).toEqual(['Арін', 'Борін', 'Гоблін 2']);
    expect(lastUpdate()).not.toHaveProperty('turn');
    await userEvent.click(screen.getByRole('button', { name: 'Повернути' }));
    expect(cardNames()).toEqual(['Арін', 'Борін', 'Гоблін 1', 'Гоблін 2']);
    expect(lastUpdate()).not.toHaveProperty('turn');
  });

  it('CP1-06, CP1-13 / prep, desktop / tap a player / read-only sheet, no «Стани ⚑»; «Прибрати з бою», then back at the end through «+»', async () => {
    setViewport(1280);
    const d = withGoblins();
    setup(d);
    data.characters.ch_arin = ready(character('ch_arin', 'Арін') as never);
    data.publicSheets.ch_arin = sheetOf();
    liveCombat(d);
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: /^Арін, Паладин/ }));
    const drawer = screen.getByRole('dialog', { name: 'Арін' });
    expect(within(drawer).getByText('лише читання')).toBeInTheDocument();
    expect(within(drawer).getByRole('tablist')).toBeInTheDocument();
    expect(within(drawer).queryByRole('button', { name: /Стани ⚑/ })).toBeNull();
    await userEvent.click(within(drawer).getByRole('button', { name: 'Прибрати з бою' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(cardNames()).toEqual(['Борін', 'Гоблін 1', 'Гоблін 2']);
    await userEvent.click(screen.getByRole('button', { name: 'Додати в бій' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Арін/ }));
    expect(cardNames()).toEqual(['Борін', 'Гоблін 1', 'Гоблін 2', 'Арін']);
  });

  it('CP1-06 / prep, phone / a card opens its own screen: NPC without ⋮ and red dot; player with «Прибрати з бою»; «Повернути» in the list', async () => {
    const d = withGoblins();
    setup(d);
    data.characters.ch_arin = ready(character('ch_arin', 'Арін') as never);
    data.publicSheets.ch_arin = sheetOf();
    liveCombat(d);
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: /^Гоблін 1, НПС/ }));
    expect(await screen.findByRole('heading', { name: 'Гоблін 1' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Меню НПС' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Бій, іде бій' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Назад' }));

    await userEvent.click(await screen.findByRole('button', { name: /^Арін, Паладин/ }));
    expect(await screen.findByText('лише читання')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Прибрати з бою' }));
    expect(await screen.findByRole('heading', { name: 'Підготовка бою' })).toBeInTheDocument();
    expect(cardNames()).toEqual(['Борін', 'Гоблін 1', 'Гоблін 2']);
    await userEvent.click(screen.getByRole('button', { name: 'Повернути' }));
    expect(cardNames()).toEqual(['Арін', 'Борін', 'Гоблін 1', 'Гоблін 2']);
  });

  it('a running fight, phone / open a player / the read-only sheet has no «Прибрати з бою»', async () => {
    setup(started());
    data.characters.ch_arin = ready(character('ch_arin', 'Арін') as never);
    data.publicSheets.ch_arin = sheetOf();
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: /^Арін, Паладин/ }));
    expect(await screen.findByText('лише читання')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Прибрати з бою' })).toBeNull();
  });

  it('CP1-12 / prep / a player leaves the campaign, another joins / the card goes; the new one is written at the end without initiative', () => {
    const d = withGoblins();
    setup(d);
    const live = liveCombat(d);
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    act(() => {
      data.members.k1 = ready([master, member('borin', 'ch_borin'), member('lia', 'ch_lia')]);
      data.campaignCharacters.k1 = ready([character('ch_borin', 'Борін'), character('ch_lia', 'Лія')]);
      push();
    });
    expect(cardNames()).toEqual(['Борін', 'Гоблін 1', 'Гоблін 2', 'Лія']);
    expect(live.get().entries.at(-1)).toMatchObject({ uid: 'lia', initiative: null });
  });

  it('CP1-07 / prep cancelled on another device with a drawer open / the locked screen, nothing stays open', () => {
    setViewport(1280);
    setup(withGoblins());
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    act(() => screen.getByRole('button', { name: /^Гоблін 1, НПС/ }).click());
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    act(() => {
      data.combats.k1 = { status: 'missing', fromCache: false, pending: false };
      push();
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Бою немає' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Додати в бій' })).toBeNull();
  });
});

describe('Temporary HP of a player in the queue (0.5.1, decision 222)', () => {
  const sheetWithTemp = (temp: number) => {
    const sheet = newPublicSheet();
    sheet.system.hp.data.temp = temp;
    return ready(sheet);
  };

  it('FX5-10, FX5-11, FX5-12: «+5» after the maximum, live, gone at 0; the bar ignores it; kept from the cache', () => {
    setup(started());
    data.publicSheets.ch_arin = sheetWithTemp(5);
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    const card = () => screen.getAllByTestId('queue-card')[0]!;
    expect(card()).toHaveTextContent('ХП 24 / 31 +5');
    expect(within(card()).getByRole('button', { name: /^Арін, .*ХП 24 \/ 31, тимчасові ХП: 5, КЗ 16/ })).toBeInTheDocument();
    expect(card().querySelector('i')).toHaveStyle({ width: '77%' });
    // No sheet yet: nothing extra.
    expect(screen.getAllByTestId('queue-card')[1]!).not.toHaveTextContent('+');

    data.publicSheets.ch_arin = sheetWithTemp(3);
    act(() => push());
    expect(card()).toHaveTextContent('ХП 24 / 31 +3');
    // Master offline: the last known value from the cache.
    data.publicSheets.ch_arin = { ...sheetWithTemp(3), fromCache: true };
    act(() => push());
    expect(card()).toHaveTextContent('+3');

    data.publicSheets.ch_arin = sheetWithTemp(0);
    act(() => push());
    expect(card()).not.toHaveTextContent('+');
    expect(within(card()).getByRole('button', { name: /^Арін, / }).getAttribute('aria-label')).not.toContain('тимчасові');
  });

  it('FX5-13: the player is removed from the campaign, the sheet is denied — the card goes, no error', () => {
    setup(started());
    data.publicSheets.ch_arin = sheetWithTemp(5);
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    data.publicSheets.ch_arin = { status: 'error', error: new Error('permission-denied') };
    act(() => push());
    expect(screen.getAllByTestId('queue-card')).toHaveLength(2);
    setup(started(), [['borin', 'Борін']]);
    act(() => push());
    expect(screen.getAllByTestId('queue-card')).toHaveLength(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('0.10.4: at least one participant, the sort button', () => {
  const START = 'Почати бій';
  const NEED = 'Додайте хоча б одного учасника';
  beforeEach(() => void actions.updateCombat.mockResolvedValue(undefined));

  it('PF-10: a campaign without players — «Почати бій» is off with the reason, on «Бою немає» and in preparation; one NPC turns it on', () => {
    setup(null, []);
    const none = renderApp(signedIn(), ['/campaigns/k1/combat']);
    expect(screen.getByRole('button', { name: START })).toBeDisabled();
    expect(screen.getByRole('button', { name: START })).toHaveAccessibleDescription(NEED);
    expect(screen.getByRole('button', { name: 'Підготувати бій' })).toBeEnabled();
    none.unmount();
    setup({ ...newCombatData([], 'prep') }, []);
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    expect(screen.getByRole('button', { name: START })).toBeDisabled();
    expect(screen.getByRole('button', { name: START })).toHaveAccessibleDescription(NEED);
    act(() => {
      setup({ ...newCombatData([], 'prep'), participants: { n_1: npc('Орк', 1) } }, []);
      push();
    });
    expect(screen.getByRole('button', { name: START })).toBeEnabled();
  });

  for (const width of [390, 1280]) {
    it(`PF-11, PF-12 / ${width} px / round 3, the last one removed / the empty screen, «Повернути» works, both actions; nothing else`, async () => {
      setViewport(width);
      setup({ ...started({ round: 3, turn: 'n_1' }), participants: { n_1: npc('Орк', 1) } }, []);
      renderApp(signedIn(), ['/campaigns/k1/combat']);
      if (width === 390) {
        await userEvent.click(screen.getByRole('button', { name: 'Меню: Орк' }));
        await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Прибрати з бою/ }));
      } else {
        await userEvent.click(screen.getByRole('button', { name: 'Прибрати з бою' }));
      }
      act(() => {
        setup({ ...started({ round: 3, turn: null }), participants: {} }, []);
        push();
      });
      expect(screen.getByRole('heading', { name: 'У бою нікого немає' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Раунд 3' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Повернути' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Наступний хід|Сортувати|^Додати в бій$/ })).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: 'Додати учасників' }));
      await userEvent.click(within(screen.getByRole('dialog', { name: 'Додати в бій' })).getByRole('button', { name: 'Закрити' }));
      await userEvent.click(screen.getByRole('button', { name: 'Завершити бій' }));
      expect(screen.getByRole('dialog', { name: 'Завершити бій?' })).toBeInTheDocument();
    });
  }

  it('PF-04: the order is right already / «Сортувати» / the check mark for a second, no card is lit', async () => {
    setup({ ...started(), participants: { n_1: npc('Орк', 1, { initiative: 18 }), n_2: npc('Гоблін', 2, { initiative: 5 }) } }, []);
    const { container } = renderApp(signedIn(), ['/campaigns/k1/combat']);
    const button = screen.getByRole('button', { name: 'Сортувати за ініціативою' });
    await userEvent.click(button);
    expect(button.querySelector('.lucide-check')).not.toBeNull();
    expect(container.querySelector('[class*="sortLit"]')).toBeNull();
    await act(() => new Promise((done) => setTimeout(done, 1100)));
    expect(button.querySelector('.lucide-check')).toBeNull();
  });
});
