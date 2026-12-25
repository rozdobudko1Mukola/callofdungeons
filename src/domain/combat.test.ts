import { describe, expect, it } from 'vitest';
import {
  addNpcsUpdate,
  appliedStateId,
  addPlayerUpdate,
  batchNames,
  canMove,
  checkNpcName,
  currentEntry,
  DELETE,
  dragUpdate,
  moveUpdate,
  newCombatData,
  nextTurnUpdate,
  npcHpStep,
  npcMaxUpdate,
  parseCombat,
  parseSmallInt,
  shownNumber,
  splitNumber,
  playersOut,
  prepSafe,
  queueRows,
  startFromPrepUpdate,
  withInitiative,
  reconcileUpdate,
  removeUpdate,
  sortUpdate,
  undoRemoveUpdate,
  visibleEntries,
  type Combat,
  type NpcEntry,
  type RosterPlayer,
} from './combat';

type Data = Record<string, unknown>;

/** Applies a field-path update the way Firestore does (dots = nested maps). */
function apply(doc: Data, update: Data | null): Data {
  const next = structuredClone(doc);
  for (const [path, value] of Object.entries(update ?? {})) {
    const keys = path.split('.');
    let at = next as Data;
    for (const k of keys.slice(0, -1)) {
      if (!at[k] || typeof at[k] !== 'object') at[k] = {};
      at = at[k] as Data;
    }
    const last = keys[keys.length - 1] ?? '';
    if (value === DELETE) delete at[last];
    else at[last] = structuredClone(value);
  }
  return next;
}

const roster = (...uids: string[]): RosterPlayer[] => uids.map((uid) => ({ uid }));
let seq = 0;
const newId = () => `id${++seq}`;

function start(...uids: string[]) {
  return newCombatData(roster(...uids));
}

function view(doc: Data, players: RosterPlayer[]) {
  const c = parseCombat(doc);
  const visible = visibleEntries(c, players);
  return { c, visible };
}

const names = (doc: Data, players: RosterPlayer[]) => {
  const { c, visible } = view(doc, players);
  return queueRows(c, visible).map((r) => (r.kind === 'separator' ? `|${r.round}` : r.entry.id));
};

const setInit = (doc: Data, inits: Record<string, number>) =>
  apply(doc, Object.fromEntries(Object.entries(inits).map(([id, v]) => [`participants.${id}.initiative`, v])));

