// Block data by type and the owner's view of a sheet (DATA_MODEL_v10 розд. 3):
// the public and the private sheet are merged by `tabId`; system blocks are
// placed in their tab by `tabId` and `order`. Pure functions, no Firebase.

import { readProficiency } from './proficiency';
import { spellsOf } from './spells';
import { weaponsOf } from './weapons';
import { LIST_LIMITS } from './fields';
import { COMBAT_TAB, COMBAT_TAB_TITLE } from './sheet';
import { charLength } from './text';
import type { Block, BlockType, Column, ConditionsData, PrivateSheet, PublicSheet, SystemBlocks, Tab } from './types';

type Data = Record<string, unknown>;
const obj = (v: unknown): Data => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Data) : {});
const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

// ---------- data by type (read defensively, the rules do not check it) ----------

export type NumberData = { value: number };
/** A row of «Ресурс ±» (decision 102): name, current and max; `max: 0` = no limit. */
export type ResourceRow = { name: string; current: number; max: number };
export type ResourceData = { rows: ResourceRow[] };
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

/**
 * «Ресурс ±» rows (decision 102). The shape before 0.3, `{current, max}`,
 * reads as one row with an empty name; the next edit writes `{rows}` (the
 * whole `data` in one write, never mixed).
 */
export function resourceData(d: unknown): ResourceData {
  const o = obj(d);
  if (Array.isArray(o.rows)) {
    return {
      rows: o.rows.map((raw) => {
        const r = obj(raw);
        return { name: str(r.name), current: num(r.current), max: num(r.max) };
      }),
    };
  }
  return { rows: [{ name: '', current: num(o.current), max: num(o.max) }] };
}

/** Limits of «Ресурс ±» (decision 116): rows in a block, characters in a row name. */
export const RESOURCE_LIMITS = { rows: 20, name: 30 } as const;

/** «+ рядок» of «Ресурс ±»: an empty row without a limit; nothing past 20 rows. */
export function addResourceRow(rows: readonly ResourceRow[]): ResourceRow[] {
  if (rows.length >= RESOURCE_LIMITS.rows) return [...rows];
  return [...rows, { name: '', current: 0, max: 0 }];
}

/** A row after a change of its current or max (рішення 11: current never above a set max). */
export function changeResourceRow(
  rows: readonly ResourceRow[],
  index: number,
  change: Partial<ResourceRow>,
): ResourceRow[] {
  return rows.map((r, i) => {
    if (i !== index) return r;
    const next = { ...r, ...change };
    return next.max > 0 && next.current > next.max ? { ...next, current: next.max } : next;
  });
}

/**
 * Rows of a block for collapsing (рішення 16): list rows (not headers),
 * «Ресурс ±» rows, grid cells, slot levels. Number and text have none.
 */
