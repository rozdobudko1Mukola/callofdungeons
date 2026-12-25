import { ChevronDown, Circle, Diamond, Minus, Plus, Sparkles, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import {
  addGridCell,
  changeResourceRow,
  type ResourceRow,
  addSlotLevel,
  blockRowCount,
  isRecordType,
  canAddSlotLevel,
  changeSlotUsed,
  GRID_MAX_CELLS,
  gridData,
  gridInOneRow,
  listData,
  nextMark,
  numberData,
  removeGridCell,
  removeSlotLevel,
  resourceData,
  setSlotTotal,
  slotLevels,
  SLOT_PIPS_MAX,
  SLOT_TOTAL_MAX,
  textData,
  type BlockRef,
  type RemovedRow,
  type GridCell,
  type ListItem,
  type ListMark,
  type ListRow,
} from '../../domain/blocks';
import { GRID_LIMITS, LIST_LIMITS, normalizeListValue, normalizeText } from '../../domain/fields';
import { canIncrease } from '../../domain/numbers';
import { limitChars } from '../../domain/text';
import type { Block } from '../../domain/types';
import { actions } from '../../data/actions';
import { COLLAPSE_AFTER, groupKey, useCollapsed, useCollapsedSet } from '../../data/collapsed';
import { uk } from '../../strings/uk';
import { BlockFrame, BuildFrame, type Collapse, type FrameTag } from './BlockFrame';
import { CommitInput } from './CommitInput';
import { ListBuild } from './ListBuild';
import { NumberField } from './NumberField';
import { ResourceBuild } from './ResourceBuild';
import { SpellsBody } from './Spells';
import { WeaponsBody } from './Weapons';
import { useSheet } from './sheetContext';
import styles from './Blocks.module.css';

type Props = { block: Block; blockRef: BlockRef };
type Save = (data: Record<string, unknown>) => void;

/**
 * A regular block. «Гра»: dynamic blocks change here, static ones only show
 * (spec розд. 3 «Режими»). «Збірка»: every value is typed, ⚙ and × on the
 * block. No formulas: the player types every number.
 */
export function RegularBlock({ block, blockRef }: Props) {
  const { characterId, mode, track, openSettings, openMove, removeBlock, rowRemoved, lit } = useSheet();
  const save: Save = (data) => track(actions.changeBlockData(characterId, blockRef, data));
  const tags: FrameTag[] = [];
  if (block.mode === 'static') tags.push('static');
  if (blockRef.sheet === 'private') tags.push('private');
  const [collapsed, toggle] = useCollapsed(characterId, blockRef.blockId);
  const count = blockRowCount(block);
  const collapse: Collapse | undefined = count > COLLAPSE_AFTER ? { collapsed, count, onToggle: toggle } : undefined;

  // The number of spells or weapons is always in the head; the type would only repeat the title.
  const isRecords = isRecordType(block.type);
  const total = isRecords ? count : undefined;
  const Records = block.type === 'weapons' ? WeaponsBody : SpellsBody;

  if (mode === 'build') {
    return (
      <BuildFrame
        title={block.title}
        count={total}
        dashed={block.mode === 'static'}
        // No lock here: in «Збірка» everything changes, the mode is in ⚙ (owner, 23.12.2026).
        tags={blockRef.sheet === 'private' ? ['private'] : []}
        onMove={() => openMove({ kind: 'block', tabId: blockRef.tabId, blockId: blockRef.blockId })}
        onSettings={() => openSettings({ kind: 'block', tabId: blockRef.tabId, blockId: blockRef.blockId })}
        onDelete={() => removeBlock(blockRef, block)}
        collapse={collapse}
      >
        {/* `locked` is not read since 0.3 (decision 101): every block is edited here. */}
        {isRecords ? (
          <Records block={block} blockRef={blockRef} />
        ) : (
          <BuildBody block={block} save={save} onRemoved={(row) => rowRemoved(blockRef, row)} />
        )}
      </BuildFrame>
    );
  }

  // Read-only sheet (26): the dashed frame stays, without «статичний»; nothing is editable.
  const read = mode === 'read';
  return (
    <BlockFrame
      title={block.title}
      dashed={block.mode === 'static'}
      tags={read ? [] : tags}
      icon={block.type === 'slots' ? <Sparkles aria-hidden="true" /> : undefined}
      lit={read && lit?.has(blockRef.blockId)}
      collapse={collapse}
      count={total}
    >
      {isRecords ? (
        <Records block={block} blockRef={blockRef} />
      ) : (
        <PlayBody block={block} blockId={blockRef.blockId} editable={!read && block.mode === 'dynamic'} save={save} />
      )}
    </BlockFrame>
  );
}

/** Values as in «Гра»: `editable` only for a dynamic block. */
function PlayBody({ block, blockId, editable, save }: { block: Block; blockId: string; editable: boolean; save: Save }) {
  const title = block.title;
  switch (block.type) {
    case 'number': {
      const { value } = numberData(block.data);
      return editable ? (
        <NumberField label={title} value={value} onCommit={(v) => save({ value: v })} />
      ) : (
        <p className={styles.numMd}>{value}</p>
      );
    }
    case 'resource':
      return <ResourcePlay title={title} rows={resourceData(block.data).rows} editable={editable} onSave={(rows) => save({ rows })} />;
    case 'slots':
      return <Slots block={block} editable={editable} onSave={save} />;
    case 'grid': {
      const { cells } = gridData(block.data);
      if (cells.length === 0) return <Empty />;
      const row = gridInOneRow(cells);
      return (
        <ul className={row ? `${styles.grid} ${styles.gridRow}` : styles.grid}>
          {cells.map((c, i) => (
            <li key={i}>
              <span className={`${styles.label} ${styles.gridName}`}>{c.name}</span>
              {/* Empty value and note show a dash (DESIGN_SYSTEM Abilities, v12). */}
              <span className={`${styles.numMd} ${c.value ? '' : styles.faint}`}>{c.value || '—'}</span>
              <span className={`${styles.caption} ${c.note ? '' : styles.faint}`}>{c.note || '—'}</span>
            </li>
          ))}
        </ul>
      );
    }
    case 'text':
      return <TextBody text={textData(block.data).text} editable={editable} label={title} onSave={(text) => save({ text })} />;
    case 'list':
      // Static: only in «Збірка»; dynamic: also in «Гра», mark and number only (spec розд. 3 «Тип «Список»»).
      return <ListBody blockId={blockId} items={listData(block.data).items} editable={editable} onSave={(items) => save({ items })} />;
    case 'spells':
    case 'weapons':
      return null; // SpellsBody, WeaponsBody
  }
}

/** A block with nothing in it (280): only the words, nothing to press. */
const Empty = () => <p className={styles.caption}>{uk.sheet.emptyBlock}</p>;

/** Every value of a block, typed in «Збірка». */
function BuildBody({ block, save, onRemoved }: { block: Block; save: Save; onRemoved: (row: RemovedRow) => void }) {
  const title = block.title;
  switch (block.type) {
    case 'number':
      return (
        <NumberField label={uk.sheet.numberValue} value={numberData(block.data).value} onCommit={(value) => save({ value })} />
      );
    case 'resource':
      return <ResourceBuild data={block.data} onSave={(rows) => save({ rows })} onRemoved={onRemoved} />;
    case 'slots':
      return <SlotsBuild data={block.data} save={save} />;
    case 'grid':
      return <GridBuild cells={gridData(block.data).cells} onSave={(cells) => save({ cells })} />;
    case 'text':
      return <TextBody text={textData(block.data).text} editable label={title} onSave={(text) => save({ text })} />;
    case 'list':
      return <ListBuild data={block.data} onSave={(items) => save({ items })} onRemoved={onRemoved} />;
    case 'spells':
    case 'weapons':
      return null; // SpellsBody, WeaponsBody
  }
}

/**
 * «Ресурс ±» in «Гра» (decisions 102, 249): each row with its own «−» / «+» in
 * a dynamic block. No max: «Золото 120», no «/»; with a max: «Ки 3 / 5» and
 * «+» off at the max. The numbers of a block stand in one column as wide as
 * the longest of them, so all «−» and all «+» are one under another. One
 * unnamed row (a block from before 0.3) looks as before.
 */
function ResourcePlay({
  title,
  rows,
  editable,
  onSave,
}: {
  title: string;
  rows: ResourceRow[];
  editable: boolean;
  onSave: (rows: ResourceRow[]) => void;
}) {
  const single = rows.length === 1 && rows[0]!.name === '';
  const list = (
    <ul className={single ? styles.resourceSingle : `${styles.resourceRows} ${editable ? styles.resourceEditable : ''}`}>
      {rows.map((r, i) => {
        const caption = r.name || uk.sheet.rowLabel(i + 1);
        const label = single ? title : caption;
        const set = (current: number) => onSave(changeResourceRow(rows, i, { current }));
        return (
          // The name in the key: a row moved or deleted on another device closes the open field, nothing goes into the row that took its place.
          <li key={`${i}:${r.name}`} className={single ? styles.hpRow : styles.resourceRow}>
            {!single && <span className={styles.rowName}>{caption}</span>}
            {editable && (
              <button
                type="button"
                className={styles.iconButton}
                aria-label={uk.sheet.minus(label)}
                disabled={r.current <= 0}
                onClick={() => set(r.current - 1)}
                data-icon
              >
                <Minus aria-hidden="true" />
              </button>
            )}
            <ResourceValue row={r} label={label} maxClass={single ? styles.hpMax : styles.resourceMax} editable={editable} onCommit={set} />
            {editable && (
              <button
                type="button"
                className={styles.iconButton}
                aria-label={uk.sheet.plus(label)}
                disabled={!canIncrease(r.current, r.max)}
                onClick={() => set(r.current + 1)}
                data-icon
              >
                <Plus aria-hidden="true" />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
  // Measured by the list: in a narrow block the name goes over the row (277).
  return editable && !single ? <div className={styles.resourceBox}>{list}</div> : list;
}

/**
 * «3 / 5»; in a dynamic block a press opens the field of the current number,
 * as in ХП (249). The field lies over the number, which only hides: the
 * column keeps its width and the buttons do not move (255).
 */
function ResourceValue({
  row,
  label,
  maxClass,
  editable,
  onCommit,
}: {
  row: ResourceRow;
  label: string;
  maxClass?: string;
  editable: boolean;
  onCommit: (current: number) => void;
}) {
  const [exact, setExact] = useState(false);
  const shown = (
    <>
      <span className={styles.numMd}>{row.current}</span>
      {row.max > 0 && <small className={maxClass}> / {row.max}</small>}
    </>
  );
  if (!editable) return <p className={styles.resourceValue}>{shown}</p>;
  return (
    <div className={styles.resourceValue}>
      <button
        type="button"
        className={`${styles.resourceNumber} ${exact ? styles.resourceHidden : ''}`}
        aria-label={uk.sheet.rowValueLabel(label, uk.sheet.resourceValue(row.current, row.max))}
        onClick={() => setExact(true)}
      >
        {shown}
      </button>
      {exact && (
        <NumberField
          plain
          label={uk.sheet.rowValueField(label)}
          value={row.current}
          max={row.max}
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- Opened by a tap on the number itself (240).
          autoFocus
          className={styles.resourceExact}
          onCommit={onCommit}
          onDone={() => setExact(false)}
        />
      )}
    </div>
  );
}

/** Cells of a grid in «Збірка»: name 1–30, value 0–10, note 0–30 (owner's decision 17.12.2026). */
function GridBuild({ cells, onSave }: { cells: GridCell[]; onSave: (cells: GridCell[]) => void }) {
  const change = (i: number, cell: GridCell) => onSave(cells.map((c, j) => (j === i ? cell : c)));
  const full = cells.length >= GRID_MAX_CELLS;
  return (
    <>
      <ul className={styles.grid}>
        {cells.map((c, i) => {
          const name = c.name || uk.sheet.gridName(i + 1);
          return (
            <li key={i} className={styles.gridEdit}>
              <CommitInput
                className={`${styles.cellInput} ${styles.cellName}`}
                aria-label={uk.sheet.gridName(i + 1)}
                value={c.name}
                maxChars={GRID_LIMITS.name}
                onCommit={(text) => {
                  const next = normalizeText(text, GRID_LIMITS.name);
                  if (next === '') return c.name;
                  if (next !== c.name) change(i, { ...c, name: next });
                  return next;
                }}
              />
              <CommitInput
                className={`${styles.cellInput} ${styles.cellValue}`}
                aria-label={uk.sheet.gridValue(name)}
                placeholder="—"
                value={c.value}
                maxChars={GRID_LIMITS.value}
                onCommit={(text) => {
                  const next = normalizeText(text, GRID_LIMITS.value);
                  if (next !== c.value) change(i, { ...c, value: next });
                  return next;
                }}
              />
              <CommitInput
                className={`${styles.cellInput} ${styles.cellNote}`}
                aria-label={uk.sheet.gridNote(name)}
                placeholder="—"
                value={c.note}
                maxChars={GRID_LIMITS.note}
                onCommit={(text) => {
                  const next = normalizeText(text, GRID_LIMITS.note);
                  if (next !== c.note) change(i, { ...c, note: next });
                  return next;
                }}
              />
              <button
                type="button"
                className={styles.rowDelete}
                aria-label={uk.sheet.deleteCell(name)}
                onClick={() => onSave(removeGridCell(cells, i))}
                data-icon
              >
                <X aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      <AddOne
        text={uk.sheet.addCell}
        label={uk.sheet.addCellLabel}
        limit={full ? uk.sheet.gridLimit : null}
        onAdd={() => onSave(addGridCell(cells, uk.sheet.newCell(cells.length + 1)))}
      />
    </>
  );
}

/** Slot levels in «Збірка»: the number of slots per level, × removes a level, «+ рівень» adds the next one (up to 9). */
function SlotsBuild({ data, save }: { data: Record<string, unknown>; save: Save }) {
  const levels = slotLevels(data);
  return (
    <>
      {levels.length === 0 ? (
        <p className={styles.caption}>{uk.sheet.noSlots}</p>
      ) : (
        <div className={styles.fields2}>
          {levels.map((l) => (
            <div key={l.level} className={styles.levelEdit}>
              <NumberField
                label={uk.sheet.slotLevel(l.level)}
                value={l.total}
                max={SLOT_TOTAL_MAX}
                onCommit={(total) => save(setSlotTotal(data, l.level, total))}
              />
              <button
                type="button"
                className={styles.rowDelete}
                aria-label={uk.sheet.deleteLevel(l.level)}
                onClick={() => save(removeSlotLevel(data, l.level))}
                data-icon
              >
                <X aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
      <AddOne
        text={uk.sheet.addLevel}
        label={uk.sheet.addLevelLabel}
        limit={canAddSlotLevel(data) ? null : uk.sheet.slotsLimit}
        onAdd={() => save(addSlotLevel(data))}
      />
    </>
  );
}

/** «+ клітинка», «+ рівень»: off at the limit, with the limit written under it (not only grey). */
function AddOne({ text, label, limit, onAdd }: { text: string; label: string; limit: string | null; onAdd: () => void }) {
  const id = useId();
  return (
    <div className={styles.addOne}>
      <button
        type="button"
        className={styles.addButton}
        aria-label={label}
        aria-describedby={limit ? id : undefined}
        disabled={limit !== null}
        onClick={onAdd}
      >
        <Plus aria-hidden="true" />
        {text}
      </button>
      {limit && (
        <p id={id} className={styles.note}>
          {limit}
        </p>
      )}
    </div>
  );
}

/** Slots in «Гра» (рішення 11): «−» spends a slot, «+» brings one back, as ХП; «+» is off when all are available. */
function Slots({ block, editable, onSave }: { block: Block; editable: boolean; onSave: (d: Record<string, unknown>) => void }) {
  const levels = slotLevels(block.data);
  if (levels.length === 0) return <Empty />;
  return (
    <div>
      {levels.map((l) => {
        const left = l.total - l.used;
        // More slots than diamonds can show (279): only the counter, between the buttons.
        const between = editable && l.total > SLOT_PIPS_MAX;
        const count = (
          <span
            className={`${styles.slotsCount} ${between ? styles.slotsBetween : ''}`}
            aria-label={uk.sheet.slotsLeftLabel(l.level, left, l.total)}
          >
            {uk.sheet.slotsLeft(left, l.total)}
          </span>
        );
        return (
          <div key={l.level} className={styles.slotsRow}>
            <span className={styles.slotsLvl}>{uk.sheet.slotLevel(l.level)}</span>
            {editable && (
              <button
                type="button"
                className={styles.iconButton}
                aria-label={uk.sheet.slotSpend(l.level)}
                disabled={left <= 0}
                onClick={() => onSave(changeSlotUsed(block.data, l.level, 1))}
                data-icon
              >
                <Minus aria-hidden="true" />
              </button>
            )}
            {/* Available slots fill from the left (outlined), used ones stay on the right (grey):
                «−» empties the rightmost available slot, «+» refills the leftmost used one. */}
            {between ? (
              count
            ) : (
              <span className={styles.slotsPips} aria-hidden="true">
                {l.total <= SLOT_PIPS_MAX &&
                  Array.from({ length: l.total }, (_, i) => (
                    <span key={i} className={`${styles.slot} ${i >= left ? styles.used : ''}`}>
                      <i />
                    </span>
                  ))}
              </span>
            )}
            {editable && (
              <button
                type="button"
                className={styles.iconButton}
                aria-label={uk.sheet.slotReturn(l.level)}
                disabled={l.used <= 0}
                onClick={() => onSave(changeSlotUsed(block.data, l.level, -1))}
                data-icon
              >
                <Plus aria-hidden="true" />
              </button>
            )}
            {!between && count}
          </div>
        );
      })}
    </div>
  );
}

function TextBody({ text, editable, label, onSave }: { text: string; editable: boolean; label: string; onSave: (t: string) => void }) {
  const [value, setValue] = useState(text);
  const focused = useRef(false);
  const id = useId();
  useEffect(() => {
    if (!focused.current) setValue(text);
  }, [text]);
  if (!editable) return text.trim() === '' ? <Empty /> : <p className={styles.text}>{text}</p>;
  return (
    <>
      <label htmlFor={id} className="visually-hidden">
        {label}
      </label>
      <textarea
        id={id}
        className={styles.textarea}
        value={value}
        rows={3}
        onFocus={() => (focused.current = true)}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => {
          focused.current = false;
          if (value !== text) onSave(value);
        }}
      />
    </>
  );
}

/**
 * Rows of a regular list (DESIGN_SYSTEM ListRows): mark, name, number; group
 * headers. In «Гра» a dynamic list changes the mark and the number only; rows
 * and headers are edited in «Збірка» (ListBuild). The mark never changes the
 * number (no formulas).
 */
function ListBody({
  blockId,
  items,
  editable,
  onSave,
}: {
  blockId: string;
  items: ListItem[];
  editable: boolean;
  onSave: (items: ListItem[]) => void;
}) {
  const { characterId } = useSheet();
  const [shut, toggleGroup] = useCollapsedSet(characterId);
  const change = (i: number, row: ListRow) => onSave(items.map((it, j) => (j === i ? row : it)));
  const hasMarks = items.some((it) => it.kind === 'row' && it.mark !== null);
  if (items.length === 0) return <Empty />;
  // A tap on a group header hides the rows up to the next header (рішення 16).
  let hidden = false;
  return (
    <>
      <ul className={styles.rows}>
        {items.map((it, i) => {
          if (it.kind === 'header') {
            const key = groupKey(blockId, it.name);
            hidden = shut.includes(key);
            const label = hidden ? uk.sheet.expandLabel(it.name) : uk.sheet.collapseLabel(it.name);
            return (
              <li key={i} className={styles.rowHeader}>
                <h3 className={styles.label}>
                  <button
                    type="button"
                    className={styles.groupToggle}
                    aria-expanded={!hidden}
                    aria-label={label}
                    onClick={() => toggleGroup(key)}
                  >
                    <ChevronDown aria-hidden="true" />
                    <span className={styles.labelText}>{it.name}</span>
                  </button>
                </h3>
              </li>
            );
          }
          if (hidden) return null;
          return (
            <li key={i} className={`${styles.row} ${it.mark === null ? styles.noMark : ''}`}>
              {it.mark !== null && (
                <Mark
                  mark={it.mark}
                  name={it.name}
                  editable={editable}
                  onTap={() => change(i, { ...it, mark: nextMark(it.mark) })}
                />
              )}
              <span className={styles.rowName}>{it.name}</span>
              <RowValue
                name={it.name}
                value={it.value}
                editable={editable}
                onCommit={(value) => change(i, { ...it, value })}
              />
            </li>
          );
        })}
      </ul>
      {hasMarks && <p className={styles.marksHint}>{uk.sheet.marksHint}</p>}
    </>
  );
}

// ○ outline, ● filled circle, ◆ filled rhombus: they differ by shape and fill, not only by color.
const MARK_ICONS: Record<ListMark, typeof Circle> = {
  none: Circle,
  proficient: Circle,
  expertise: Diamond,
};

export function Mark({ mark, name, editable, onTap }: { mark: ListMark; name: string; editable: boolean; onTap: () => void }) {
  const Icon = MARK_ICONS[mark];
  const label = uk.sheet.markLabel(name, uk.sheet.marks[mark]);
  const icon = <Icon aria-hidden="true" className={mark === 'none' ? styles.markOff : styles.markOn} />;
  return editable ? (
    <button type="button" className={styles.mark} aria-label={label} onClick={onTap}>
      {icon}
    </button>
  ) : (
    <span className={styles.mark} role="img" aria-label={label}>
      {icon}
    </span>
  );
}

/** Number of a row, kept as typed («+5», «−1»); empty shows a dash. A tap opens the field. */
function RowValue({ name, value, editable, onCommit }: { name: string; value: string; editable: boolean; onCommit: (v: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value);
  const shown =
    value === '' ? (
      <span className={styles.rowEmpty} aria-label={uk.sheet.emptyValue}>
        —
      </span>
    ) : (
      value
    );
  if (!editable) return <span className={styles.rowValue}>{shown}</span>;
  if (!editing)
    return (
      <button
        type="button"
        className={`${styles.rowValue} ${styles.rowValueButton}`}
        aria-label={uk.sheet.rowValueLabel(name, value)}
        onClick={() => {
          setText(value);
          setEditing(true);
        }}
      >
        {shown}
      </button>
    );
  const done = (save: boolean) => {
    setEditing(false);
    const next = normalizeListValue(text);
    if (save && next !== value) onCommit(next);
  };
  return (
    <input
      className={styles.rowInput}
      inputMode="text"
      aria-label={uk.sheet.rowValueField(name)}
      value={text}
      // oxlint-disable-next-line jsx-a11y/no-autofocus -- Opened by a tap on the number itself (240).
      autoFocus
      autoComplete="off"
      enterKeyHint="done"
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setText(limitChars(e.target.value, LIST_LIMITS.value))}
      onBlur={() => done(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') done(false);
      }}
    />
  );
}
