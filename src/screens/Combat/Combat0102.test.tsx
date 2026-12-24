import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { newCombatData, parseCombat } from '../../domain/combat';
import { actions, data, push, ready } from '../../test/mocks';
import { renderApp, signedIn } from '../../test/session';
import { act } from 'react';

// 0.10.2, part A (docs/tasks/0.10.2-break-ui-fixes.md): decisions 277, 278.

const NOW = Date.now();
const PLAYERS = [['arin', 'Арін'], ['borin', 'Борін']] as const;

const roster = (uids: readonly string[]) => {
  data.members.k1 = ready([
    { id: 'k1_u1', campaignId: 'k1', uid: 'u1', role: 'master', displayName: 'М', characterId: null, joinedAt: null, lastSeenAt: null },
    ...uids.map((uid) => ({
      id: `k1_${uid}`,
      campaignId: 'k1',
      uid,
      role: 'player',
      displayName: uid,
      characterId: `ch_${uid}`,
      joinedAt: new Date(NOW - 60_000),
      lastSeenAt: new Date(NOW - 30_000),
    })),
  ]);
  data.campaignCharacters.k1 = ready(
    PLAYERS.filter(([uid]) => uids.includes(uid)).map(([uid, name]) => ({
      id: `ch_${uid}`,
      ownerUid: uid,
      characterCode: 'N4RXK7QM',
      campaignId: 'k1',
      unlinkReason: null,
      name,
      className: 'Паладин',
      level: 3,
      race: '',
      summary: { hp: 24, hpMax: 31, ac: 16, passivePerception: 13, initiativeBonus: 2 },
      lastChangedAt: null,
      createdAt: null,
    })),
  );
};

const npc = { kind: 'npc', order: 3, initiative: -2, name: 'Гоблін-лучник із засідки 2', hp: 7, hpMax: 7, ac: 15, conditions: { items: [], exhaustion: 0 }, notes: '', group: null, groupIndex: null };

function setup(over: Record<string, unknown> = {}, phase: 'active' | 'prep' = 'active') {
  const d = { ...newCombatData(PLAYERS.map(([uid]) => ({ uid })), phase), ...over } as Record<string, unknown> & { participants: Record<string, object> };
  d.participants = { ...d.participants, n1: npc };
  d.participants.p_borin = { ...d.participants.p_borin, initiative: -2 };
  data.campaigns.k1 = ready({ id: 'k1', name: 'Копальні', masterUid: 'u1', settings: { distanceUnit: 'm', weightUnit: 'kg', abilityNames: [], conditions: [] } });
  data.combats.k1 = ready(parseCombat(d));
  roster(['arin', 'borin']);
  renderApp(signedIn(), ['/campaigns/k1/combat']);
  return d;
}

const card = (name: string) => screen.getAllByTestId('queue-card').find((c) => c.textContent?.includes(name))!;

describe('0.10.2: the combat', () => {
  it('TURN-02, TURN-06: no class and level on the card whose turn it is, its label keeps them', () => {
    const d = setup();
    expect(card('Арін')).toHaveTextContent('ХІД');
    expect(card('Арін')).not.toHaveTextContent('рів. 3');
    expect(within(card('Арін')).getByRole('button', { name: /^Арін, Паладин рів\. 3, ХІД/ })).toBeInTheDocument();
    expect(card('Борін')).toHaveTextContent('Паладин рів. 3');

    act(() => {
      data.combats.k1 = ready(parseCombat({ ...d, turn: 'p_borin' }));
      push();
    });
    expect(card('Арін')).toHaveTextContent('Паладин рів. 3');
    expect(card('Борін')).not.toHaveTextContent('рів. 3');
  });

  it('TURN-05: the player whose turn it is leaves the campaign — «ХІД» on the next card', () => {
    setup();
    act(() => {
      roster(['borin']);
      push();
    });
    expect(screen.getAllByTestId('queue-card')).toHaveLength(2);
    expect(card('Борін')).toHaveTextContent('ХІД');
    expect(card('Борін')).not.toHaveTextContent('рів. 3');
  });

  it('NUM-01, MIN-01: the number of an NPC apart from its text; «−2» on both cards and in the field', async () => {
    setup();
    expect(card('Гоблін')).toHaveTextContent('Гоблін-лучник із засідки 2');
    expect(within(card('Гоблін')).getByText('2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Гоблін-лучник із засідки 2, НПС, Ініціатива −2,/ })).toBeInTheDocument();
    const ini = screen.getByRole('button', { name: 'Ініціатива Борін: −2' });
    expect(ini).toHaveTextContent('−2');
    await userEvent.click(ini);
    const field = screen.getByRole('textbox', { name: 'Ініціатива Борін' });
    expect(field).toHaveValue('−2');
    await userEvent.type(field, '{Enter}');
    expect(actions.updateCombat).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Ініціатива Борін: −2' }));
    await userEvent.clear(screen.getByRole('textbox', { name: 'Ініціатива Борін' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Ініціатива Борін' }), '-3{Enter}');
    expect(actions.updateCombat.mock.calls.at(-1)?.[1]).toEqual({ 'participants.p_borin.initiative': -3 });
  });

  it('MIN-01: the preparation shows «−2» in the field, saves nothing by itself, takes «−3»', async () => {
    setup({}, 'prep');
    const field = screen.getByRole('textbox', { name: 'Ініціатива Борін' });
    expect(field).toHaveValue('−2');
    await userEvent.click(field);
    await userEvent.tab();
    expect(actions.updateCombat).not.toHaveBeenCalled();
    await userEvent.clear(field);
    await userEvent.type(field, '−3{Enter}');
    expect(actions.updateCombat.mock.calls.at(-1)?.[1]).toEqual({ 'participants.p_borin.initiative': -3 });
  });
});