export function blockRowCount(block: Pick<Block, 'type' | 'data'>): number {
  switch (block.type) {
    case 'list':
      return listData(block.data).items.filter((it) => it.kind === 'row').length;
    case 'resource':
      return resourceData(block.data).rows.length;
    case 'grid':
      return gridData(block.data).cells.length;
    case 'slots':
      return slotLevels(block.data).length;
    case 'spells':
      return spellsOf(block.data).length;
    case 'weapons':
      return weaponsOf(block.data).length;
    default:
      return 0;
  }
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

/**
 * «Сітка» in «Гра» and on the master's screen (0.10, decision 270): 4–6 cells
 * with short texts stand in one row, anything else goes 3 per row.
 */
export function gridInOneRow(cells: readonly GridCell[]): boolean {
  return (
    cells.length >= 4 &&
    cells.length <= 6 &&
    cells.every((c) => charLength(c.name) <= 4 && charLength(c.value) <= 3 && charLength(c.note) <= 4)
  );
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
  /** `absent`: «Швидкість» or «Бонус майстерності» of an older sheet, shown at the end of this tab and not stored yet. */
  | { kind: 'system'; key: SystemKey; order: number; column?: Column; absent?: string }
  | { kind: 'block'; ref: BlockRef; block: Block; order: number; column?: Column };

/** `column` as stored: 1 or 2; anything else reads as «no column» (data/collections.md). */
export const readColumn = (v: unknown): Column | undefined => (v === 1 || v === 2 ? v : undefined);

export type TabView = { id: string; title: string; order: number; items: SheetItem[] };

const TYPES: BlockType[] = ['number', 'resource', 'slots', 'grid', 'text', 'list', 'spells', 'weapons'];

/** Types whose rows are changed only in «Збірка» (0.7, 0.8): always static, no «Режим» in ⚙, their number in the head. */
export const isRecordType = (type: BlockType): boolean => type === 'spells' || type === 'weapons';

function readBlock(raw: unknown): Block | null {
  const o = obj(raw);
  if (!TYPES.includes(o.type as BlockType)) return null; // unknown (later version): not shown
  const mode = o.mode === 'static' ? 'static' : 'dynamic';
  const column = readColumn(o.column);
  return {
    type: o.type as BlockType,
    title: str(o.title),
    order: num(o.order),
    mode,
    // A lock is possible only on a static block (CLAUDE.md розд. 5.2).
    locked: mode === 'static' && o.locked === true,
    // Only a valid column is kept: the block object is written back whole on a move.
    ...(column ? { column } : {}),
    data: obj(o.data),
  };
}

const SYSTEM_ORDER: SystemKey[] = ['hp', 'ac', 'initiativeBonus', 'passivePerception', 'conditions', 'speed', 'proficiencyBonus'];

/**
 * Tabs of the owner's sheet: tabs of both documents merged by id, sorted by
 * `order` (then id); blocks of a tab sorted by `order`, system blocks among
 * them by their own `tabId` and `order`.
 */
export function sheetTabs(pub: PublicSheet, priv: PrivateSheet | null): TabView[] {
  const tabs = new Map<string, TabView>();
  const addTab = (id: string, t: Tab) => {
    const known = tabs.get(id);
    // The system tab is «Основна» by its id, whatever title is stored (decision 109).
    const title = id === COMBAT_TAB ? COMBAT_TAB_TITLE : t.title;
    if (!known) tabs.set(id, { id, title, order: t.order, items: [] });
    else if (!known.title) known.title = title;
  };
  const addBlocks = (sheet: 'public' | 'private', id: string, t: Tab) => {
    const view = tabs.get(id)!;
    for (const [blockId, raw] of Object.entries(obj(t.blocks))) {
      const block = readBlock(raw);
      if (block) view.items.push({ kind: 'block', ref: { sheet, tabId: id, blockId }, block, order: block.order, column: block.column });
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
    if ((key === 'speed' || key === 'proficiencyBonus') && !b) {
      // Decisions 210, 293: last in «Основна», nothing else moves and nothing is written.
      const view = tabs.get(tabId)!;
      view.items.push({ kind: 'system', key, order: endOrder(view), absent: tabId });
      continue;
    }
    const order = b ? num(b.order) : SYSTEM_ORDER.indexOf(key);
    tabs.get(tabId)!.items.push({ kind: 'system', key, order, column: readColumn(b?.column) });
  }

  const itemKey = (i: SheetItem) => (i.kind === 'system' ? `0${SYSTEM_ORDER.indexOf(i.key)}` : `1${i.ref.blockId}`);
  const list = [...tabs.values()];
  for (const t of list) t.items.sort((a, b) => a.order - b.order || itemKey(a).localeCompare(itemKey(b)));
  return list.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

/** Tabs outside «Збірка»: the proficiency bonus shows only when it is filled in (decision 293). */
export function withoutUnsetBonus(tabs: TabView[], pub: PublicSheet): TabView[] {
  if (readProficiency(pub.system.proficiencyBonus?.data?.value) !== null) return tabs;
  return tabs.map((t) => ({ ...t, items: t.items.filter((i) => i.kind !== 'system' || i.key !== 'proficiencyBonus') }));
}

/** КЗ, Ініціатива, Пас. уваж., Швидкість and Бонус майстерності standing next to each other show as one row of tiles. */
export const TILE_KEYS: SystemKey[] = ['ac', 'initiativeBonus', 'passivePerception', 'speed', 'proficiencyBonus'];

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

/** Initiative bonus with a sign: «+3», «0», «−1» (decision 110). */
export function signed(n: number): string {
  return n < 0 ? `−${Math.abs(n)}` : n > 0 ? `+${n}` : '0';
}

/**
 * The initiative bonus as typed (decision 110): «+3» and «3» → 3, «−2» and
 * «-2» → −2, empty → 0; anything else → null (error, the old value stays).
 */
export function parseSignedInput(raw: string): number | null {
  if (raw.trim() === '') return 0;
  return parseInteger(raw);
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
export function removeItemAt<T>(items: readonly T[], index: number): T[] {
  return items.filter((_, i) => i !== index);
}

/** Items with one more at `index` (past the end: last). */
export function insertItemAt<T>(items: readonly T[], index: number, item: T): T[] {
  return [...items.slice(0, index), item, ...items.slice(index)];
}

/** Place of a new row in the group of the header at `index`: right before the next header (225). */
export function groupEnd(items: readonly ListItem[], index: number): number {
  const next = items.findIndex((it, i) => i > index && it.kind === 'header');
  return next === -1 ? items.length : next;
}

/** A deleted row of a «Список» or «Ресурс ±», kept for «Повернути». */
export type RemovedRow = { type: 'list'; index: number; row: ListItem } | { type: 'resource'; index: number; row: ResourceRow };

/**
 * «Повернути» of a row: its place in the current rows of the block, all other
 * changes stay. `null`: the block is full meanwhile, or is not of this type.
 */
export function restoreRow(block: Pick<Block, 'type' | 'data'>, r: RemovedRow): Data | null {
  if (r.type !== block.type) return null;
  if (r.type === 'list') {
    const { items } = listData(block.data);
    return items.length < LIST_LIMITS.items ? { items: insertItemAt(items, r.index, r.row) } : null;
  }
  const { rows } = resourceData(block.data);
  return rows.length < RESOURCE_LIMITS.rows ? { rows: insertItemAt(rows, r.index, r.row) } : null;
}

/** Items with the one at `index` replaced. */
export function replaceItemAt(items: readonly ListItem[], index: number, item: ListItem): ListItem[] {
  return items.map((it, i) => (i === index ? item : it));
}

/**
 * «▲ / ▼» on a row or header (decision 103): the item at `index` swaps with
 * its neighbour. At an edge nothing changes (the button is not shown there).
 */
export function moveItemAt<T>(items: readonly T[], index: number, dir: -1 | 1): T[] {
  const to = index + dir;
  if (index < 0 || index >= items.length || to < 0 || to >= items.length) return [...items];
  const next = [...items];
  [next[index], next[to]] = [next[to]!, next[index]!];
  return next;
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
  const t = Math.min(SLOT_TOTAL_MAX, Math.max(0, Math.trunc(total)));
  next[level] = { total: t, used: Math.min(t, next[level]?.used ?? 0) };
  return next;
}

/**
 * Slot ± in «Гра» (рішення 11): «−» spends one slot of the level, «+» brings
 * one back. Available slots stay within 0…total.
 */
export function changeSlotUsed(d: unknown, level: string, delta: 1 | -1): SlotsData {
  const next: SlotsData = {};
  for (const l of slotLevels(d)) next[l.level] = { total: l.total, used: l.used };
  const cur = next[level];
  if (cur) next[level] = { total: cur.total, used: Math.min(cur.total, Math.max(0, cur.used + delta)) };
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

// ---------- palette and locks (plan 0.1, п. 3c) ----------

/** Types of the palette «Додати блок», in its order (spec розд. 3). */
export const PALETTE_TYPES: BlockType[] = ['number', 'resource', 'slots', 'grid', 'text', 'list', 'spells', 'weapons'];

/** At most this many cells in a grid and slot levels (not in spec, proposed in the PR). */
export const GRID_MAX_CELLS = 12;
export const SLOT_MAX_LEVEL = 9;
/** Slots per level (279): a larger typed number is saved as 99, as a backup takes; a stored one is only shown. */
export const SLOT_TOTAL_MAX = 99;
/** Up to this many slots are drawn as diamonds, more only as a number (279). */
export const SLOT_PIPS_MAX = 10;

/**
 * A block from the palette (owner's decision 17.12.2026): the title is the
 * type name, resource and slots are dynamic, the rest static; unlocked,
 * empty values. The caller puts it at the end of the tab (`order`).
 */
export function newBlock(type: BlockType, title: string, order: number, column?: Column): Block {
  const mode = type === 'resource' || type === 'slots' ? 'dynamic' : 'static';
  const data: Record<BlockType, Record<string, unknown>> = {
    number: { value: 0 },
    resource: { rows: [{ name: '', current: 0, max: 0 }] },
    slots: {},
    grid: { cells: [] },
    text: { text: '' },
    list: { items: [] },
    spells: { items: {} },
    weapons: { items: {} },
  };
  return { type, title, order, mode, locked: false, ...(column ? { column } : {}), data: data[type] };
}

/** `order` after every block of the tab, system blocks included. */
export function endOrder(tab: TabView | undefined): number {
  if (!tab || tab.items.length === 0) return 0;
  return Math.max(...tab.items.map((i) => i.order)) + 1;
}

/** A new cell at the end of the grid, named «Клітинка N» until the player renames it. */
export function addGridCell(cells: readonly GridCell[], name: string): GridCell[] {
  if (cells.length >= GRID_MAX_CELLS) return [...cells];
  return [...cells, { name, value: '', note: '' }];
}

export function removeGridCell(cells: readonly GridCell[], index: number): GridCell[] {
  return cells.filter((_, i) => i !== index);
}

/** The next slot level after the highest one (1 for an empty block), no slots yet. Up to 9. */
export function addSlotLevel(d: unknown): SlotsData {
  const next: SlotsData = {};
  const levels = slotLevels(d);
  for (const l of levels) next[l.level] = { total: l.total, used: l.used };
  const top = levels.length ? Math.max(...levels.map((l) => Number(l.level))) : 0;
  if (top < SLOT_MAX_LEVEL) next[String(top + 1)] = { total: 0, used: 0 };
  return next;
}

export function removeSlotLevel(d: unknown, level: string): SlotsData {
  const next: SlotsData = {};
  for (const l of slotLevels(d)) if (l.level !== level) next[l.level] = { total: l.total, used: l.used };
  return next;
}

/** Whether «+ рівень» can add one more level. */
export function canAddSlotLevel(d: unknown): boolean {
  return slotLevels(d).every((l) => Number(l.level) < SLOT_MAX_LEVEL);
}

// ---------- reordering and columns (plan 0.1, п. 3c, part 2; 0.2.1 free layout) ----------

/**
 * One unit of «Збірка» that the grip ⠿ moves: a regular block, a system
 * block, or the row of tiles (КЗ · Ініціатива · Пас. уваж. move together,
 * they have one frame).
 */
export type MoveTarget = { kind: 'block'; tabId: string; blockId: string } | { kind: 'system'; keys: SystemKey[] };

export type Reorder = 'up' | 'down' | 'top' | 'bottom';

/**
 * New place of one item: `order`, its `column` (tabs of the right part,
 * decision 92) and, when it goes to another tab, that tab (`tabId`).
 */
export type OrderChange =
  /** `absent`: the block is not stored yet and is created whole in this tab (or in `tabId`). */
  | { kind: 'system'; key: SystemKey; order: number; column?: Column; tabId?: string; absent?: string }
  | { kind: 'block'; ref: BlockRef; block: Block; order: number; column?: Column; tabId?: string };

const rowHas = (row: RowItem, target: MoveTarget): boolean => {
  if (target.kind === 'block') return row.kind === 'block' && row.ref.blockId === target.blockId;
  if (row.kind === 'tiles') return target.keys.some((k) => row.keys.includes(k));
  return row.kind === 'system' && target.keys.includes(row.key);
};

const rowItems = (row: RowItem, tab: TabView): SheetItem[] =>
  row.kind === 'tiles'
    ? tab.items.filter((i) => i.kind === 'system' && row.keys.includes(i.key))
    : [row];

/** The tab that holds the target and its place there (1-based) among the units of «Збірка». */
export function findTarget(tabs: readonly TabView[], target: MoveTarget): { tab: TabView; index: number; count: number } | null {
  for (const tab of tabs) {
    const rows = groupTiles(tab.items);
    const index = rows.findIndex((r) => rowHas(r, target));
    if (index >= 0) return { tab, index, count: rows.length };
  }
  return null;
}

/**
 * Tabs whose blocks stand in two columns on a landscape tablet and desktop:
 * every tab but «Бій», which is the left column there (spec/sheet.md).
 */
export const usesColumns = (tabId: string): boolean => tabId !== COMBAT_TAB;

/** A unit of «Збірка» with a stable key and the column it shows in. */
export type Unit = { key: string; row: RowItem; items: SheetItem[]; column: Column };

export function unitKey(row: RowItem): string {
  if (row.kind === 'block') return `b:${row.ref.blockId}`;
  if (row.kind === 'tiles') return `t:${[...row.keys].sort().join(',')}`;
  return `s:${row.key}`;
}

export function unitTarget(unit: Unit): MoveTarget {
  const { row } = unit;
  if (row.kind === 'block') return { kind: 'block', tabId: row.ref.tabId, blockId: row.ref.blockId };
  return { kind: 'system', keys: row.kind === 'tiles' ? row.keys : [row.key] };
}

/**
 * Units of a tab by `order`, each with its column: the stored `column`, or
 * without it its place among the units (odd left, even right; decision 86).
 */
export function tabUnits(tab: TabView): Unit[] {
  return groupTiles(tab.items).map((row, i) => {
    const items = rowItems(row, tab);
    const stored = items.find((x) => x.column)?.column;
    return { key: unitKey(row), row, items, column: stored ?? (i % 2 === 0 ? 1 : 2) };
  });
}

/** The left and the right column of the right part, each by `order`. */
export function splitColumns(units: readonly Unit[]): [Unit[], Unit[]] {
  return [units.filter((u) => u.column === 1), units.filter((u) => u.column === 2)];
}

/** Column of a new block: the one with fewer blocks, equal → left (decision 92). None for «Бій». */
export function newBlockColumn(tab: TabView | undefined): Column | undefined {
  if (!tab || !usesColumns(tab.id)) return undefined;
  const [left, right] = splitColumns(tabUnits(tab));
  return right.length < left.length ? 2 : 1;
}

/** The column of the unit and its place there (0-based) with the count, for the move menu. */
export function columnPlace(tab: TabView, target: MoveTarget): { column: Column; index: number; count: number } | null {
  const units = tabUnits(tab);
  const unit = units.find((u) => rowHas(u.row, target));
  if (!unit) return null;
  const peers = units.filter((u) => u.column === unit.column);
  return { column: unit.column, index: peers.indexOf(unit), count: peers.length };
}

type Cols = ReadonlyMap<string, Column>;
const colOf = (u: Unit, cols: Cols): Column => cols.get(u.key) ?? u.column;

/**
 * The sequence with `unit` put at place `index` of column `col` (null: one
 * list, `index` among all units). Other units keep their relative order, so
 * the phone order changes only for the moved unit.
 */
function place(seq: readonly Unit[], cols: Cols, unit: Unit, col: Column | null, index: number): Unit[] {
  const peers = col === null ? seq : seq.filter((u) => colOf(u, cols) === col);
  const next = [...seq];
  if (index < peers.length) next.splice(next.indexOf(peers[Math.max(0, index)]!), 0, unit);
  else if (peers.length > 0) next.splice(next.indexOf(peers[peers.length - 1]!) + 1, 0, unit);
  else next.push(unit);
  return next;
}

/**
 * Changes that give the units of a tab the places 0, 1, 2… of `seq` and their
 * columns (the shown column unless `cols` says otherwise). A tab of the right
 * part gets `column` on every block that has none yet, so nothing jumps
 * (decision 92). `arriving` units come from another tab; `keepOrder` writes
 * only the columns (the tab a block leaves).
 */
function emit(tabId: string, seq: readonly Unit[], cols: Cols, arriving: ReadonlySet<string>, keepOrder = false): OrderChange[] {
  const columns = usesColumns(tabId);
  const out: OrderChange[] = [];
  const total = seq.reduce((sum, u) => sum + u.items.length, 0);
  let next = 0;
  for (const u of seq) {
    const column = columns ? colOf(u, cols) : undefined;
    const moving = arriving.has(u.key);
    for (const item of u.items) {
      const order = keepOrder ? item.order : next;
      next++;
      if (item.kind === 'system' && item.absent && !moving) {
        // Not stored: it shows last by itself, so it is written only when something stands after it.
        if (next < total) out.push({ kind: 'system', key: item.key, order, absent: item.absent, ...(column !== undefined ? { column } : {}) });
        continue;
      }
      if (!moving && item.order === order && (column === undefined || item.column === column)) continue;
      const extra = { ...(column !== undefined ? { column } : {}), ...(moving ? { tabId } : {}) };
      out.push(
        item.kind === 'system'
          ? { kind: 'system', key: item.key, order, ...(item.absent ? { absent: item.absent } : {}), ...extra }
          : { kind: 'block', ref: item.ref, block: item.block, order, ...extra },
      );
    }
  }
  return out;
}

/**
 * «Вище», «Нижче», «На початок», «В кінець» among all units of the tab
 * (phone, portrait tablet, «Бій»). Only items whose place changes are
 * returned (nothing to move → empty).
 */
export function reorder(tab: TabView, target: MoveTarget, how: Reorder): OrderChange[] {
  const units = tabUnits(tab);
  const from = units.findIndex((u) => rowHas(u.row, target));
  if (from < 0) return [];
  const to = { up: from - 1, down: from + 1, top: 0, bottom: units.length - 1 }[how];
  if (to < 0 || to >= units.length || to === from) return [];
  const next = [...units];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved!);
  return emit(tab.id, next, new Map(), new Set());
}

/** The same four moves within the unit's column (landscape tablet and desktop, decision 88). */
export function reorderInColumn(tab: TabView, target: MoveTarget, how: Reorder): OrderChange[] {
  const units = tabUnits(tab);
  const unit = units.find((u) => rowHas(u.row, target));
  if (!unit) return [];
  const peers = units.filter((u) => u.column === unit.column);
  const from = peers.indexOf(unit);
  const to = { up: from - 1, down: from + 1, top: 0, bottom: peers.length - 1 }[how];
  if (to < 0 || to >= peers.length || to === from) return [];
  const rest = units.filter((u) => u !== unit);
  return emit(tab.id, place(rest, new Map(), unit, unit.column, to), new Map(), new Set());
}

/** «У ліву колонку» / «У праву колонку»: the unit goes to the bottom of that column. */
export function moveToColumn(tab: TabView, target: MoveTarget, col: Column): OrderChange[] {
  const units = tabUnits(tab);
  const unit = units.find((u) => rowHas(u.row, target));
  if (!unit || unit.column === col) return [];
  const cols = new Map([[unit.key, col]]);
  const rest = units.filter((u) => u !== unit);
  return emit(tab.id, place(rest, cols, unit, col, Infinity), cols, new Set());
}

/**
 * A unit put at place `index` of column `col` (null: among all units) of a
 * tab: a drag in «Збірка» (decisions 88–90). In another tab it is the same
 * move as «В іншу вкладку…», at the drop place; without a column it gets the
 * column with fewer blocks. The tab it leaves keeps its places and gets its
 * columns written.
 */
export function dropUnit(tabs: readonly TabView[], target: MoveTarget, toTabId: string, col: Column | null, index: number): OrderChange[] {
  const found = findTarget(tabs, target);
  const dest = tabs.find((x) => x.id === toTabId);
  if (!found || !dest) return [];
  const source = tabUnits(found.tab);
  const unit = source[found.index]!;
  const rest = source.filter((u) => u !== unit);
  if (dest.id === found.tab.id) {
    const cols = new Map(col ? [[unit.key, col]] : []);
    const changes = emit(dest.id, place(rest, cols, unit, col, index), cols, new Set());
    return changes;
  }
  const cols = new Map([[unit.key, col ?? newBlockColumn(dest) ?? unit.column]]);
  return [
    ...emit(found.tab.id, rest, new Map(), new Set(), true),
    ...emit(dest.id, place(tabUnits(dest), cols, unit, col, index), cols, new Set([unit.key])),
  ];
}

/**
 * «В іншу вкладку…»: the unit goes to the end of the other tab (after every
 * block there, system blocks too), keeping its order inside (tiles).
 */
export function moveToTab(tabs: readonly TabView[], target: MoveTarget, toTabId: string): OrderChange[] {
  const found = findTarget(tabs, target);
  if (!found || found.tab.id === toTabId) return [];
  return dropUnit(tabs, target, toTabId, null, Infinity);
}

/** What a move to another tab writes besides the blocks: tabs to add and to drop. */
export type TabMovePlan = {
  /** The destination tab is missing in this document: its title and order are written with the block. */
  addTab: Partial<Record<BlockRef['sheet'], { tabId: string; title: string; order: number }>>;
  /**
   * The public source tab is left with no public block while it still has
   * private ones: it leaves the public sheet (the master must not see a
   * tab whose blocks are all hidden; DATA_MODEL розд. 3).
   */
  dropPublicTab: string | null;
};

export function tabMovePlan(
  pub: PublicSheet,
  priv: PrivateSheet | null,
  tabs: readonly TabView[],
  changes: readonly OrderChange[],
  fromTabId: string,
  toTabId: string,
): TabMovePlan {
  const dest = tabs.find((x) => x.id === toTabId);
  const addTab: TabMovePlan['addTab'] = {};
  for (const sheet of ['public', 'private'] as const) {
    const used = changes.some((c) => c.tabId === toTabId && (c.kind === 'system' ? sheet === 'public' : c.ref.sheet === sheet));
    const has = sheet === 'public' ? toTabId in obj(pub.tabs) : toTabId in obj(priv?.tabs);
    if (used && !has && dest) addTab[sheet] = { tabId: toTabId, title: dest.title, order: dest.order };
  }
  // Only the changes that go to the other tab leave it (the rest only get their column).
  const leaving = {
    blocks: changes.flatMap((c) => (c.kind === 'block' && c.tabId && c.ref.sheet === 'public' ? [c.ref.blockId] : [])),
    system: changes.flatMap((c) => (c.kind === 'system' && c.tabId ? [c.key] : [])),
  };
  const publicLeaves = leaving.blocks.length + leaving.system.length > 0;
  const keeps =
    Object.keys(obj(obj(pub.tabs[fromTabId]).blocks)).some((id) => !leaving.blocks.includes(id)) ||
    Object.entries(obj(pub.system)).some(([k, b]) => obj(b).tabId === fromTabId && !leaving.system.includes(k as SystemKey));
  const privateHasTab = fromTabId in obj(priv?.tabs);
  return { addTab, dropPublicTab: publicLeaves && !keeps && privateHasTab && fromTabId in obj(pub.tabs) ? fromTabId : null };
}
