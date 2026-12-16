import { Minus, Plus, Sparkles, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  gridData,
  listData,
  numberData,
  resourceData,
  slotLevels,
  textData,
  type BlockRef,
} from '../../domain/blocks';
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
              <span className={styles.numMd}>{c.value}</span>
              {c.note && <span className={styles.caption}>{c.note}</span>}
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
      body = <ListBody items={listData(block.data).items} editable={editable} onSave={(items) => save({ items })} />;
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

function ListBody({ items, editable, onSave }: { items: string[]; editable: boolean; onSave: (items: string[]) => void }) {
  const [draft, setDraft] = useState('');
  const id = useId();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const item = draft.trim();
    if (!item) return;
    onSave([...items, item]);
    setDraft('');
  };
  return (
    <>
      <ul className={styles.list}>
        {items.map((item, i) => (
          <li key={i}>
            <span>{item}</span>
            {editable && (
              <button
                type="button"
                className={styles.chipX}
                aria-label={uk.sheet.removeItem(item)}
                onClick={() => onSave(items.filter((_, j) => j !== i))}
              >
                <X aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {editable && (
        <form className={styles.listAdd} onSubmit={submit}>
          <label htmlFor={id} className="visually-hidden">
            {uk.sheet.newItem}
          </label>
          <input
            id={id}
            className={styles.listInput}
            value={draft}
            placeholder={uk.sheet.newItem}
            autoComplete="off"
            enterKeyHint="done"
            onChange={(e) => setDraft(e.target.value)}
          />
          <button type="submit" className={styles.iconButton} aria-label={uk.sheet.addItem}>
            <Plus aria-hidden="true" />
          </button>
        </form>
      )}
    </>
  );
}
