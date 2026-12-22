// Master's campaign copy (spec/profile-backup.md «Відновлення кампанії»,
// decision 131). The file holds the campaign's name, settings (units,
// conditions with descriptions), combat, the roster as a hint and applied
// states for reference. No player sheets. Restoring creates a NEW campaign:
// name, settings and combat with monsters and NPCs only; players and applied
// states are not restored. From 0.5 (199) it also holds the master's whole
// bestiary; restoring adds the creatures that are missing. From 0.6 (227) it
// holds the session notes. The file is not trusted: everything is checked
// against the rules' limits and rebuilt from known fields.

import { fileSlug } from './backup';
import { ABILITY_COUNT, ABILITY_MAX, CREATURE_LIMITS, creatureData, parseCreature, type Creature } from './bestiary';
import { CAMPAIGN_CONDITIONS_MAX, CONDITION_DESCRIPTION_MAX, type ConditionList } from './campaignConditions';
import { NPC_NAME_MAX, NPC_SPEED_MAX, PARTICIPANTS_MAX, entryData, parseCombat, type Combat, type NpcEntry } from './combat';
import { CONDITION_NAME_MAX, CONDITIONS_MAX, EXHAUSTION_MAX } from './conditions';
import { LIMITS } from './fields';
import { NOTE_LIMITS, type Note } from './notes';
import { charLength } from './text';
import type { DistanceUnit, WeightUnit } from './types';

export const CAMPAIGN_BACKUP_FORMAT = 'callofdungeons.campaign';
/** 2 (0.5): `bestiary`, and `creatureId` / `speed` of NPCs. 3 (0.6): `notes`. Older files are still restored. */
export const CAMPAIGN_BACKUP_VERSION = 3;
/** The bestiary has long texts; 200 full notes in Cyrillic add 4 MB. */
export const CAMPAIGN_BACKUP_MAX_BYTES = 16 * 1024 * 1024;
/**
 * Notes a file may hold. More than the 200 of the screen: two devices offline
 * can pass that limit together, and such a copy must still be restored. Together
 * with the campaign they fit in one batch (500 writes, 10 MB).
 */
export const BACKUP_NOTES_MAX = 400;
/** NPC notes as the combat editor allows. */
export const NPC_NOTES_MAX = 1000;
const ROUND_MAX = 9999;
const NUMBER_MAX = 999;

export type RosterHint = { name: string; player: string; className: string; level: number };

export type CampaignBackup = {
  format: typeof CAMPAIGN_BACKUP_FORMAT;
  formatVersion: number;
  savedAt: string;
  campaign: {
    name: string;
    settings: { distanceUnit: DistanceUnit; weightUnit: WeightUnit; conditions: string[]; conditionDescriptions: Record<string, string> };
  };
  /** The stored combat as is (players included), or null without a combat. */
  combat: Record<string, unknown> | null;
  /** A hint only: «У копії були: …». */
  roster: RosterHint[];
  /** For reference: not restored (they belong to characters). */
  appliedStates: { character: string; state: string }[];
  /** Every creature of the master with its id and the master's notes. */
  bestiary: Record<string, unknown>[];
  /** Session notes (0.6, 227); times in ISO. */
  notes: { name: string; text: string; pinned: boolean; createdAt: string; updatedAt: string }[];
};

