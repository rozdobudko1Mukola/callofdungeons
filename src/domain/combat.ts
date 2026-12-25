// Combat manager (spec/combat.md «Менеджер бою», decisions 37–67;
// data/collections.md «Бій (0.2)»). Pure logic, no Firebase.
//
// One document `campaigns/{id}/combat/current`: round, whose turn and the
// participants as a map by id. A player is stored only as a reference to the
// membership (`uid`) with initiative: HP, AC and conditions come from the card
// and the applied-states layer. Keyed by uid, a replaced character keeps the
// place and initiative of the old one (45). `out` lists players the master
// removed from combat, so a player added to the campaign mid-combat (not in
// the map, not in `out`) is told apart and joins at the end.
//
// The stored order is the initiative order (`order` of each participant). The
// queue on screen rotates: whose turn is first, then the rest of this round, a
// separator «РАУНД N+1», then those who already acted (61, 62).

import type { ConditionsData } from './types';
import { charLength } from './text';

export const COMBAT_SCHEMA_VERSION = 1;
export const NPC_NAME_MAX = 40;
export const NPC_BATCH_MAX = 20;
export const NPC_NUMBER_MAX = 999;
/** Rules allow at most 100 participants in the map. */
export const PARTICIPANTS_MAX = 100;

export type PlayerEntry = {
  kind: 'player';
  id: string;
  uid: string;
  order: number;
  initiative: number | null;
};

export type NpcEntry = {
  kind: 'npc';
  id: string;
  order: number;
  initiative: number | null;
  name: string;
  /** null = empty, shown «—». */
  hp: number | null;
  hpMax: number | null;
  ac: number | null;
  conditions: ConditionsData;
  notes: string;
  /** Batch ×N: the same group, numbers 1…N (44). */
  group: string | null;
  groupIndex: number | null;
  /** 0.5: the creature of the master's bestiary this NPC was made from. */
  creatureId?: string;
  /** 0.5: speed as text («6 м, політ 18 м»); absent = empty. */
  speed?: string;
  /** 0.10.4 (291): own copies; absent in an NPC added before: the note then comes from the creature. */
  hpFormula?: string;
  acNote?: string;
};

export type Entry = PlayerEntry | NpcEntry;

/** «prep»: preparation before round 1 (0.4, decision 149); a combat without the field is «active». */
export type CombatPhase = 'prep' | 'active';

export type Combat = {
  phase: CombatPhase;
  /** 0 in preparation. */
  round: number;
  turn: string | null;
  /** All stored participants by stored order (hidden players included). */
  entries: Entry[];
  /** Players removed from combat by the master. */
  out: string[];
};

export const playerEntryId = (uid: string) => `p_${uid}`;

// ---------- parsing ----------

type Data = Record<string, unknown>;
const obj = (v: unknown): Data => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Data) : {});
const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function parseConditions(v: unknown): ConditionsData {
  const d = obj(v);
  const items = Array.isArray(d.items) ? d.items.filter((x): x is string => typeof x === 'string') : [];
  const exhaustion = typeof d.exhaustion === 'number' && Number.isInteger(d.exhaustion) ? d.exhaustion : 0;
  return { items, exhaustion: Math.max(0, Math.min(6, exhaustion)) };
}

export function parseEntry(id: string, v: unknown): Entry | null {
  const d = obj(v);
  const order = numOrNull(d.order) ?? 0;
  const initiative = numOrNull(d.initiative);
  if (d.kind === 'player') {
    if (typeof d.uid !== 'string' || d.uid === '') return null;
    return { kind: 'player', id, uid: d.uid, order, initiative };
  }
  if (d.kind === 'npc') {
    return {
      kind: 'npc',
      id,
      order,
      initiative,
      name: typeof d.name === 'string' ? d.name : '',
      hp: numOrNull(d.hp),
      hpMax: numOrNull(d.hpMax),
      ac: numOrNull(d.ac),
      conditions: parseConditions(d.conditions),
      notes: typeof d.notes === 'string' ? d.notes : '',
      group: typeof d.group === 'string' ? d.group : null,
      groupIndex: numOrNull(d.groupIndex),
      ...(typeof d.creatureId === 'string' && d.creatureId !== '' ? { creatureId: d.creatureId } : {}),
      ...(typeof d.speed === 'string' && d.speed !== '' ? { speed: d.speed } : {}),
      ...(typeof d.hpFormula === 'string' ? { hpFormula: d.hpFormula } : {}),
      ...(typeof d.acNote === 'string' ? { acNote: d.acNote } : {}),
    };
  }
  return null;
}