describe('combat manager (spec/combat.md 37–67)', () => {
  it('CMB-01: start — every player of the campaign, no initiative, round 1', () => {
    const doc = start('a', 'b', 'c');
    const { c } = view(doc, roster('a', 'b', 'c'));
    expect(c.round).toBe(1);
    expect(c.entries.map((e) => [e.id, e.initiative])).toEqual([
      ['p_a', null],
      ['p_b', null],
      ['p_c', null],
    ]);
    // Separator at the end at the start (62).
    expect(names(doc, roster('a', 'b', 'c'))).toEqual(['p_a', 'p_b', 'p_c', '|2']);
  });

  it('CMB-02, CMB-03: remove a player, «Повернути» restores place and initiative; «+ гравець» adds at the end without initiative', () => {
    const players = roster('a', 'b', 'c');
    let doc = setInit(start('a', 'b', 'c'), { p_b: 14 });
    const { c, visible } = view(doc, players);
    const r = removeUpdate(c, visible, 'p_b');
    if (!r) throw new Error();
    doc = apply(doc, r.update);
    expect(names(doc, players)).toEqual(['p_a', 'p_c', '|2']);
    expect(playersOut(parseCombat(doc), players)).toEqual(['b']);
    const undone = apply(doc, undoRemoveUpdate(r.removed, parseCombat(doc)));
    expect(names(undone, players)).toEqual(['p_a', 'p_b', 'p_c', '|2']);
    expect(parseCombat(undone).entries[1]?.initiative).toBe(14);
    expect(parseCombat(undone).out).toEqual([]);
    // Without «Повернути»: «+ гравець».
    const added = apply(doc, addPlayerUpdate(parseCombat(doc), 'b'));
    expect(names(added, players)).toEqual(['p_a', 'p_c', 'p_b', '|2']);
    expect(parseCombat(added).entries[2]?.initiative).toBeNull();
    expect(parseCombat(added).out).toEqual([]);
  });

  it('CMB-04, CMB-26: batch ×4 — numbered names, own HP each, one initiative, together at the end', () => {
    const doc = start('a');
    const { update, ids } = addNpcsUpdate(parseCombat(doc), { name: 'Гоблін', count: 4, hpMax: 7, ac: 15, initiative: 12 }, newId);
    const next = parseCombat(apply(doc, update));
    const npcs = next.entries.filter((e): e is NpcEntry => e.kind === 'npc');
    expect(npcs.map((n) => n.name)).toEqual(['Гоблін 1', 'Гоблін 2', 'Гоблін 3', 'Гоблін 4']);
    expect(npcs.every((n) => n.hp === 7 && n.hpMax === 7 && n.initiative === 12 && n.ac === 15)).toBe(true);
    expect(new Set(npcs.map((n) => n.group)).size).toBe(1);
    expect(next.entries.map((e) => e.id)).toEqual(['p_a', ...ids]);
  });

  it('one NPC keeps its name; long names shortened so the number fits in 40', () => {
    expect(batchNames('Ватажок', 1)).toEqual(['Ватажок']);
    const long = 'я'.repeat(40);
    expect(batchNames(long, 12)[11]).toBe(`${'я'.repeat(37)} 12`);
  });

  it('CMB-27: empty name is an error', () => {
    expect(checkNpcName('   ')).toEqual({ ok: false, reason: 'empty' });
    expect(checkNpcName(' Гоблін ')).toEqual({ ok: true, name: 'Гоблін' });
    expect(checkNpcName('я'.repeat(41))).toEqual({ ok: false, reason: 'tooLong' });
  });

  it('CMB-05: NPC HP only by 1 within 0…max; the button is off at the bound', () => {
    const npc: NpcEntry = {
      kind: 'npc', id: 'n', order: 1, initiative: null, name: 'Г', hp: 1, hpMax: 7, ac: null,
      conditions: { items: [], exhaustion: 0 }, notes: '', group: null, groupIndex: null,
    };
    expect(npcHpStep(npc, -1)).toBe(0);
    expect(npcHpStep({ ...npc, hp: 0 }, -1)).toBeNull();
    expect(npcHpStep({ ...npc, hp: 7 }, 1)).toBeNull();
    expect(npcHpStep({ ...npc, hpMax: null, hp: null }, 1)).toBeNull();
    expect(npcMaxUpdate({ ...npc, hp: 7 }, 5)).toEqual({ 'participants.n.hpMax': 5, 'participants.n.hp': 5 });
    expect(npcMaxUpdate({ ...npc, hp: null, hpMax: null }, 9)).toEqual({ 'participants.n.hpMax': 9, 'participants.n.hp': 9 });
    expect(npcMaxUpdate(npc, 9)).toEqual({ 'participants.n.hpMax': 9 });
  });

  it('CMB-06: «Наступний хід» skips an NPC at 0 HP; players at 0 HP are not skipped', () => {
    let doc = start('a', 'b');
    doc = apply(doc, addNpcsUpdate(parseCombat(doc), { name: 'Гоблін', count: 2, hpMax: 7, ac: null, initiative: null }, newId).update);
    const players = roster('a', 'b');
    const goblin1 = parseCombat(doc).entries[2]!.id;
    const goblin2 = parseCombat(doc).entries[3]!.id;
    doc = apply(doc, { [`participants.${goblin1}.hp`]: 0, turn: 'p_b' });
    const { c, visible } = view(doc, players);
    expect(nextTurnUpdate(c, visible)).toEqual({ turn: goblin2 });
  });

  it('CMB-23, CMB-24: the queue rotates; the separator marks the next round', () => {
    const players = roster('liia', 'arin', 'borin');
    let doc = setInit(start('liia', 'arin', 'borin'), { p_liia: 19, p_arin: 14, p_borin: 11 });
    doc = apply(doc, { round: 3, turn: 'p_arin' });
    expect(names(doc, players)).toEqual(['p_arin', 'p_borin', '|4', 'p_liia']);
    let v = view(doc, players);
    doc = apply(doc, nextTurnUpdate(v.c, v.visible));
    expect(names(doc, players)).toEqual(['p_borin', '|4', 'p_liia', 'p_arin']);
    v = view(doc, players);
    doc = apply(doc, nextTurnUpdate(v.c, v.visible));
    expect(parseCombat(doc).round).toBe(4);
    expect(names(doc, players)).toEqual(['p_liia', 'p_arin', 'p_borin', '|5']);
  });

  it('removing the card whose turn it is moves the turn to the next card', () => {
    const players = roster('a', 'b', 'c');
    let doc = apply(start('a', 'b', 'c'), { turn: 'p_c' });
    const { c, visible } = view(doc, players);
    const r = removeUpdate(c, visible, 'p_c');
    doc = apply(doc, r!.update);
    expect(parseCombat(doc).turn).toBe('p_a');
    expect(parseCombat(doc).round).toBe(2);
    expect(names(doc, players)).toEqual(['p_a', 'p_b', '|3']);
    // «Повернути» gives the turn back.
    const undone = apply(doc, undoRemoveUpdate(r!.removed, parseCombat(doc)));
    expect(parseCombat(undone).turn).toBe('p_c');
    expect(parseCombat(undone).round).toBe(1);
  });

  describe('«Повернути» keeps a passed turn (75)', () => {
    const players = roster('a', 'b', 'c');
    const round2 = () => apply(start('a', 'b', 'c'), { round: 2, turn: 'p_a' });

    it('FIX-01: remove the current card, «Наступний хід», «Повернути» → card back, turn and round stay', () => {
      let doc = round2();
      let v = view(doc, players);
      const r = removeUpdate(v.c, v.visible, 'p_a')!;
      doc = apply(doc, r.update);
      expect(parseCombat(doc).turn).toBe('p_b');
      v = view(doc, players);
      doc = apply(doc, nextTurnUpdate(v.c, v.visible));
      const undone = apply(doc, undoRemoveUpdate(r.removed, parseCombat(doc)));
      expect(names(undone, players)).toEqual(['p_c', '|3', 'p_a', 'p_b']);
      expect(parseCombat(undone).turn).toBe('p_c');
      expect(parseCombat(undone).round).toBe(2);
    });

    it('FIX-02: remove the current card, «Повернути» at once → turn and round back', () => {
      let doc = round2();
      const v = view(doc, players);
      const r = removeUpdate(v.c, v.visible, 'p_a')!;
      doc = apply(doc, r.update);
      const undone = apply(doc, undoRemoveUpdate(r.removed, parseCombat(doc)));
      expect(names(undone, players)).toEqual(['p_a', 'p_b', 'p_c', '|3']);
      expect(parseCombat(undone).turn).toBe('p_a');
      expect(parseCombat(undone).round).toBe(2);
    });

    it('removing the last card whose turn it is and passing to the next round: round stays too', () => {
      let doc = apply(start('a', 'b', 'c'), { round: 2, turn: 'p_c' });
      const v = view(doc, players);
      const r = removeUpdate(v.c, v.visible, 'p_c')!;
      doc = apply(doc, r.update);
      expect(parseCombat(doc).round).toBe(3);
      // Another device moved the turn by dragging (round unchanged, turn changed).
      doc = apply(doc, { turn: 'p_b' });
      const undone = apply(doc, undoRemoveUpdate(r.removed, parseCombat(doc)));
      expect(parseCombat(undone).turn).toBe('p_b');
      expect(parseCombat(undone).round).toBe(3);
    });

    it('FIX-03: remove a non-current card, «Наступний хід», «Повернути» → turn untouched', () => {
      let doc = round2();
      let v = view(doc, players);
      const r = removeUpdate(v.c, v.visible, 'p_b')!;
      expect(r.update.turn).toBeUndefined();
      doc = apply(doc, r.update);
      v = view(doc, players);
      doc = apply(doc, nextTurnUpdate(v.c, v.visible));
      const up = undoRemoveUpdate(r.removed, parseCombat(doc));
      expect(up.turn).toBeUndefined();
      expect(up.round).toBeUndefined();
      const undone = apply(doc, up);
      expect(parseCombat(undone).turn).toBe('p_c');
      expect(names(undone, players)).toEqual(['p_c', '|3', 'p_a', 'p_b']);
    });
  });

  it('CMB-10: a character added to the campaign mid-combat joins at the end; removed by the master stays out', () => {
    let doc = start('a', 'b');
    const v = view(doc, roster('a', 'b'));
    doc = apply(doc, removeUpdate(v.c, v.visible, 'p_b')!.update);
    const players = roster('a', 'b', 'd');
    const up = reconcileUpdate(parseCombat(doc), players, true);
    doc = apply(doc, up);
    expect(names(doc, players)).toEqual(['p_a', 'p_d', '|2']);
    expect(reconcileUpdate(parseCombat(doc), players, true)).toBeNull();
  });

  it('a player removed from the campaign leaves combat (only with a live roster); replaced keeps place and initiative', () => {
    let doc = setInit(start('a', 'b', 'c'), { p_b: 15 });
    doc = apply(doc, { turn: 'p_b' });
    const without = roster('a', 'c');
    // Hidden at once, the turn shows on the next card.
    const { c, visible } = view(doc, without);
    expect(currentEntry(c, visible)?.id).toBe('p_c');
    expect(reconcileUpdate(c, without, false)).toBeNull();
    doc = apply(doc, reconcileUpdate(c, without, true));
    expect(parseCombat(doc).entries.map((e) => e.id)).toEqual(['p_a', 'p_c']);
    expect(parseCombat(doc).turn).toBe('p_c');
    // Replacement = same membership uid: nothing to do, initiative kept.
    const kept = setInit(start('a', 'b'), { p_b: 15 });
    expect(reconcileUpdate(parseCombat(kept), roster('a', 'b'), true)).toBeNull();
  });

  it('CMB-11: «Вище» on card 3 makes it second; «Вище» is off on the first card', () => {
    const players = roster('a', 'b', 'c', 'd');
    let doc = start('a', 'b', 'c', 'd');
    const { visible } = view(doc, players);
    expect(canMove(visible, 'p_a', -1)).toBe(false);
    expect(canMove(visible, 'p_d', 1)).toBe(false);
    doc = apply(doc, moveUpdate(visible, 'p_c', -1));
    expect(parseCombat(doc).entries.map((e) => e.id)).toEqual(['p_a', 'p_c', 'p_b', 'p_d']);
  });

  it('CMB-29: sort by initiative — every card by its own initiative (286), ties keep their order, empty last', () => {
    let doc = start('a', 'b');
    doc = apply(doc, addNpcsUpdate(parseCombat(doc), { name: 'Гоблін', count: 2, hpMax: 7, ac: null, initiative: 15 }, newId).update);
    const [g1, g2] = parseCombat(doc).entries.slice(2).map((e) => e.id) as [string, string];
    doc = setInit(doc, { p_a: 15, [g2]: 18 });
    const players = roster('a', 'b');
    const v = view(doc, players);
    doc = apply(doc, sortUpdate(v.c, v.visible));
    expect(parseCombat(doc).entries.map((e) => e.id)).toEqual([g2, 'p_a', g1, 'p_b']);
    // Round 1 not started: the turn goes to the new first.
    expect(parseCombat(doc).turn).toBe(g2);
  });

  it('PF-01, PF-02: a batch 8, 12, 18 and a goblin 5 without players → 18, 12, 8, 5; an equal batch stays together by number', () => {
    let doc = start();
    doc = apply(doc, addNpcsUpdate(parseCombat(doc), { name: 'Орк', count: 3, hpMax: 15, ac: 13, initiative: 8 }, newId).update);
    const [o1, o2, o3] = parseCombat(doc).entries.map((e) => e.id) as [string, string, string];
    doc = apply(doc, addNpcsUpdate(parseCombat(doc), { name: 'Гоблін', count: 1, hpMax: 7, ac: 15, initiative: 5 }, newId).update);
    const gob = parseCombat(doc).entries[3]!.id;
    const sorted = () => {
      const v = view(doc, roster());
      doc = apply(doc, sortUpdate(v.c, v.visible));
      return parseCombat(doc).entries.map((e) => e.id);
    };
    doc = setInit(doc, { [o2]: 12, [o3]: 18 });
    expect(sorted()).toEqual([o3, o2, o1, gob]);
    doc = setInit(doc, { [o1]: 5, [o2]: 5, [o3]: 5 });
    expect(sorted()).toEqual([o1, o2, o3, gob]);
  });

  it('PF-03: round 2 / sort / the turn stays with the same participant', () => {
    let doc = apply(start('a', 'b'), { turn: 'p_b', round: 2 });
    doc = setInit(doc, { p_a: 5, p_b: 10 });
    const v = view(doc, roster('a', 'b'));
    doc = apply(doc, sortUpdate(v.c, v.visible));
    expect(parseCombat(doc).turn).toBe('p_b');
  });

  it('PF-11: round 3, the only NPC removed, another added / the round stays, the turn is the new one\'s', () => {
    let doc = start();
    doc = apply(doc, addNpcsUpdate(parseCombat(doc), { name: 'Орк', count: 1, hpMax: 15, ac: 13, initiative: null }, newId).update);
    const orc = parseCombat(doc).entries[0]!.id;
    doc = apply(doc, { turn: orc, round: 3 });
    const v = view(doc, roster());
    doc = apply(doc, removeUpdate(v.c, v.visible, orc)!.update);
    expect(parseCombat(doc)).toMatchObject({ round: 3, turn: null, entries: [] });
    doc = apply(doc, addNpcsUpdate(parseCombat(doc), { name: 'Гоблін', count: 2, hpMax: 7, ac: 15, initiative: null }, newId).update);
    const after = view(doc, roster());
    expect(currentEntry(after.c, after.visible)?.id).toBe(after.visible[0]!.id);
    expect(after.c.round).toBe(3);
  });

  it('drag on the rotated queue: the stored order starts after the separator', () => {
    const players = roster('a', 'b', 'c', 'd');
    let doc = apply(start('a', 'b', 'c', 'd'), { turn: 'p_c', round: 2 });
    expect(names(doc, players)).toEqual(['p_c', 'p_d', '|3', 'p_a', 'p_b']);
    // Move «a» above the separator, after «d».
    const v = view(doc, players);
    doc = apply(doc, dragUpdate(v.c, v.visible, ['p_c', 'p_d', 'p_a', 'p_b'], 3));
    expect(names(doc, players)).toEqual(['p_c', 'p_d', 'p_a', '|3', 'p_b']);
    expect(parseCombat(doc).turn).toBe('p_c');
  });

  it('player removed and the campaign roster from cache: nothing is deleted', () => {
    const c: Combat = parseCombat(start('a'));
    expect(reconcileUpdate(c, [], false)).toBeNull();
  });

  it('applied state id: one per character and state, letter case ignored, path-safe', () => {
    expect(appliedStateId('ch1', 'Отруєний')).toBe(appliedStateId('ch1', 'отруєний'));
    expect(appliedStateId('ch1', 'Отруєний')).not.toBe(appliedStateId('ch1', 'Осліплений'));
    expect(appliedStateId('ch1', 'Отруєний')).toMatch(/^ch1_[0-9a-f]{16}$/);
  });

  it('numbers typed in NPC fields', () => {
    expect(parseSmallInt('')).toBeNull();
    expect(parseSmallInt(' 15 ')).toBe(15);
    expect(parseSmallInt('-2')).toBe(-2);
    expect(parseSmallInt('1.5')).toBeUndefined();
    expect(parseSmallInt('abc')).toBeUndefined();
    expect(parseSmallInt('1000')).toBeUndefined();
    expect(parseSmallInt('-1', 0)).toBeUndefined();
  });
});

