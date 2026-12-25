// Restore from a backup file (spec розд. 10, 18 схема 24; DATA_MODEL сценарій 13).
// The file is not trusted: everything is checked and rebuilt from known fields
// only. A file that does not pass is «пошкоджений» and creates nothing; a file
// from a newer app version is refused with its own message.

import { BACKUP_FORMAT, BACKUP_VERSION } from './backup';
import { isCreatureData, parseCreature, type CreatureInput } from './bestiary';
import { GRID_MAX_CELLS, RESOURCE_LIMITS, SLOT_MAX_LEVEL, type ListItem, type ListMark } from './blocks';
import { isValidConditions } from './conditions';
import { BLOCK_TITLE_MAX, GRID_LIMITS, LIST_LIMITS, metaWithinLimits, type CharacterMetaInput } from './fields';
import { COMBAT_TAB, SHEET_SCHEMA_VERSION, SYSTEM_KEYS } from './sheet';
import { PROFICIENCY_MAX } from './proficiency';
import { SPEED_MAX } from './speed';
import { SPELL_KEYS, SPELL_LIMITS, SPELL_SCHOOLS, SPELLS_MAX, type SpellData, type SpellSchool } from './spells';
import { charLength } from './text';
import type {
  Block,
  BlockMode,
  BlockType,
  Column,
  ConditionsData,
  HpData,
  PrivateSheet,
  PublicSheet,
  SystemBlock,
  SystemBlocks,
  Tab,
} from './types';
import {
  DAMAGE_TYPES,
  WEAPON_KEYS,
  WEAPON_LIMITS,
  WEAPON_PROPERTIES,
  WEAPONS_MAX,
  type DamageType,
  type WeaponData,
  type WeaponProperty,
} from './weapons';

/** Bigger files are refused unread: two sheet documents of at most 1 MiB and 100 of the longest creatures (0.9). */
export const BACKUP_MAX_BYTES = 8 * 1024 * 1024;
/**
 * Creatures a file may hold. More than the 50 of the screen: two devices
 * offline can pass that limit together, and such a copy must still be restored.
 */
export const BACKUP_CREATURES_MAX = 100;

export type RestorePlan = {
  meta: CharacterMetaInput;
  /** When the copy was made: shown in the confirmation. */
  savedAt: Date;
  publicSheet: PublicSheet;
  /** `null` when the file has no private blocks. */
  privateSheet: PrivateSheet | null;
  /** Own creatures (0.9); none in an older file. */
  creatures: CreatureInput[];
};

export type RestoreCheck = { ok: true; plan: RestorePlan } | { ok: false; reason: 'bad' | 'newer' };

/** Thrown inside the checks; always means «файл пошкоджено». */
class Bad extends Error {}
const bad = (): never => {
  throw new Bad();
};

type Data = Record<string, unknown>;
const isObj = (v: unknown): v is Data => !!v && typeof v === 'object' && !Array.isArray(v);
const obj = (v: unknown): Data => (isObj(v) ? v : bad());
const finite = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : bad());
const int = (v: unknown, min: number, max: number): number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : bad();
const text = (v: unknown, min: number, max: number): string =>
  typeof v === 'string' && charLength(v) >= min && charLength(v) <= max ? v : bad();
/** Trimmed text, as the app writes names and titles. */
const trimmed = (v: unknown, min: number, max: number): string => {
  const s = text(v, min, max);
  return s === s.trim() ? s : bad();
};
const onlyKeys = (o: Data, allowed: readonly string[]) => {
  if (!Object.keys(o).every((k) => allowed.includes(k))) bad();
};

/** `column` of a block (0.2.1, sheet-data.md): 1, 2 or absent. */
const readColumn = (b: Data): { column?: Column } =>
  b.column === undefined ? {} : b.column === 1 || b.column === 2 ? { column: b.column } : bad();

/** Tab and block ids become Firestore field names: keep them plain. */
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const MODES: BlockMode[] = ['static', 'dynamic'];
const TYPES: BlockType[] = ['number', 'resource', 'slots', 'grid', 'text', 'list', 'spells', 'weapons'];
const MARKS: unknown[] = ['none', 'proficient', 'expertise'];

