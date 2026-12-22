// Firestore data → domain types. Values are read defensively: a document
// written by an older app version must not crash a screen.

import type {
  AppliedState,
  Campaign,
  Character,
  CharacterCodeDoc,
  Membership,
  PrivateSheet,
  PublicSheet,
  Tab,
  Time,
  UnlinkReason,
} from './types';
import { readSpeed } from './speed';
import { wholeSpells } from './spells';
import { wholeWeapons } from './weapons';
import { COMBAT_TAB, DEFAULT_ABILITY_NAMES, DEFAULT_CONDITIONS } from './sheet';

type Data = Record<string, unknown>;

const str = (v: unknown, d = ''): string => (typeof v === 'string' ? v : d);
const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const strOrNull = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const obj = (v: unknown): Data => (v && typeof v === 'object' ? (v as Data) : {});

/** Firestore Timestamp (has toDate) or Date → Date; anything else → null. */
export function toTime(v: unknown): Time {
  if (v instanceof Date) return v;
  if (v && typeof (v as { toDate?: unknown }).toDate === 'function') {
    return (v as { toDate: () => Date }).toDate();
  }
  return null;
}

const isPlainObject = (v: unknown): v is Data => !!v && typeof v === 'object' && !Array.isArray(v);

function stringValues(d: Data): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(d)) if (typeof v === 'string') out[k] = v;
  return out;
}

export function parseCampaign(id: string, d: Data): Campaign {
  const s = obj(d.settings);
  return {
    id,
    name: str(d.name),
    masterUid: str(d.masterUid),
    settings: {
      distanceUnit: s.distanceUnit === 'ft' ? 'ft' : 'm',
      weightUnit: s.weightUnit === 'lb' ? 'lb' : 'kg',
      abilityNames: Array.isArray(s.abilityNames) ? s.abilityNames.map((x) => str(x)) : DEFAULT_ABILITY_NAMES,
      conditions: Array.isArray(s.conditions) ? s.conditions.map((x) => str(x)) : DEFAULT_CONDITIONS,
      // 0.3 keys: without them the descriptions (decisions 125, 145, 153) and the
      // card order (decision 129) never reached the screens.
      ...(isPlainObject(s.conditionDescriptions) ? { conditionDescriptions: stringValues(s.conditionDescriptions) } : {}),
      ...(Array.isArray(s.cardOrder) ? { cardOrder: s.cardOrder.filter((x): x is string => typeof x === 'string') } : {}),
    },
    createdAt: toTime(d.createdAt),
  };
}

export function parseMembership(id: string, d: Data): Membership {
  return {
    id,
    campaignId: str(d.campaignId),
    uid: str(d.uid),
    role: d.role === 'master' ? 'master' : 'player',
    displayName: str(d.displayName),
    characterId: strOrNull(d.characterId),
    joinedAt: toTime(d.joinedAt),
    lastSeenAt: toTime(d.lastSeenAt),
  };
}

const REASONS: UnlinkReason[] = ['removed', 'campaignDeleted', 'replaced'];

export function parseCharacter(id: string, d: Data): Character {
  const s = obj(d.summary);
  return {
    id,
    ownerUid: str(d.ownerUid),
    characterCode: str(d.characterCode),
    campaignId: strOrNull(d.campaignId),
    unlinkReason: REASONS.includes(d.unlinkReason as UnlinkReason) ? (d.unlinkReason as UnlinkReason) : null,
    name: str(d.name),
    className: str(d.className),
    level: num(d.level, 1),
    race: str(d.race),
    summary: {
      hp: num(s.hp),
      hpMax: num(s.hpMax),
      ac: num(s.ac),
      passivePerception: num(s.passivePerception),
      initiativeBonus: num(s.initiativeBonus),
      speed: readSpeed(s.speed),
    },
    lastChangedAt: toTime(d.lastChangedAt),
    createdAt: toTime(d.createdAt),
  };
}

export function parseCharacterCode(code: string, d: Data): CharacterCodeDoc {
  const p = obj(d.preview);
  return {
    code,
    characterId: str(d.characterId),
    ownerUid: str(d.ownerUid),
    ownerDisplayName: str(d.ownerDisplayName),
    preview: { name: str(p.name), className: str(p.className), level: num(p.level, 1) },
    campaignId: strOrNull(d.campaignId),
  };
}

/** A block of spells or weapons without leftovers; any other as it is. */
function wholeBlock(b: unknown): unknown {
  const o = obj(b);
  if (o.type === 'spells') return { ...o, data: wholeSpells(o.data) };
  if (o.type === 'weapons') return { ...o, data: wholeWeapons(o.data) };
  return b;
}

/**
 * Tabs as stored, without leftovers (risk 30): a tab deleted on one device and
 * edited offline on another comes back without `title` or `order`, a block
 * without `type`; the same with a single spell or weapon. The sheet, the read-only sheet
 * and the backup never see them.
 */
function parseTabs(v: unknown): Record<string, Tab> {
  const out: Record<string, Tab> = {};
  for (const [id, raw] of Object.entries(obj(v))) {
    const t = obj(raw);
    // «Основна» cannot be deleted, so it is never a leftover.
    if (id !== COMBAT_TAB && (!str(t.title) || typeof t.order !== 'number')) continue;
    const blocks = Object.entries(obj(t.blocks))
      .filter(([, b]) => typeof obj(b).type === 'string')
      .map(([blockId, b]) => [blockId, wholeBlock(b)]);
    out[id] = { title: str(t.title), order: num(t.order), blocks: Object.fromEntries(blocks) as Tab['blocks'] };
  }
  return out;
}

/** Public sheet as stored; the four system blocks are required by the rules. */
export function parsePublicSheet(d: Data): PublicSheet {
  return {
    schemaVersion: num(d.schemaVersion, 1),
    system: obj(d.system) as unknown as PublicSheet['system'],
    tabs: parseTabs(d.tabs),
  };
}

export function parsePrivateSheet(d: Data): PrivateSheet {
  return { schemaVersion: num(d.schemaVersion, 1), tabs: parseTabs(d.tabs) };
}

export function parseAppliedState(id: string, d: Data): AppliedState {
  return {
    id,
    characterId: str(d.characterId),
    ownerUid: str(d.ownerUid),
    state: str(d.state),
    appliedAt: toTime(d.appliedAt),
  };
}