describe('0.10.2: how names and numbers are shown (277)', () => {
  it('NUM-02, NUM-03: only a space and digits at the end are the number', () => {
    expect(splitNumber('Гоблін-лучник із засідки 2')).toEqual({ text: 'Гоблін-лучник із засідки', number: '2' });
    expect(splitNumber('Скелет-воїн Чорного Кореня 12')).toEqual({ text: 'Скелет-воїн Чорного Кореня', number: '12' });
    expect(splitNumber('Вартовий 2 10')).toEqual({ text: 'Вартовий 2', number: '10' });
    for (const name of ['Гоблін', 'Страж2', '7', '', 'Рівень 2 бос']) expect(splitNumber(name)).toBeNull();
  });

  it('MIN-01: «−» is shown, both signs are taken back', () => {
    expect([shownNumber(-2), shownNumber(0), shownNumber(15)]).toEqual(['−2', '0', '15']);
    expect([parseSmallInt('-3'), parseSmallInt('−3'), parseSmallInt(shownNumber(-999))]).toEqual([-3, -3, -999]);
  });
});

describe('combat preparation (0.4, 149, 150)', () => {
  const prepDoc = (initiatives: (number | null)[]) => {
    const d = newCombatData(
      initiatives.map((_, i) => ({ uid: `u${i}` })),
      'prep',
    ) as { participants: Record<string, Record<string, unknown>> };
    initiatives.forEach((v, i) => {
      d.participants[`p_u${i}`]!.initiative = v;
    });
    return d;
  };

  it('a prepared combat: phase prep, round 0, no turn', () => {
    const d = newCombatData([{ uid: 'a' }], 'prep');
    expect(d).toMatchObject({ phase: 'prep', round: 0, turn: null });
    const c = parseCombat(d);
    expect(c.phase).toBe('prep');
    expect(currentEntry(c, visibleEntries(c, [{ uid: 'a' }]))).toBeNull();
    expect(queueRows(c, visibleEntries(c, [{ uid: 'a' }])).every((r) => r.kind === 'entry')).toBe(true);
  });

  it('a started combat has no phase field and reads as active (old clients)', () => {
    const d = newCombatData([{ uid: 'a' }]);
    expect(d).not.toHaveProperty('phase');
    expect(parseCombat(d).phase).toBe('active');
  });

  it('CP-02: «Почати бій» with 15, —, 12, 14 → 15, 14, 12, —; round 1, turn on the first, phase active, one update', () => {
    const c = parseCombat(prepDoc([15, null, 12, 14]));
    const players = [0, 1, 2, 3].map((i) => ({ uid: `u${i}` }));
    const visible = visibleEntries(c, players);
    expect(withInitiative(visible)).toBe(3);
    const update = startFromPrepUpdate(c, visible);
    expect(update).toMatchObject({ phase: 'active', round: 1, turn: 'p_u0' });
    const order = (id: string) => update[`participants.${id}.order`] ?? c.entries.find((e) => e.id === id)?.order;
    const ids = ['p_u0', 'p_u1', 'p_u2', 'p_u3'].sort((a, b) => Number(order(a)) - Number(order(b)));
    expect(ids).toEqual(['p_u0', 'p_u3', 'p_u2', 'p_u1']);
  });

  it('«Почати бій» without any initiative keeps the order; the first gets the turn', () => {
    const c = parseCombat(prepDoc([null, null]));
    const update = startFromPrepUpdate(c, visibleEntries(c, [{ uid: 'u0' }, { uid: 'u1' }]));
    expect(update).toMatchObject({ phase: 'active', round: 1, turn: 'p_u0' });
  });

  it('prepSafe: in prep turn and round are dropped; «Почати бій» passes; active untouched', () => {
    expect(prepSafe('prep', { turn: 'x', round: 2, 'participants.a.order': 1 })).toEqual({ 'participants.a.order': 1 });
    expect(prepSafe('prep', { turn: 'x' })).toBeNull();
    expect(prepSafe('prep', { phase: 'active', round: 1, turn: 'x' })).toEqual({ phase: 'active', round: 1, turn: 'x' });
    expect(prepSafe('active', { turn: 'x' })).toEqual({ turn: 'x' });
  });
});
