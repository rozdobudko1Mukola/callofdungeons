import { Circle, Diamond, Minus, Plus, Sparkles } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import {
  gridData,
  listData,
  nextMark,
  numberData,
  resourceData,
  slotLevels,
  textData,
  type BlockRef,
  type ListItem,
  type ListMark,
  type ListRow,
} from '../../domain/blocks';
import { LIST_LIMITS, normalizeListValue } from '../../domain/fields';
import { limitChars } from '../../domain/text';
import type { Block } from '../../domain/types';
import { actions } from '../../data/actions';
import { uk } from '../../strings/uk';
import { BlockFrame, type FrameTag } from './BlockFrame';
import { NumberField } from './NumberField';
import { useSheet } from './sheetContext';
import styles from './Blocks.module.css';

type Props = { block: Block; blockRef: BlockRef };

/**
 * A regular block in «Гра»: dynamic blocks change here, static ones only show
 * (spec розд. 3 «Режими»). No formulas: the player types every number.
 */
export function RegularBlock({ block, blockRef }: Props) {
  const { characterId, mode, track } = useSheet();
  const editable = block.mode === 'dynamic' && mode === 'play';
  const save = (data: Record<string, unknown>) => track(actions.changeBlockData(characterId, blockRef, data));
  const tags: FrameTag[] = [];
  if (block.mode === 'static') tags.push('static');
  if (blockRef.sheet === 'private') tags.push('private');
  const title = block.title;

  let body;
  switch (block.type) {
    case 'number': {
      const { value } = numberData(block.data);
      body = editable ? (
        <NumberField label={title} value={value} onCommit={(v) => save({ value: v })} />
      ) : (
        <p className={styles.numMd}>{value}</p>
      );
      break;
    }
    case 'resource': {
      const r = resourceData(block.data);
      body = (
        <div className={styles.hpRow}>
          {editable && (
            <button
              type="button"
              className={styles.iconButton}
              aria-label={uk.sheet.minus(title)}
              disabled={r.current <= 0}
              onClick={() => save({ ...r, current: r.current - 1 })}
            >
              <Minus aria-hidden="true" />
            </button>
          )}
          <p className={styles.resourceValue}>
            <span className={styles.numMd}>{r.current}</span>
            <small className={styles.hpMax}> / {r.max}</small>
          </p>
          {editable && (
            <button
              type="button"
              className={styles.iconButton}
              aria-label={uk.sheet.plus(title)}
              onClick={() => save({ ...r, current: r.current + 1 })}
            >
              <Plus aria-hidden="true" />
            </button>
          )}
        </div>
      );
      break;
    }
    case 'slots':
      body = <Slots block={block} editable={editable} onSave={save} />;
      break;
    case 'grid': {
      const { cells } = gridData(block.data);
      body = (
        <ul className={styles.grid}>
          {cells.map((c, i) => (
            <li key={i}>
              <span className={styles.label}>{c.name}</span>
              {/* Empty value and note show a dash (DESIGN_SYSTEM Abilities, v12). */}
              <span className={`${styles.numMd} ${c.value ? '' : styles.faint}`}>{c.value || '—'}</span>
              <span className={`${styles.caption} ${c.note ? '' : styles.faint}`}>{c.note || '—'}</span>
            </li>
          ))}
        </ul>
      );
      break;
    }
    case 'text':
      body = <TextBody text={textData(block.data).text} editable={editable} label={title} onSave={(text) => save({ text })} />;
      break;
    case 'list':
      // Static: only in «Збірка» (unless locked); dynamic: also in «Гра» (spec розд. 3 «Тип «Список»»).
      body = (
        <ListBody
          items={listData(block.data).items}
          editable={mode === 'build' ? !block.locked : block.mode === 'dynamic'}
          onSave={(items) => save({ items })}
        />
      );
      break;
  }

  return (
    <BlockFrame
      title={title}
      dashed={block.mode === 'static'}
      tags={tags}
      icon={block.type === 'slots' ? <Sparkles aria-hidden="true" /> : undefined}
    >
      {body}
    </BlockFrame>
  );
}

function Slots({ block, editable, onSave }: { block: Block; editable: boolean; onSave: (d: Record<string, unknown>) => void }) {
  const levels = slotLevels(block.data);
  // Used slots first (grey), then the available ones (outlined).
  const toggle = (level: string, i: number, used: number) => {
    const next: Record<string, { total: number; used: number }> = {};
    for (const l of levels) next[l.level] = { total: l.total, used: l.used };
    const cur = next[level]!;
    next[level] = { total: cur.total, used: i < used ? used - 1 : used + 1 };
    onSave(next);
  };
  return (
    <div>
      {levels.map((l) => (
        <div key={l.level} className={styles.slotsRow}>
          <span className={styles.slotsLvl}>{uk.sheet.slotLevel(l.level)}</span>
          <span className={styles.slotsPips}>
            {Array.from({ length: l.total }, (_, i) => {
              const used = i < l.used;
              const label = uk.sheet.slot(l.level, i + 1, used);
              return editable ? (
                <button
                  key={i}
                  type="button"
                  className={`${styles.slot} ${used ? styles.used : ''}`}
                  aria-label={label}
                  aria-pressed={used}
                  onClick={() => toggle(l.level, i, l.used)}
                >
                  <i aria-hidden="true" />
                </button>
              ) : (
                <span key={i} className={`${styles.slot} ${used ? styles.used : ''}`} aria-hidden="true">
                  <i />
                </span>
              );
            })}
          </span>
          <span className={styles.slotsCount} aria-label={uk.sheet.slotsLeftLabel(l.level, l.total - l.used, l.total)}>
            {uk.sheet.slotsLeft(l.total - l.used, l.total)}
          </span>
        </div>
      ))}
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
  if (!editable) return <p className={styles.text}>{text}</p>;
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
 * headers. Mark and number change where the block can be changed; rows and
 * headers are added in «Збірка» (plan item 3). The mark never changes the
 * number (no formulas).
 */
function ListBody({ items, editable, onSave }: { items: ListItem[]; editable: boolean; onSave: (items: ListItem[]) => void }) {
  const change = (i: number, row: ListRow) => onSave(items.map((it, j) => (j === i ? row : it)));
  const hasMarks = items.some((it) => it.kind === 'row' && it.mark !== null);
  return (
    <>
      <ul className={styles.rows}>
        {items.map((it, i) =>
          it.kind === 'header' ? (
            <li key={i} className={styles.rowHeader}>
              <h3 className={styles.label}>{it.name}</h3>
            </li>
          ) : (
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
          ),
        )}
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

function Mark({ mark, name, editable, onTap }: { mark: ListMark; name: string; editable: boolean; onTap: () => void }) {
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
      aria-label={uk.sheet.rowValueField(name)}
      value={text}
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