/**
 * Checks the text of a backup file and builds the sheets of the new character.
 * Exception (spec розд. 10): a copy without «Стани» gets an empty block in
 * «Бій» right after the other system blocks; the file itself is not changed.
 */
export function readBackup(raw: string): RestoreCheck {
  let file: unknown;
  try {
    file = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'bad' };
  }
  if (!isObj(file) || file.format !== BACKUP_FORMAT || !Number.isInteger(file.formatVersion) || (file.formatVersion as number) < 1) {
    return { ok: false, reason: 'bad' };
  }
  if ((file.formatVersion as number) > BACKUP_VERSION) return { ok: false, reason: 'newer' };
  const pubVersion = isObj(file.public) ? file.public.schemaVersion : undefined;
  const privVersion = isObj(file.private) ? file.private.schemaVersion : undefined;
  if ([pubVersion, privVersion].some((v) => Number.isInteger(v) && (v as number) > SHEET_SCHEMA_VERSION)) {
    return { ok: false, reason: 'newer' };
  }
  try {
    return { ok: true, plan: readPlan(file) };
  } catch (e) {
    if (e instanceof Bad) return { ok: false, reason: 'bad' };
    throw e;
  }
}

function readPlan(file: Data): RestorePlan {
  const savedAt = new Date(typeof file.savedAt === 'string' ? file.savedAt : NaN);
  if (Number.isNaN(savedAt.getTime())) bad();

  const c = obj(file.character);
  if (!metaWithinLimits({ name: c.name, className: c.className, level: c.level, race: c.race })) bad();
  const meta = { name: c.name as string, className: c.className as string, level: c.level as number, race: c.race as string };

  const pub = obj(file.public);
  onlyKeys(pub, ['schemaVersion', 'system', 'tabs']);
  int(pub.schemaVersion, 1, SHEET_SCHEMA_VERSION);
  const pubTabs = readTabs(pub.tabs);

  let privTabs: Record<string, Tab> | null = null;
  if (file.private !== null) {
    const priv = obj(file.private);
    // A system block (or «Стани») in the private part would hide it from the master.
    onlyKeys(priv, ['schemaVersion', 'tabs']);
    int(priv.schemaVersion, 1, SHEET_SCHEMA_VERSION);
    privTabs = readTabs(priv.tabs);
  }

  // The same block id in both parts would merge two blocks into one.
  const ids = (tabs: Record<string, Tab>) => Object.values(tabs).flatMap((t) => Object.keys(t.blocks));
  const pubIds = new Set(ids(pubTabs));
  if (privTabs && ids(privTabs).some((id) => pubIds.has(id))) bad();

  // 100 spells and 30 weapons per character, in all its blocks together (spec/spells.md, spec/weapons.md).
  const blocks = [pubTabs, privTabs ?? {}].flatMap((tabs) => Object.values(tabs)).flatMap((t) => Object.values(t.blocks));
  const count = (type: BlockType) =>
    blocks.reduce((n, b) => n + (b.type === type ? Object.keys(b.data.items as object).length : 0), 0);
  if (count('spells') > SPELLS_MAX || count('weapons') > WEAPONS_MAX) bad();

  const knownTabs = new Set([...Object.keys(pubTabs), ...Object.keys(privTabs ?? {})]);
  const system = readSystem(obj(pub.system), knownTabs, pubTabs);

  return {
    meta,
    savedAt,
    publicSheet: { schemaVersion: SHEET_SCHEMA_VERSION, system, tabs: pubTabs },
    // An empty private part is not written: nothing to hide.
    privateSheet: privTabs && Object.keys(privTabs).length > 0 ? { schemaVersion: SHEET_SCHEMA_VERSION, tabs: privTabs } : null,
    creatures: (file.formatVersion as number) < 5 ? [] : readCreatures(file.bestiary),
  };
}

/** One broken creature breaks the file, as in the campaign copy. The master's notes are never here. */
function readCreatures(v: unknown): CreatureInput[] {
  if (!Array.isArray(v) || v.length > BACKUP_CREATURES_MAX) bad();
  return (v as unknown[]).map(obj).map((d) => {
    if (!isCreatureData(d) || d.notes !== undefined) bad();
    return parseCreature('', d);
  });
}

