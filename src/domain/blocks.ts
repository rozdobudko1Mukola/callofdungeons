// Block data by type and the owner's view of a sheet (DATA_MODEL_v10 розд. 3):
// the public and the private sheet are merged by `tabId`; system blocks are
// placed in their tab by `tabId` and `order`. Pure functions, no Firebase.

import { COMBAT_TAB } from './sheet';
import type { Block, BlockType, ConditionsData, PrivateSheet, PublicSheet, SystemBlocks, Tab } from './types';

type Data = Record<string, unknown>;
const obj = (v: unknown): Data => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Data) : {});
const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

// ---------- data by type (read defensively, the rules do not check it) ----------

export type NumberData = { value: number };
export type ResourceData = { current: number; max: number };
/** Spell slots: level ("1"…"9") → total and used. */
export type SlotsData = Record<string, { total: number; used: number }>;
/** Grid cell: name, the big value and a small note under it (both typed by the player, no formulas). */
export type GridCell = { name: string; value: string; note: string };
export type GridData = { cells: GridCell[] };
export type TextData = { text: string };
/** Mark of a list row (DATA_MODEL_v10 розд. 3): ○ none, ● proficient, ◆ expertise; `null` = no mark. */
export type ListMark = 'none' | 'proficient' | 'expertise';
/** List row: optional mark, name and the number as typed (`""` = empty; the mark never changes it). */
export type ListRow = { kind: 'row'; mark: ListMark | null; name: string; value: string };
/** Group header: text only. Rows under it are not tied to it. */
export type ListHeader = { kind: 'header'; name: string };
export type ListItem = ListRow | ListHeader;
export type ListData = { items: ListItem[] };

const MARKS: ListMark[] = ['none', 'proficient', 'expertise'];

export function numberData(d: unknown): NumberData {
  return { value: num(obj(d).value) };
}

export function resourceData(d: unknown): ResourceData {
  const o = obj(d);
  return { current: num(o.current), max: num(o.max) };
}

/** Levels sorted by number; `used` kept within 0…total. */
export function slotLevels(d: unknown): { level: string; total: number; used: number }[] {
  return Object.entries(obj(d))
    .map(([level, raw]) => {
      const o = obj(raw);
      const total = Math.max(0, Math.trunc(num(o.total)));
      const used = Math.min(total, Math.max(0, Math.trunc(num(o.used))));
      return { level, total, used };
    })
    .filter((s) => /^\d+$/.test(s.level))
    .sort((a, b) => Number(a.level) - Number(b.level));
}

export function gridData(d: unknown): GridData {
  const cells = obj(d).cells;
  return {
    cells: Array.isArray(cells)
      ? cells.map((c) => {
          const o = obj(c);
          return { name: str(o.name), value: str(o.value), note: str(o.note) };
        })
      : [],
  };
}

export function textData(d: unknown): TextData {
  return { text: str(obj(d).text) };
}

/**
 * Items of a regular list. A plain string (lists written before v30) reads as
 * a row without mark and number; the next change writes the new shape.
 * Anything else that is not a row or a header is not shown.
 */
export function listData(d: unknown): ListData {
  const raw = obj(d).items;
  const items: ListItem[] = [];
  if (Array.isArray(raw)) {
    for (const x of raw) {
      if (typeof x === 'string') {
        items.push({ kind: 'row', mark: null, name: x, value: '' });
        continue;
      }
      const o = obj(x);
      if (o.kind === 'header') items.push({ kind: 'header', name: str(o.name) });
      else if (o.kind === 'row') {
        const mark = MARKS.includes(o.mark as ListMark) ? (o.mark as ListMark) : null;
        items.push({ kind: 'row', mark, name: str(o.name), value: str(o.value) });
      }
    }
  }
  return { items };
}

/** A tap on the mark: ○ → ● → ◆ → ○; a row without mark stays without it. */
export function nextMark(mark: ListMark | null): ListMark | null {
  if (mark === null) return null;
  return MARKS[(MARKS.indexOf(mark) + 1) % MARKS.length]!;
}