export const byOrder = (a: Entry, b: Entry) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function parseCombat(d: Data): Combat {
  const entries = Object.entries(obj(d.participants))
    .map(([id, v]) => parseEntry(id, v))
    .filter((e): e is Entry => e !== null)
    .sort(byOrder);
  const phase: CombatPhase = d.phase === 'prep' ? 'prep' : 'active';
  const round = phase === 'prep' ? 0 : typeof d.round === 'number' && Number.isInteger(d.round) && d.round >= 1 ? d.round : 1;
  return {
    phase,
    round,
    turn: typeof d.turn === 'string' ? d.turn : null,
    entries,
    out: Object.keys(obj(d.out)),
  };
}

/** Firestore value of one participant (no `id`: it is the map key). */
export function entryData(e: Entry): Data {
  if (e.kind === 'player') return { kind: 'player', uid: e.uid, order: e.order, initiative: e.initiative };
  return {
    kind: 'npc',
    order: e.order,
    initiative: e.initiative,
    name: e.name,
    hp: e.hp,
    hpMax: e.hpMax,
    ac: e.ac,
    conditions: e.conditions,
    notes: e.notes,
    group: e.group,
    groupIndex: e.groupIndex,
    ...(e.creatureId ? { creatureId: e.creatureId } : {}),
    ...(e.speed ? { speed: e.speed } : {}),
    // An empty one is kept: the master cleared it, so the creature's note does not come back.
    ...(e.hpFormula !== undefined ? { hpFormula: e.hpFormula } : {}),
    ...(e.acNote !== undefined ? { acNote: e.acNote } : {}),
  };
}

// ---------- the campaign's players in combat ----------

/** A player of the campaign: membership uid, in join order. */
export type RosterPlayer = { uid: string };

/** A new combat: all players of the campaign, no initiative, round 1 (37). */
export function newCombatData(players: RosterPlayer[], phase: CombatPhase = 'active'): Data {
  const participants: Data = {};
  players.forEach((p, i) => {
    participants[playerEntryId(p.uid)] = entryData({
      kind: 'player',
      id: playerEntryId(p.uid),
      uid: p.uid,
      order: i + 1,
      initiative: null,
    });
  });
  // A started combat has no `phase` field (missing = active), as in 0.2–0.3.x.
  if (phase === 'prep') return { phase: 'prep', round: 0, turn: null, participants, out: {}, schemaVersion: COMBAT_SCHEMA_VERSION };
  return {
    round: 1,
    turn: players[0] ? playerEntryId(players[0].uid) : null,
    participants,
    out: {},
    schemaVersion: COMBAT_SCHEMA_VERSION,
  };
}

// ---------- preparation (0.4, decisions 149, 150) ----------

/**
 * In preparation there is no turn and no round (the rules ask `round` 0 and
 * no `turn`): any change made there by the combat functions keeps only its
 * participant fields. «Почати бій» (`phase: active`) passes as it is.
 */
export function prepSafe(phase: CombatPhase | undefined, update: Data | null): Data | null {
  if (!update || phase !== 'prep' || update.phase === 'active') return update;
  const { turn: _turn, round: _round, ...rest } = update;
  return Object.keys(rest).length > 0 ? rest : null;
}

/** «ініціатива K з N»: participants with initiative. */
export const withInitiative = (visible: Entry[]) => visible.filter((e) => e.initiative !== null).length;

/**
 * «Почати бій» in preparation: one write — the queue sorted by initiative
 * (no initiative → the end, in the current order), round 1, the turn to the first.
 */
export function startFromPrepUpdate(c: Combat, visible: Entry[]): Data {
  const { update, sorted } = sortResult(c, visible);
  return { ...update, phase: 'active', round: 1, turn: sorted[0]?.id ?? null };
}

const maxOrder = (entries: Entry[]) => entries.reduce((m, e) => Math.max(m, e.order), 0);

/**
 * Brings the stored combat in line with the campaign (45): a player added to
 * the campaign mid-combat joins at the end without initiative; a player gone
 * from the campaign leaves combat (only when `live`: a cached roster may be
 * stale). Returns the field update, or null when nothing changes.
 */
