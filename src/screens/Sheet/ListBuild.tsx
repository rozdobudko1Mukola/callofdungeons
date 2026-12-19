import { Plus, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FocusEvent, type ReactNode } from 'react';
import { moveItemAt, nextMark, removeItemAt, replaceItemAt, switchMark, type ListItem, type ListRow } from '../../domain/blocks';
import { LIST_LIMITS, normalizeListValue, normalizeText } from '../../domain/fields';
import { uk } from '../../strings/uk';
import { CommitInput } from './CommitInput';
import { Mark } from './RegularBlock';
import { deleteInSlot, RowMove, useMoveFocus, type MoveDir, type MoveFocus } from './RowMove';
import styles from './Blocks.module.css';

const t = uk.sheet;

type Props = { items: ListItem[]; onSave: (items: ListItem[]) => void };

/**
 * A new row or header, added by «+ рядок» / «+ заголовок». It is written once
 * it has a name (a row without a name is not saved, spec розд. 3) and shown
 * here until the snapshot brings it, so the field under the finger stays.
 */
type Draft = { index: number; item: ListItem; saved: boolean };

/**
 * Rows of a «Список» in «Збірка» (spec розд. 3 «Тип «Список»», DESIGN_SYSTEM
 * ListRows v13, artboard «Список у «Збірці»»): name and number fields, the
 * «Позначка» switch, «▲ / ▼» (decision 103) and × for each row; header text,
 * «▲ / ▼» and ×; «+ рядок» and «+ заголовок» under the rows, off at 50 items.
 * One write per change.
 */
export function ListBuild({ items, onSave }: Props) {
  const [draft, setDraftState] = useState<Draft | null>(null);
  // Read by the row's blur, which runs right after the name field saved it.
  const current = useRef<Draft | null>(null);
  const setDraft = (d: Draft | null) => {
    current.current = d;
    setDraftState(d);
  };

  // The snapshot has the new item: the draft is a regular row now.
  useEffect(() => {
    if (draft && items.length > draft.index) {
      current.current = null;
      setDraftState(null);
    }
  }, [items.length, draft]);

  // «▲ / ▼»: one write; the focus stays on the moved item when the list comes back.
  const listRef = useRef<HTMLUListElement>(null);
  const [moveFocus, setMoveFocus] = useState<MoveFocus>(null);
  const clearFocus = useCallback(() => setMoveFocus(null), []);
  useMoveFocus(listRef, moveFocus, items, clearFocus);
  const move = (i: number, dir: MoveDir) => {
    setMoveFocus({ index: i + dir, dir });
    onSave(moveItemAt(items, i, dir));
  };

  const shown = draft && items.length <= draft.index ? [...items, draft.item] : items;
  const full = shown.length >= LIST_LIMITS.items;
  const withMarks = items.some((it) => it.kind === 'row' && it.mark !== null);

  const add = (kind: ListItem['kind']) => {
    if (full) return;
    const item: ListItem =
      kind === 'header' ? { kind: 'header', name: '' } : { kind: 'row', mark: withMarks ? 'none' : null, name: '', value: '' };
    setDraft({ index: items.length, item, saved: false });
  };

  const change = (i: number, item: ListItem) => {
    const d = current.current;
    if (d && i === d.index && items.length <= i) {
      const named = item.name !== '';
      if (named) onSave([...items, item]);
      setDraft({ ...d, item, saved: d.saved || named });
    } else onSave(replaceItemAt(items, i, item));
  };

  const remove = (i: number) => {
    const d = current.current;
    if (d && i === d.index && items.length <= i) {
      if (d.saved) onSave(items);
      setDraft(null);
    } else onSave(removeItemAt(items, i));
  };

  // A new item left without a name disappears when the focus leaves its row.
  const leaveDraft = (e: FocusEvent<HTMLElement>) => {
    const d = current.current;
    if (!d || d.saved || d.item.name !== '') return;
    if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
    setDraft(null);
  };

  return (
    <>
      <ul className={styles.rows} ref={listRef}>
        {shown.map((it, i) => {
          const isNew = draft !== null && i === draft.index && items.length <= i;
          const inSlot = deleteInSlot(i, items.length, isNew);
          const props = {
            n: i + 1,
            deleteInSlot: inSlot,
            moveButtons: (remove: ReactNode) => (
              <RowMove index={i} count={items.length} disabled={isNew} onMove={(dir) => move(i, dir)} remove={inSlot ? remove : undefined} />
            ),
            autoFocus: isNew && !draft.saved,
            onChange: (next: ListItem) => change(i, next),
            onRemove: () => remove(i),
            onBlur: isNew ? leaveDraft : undefined,
          };
          return it.kind === 'header' ? (
            <HeaderEdit key={i} item={it} {...props} />
          ) : (
            <RowEdit key={i} item={it} {...props} />
          );
        })}
      </ul>
      <div className={styles.addRow}>
        <button
          type="button"
          className={styles.addButton}
          aria-label={t.addRowLabel}
          aria-describedby={full ? 'list-limit' : undefined}
          disabled={full}
          onClick={() => add('row')}
        >
          <Plus aria-hidden="true" />
          {t.addRow}
        </button>
        <button
          type="button"
          className={styles.addButton}
          aria-label={t.addHeaderLabel}
          aria-describedby={full ? 'list-limit' : undefined}
          disabled={full}
          onClick={() => add('header')}
        >
          <Plus aria-hidden="true" />
          {t.addHeader}
        </button>
      </div>
      {full && (
        <p id="list-limit" className={styles.note}>
          {t.listLimit}
        </p>
      )}
    </>
  );
}