/** Conditions of a sheet written before rules v2 may be missing: show them empty. */
export function conditionsData(system: Partial<SystemBlocks>): ConditionsData {
  const d = obj(system.conditions?.data);
  const items = Array.isArray(d.items) ? d.items.filter((x): x is string => typeof x === 'string') : [];
  return { items, exhaustion: Math.min(6, Math.max(0, Math.trunc(num(d.exhaustion)))) };
}

// ---------- the owner's view ----------

export type SystemKey = keyof SystemBlocks;

/** Where a regular block is stored: the sheet document follows its visibility. */
export type BlockRef = { sheet: 'public' | 'private'; tabId: string; blockId: string };

export type SheetItem =
  | { kind: 'system'; key: SystemKey; order: number }
  | { kind: 'block'; ref: BlockRef; block: Block; order: number };

export type TabView = { id: string; title: string; order: number; items: SheetItem[] };

const TYPES: BlockType[] = ['number', 'resource', 'slots', 'grid', 'text', 'list'];

function readBlock(raw: unknown): Block | null {
  const o = obj(raw);
  if (!TYPES.includes(o.type as BlockType)) return null; // unknown (later version): not shown
  const mode = o.mode === 'static' ? 'static' : 'dynamic';
  return {
    type: o.type as BlockType,
    title: str(o.title),
    order: num(o.order),
    mode,
    // A lock is possible only on a static block (CLAUDE.md розд. 5.2).
    locked: mode === 'static' && o.locked === true,
    data: obj(o.data),
  };
}

const SYSTEM_ORDER: SystemKey[] = ['hp', 'ac', 'initiativeBonus', 'passivePerception', 'conditions'];

/**
 * Tabs of the owner's sheet: tabs of both documents merged by id, sorted by
 * `order` (then id); blocks of a tab sorted by `order`, system blocks among
 * them by their own `tabId` and `order`.
 */