export function reconcileUpdate(c: Combat, players: RosterPlayer[], live: boolean): Data | null {
  const update: Data = {};
  const stored = new Set(c.entries.filter((e) => e.kind === 'player').map((e) => (e as PlayerEntry).uid));
  const out = new Set(c.out);
  const inCampaign = new Set(players.map((p) => p.uid));
  let order = maxOrder(c.entries);
  for (const p of players) {
    if (stored.has(p.uid) || out.has(p.uid)) continue;
    order += 1;
    const id = playerEntryId(p.uid);
    update[`participants.${id}`] = entryData({ kind: 'player', id, uid: p.uid, order, initiative: null });
  }
  if (live) {
    const gone = c.entries.filter((e) => e.kind === 'player' && !inCampaign.has(e.uid));
    if (gone.length > 0) {
      let turn = c.turn;
      let round = c.round;
      for (const g of gone) {
        if (turn === g.id) {
          const visible = c.entries.filter((e) => !gone.includes(e));
          const next = nextTurnFrom(c.entries, visible, g.id, round);
          turn = next.turn;
          round = next.round;
        }
        update[`participants.${g.id}`] = DELETE;
      }
      if (turn !== c.turn) update.turn = turn;
      if (round !== c.round) update.round = round;
    }
    for (const uid of c.out) if (!inCampaign.has(uid)) update[`out.${uid}`] = DELETE;
  }
  return Object.keys(update).length > 0 ? update : null;
}

/** Marker for «delete this field»; the data layer turns it into deleteField(). */
export const DELETE = Symbol('delete');

/** Participants shown: NPCs and players still in the campaign. */
export function visibleEntries(c: Combat, players: RosterPlayer[]): Entry[] {
  const inCampaign = new Set(players.map((p) => p.uid));
  return c.entries.filter((e) => e.kind === 'npc' || inCampaign.has(e.uid));
}

// ---------- turn and the rotating queue ----------

/** NPC at 0 HP: grey, stays in the queue, «Наступний хід» skips it (39). */
export const isDown = (e: Entry) => e.kind === 'npc' && e.hpMax !== null && e.hp !== null && e.hp <= 0;

/**
 * Index of whose turn it is among `visible`. When the turn's participant is
 * hidden or gone, the turn is the next visible one after its stored place.
 */
export function turnIndex(all: Entry[], visible: Entry[], turn: string | null): number {
  if (visible.length === 0) return -1;
  const direct = visible.findIndex((e) => e.id === turn);
  if (direct >= 0) return direct;
  const stored = all.find((e) => e.id === turn);
  if (!stored) return 0;
  const after = visible.findIndex((e) => byOrder(e, stored) > 0);
  return after >= 0 ? after : 0;
}

export type QueueRow = { kind: 'entry'; entry: Entry; turn: boolean } | { kind: 'separator'; round: number };

/**
 * The queue as shown (61, 62): whose turn first, the rest of this round, the
 * separator «РАУНД N+1», then those who already acted. At the start the
 * separator is at the end.
 */
export function queueRows(c: Combat, visible: Entry[]): QueueRow[] {
  // Preparation: the stored order, no turn and no round divider.
  if (c.phase === 'prep') return visible.map((entry): QueueRow => ({ kind: 'entry', entry, turn: false }));
  const i = turnIndex(c.entries, visible, c.turn);
  if (i < 0) return [];
  const thisRound = visible.slice(i);
  const acted = visible.slice(0, i);
  return [
    ...thisRound.map((entry, k): QueueRow => ({ kind: 'entry', entry, turn: k === 0 })),
    { kind: 'separator', round: c.round + 1 },
    ...acted.map((entry): QueueRow => ({ kind: 'entry', entry, turn: false })),
  ];
}

/** The participant whose turn it is, or null with an empty queue. */
export function currentEntry(c: Combat, visible: Entry[]): Entry | null {
  if (c.phase === 'prep') return null;
  const i = turnIndex(c.entries, visible, c.turn);
  return visible[i] ?? null;
}

/**
 * Next turn after `fromId` (stored or hidden): the next visible participant
 * not down; passing the end of the order starts the next round. If everyone
 * is down, the very next one.
 */
function nextTurnFrom(all: Entry[], visible: Entry[], fromId: string | null, round: number) {
  if (visible.length === 0) return { turn: null, round };
  const n = visible.length;
  const fromVisible = visible.findIndex((e) => e.id === fromId);
  // Index to step from; for a hidden participant, the slot just before its successor.
  let i: number;
  if (fromVisible >= 0) i = fromVisible;
  else {
    const stored = all.find((e) => e.id === fromId);
    const after = stored ? visible.findIndex((e) => byOrder(e, stored) > 0) : 0;
    i = (after >= 0 ? after : n) - 1;
  }
  let r = round;
  let first: { turn: string; round: number } | null = null;
  for (let step = 1; step <= n; step++) {
    const j = i + step;
    if (j % n === 0 && j > 0) r = round + Math.floor(j / n);
    const e = visible[j % n];
    if (!e) continue;
    if (first === null) first = { turn: e.id, round: r };
    if (!isDown(e)) return { turn: e.id, round: r };
  }
  return first ?? { turn: visible[0]?.id ?? null, round };
}