export function makeCampaignBackup(input: {
  name: string;
  distanceUnit: DistanceUnit;
  weightUnit: WeightUnit;
  conditions: ConditionList;
  combat: Combat | null;
  roster: RosterHint[];
  appliedStates: { character: string; state: string }[];
  bestiary: Creature[];
  notes: Note[];
  now?: Date;
}): CampaignBackup {
  const now = input.now ?? new Date();
  const combat = input.combat
    ? {
        // The file format has no preparation (0.4): a combat in preparation is saved
        // as round 1, so the file stays readable by 0.3.x; restored, it is a started combat.
        round: Math.max(1, input.combat.round),
        turn: input.combat.turn,
        participants: Object.fromEntries(input.combat.entries.map((e) => [e.id, entryData(e)])),
        out: Object.fromEntries(input.combat.out.map((uid) => [uid, true])),
      }
    : null;
  return {
    format: CAMPAIGN_BACKUP_FORMAT,
    formatVersion: CAMPAIGN_BACKUP_VERSION,
    savedAt: now.toISOString(),
    campaign: {
      name: input.name,
      settings: {
        distanceUnit: input.distanceUnit,
        weightUnit: input.weightUnit,
        conditions: input.conditions.conditions,
        conditionDescriptions: input.conditions.descriptions,
      },
    },
    combat,
    roster: input.roster,
    appliedStates: input.appliedStates,
    bestiary: input.bestiary.map((c) => ({ id: c.id, ...creatureData(c) })),
    notes: input.notes.map((n) => ({
      name: n.name,
      text: n.text,
      pinned: n.pinned,
      createdAt: (n.createdAt ?? now).toISOString(),
      updatedAt: (n.updatedAt ?? now).toISOString(),
    })),
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** `kampaniia-zahubleni-kopalni-2026-12-18.json`. */
export function campaignBackupFileName(name: string, now: Date = new Date()): string {
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return `kampaniia-${fileSlug(name) || 'bez-nazvy'}-${date}.json`;
}

// ---------- restore ----------

export type CampaignRestorePlan = {
  name: string;
  savedAt: Date;
  distanceUnit: DistanceUnit;
  weightUnit: WeightUnit;
  conditions: ConditionList;
  /** Monsters and NPCs only; null when the copy had none. */
  combat: { round: number; turn: string | null; participants: Record<string, unknown> } | null;
  /** Character names of the roster, for «У копії були: …». */
  roster: string[];
  /** All creatures of the file; the ones already in the bestiary are left out when writing. */
  creatures: Creature[];
  /** Written with the campaign, under new ids. */
  notes: BackupNote[];
};

export type BackupNote = Omit<Note, 'id' | 'createdAt' | 'updatedAt'> & { createdAt: Date; updatedAt: Date };

export type CampaignRestoreCheck =
  | { ok: true; plan: CampaignRestorePlan }
  /** `character`: a copy of a character sheet picked by mistake. */
  | { ok: false; reason: 'bad' | 'newer' | 'character' };

class Bad extends Error {}
const bad = (): never => {
  throw new Bad();
};
type Data = Record<string, unknown>;
const isObj = (v: unknown): v is Data => !!v && typeof v === 'object' && !Array.isArray(v);
const obj = (v: unknown): Data => (isObj(v) ? v : bad());
const text = (v: unknown, min: number, max: number): string =>
  typeof v === 'string' && charLength(v) >= min && charLength(v) <= max ? v : bad();
const trimmed = (v: unknown, min: number, max: number): string => {
  const s = text(v, min, max);
  return s === s.trim() ? s : bad();
};
const smallOrNull = (v: unknown): number | null =>
  v === null || v === undefined ? null : Number.isInteger(v) && (v as number) >= 0 && (v as number) <= NUMBER_MAX ? (v as number) : bad();
const ID = /^[A-Za-z0-9_-]{1,60}$/;
const same = (a: string, b: string) => a.toLocaleLowerCase('uk') === b.toLocaleLowerCase('uk');

function readConditions(settings: Data): ConditionList {
  const raw = settings.conditions;
  if (!Array.isArray(raw) || raw.length > CAMPAIGN_CONDITIONS_MAX) bad();
  const conditions = (raw as unknown[]).map((n) => trimmed(n, 1, CONDITION_NAME_MAX));
  conditions.forEach((n, i) => conditions.slice(0, i).some((m) => same(m, n)) && bad());
  const descRaw = settings.conditionDescriptions ?? {};
  const descriptions: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj(descRaw))) {
    if (!conditions.includes(k)) bad();
    const d = text(v, 0, CONDITION_DESCRIPTION_MAX);
    if (d !== '') descriptions[k] = d;
  }
  return { conditions, descriptions };
}

function readNpc(id: string, v: unknown): NpcEntry {
  const d = obj(v);
  if (!ID.test(id)) bad();
  const conditions = obj(d.conditions);
  const items = Array.isArray(conditions.items) ? conditions.items : bad();
  if (items.length > CONDITIONS_MAX) bad();
  const exhaustion = conditions.exhaustion;
  if (!Number.isInteger(exhaustion) || (exhaustion as number) < 0 || (exhaustion as number) > EXHAUSTION_MAX) bad();
  const order = d.order;
  if (typeof order !== 'number' || !Number.isFinite(order)) bad();
  const initiative = d.initiative;
  if (initiative !== null && initiative !== undefined && (!Number.isInteger(initiative) || Math.abs(initiative as number) > NUMBER_MAX)) bad();
  return {
    kind: 'npc',
    id,
    order: order as number,
    initiative: (initiative as number | null | undefined) ?? null,
    name: trimmed(d.name, 1, NPC_NAME_MAX),
    hp: smallOrNull(d.hp),
    hpMax: smallOrNull(d.hpMax),
    ac: smallOrNull(d.ac),
    conditions: { items: items.map((x) => trimmed(x, 1, CONDITION_NAME_MAX)), exhaustion: exhaustion as number },
    notes: d.notes === undefined ? '' : text(d.notes, 0, NPC_NOTES_MAX),
    group: d.group === null || d.group === undefined ? null : trimmed(d.group, 1, NPC_NAME_MAX),
    groupIndex: smallOrNull(d.groupIndex),
    ...(d.creatureId === undefined ? {} : { creatureId: typeof d.creatureId === 'string' && ID.test(d.creatureId) ? d.creatureId : bad() }),
    ...(d.speed === undefined ? {} : { speed: text(d.speed, 0, NPC_SPEED_MAX) }),
  };
}