type EditProps<T extends ListItem> = {
  item: T;
  n: number;
  autoFocus: boolean;
  onChange: (item: ListItem) => void;
  onRemove: () => void;
  onBlur?: (e: FocusEvent<HTMLElement>) => void;
  /** «▲ / ▼»; on the first and last row they also hold the delete button (146). */
  moveButtons: (remove: ReactNode) => ReactNode;
  deleteInSlot: boolean;
};

/** Name of a row or header: 1–30 characters; an empty one keeps the old name. */
const commitName = (item: ListItem, text: string, onChange: (i: ListItem) => void): string => {
  const name = normalizeText(text, LIST_LIMITS.name);
  if (name === '') return item.name;
  if (name !== item.name) onChange({ ...item, name });
  return name;
};

function RowEdit({ item, n, autoFocus, onChange, onRemove, onBlur, moveButtons, deleteInSlot }: EditProps<ListRow>) {
  const label = item.name || t.rowLabel(n);
  const on = item.mark !== null;
  const remove = (
    <button type="button" className={styles.rowDelete} aria-label={t.deleteRow(label)} onClick={onRemove}>
      <X aria-hidden="true" />
    </button>
  );
  return (
    <li className={styles.buildRow} onBlur={onBlur}>
      <div className={styles.buildLine}>
        {on && <Mark mark={item.mark!} name={label} editable onTap={() => onChange({ ...item, mark: nextMark(item.mark) })} />}
        <CommitInput
          className={styles.rowField}
          aria-label={t.rowNameLabel(n)}
          placeholder={t.rowName}
          value={item.name}
          maxChars={LIST_LIMITS.name}
          autoFocus={autoFocus}
          onCommit={(text) => commitName(item, text, onChange)}
        />
        <CommitInput
          className={styles.rowNumberField}
          inputMode="text"
          aria-label={t.rowValueField(label)}
          placeholder="—"
          value={item.value}
          maxChars={LIST_LIMITS.value}
          onCommit={(text) => {
            const value = normalizeListValue(text);
            if (value !== item.value) onChange({ ...item, value });
            return value;
          }}
        />
        {moveButtons(remove)}
      </div>
      <div className={styles.buildLine}>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={t.markSwitchLabel(label)}
          className={styles.switch}
          onClick={() => onChange(switchMark(item, !on))}
        >
          <span className={`${styles.track} ${on ? styles.trackOn : ''}`} aria-hidden="true">
            <i />
          </span>
          <span className={styles.caption} aria-hidden="true">
            {t.markSwitch(on)}
          </span>
        </button>
        {!deleteInSlot && remove}
      </div>
    </li>
  );
}

function HeaderEdit({ item, n, autoFocus, onChange, onRemove, onBlur, moveButtons, deleteInSlot }: EditProps<ListItem>) {
  const label = item.name || t.headerLabel(n);
  const remove = (
    <button type="button" className={styles.rowDelete} aria-label={t.deleteHeader(label)} onClick={onRemove}>
      <X aria-hidden="true" />
    </button>
  );
  return (
    <li className={`${styles.buildRow} ${styles.buildLine}`} onBlur={onBlur}>
      <span className={styles.tag}>{t.headerTag}</span>
      <CommitInput
        className={`${styles.rowField} ${styles.headerField}`}
        aria-label={t.headerLabel(n)}
        placeholder={t.headerText}
        value={item.name}
        maxChars={LIST_LIMITS.name}
        autoFocus={autoFocus}
        onCommit={(text) => commitName(item, text, onChange)}
      />
      {moveButtons(remove)}
      {!deleteInSlot && remove}
    </li>
  );
}