/** «Наступний хід»: the field update. */
export function nextTurnUpdate(c: Combat, visible: Entry[]): Data | null {
  const cur = currentEntry(c, visible);
  if (!cur) return null;
  const next = nextTurnFrom(c.entries, visible, cur.id, c.round);
  const update: Data = { turn: next.turn };
  if (next.round !== c.round) update.round = next.round;
  return update;
}

// ---------- removing and returning ----------

/**
 * What «Повернути» needs: the entry, the turn and round before the removal and
 * the turn and round right after it (75).
 */
export type Removed = {
  entry: Entry;
  turn: string | null;
  round: number;
  wasTurn: boolean;
  afterTurn: string | null;
  afterRound: number;
};

/**
 * «Прибрати з бою» (37): a player goes to `out`, an NPC is deleted. If it was
 * that participant's turn, the turn moves to the next one.
 */
export function removeUpdate(c: Combat, visible: Entry[], id: string): { update: Data; removed: Removed } | null {
  const entry = c.entries.find((e) => e.id === id);
  if (!entry) return null;
  const update: Data = { [`participants.${id}`]: DELETE };
  if (entry.kind === 'player') update[`out.${entry.uid}`] = true;
  const cur = currentEntry(c, visible);
  const wasTurn = cur?.id === id;
  let afterTurn = c.turn;
  let afterRound = c.round;
  if (wasTurn) {
    const rest = visible.filter((e) => e.id !== id);
    const next = rest.length === 0 ? { turn: null, round: c.round } : nextTurnFrom(c.entries, rest, id, c.round);
    update.turn = next.turn;
    if (next.round !== c.round) update.round = next.round;
    afterTurn = next.turn;
    afterRound = next.round;
  }
  return { update, removed: { entry, turn: c.turn, round: c.round, wasTurn, afterTurn, afterRound } };
}

/**
 * «Повернути» within 5 s: the old place with all values. The turn and round
 * go back only when the combat still has the ones set right after the removal;
 * if the turn moved since (next turn, sort, drag, another device), they stay (75).
 */
export function undoRemoveUpdate(r: Removed, now: Combat): Data {
  const update: Data = { [`participants.${r.entry.id}`]: entryData(r.entry) };
  if (r.entry.kind === 'player') update[`out.${r.entry.uid}`] = DELETE;
  if (r.wasTurn && now.turn === r.afterTurn && now.round === r.afterRound) {
    update.turn = r.entry.id;
    update.round = r.round;
  }
  return update;
}

/** «+ гравець»: a player out of combat joins at the end without initiative (46). */
export function addPlayerUpdate(c: Combat, uid: string): Data {
  const id = playerEntryId(uid);
  return {
    [`participants.${id}`]: entryData({ kind: 'player', id, uid, order: maxOrder(c.entries) + 1, initiative: null }),
    [`out.${uid}`]: DELETE,
  };
}

/** Players of the campaign not in combat (for «Гравці поза боєм»). */
export function playersOut(c: Combat, players: RosterPlayer[]): string[] {
  const stored = new Set(c.entries.filter((e) => e.kind === 'player').map((e) => (e as PlayerEntry).uid));
  return players.filter((p) => !stored.has(p.uid) && c.out.includes(p.uid)).map((p) => p.uid);
}

// ---------- NPC ----------

export type NpcInput = {
  name: string;
  count: number;
  hpMax: number | null;
  ac: number | null;
  initiative: number | null;
  /** 0.5: speed as text, `''` = empty. */
  speed?: string;
  hpFormula?: string;
  acNote?: string;
  /** 0.5: the creature the form was filled from («З бестіарію»). */
  creatureId?: string;
};

/** 0.5: an NPC's speed, characters. */
export const NPC_SPEED_MAX = 100;

/** Do `count` more cards fit into the combat (the rules refuse more than 100)? */
export const fitsInCombat = (c: Combat, count: number) => c.entries.length + count <= PARTICIPANTS_MAX;

export type NpcCheck = { ok: true; name: string } | { ok: false; reason: 'empty' | 'tooLong' };

