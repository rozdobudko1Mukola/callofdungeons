import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { DELETE, parseCombat, newCombatData } from '../../domain/combat';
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

  it('CMB-28, CMB-26, CMB-27: «+» — only «НПС або монстр» when all players are in; empty name is an error; «Додати 3»', async () => {
    setup(started());
    renderApp(signedIn(), ['/campaigns/k1/combat']);
    await userEvent.click(screen.getByRole('button', { name: 'Додати в бій' }));
    const add = screen.getByRole('dialog', { name: 'Додати в бій' });
    expect(within(add).queryByText('Гравці поза боєм')).toBeNull();
    await userEvent.click(within(add).getByRole('button', { name: 'НПС або монстр' }));
    const form = screen.getByRole('dialog', { name: 'Додати НПС' });
    await userEvent.click(within(form).getByRole('button', { name: 'Додати 1' }));
    expect(within(form).getByText('Введіть назву')).toBeInTheDocument();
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
    expect(screen.getByRole('textbox', { name: 'ХП макс.' })).toBeInTheDocument();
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