export function sheetTabs(pub: PublicSheet, priv: PrivateSheet | null): TabView[] {
  const tabs = new Map<string, TabView>();
  const addTab = (id: string, t: Tab) => {
    const known = tabs.get(id);
    if (!known) tabs.set(id, { id, title: t.title, order: t.order, items: [] });
    else if (!known.title) known.title = t.title;
  };
  const addBlocks = (sheet: 'public' | 'private', id: string, t: Tab) => {
    const view = tabs.get(id)!;
    for (const [blockId, raw] of Object.entries(obj(t.blocks))) {
      const block = readBlock(raw);
      if (block) view.items.push({ kind: 'block', ref: { sheet, tabId: id, blockId }, block, order: block.order });
    }
  };
  for (const [id, t] of Object.entries(pub.tabs)) addTab(id, t);
  for (const [id, t] of Object.entries(priv?.tabs ?? {})) addTab(id, t);
  for (const [id, t] of Object.entries(pub.tabs)) addBlocks('public', id, t);
  for (const [id, t] of Object.entries(priv?.tabs ?? {})) addBlocks('private', id, t);

  const system = pub.system as Partial<SystemBlocks>;
  for (const key of SYSTEM_ORDER) {
    const b = system[key];
    // A missing «Стани» (sheet from before rules v2) still shows, in «Бій».
    const tabId = b?.tabId && tabs.has(b.tabId) ? b.tabId : tabs.has(COMBAT_TAB) ? COMBAT_TAB : [...tabs.keys()][0];
    if (!tabId) continue;
    const order = b ? num(b.order) : SYSTEM_ORDER.indexOf(key);
    tabs.get(tabId)!.items.push({ kind: 'system', key, order });
  }

  const itemKey = (i: SheetItem) => (i.kind === 'system' ? `0${SYSTEM_ORDER.indexOf(i.key)}` : `1${i.ref.blockId}`);
  const list = [...tabs.values()];
  for (const t of list) t.items.sort((a, b) => a.order - b.order || itemKey(a).localeCompare(itemKey(b)));
  return list.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

/** КЗ, Ініціатива and Пас. уваж. standing next to each other show as one row of tiles. */
export const TILE_KEYS: SystemKey[] = ['ac', 'initiativeBonus', 'passivePerception'];

export type RowItem = SheetItem | { kind: 'tiles'; keys: SystemKey[] };

/** Groups consecutive tile blocks (in any order) into one row. */
export function groupTiles(items: SheetItem[]): RowItem[] {
  const out: RowItem[] = [];
  for (const item of items) {
    const last = out[out.length - 1];
    if (item.kind === 'system' && TILE_KEYS.includes(item.key)) {
      if (last && last.kind === 'tiles') last.keys.push(item.key);
      else out.push({ kind: 'tiles', keys: [item.key] });
    } else out.push(item);
  }
  return out;
}

/** Initiative bonus with a sign: «+3», «+0», «−1». */
export function signed(n: number): string {
  return n < 0 ? `−${Math.abs(n)}` : `+${n}`;
}

/** HP bar level (DESIGN_SYSTEM HitPoints): over 50% ok, 25–50% mid, below 25% low. */
export function hpLevel(current: number, max: number): { percent: number; level: 'ok' | 'mid' | 'low' } {
  const percent = max > 0 ? Math.max(0, Math.min(100, (current / max) * 100)) : 0;
  return { percent, level: percent > 50 ? 'ok' : percent >= 25 ? 'mid' : 'low' };
}

/**
 * Parses a typed integer («−3», «-3», «+2», « 7 »). Empty or not an integer → null.
 */
export function parseInteger(raw: string): number | null {
  const s = raw.trim().replace(/^−/, '-').replace(/^\+/, '');
  if (!/^-?\d{1,6}$/.test(s)) return null;
  return Number(s);
}

// ---------- «Збірка» edits (pure; the caller writes the result) ----------

/** The «Позначка» switch: on gives ○, off removes the mark with ● or ◆. The number stays. */
export function switchMark(row: ListRow, on: boolean): ListRow {
  if (on) return { ...row, mark: row.mark ?? 'none' };
  return { ...row, mark: null };
}

/** Items without the one at `index`. A removed header leaves the rows under it. */
export function removeItemAt(items: readonly ListItem[], index: number): ListItem[] {
  return items.filter((_, i) => i !== index);
}

/** Items with the one at `index` replaced. */
export function replaceItemAt(items: readonly ListItem[], index: number, item: ListItem): ListItem[] {
  return items.map((it, i) => (i === index ? item : it));
}

/**
 * Changing the mode: a dynamic block is never locked, so switching to
 * dynamic removes the lock in the same write (CLAUDE.md розд. 5.2).
 */
export function modeChange(mode: Block['mode']): { mode: Block['mode']; locked?: false } {
  return mode === 'dynamic' ? { mode, locked: false } : { mode };
}

/** Slots with a new total for one level; used slots are kept within the total. */
export function setSlotTotal(d: unknown, level: string, total: number): SlotsData {
  const next: SlotsData = {};
  for (const l of slotLevels(d)) next[l.level] = { total: l.total, used: l.used };
  const t = Math.max(0, Math.trunc(total));
  next[level] = { total: t, used: Math.min(t, next[level]?.used ?? 0) };
  return next;
}

/**
 * Whether a public tab keeps anything after `blockId` leaves it: another
 * regular block or a system block placed in it. A tab where all blocks are
 * private must not exist in the public sheet (DATA_MODEL розд. 3).
 */
export function publicTabKeepsBlocks(pub: PublicSheet, tabId: string, blockId: string): boolean {
  const others = Object.keys(obj(pub.tabs[tabId]?.blocks)).filter((id) => id !== blockId);
  if (others.length > 0) return true;
  return Object.values(obj(pub.system)).some((b) => obj(b).tabId === tabId);
}