export function checkNpcName(raw: string): NpcCheck {
  const name = raw.trim();
  if (name === '') return { ok: false, reason: 'empty' };
  if (charLength(name) > NPC_NAME_MAX) return { ok: false, reason: 'tooLong' };
  return { ok: true, name };
}

/** The visible names of a batch: «Гоблін 1»…; one NPC keeps the name as typed. */
export function batchNames(name: string, count: number): string[] {
  if (count <= 1) return [name];
  return Array.from({ length: count }, (_, i) => fitName(name, ` ${i + 1}`));
}

/** Name + suffix within 40 characters: the name is shortened, the number stays. */
function fitName(name: string, suffix: string): string {
  const room = NPC_NAME_MAX - charLength(suffix);
  const chars = Array.from(name);
  return (chars.length > room ? chars.slice(0, room).join('').trimEnd() : name) + suffix;
}

/**
 * «Додати N» (64, 44): N cards together at the end, own HP copy each (current
 * = max), one initiative, names numbered. One update: all or none (42).
 */
export function addNpcsUpdate(c: Combat, input: NpcInput, newId: () => string): { update: Data; ids: string[] } {
  const count = Math.max(1, Math.min(NPC_BATCH_MAX, Math.trunc(input.count)));
  const names = batchNames(input.name, count);
  const group = count > 1 ? newId() : null;
  let order = maxOrder(c.entries);
  const update: Data = {};
  const ids: string[] = [];
  names.forEach((name, i) => {
    order += 1;
    const id = `n_${newId()}`;
    ids.push(id);
    update[`participants.${id}`] = entryData({
      kind: 'npc',
      id,
      order,
      initiative: input.initiative,
      name,
      hp: input.hpMax,
      hpMax: input.hpMax,
      ac: input.ac,
      conditions: { items: [], exhaustion: 0 },
      notes: '',
      group,
      groupIndex: group ? i + 1 : null,
      creatureId: input.creatureId,
      speed: input.speed,
      hpFormula: input.hpFormula,
      acNote: input.acNote,
    });
  });
  return { update, ids };
}

/** NPC HP «−»/«+» by 1, bounds 0…max (43). null when the button is off. */
export function npcHpStep(e: NpcEntry, delta: 1 | -1): number | null {
  if (e.hpMax === null) return null;
  const cur = e.hp ?? e.hpMax;
  const next = cur + delta;
  if (next < 0 || next > e.hpMax) return null;
  return next;
}

/** New max HP: current HP follows when empty or above the new max. */
export function npcMaxUpdate(e: NpcEntry, max: number | null): Data {
  const update: Data = { [`participants.${e.id}.hpMax`]: max };
  if (max === null) update[`participants.${e.id}.hp`] = null;
  else if (e.hp === null || e.hp > max) update[`participants.${e.id}.hp`] = max;
  return update;
}

/**
 * A number typed in a field: empty → null; whole numbers only, within ±999
 * (no unit conversion, no formulas). Anything else → undefined (not saved).
 */
export function parseSmallInt(raw: string, min = -NPC_NUMBER_MAX): number | null | undefined {
  const s = raw.trim().replace('−', '-');
  if (s === '') return null;
  if (!/^-?\d+$/.test(s)) return undefined;
  const n = Number(s);
  if (n < min || n > NPC_NUMBER_MAX) return undefined;
  return n;
}

/** A number as shown: with the sign «−», as in the sheet (277). `parseSmallInt` takes it back. */
export const shownNumber = (n: number): string => (n < 0 ? `−${Math.abs(n)}` : String(n));

/** A name that ends with a space and digits (277): «Гоблін 2» → «Гоблін» and «2»; «Страж2», «7» → null. */
export function splitNumber(name: string): { text: string; number: string } | null {
  const m = /^(.*\S)\s+(\d+)$/.exec(name);
  return m ? { text: m[1]!, number: m[2]! } : null;
}

// ---------- order ----------

/**
 * Sort by initiative (67): highest first, empty last; equal values keep their
 * order. Every card stands by its own initiative; cards of one batch with the
 * same initiative stay together in number order (286). At the start of round 1 the turn goes to the new first.
 */
export function sortUpdate(c: Combat, visible: Entry[]): Data {
  return sortResult(c, visible).update;
}

/**
 * Sort (105) with the cards that changed place: ids whose position in the
 * stored order is different after sorting. Same order → none (no highlight).
 */