// ---------- system blocks ----------

function readSystem(s: Data, knownTabs: Set<string>, pubTabs: Record<string, Tab>): SystemBlocks {
  onlyKeys(s, SYSTEM_KEYS);
  const head = <D>(key: (typeof SYSTEM_KEYS)[number], data: D): SystemBlock<D> => {
    const b = obj(s[key]);
    if (b.systemRole !== key) bad();
    const mode = MODES.includes(b.mode as BlockMode) ? (b.mode as BlockMode) : bad();
    if (typeof b.locked !== 'boolean' || (b.locked && mode !== 'static')) bad();
    const tabId = typeof b.tabId === 'string' && knownTabs.has(b.tabId) ? b.tabId : bad();
    return {
      type: TYPES.includes(b.type as BlockType) ? (b.type as BlockType) : bad(),
      title: trimmed(b.title, 1, BLOCK_TITLE_MAX),
      mode,
      locked: b.locked as boolean,
      systemRole: key,
      tabId,
      order: finite(b.order),
      ...readColumn(b),
      data,
    };
  };
  const value = (key: 'ac' | 'passivePerception' | 'initiativeBonus') => {
    const d = obj(obj(s[key]).data);
    onlyKeys(d, ['value']);
    return head(key, { value: finite(d.value) });
  };

  const system = {
    hp: head('hp', readHp(obj(obj(s.hp).data))),
    ac: value('ac'),
    passivePerception: value('passivePerception'),
    initiativeBonus: value('initiativeBonus'),
    // A copy without speed (before 0.5) stays without the block: the sheet shows it as «—» at the end.
    ...(s.speed === undefined ? {} : { speed: head('speed', readSpeedData(obj(obj(s.speed).data))) }),
    // The same before 0.10.4: no tile until the player types the number.
    ...(s.proficiencyBonus === undefined
      ? {}
      : { proficiencyBonus: head('proficiencyBonus', readProficiencyData(obj(obj(s.proficiencyBonus).data))) }),
  };

  if (s.conditions === undefined) {
    return { ...system, conditions: emptyConditions(system, knownTabs, pubTabs) };
  }
  const conditions = head<ConditionsData>('conditions', { items: [], exhaustion: 0 });
  // Always dynamic, never locked (rules v2).
  if (conditions.mode !== 'dynamic' || conditions.locked) bad();
  const data = obj(s.conditions).data;
  if (!isValidConditions(data)) bad();
  const d = data as ConditionsData;
  return { ...system, conditions: { ...conditions, data: { items: [...d.items], exhaustion: d.exhaustion } } };
}

function readSpeedData(d: Data): { value: number | null } {
  onlyKeys(d, ['value']);
  if (d.value === null) return { value: null };
  const value = finite(d.value);
  return { value: value >= 0 && value <= SPEED_MAX ? value : bad() };
}

function readProficiencyData(d: Data): { value: number | null } {
  onlyKeys(d, ['value']);
  if (d.value === null) return { value: null };
  const value = finite(d.value);
  return { value: Number.isInteger(value) && value >= 0 && value <= PROFICIENCY_MAX ? value : bad() };
}

function readHp(d: Data): HpData {
  onlyKeys(d, ['current', 'max', 'temp', 'deathSaves']);
  const ds = obj(d.deathSaves);
  onlyKeys(ds, ['successes', 'failures']);
  const hp = {
    current: finite(d.current),
    max: finite(d.max),
    temp: finite(d.temp),
    deathSaves: { successes: int(ds.successes, 0, 3), failures: int(ds.failures, 0, 3) },
  };
  // HP above 0 always has the death saves reset (rules, scenario 7).
  if (hp.current > 0 && (hp.deathSaves.successes !== 0 || hp.deathSaves.failures !== 0)) bad();
  return hp;
}

/**
 * «Стани» for a copy made before v28: empty, collapsed, in «Бій» right after
 * the other system blocks. Regular blocks of that tab standing after them move
 * one place down, so the order stays whole numbers.
 */