/** Every field against the limits of spec/bestiary.md: one broken creature breaks the file. */
function readBestiary(v: unknown): Creature[] {
  const list = Array.isArray(v) ? (v as unknown[]).map(obj) : bad();
  const ids = new Set<string>();
  return list.map((d) => {
    const id = typeof d.id === 'string' && ID.test(d.id) && !ids.has(d.id) ? d.id : bad();
    ids.add(id);
    trimmed(d.name, 1, CREATURE_LIMITS.name);
    for (const [key, max] of Object.entries(CREATURE_LIMITS)) if (d[key] !== undefined) text(d[key], 0, max);
    smallOrNull(d.hpMax);
    smallOrNull(d.ac);
    if (d.abilities !== undefined) {
      if (!Array.isArray(d.abilities) || d.abilities.length !== ABILITY_COUNT) bad();
      (d.abilities as unknown[]).forEach((a) => text(a, 0, ABILITY_MAX));
    }
    return parseCreature(id, d);
  });
}

const date = (v: unknown): Date => {
  const d = new Date(text(v, 1, 40));
  return Number.isNaN(d.getTime()) ? bad() : d;
};

/** One broken note breaks the file (227). Lengths as the note's fields count them. */
function readNotes(v: unknown): BackupNote[] {
  if (!Array.isArray(v) || v.length > BACKUP_NOTES_MAX) bad();
  return (v as unknown[]).map(obj).map((d) => {
    const name = trimmed(d.name, 0, NOTE_LIMITS.name);
    const body = text(d.text, 0, NOTE_LIMITS.text);
    if (name.length > NOTE_LIMITS.name || body.length > NOTE_LIMITS.text || typeof d.pinned !== 'boolean') bad();
    return { name, text: body, pinned: d.pinned === true, createdAt: date(d.createdAt), updatedAt: date(d.updatedAt) };
  });
}

function readCombat(v: unknown): CampaignRestorePlan['combat'] {
  if (v === null || v === undefined) return null;
  const d = obj(v);
  const round = d.round;
  if (!Number.isInteger(round) || (round as number) < 1 || (round as number) > ROUND_MAX) bad();
  const participants = obj(d.participants);
  if (Object.keys(participants).length > PARTICIPANTS_MAX) bad();
  // Players are dropped: the new campaign has none (131).
  const npcs = Object.entries(participants)
    .filter(([, p]) => isObj(p) && p.kind !== 'player')
    .map(([id, p]) => (isObj(p) && p.kind === 'npc' ? readNpc(id, p) : bad()));
  if (npcs.length === 0) return null;
  // Order and turn as the combat screen reads them; a turn on a player moves to the first card.
  const parsed = parseCombat({ round, turn: d.turn, participants: Object.fromEntries(npcs.map((n) => [n.id, entryData(n)])), out: {} });
  const turn = typeof d.turn === 'string' && npcs.some((n) => n.id === d.turn) ? d.turn : (parsed.entries[0]?.id ?? null);
  return {
    round: parsed.round,
    turn,
    participants: Object.fromEntries(parsed.entries.map((e) => [e.id, entryData(e)])),
  };
}

export function readCampaignBackup(raw: string): CampaignRestoreCheck {
  let file: unknown;
  try {
    file = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'bad' };
  }
  if (!isObj(file)) return { ok: false, reason: 'bad' };
  if (file.format === 'callofdungeons.character') return { ok: false, reason: 'character' };
  if (file.format !== CAMPAIGN_BACKUP_FORMAT || !Number.isInteger(file.formatVersion) || (file.formatVersion as number) < 1)
    return { ok: false, reason: 'bad' };
  if ((file.formatVersion as number) > CAMPAIGN_BACKUP_VERSION) return { ok: false, reason: 'newer' };
  try {
    const savedAt = date(file.savedAt);
    const campaign = obj(file.campaign);
    const settings = obj(campaign.settings);
    const distanceUnit = settings.distanceUnit === 'm' || settings.distanceUnit === 'ft' ? settings.distanceUnit : bad();
    const weightUnit = settings.weightUnit === 'kg' || settings.weightUnit === 'lb' ? settings.weightUnit : bad();
    const rosterRaw = file.roster ?? [];
    if (!Array.isArray(rosterRaw) || rosterRaw.length > PARTICIPANTS_MAX) bad();
    const roster = (rosterRaw as unknown[]).map((r) => text(obj(r).name, 1, LIMITS.characterName));
    return {
      ok: true,
      plan: {
        name: trimmed(campaign.name, 1, LIMITS.campaignName),
        savedAt,
        distanceUnit,
        weightUnit,
        conditions: readConditions(settings),
        combat: readCombat(file.combat),
        roster,
        creatures: file.formatVersion === 1 ? [] : readBestiary(file.bestiary),
        notes: (file.formatVersion as number) < 3 ? [] : readNotes(file.notes),
      },
    };
  } catch (e) {
    if (e instanceof Bad) return { ok: false, reason: 'bad' };
    throw e;
  }
}