export function sortResult(c: Combat, visible: Entry[]): { update: Data; moved: string[]; sorted: Entry[] } {
  type Unit = { key: number; pos: number; items: Entry[] };
  const units: Unit[] = [];
  const byGroup = new Map<string, Unit>();
  visible.forEach((e, pos) => {
    // A changed initiative takes the card out of its batch.
    const group = e.kind === 'npc' && e.group ? `${e.group}|${e.initiative}` : null;
    const unit = group ? byGroup.get(group) : undefined;
    if (unit) unit.items.push(e);
    else {
      const u = { key: e.initiative ?? -Infinity, pos, items: [e] };
      units.push(u);
      if (group) byGroup.set(group, u);
    }
  });
  for (const u of units) {
    u.items.sort((a, b) => ((a as NpcEntry).groupIndex ?? 0) - ((b as NpcEntry).groupIndex ?? 0));
  }
  units.sort((a, b) => (b.key === a.key ? a.pos - b.pos : b.key - a.key));
  const sorted = units.flatMap((u) => u.items);
  const update = ordersUpdate(sorted);
  const atStart = c.round === 1 && visible.length > 0 && currentEntry(c, visible)?.id === visible[0]?.id;
  if (atStart && sorted[0]) update.turn = sorted[0].id;
  const moved = sorted.filter((e, i) => visible[i]?.id !== e.id).map((e) => e.id);
  return { update, moved, sorted };
}

/**
 * Current HP of an NPC typed in its field (99): whole number, 0 up to the
 * max; more than the max becomes the max. Empty or not a number → null
 * (error, the stored value stays). No max: nothing to set.
 */
export function npcHpTyped(e: NpcEntry, raw: string): number | null {
  if (e.hpMax === null) return null;
  const v = parseSmallInt(raw, 0);
  if (v === null || v === undefined) return null;
  return Math.min(v, e.hpMax);
}

/** Writes orders 1…n for the given stored order. */
export function ordersUpdate(stored: Entry[]): Data {
  const update: Data = {};
  stored.forEach((e, i) => {
    if (e.order !== i + 1) update[`participants.${e.id}.order`] = i + 1;
  });
  return update;
}

/** «Вище» is off on the first card of the stored order, «Нижче» on the last (49). */
export function canMove(visible: Entry[], id: string, dir: -1 | 1): boolean {
  const i = visible.findIndex((e) => e.id === id);
  if (i < 0) return false;
  const j = i + dir;
  return j >= 0 && j < visible.length;
}

/** «Вище» / «Нижче»: swaps with the neighbour in the stored order. */
export function moveUpdate(visible: Entry[], id: string, dir: -1 | 1): Data | null {
  if (!canMove(visible, id, dir)) return null;
  const list = [...visible];
  const i = list.findIndex((e) => e.id === id);
  const a = list[i];
  const b = list[i + dir];
  if (!a || !b) return null;
  list[i] = b;
  list[i + dir] = a;
  return ordersUpdate(list);
}

/**
 * Drag on the rotated queue: `ids` is the new order of the cards on screen and
 * `above` how many of them stand above the separator. The stored order starts
 * after the separator; the top card becomes whose turn it is.
 */
export function dragUpdate(c: Combat, visible: Entry[], ids: string[], above: number): Data | null {
  const byId = new Map(visible.map((e) => [e.id, e]));
  const shown = ids.map((id) => byId.get(id)).filter((e): e is Entry => e !== undefined);
  if (shown.length !== visible.length) return null;
  // Whose turn always stands above the separator: at least one card there.
  const a = Math.max(1, Math.min(shown.length, above));
  const stored = [...shown.slice(a), ...shown.slice(0, a)];
  const update = ordersUpdate(stored);
  const top = shown[0];
  if (top && top.id !== currentEntry(c, visible)?.id) update.turn = top.id;
  return Object.keys(update).length > 0 ? update : null;
}

// ---------- applied states ----------

/** FNV-1a, 32 bits, as 8 hex digits. */
function fnv1a(text: string, seed: number): string {
  let h = seed >>> 0;
  for (const ch of text) {
    h ^= ch.codePointAt(0) ?? 0;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * Document id of an applied state: one per character and state (letter case
 * ignored), so two devices applying it offline never duplicate it. Only
 * letters, digits and «_»: safe in any path.
 */
export function appliedStateId(characterId: string, state: string): string {
  const key = state.trim().toLocaleLowerCase('uk');
  return `${characterId}_${fnv1a(key, 0x811c9dc5)}${fnv1a(key, 0x01000193)}`;
}