function emptyConditions(
  system: Omit<SystemBlocks, 'conditions'>,
  knownTabs: Set<string>,
  pubTabs: Record<string, Tab>,
): SystemBlock<ConditionsData> {
  const tabId = knownTabs.has(COMBAT_TAB) ? COMBAT_TAB : system.hp.tabId;
  const orders = Object.values(system)
    .filter((b) => b?.tabId === tabId)
    .map((b) => b.order);
  const order = Math.floor(Math.max(-1, ...orders)) + 1;
  for (const block of Object.values(pubTabs[tabId]?.blocks ?? {})) {
    if (block.order >= order) block.order += 1;
  }
  return {
    type: 'list',
    title: 'Стани',
    mode: 'dynamic',
    locked: false,
    systemRole: 'conditions',
    tabId,
    order,
    data: { items: [], exhaustion: 0 },
  };
}

// ---------- tabs and regular blocks ----------

function readTabs(v: unknown): Record<string, Tab> {
  const out: Record<string, Tab> = {};
  for (const [id, raw] of Object.entries(obj(v))) {
    if (!ID.test(id)) bad();
    const t = obj(raw);
    onlyKeys(t, ['title', 'order', 'blocks']);
    const blocks: Record<string, Block> = {};
    for (const [blockId, b] of Object.entries(obj(t.blocks))) {
      if (!ID.test(blockId)) bad();
      blocks[blockId] = readBlock(obj(b));
    }
    out[id] = { title: trimmed(t.title, 1, BLOCK_TITLE_MAX), order: finite(t.order), blocks };
  }
  return out;
}

function readBlock(b: Data): Block {
  // A regular block never carries a system role: no system block in the private part.
  onlyKeys(b, ['type', 'title', 'order', 'mode', 'locked', 'column', 'data']);
  const type = TYPES.includes(b.type as BlockType) ? (b.type as BlockType) : bad();
  const mode = MODES.includes(b.mode as BlockMode) ? (b.mode as BlockMode) : bad();
  if (typeof b.locked !== 'boolean' || (b.locked && mode !== 'static')) bad();
  return {
    type,
    title: trimmed(b.title, 1, BLOCK_TITLE_MAX),
    order: finite(b.order),
    mode,
    locked: b.locked as boolean,
    ...readColumn(b),
    data: readData(type, obj(b.data)),
  };
}

function readData(type: BlockType, d: Data): Record<string, unknown> {
  switch (type) {
    case 'number':
      onlyKeys(d, ['value']);
      return { value: finite(d.value) };
    case 'resource': {
      // Before 0.3: {current, max}; from 0.3: {rows: [{name, current, max}]} (decision 102).
      if (!('rows' in d)) {
        onlyKeys(d, ['current', 'max']);
        return { current: finite(d.current), max: finite(d.max) };
      }
      onlyKeys(d, ['rows']);
      if (!Array.isArray(d.rows) || d.rows.length < 1 || d.rows.length > RESOURCE_LIMITS.rows) bad();
      const rows = (d.rows as unknown[]).map((raw) => {
        const r = obj(raw);
        onlyKeys(r, ['name', 'current', 'max']);
        return { name: text(r.name, 0, RESOURCE_LIMITS.name), current: finite(r.current), max: finite(r.max) };
      });
      return { rows };
    }
    case 'slots': {
      const out: Record<string, { total: number; used: number }> = {};
      for (const [level, raw] of Object.entries(d)) {
        if (!/^[1-9]$/.test(level) || Number(level) > SLOT_MAX_LEVEL) bad();
        const s = obj(raw);
        onlyKeys(s, ['total', 'used']);
        const total = int(s.total, 0, 99);
        out[level] = { total, used: int(s.used, 0, total) };
      }
      return out;
    }
    case 'grid': {
      onlyKeys(d, ['cells']);
      if (!Array.isArray(d.cells) || d.cells.length > GRID_MAX_CELLS) bad();
      const cells = (d.cells as unknown[]).map((raw) => {
        const c = obj(raw);
        onlyKeys(c, ['name', 'value', 'note']);
        return {
          name: text(c.name, 0, GRID_LIMITS.name),
          value: text(c.value, 0, GRID_LIMITS.value),
          note: text(c.note, 0, GRID_LIMITS.note),
        };
      });
      return { cells };
    }
    case 'text':
      onlyKeys(d, ['text']);
      return { text: typeof d.text === 'string' ? d.text : bad() };
    case 'list': {
      onlyKeys(d, ['items']);
      if (!Array.isArray(d.items) || d.items.length > LIST_LIMITS.items) bad();
      return { items: (d.items as unknown[]).map(readListItem) };
    }
    case 'spells': {
      onlyKeys(d, ['items']);
      const items: Record<string, SpellData> = {};
      for (const [id, raw] of Object.entries(obj(d.items))) {
        if (!ID.test(id)) bad();
        items[id] = readSpell(obj(raw));
      }
      return { items };
    }
    case 'weapons': {
      onlyKeys(d, ['items']);
      const items: Record<string, WeaponData> = {};
      for (const [id, raw] of Object.entries(obj(d.items))) {
        if (!ID.test(id)) bad();
        items[id] = readWeapon(obj(raw));
      }
      return { items };
    }
  }
}

/** Every field is there and inside its limit (0.7, spec/spells.md «Форма закляття»). */
function readSpell(o: Data): SpellData {
  onlyKeys(o, SPELL_KEYS);
  const flag = (v: unknown): boolean => (typeof v === 'boolean' ? v : bad());
  const c = obj(o.components);
  onlyKeys(c, ['v', 's', 'm']);
  return {
    name: trimmed(o.name, 1, SPELL_LIMITS.name),
    level: o.level === null ? null : int(o.level, 0, 9),
    school: o.school === null || SPELL_SCHOOLS.includes(o.school as SpellSchool) ? (o.school as SpellSchool | null) : bad(),
    castingTime: text(o.castingTime, 0, SPELL_LIMITS.castingTime),
    range: text(o.range, 0, SPELL_LIMITS.range),
    components: { v: flag(c.v), s: flag(c.s), m: flag(c.m) },
    material: text(o.material, 0, SPELL_LIMITS.material),
    duration: text(o.duration, 0, SPELL_LIMITS.duration),
    concentration: flag(o.concentration),
    ritual: flag(o.ritual),
    description: text(o.description, 0, SPELL_LIMITS.description),
    higherLevels: text(o.higherLevels, 0, SPELL_LIMITS.higherLevels),
  };
}

/** Every field is there and inside its limit (0.8, spec/weapons.md «Форма»). */
function readWeapon(o: Data): WeaponData {
  onlyKeys(o, WEAPON_KEYS);
  const p = Array.isArray(o.properties) ? (o.properties as WeaponProperty[]) : bad();
  if (new Set(p).size !== p.length || !p.every((x) => WEAPON_PROPERTIES.includes(x))) bad();
  return {
    name: trimmed(o.name, 1, WEAPON_LIMITS.name),
    attack: text(o.attack, 0, WEAPON_LIMITS.attack),
    damage: text(o.damage, 0, WEAPON_LIMITS.damage),
    damageType: o.damageType === null || DAMAGE_TYPES.includes(o.damageType as DamageType) ? (o.damageType as DamageType | null) : bad(),
    twoHanded: text(o.twoHanded, 0, WEAPON_LIMITS.twoHanded),
    range: text(o.range, 0, WEAPON_LIMITS.range),
    properties: [...p],
    description: text(o.description, 0, WEAPON_LIMITS.description),
    order: int(o.order, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER),
  };
}

/** Rows and headers (DATA_MODEL розд. 3); a plain string is a list row written before v30. */
function readListItem(raw: unknown): ListItem | string {
  if (typeof raw === 'string') return trimmed(raw, 1, LIST_LIMITS.name);
  const o = obj(raw);
  if (o.kind === 'header') {
    onlyKeys(o, ['kind', 'name']);
    return { kind: 'header', name: trimmed(o.name, 1, LIST_LIMITS.name) };
  }
  if (o.kind !== 'row') bad();
  onlyKeys(o, ['kind', 'mark', 'name', 'value']);
  if (o.mark !== null && !MARKS.includes(o.mark)) bad();
  return {
    kind: 'row',
    mark: o.mark as ListMark | null,
    name: trimmed(o.name, 1, LIST_LIMITS.name),
    value: trimmed(o.value, 0, LIST_LIMITS.value),
  };
}
