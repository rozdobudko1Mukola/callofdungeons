import { Plus } from 'lucide-react';
import { useId, useMemo, useRef, useState } from 'react';
import { RowMenuAction, RowMenuButton } from '../../components/RowMenu/RowMenu';
import {
  groupEnd,
  insertItemAt,
  listData,
  moveItemAt,
  nextMark,
  removeItemAt,
  replaceItemAt,
  switchMark,
  type ListItem,
  type RemovedRow,
} from '../../domain/blocks';
import { LIST_LIMITS, normalizeListValue, normalizeText } from '../../domain/fields';
import { flipKey, keysDeleted, keysInserted, keysMoved } from '../../app/useFlip';
import { uk } from '../../strings/uk';
import { BuildRowMenu, useBuildRows, useLocalRows, type MoveDir } from './buildRows';
import { CommitInput } from './CommitInput';
import { Mark } from './RegularBlock';
import styles from './Blocks.module.css';

const t = uk.sheet;

type Props = {
  data: Record<string, unknown>;
  onSave: (items: ListItem[]) => void;
  /** «Повернути» for 5 s. */
  onRemoved: (row: RemovedRow) => void;
};

/**
 * A new row or header, not written until it has a name: it stands in its
 * place while its menu is open, and is dropped if the menu closes without one.
 */
type Draft = { index: number; item: ListItem; /** Focus goes here if it is dropped: ⋯ of the header, or «+» under the list. */ from: string | null };

/**
 * Rows of a «Список» in «Збірка» (225, spec/list-block.md): mark, name as
 * text, number field and ⋯ on one line; a header is its text and ⋯. Name,
 * mark switch, place and deletion are in the menu ⋯. «+ рядок» and
 * «+ заголовок» under the rows, off at 50 items. One write per change.
 */
export function ListBuild({ data, onSave, onRemoved }: Props) {
  // The same data, the same array: rows keep their keys while the screen redraws.
  const stored = useMemo(() => listData(data).items, [data]);
  const { rows: items, latest, save } = useLocalRows(stored, onSave);
  const [draft, setDraftState] = useState<Draft | null>(null);
  // Read when the menu closes, right after the name field has saved the draft.
  const current = useRef<Draft | null>(null);
  const setDraft = (d: Draft | null) => {
    current.current = d;
    setDraftState(d);
  };
  const shown = useMemo(() => (draft ? insertItemAt(items, draft.index, draft.item) : items), [items, draft]);
  const rows = useBuildRows(shown);
  const limitId = useId();
  const menuLimitId = useId();

  const full = shown.length >= LIST_LIMITS.items;
  const withMarks = items.some((it) => it.kind === 'row' && it.mark !== null);

  const add = (kind: ListItem['kind'], index: number, from: string | null) => {
    if (latest.current.length >= LIST_LIMITS.items) return;
    const item: ListItem =
      kind === 'header' ? { kind: 'header', name: '' } : { kind: 'row', mark: withMarks ? 'none' : null, name: '', value: '' };
    let key = '';
    rows.apply((keys) => {
      const next = keysInserted(index)(keys);
      key = next[index]!;
      return next;
    }, insertItemAt(latest.current, index, item));
    setDraft({ index, item, from });
    rows.openMenu(key);
  };

  const change = (i: number, item: ListItem) => {
    const d = current.current;
    if (!d) save(replaceItemAt(latest.current, i, item));
    else if (item.name === '') setDraft({ ...d, item });
    else {
      save(insertItemAt(latest.current, d.index, item));
      setDraft(null);
    }
  };

  const move = (i: number, dir: MoveDir) => {
    const d = current.current;
    if (d) {
      const index = d.index + dir;
      rows.apply(keysMoved(i, dir), insertItemAt(latest.current, index, d.item));
      setDraft({ ...d, index });
      return;
    }
    const next = moveItemAt(latest.current, i, dir);
    rows.apply(keysMoved(i, dir), next);
    save(next);
  };

  const dropDraft = (d: Draft) => {
    rows.apply(keysDeleted(d.index), latest.current);
    setDraft(null);
    rows.closeTo(d.from);
  };

  const remove = (i: number) => {
    const d = current.current;
    if (d) return dropDraft(d);
    const row = latest.current[i]!;
    const neighbour = rows.keys[i + 1] ?? rows.keys[i - 1] ?? null;
    const next = removeItemAt(latest.current, i);
    rows.apply(keysDeleted(i), next);
    save(next);
    onRemoved({ type: 'list', index: i, row });
    rows.closeTo(neighbour);
  };

  const close = () => {
    const d = current.current;
    if (d) dropDraft(d);
    else rows.closeTo(rows.keys[rows.open] ?? null);
  };

  /** 1–30 characters; an empty name keeps the old one. */
  const rename = (i: number, text: string) => {
    const item = current.current?.item ?? latest.current[i]!;
    const name = normalizeText(text, LIST_LIMITS.name);
    if (name === '') return item.name;
    if (name !== item.name) change(i, { ...item, name });
    return name;
  };

  const opened = shown[rows.open];
  return (
    <>
      <ul className={styles.rows} ref={rows.listRef}>
        {shown.map((it, i) => {
          const key = rows.keys[i]!;
          const label = it.name || t.rowNoName;
          const more = <RowMenuButton name={label} open={rows.open === i} onOpen={() => rows.openMenu(key)} />;
          if (it.kind === 'header') {
            return (
              <li key={key} className={styles.buildHeader} {...flipKey(key)}>
                <h3 className={`${styles.label} ${styles.buildText}`}>{label}</h3>
                {more}
              </li>
            );
          }
          return (
            <li key={key} className={styles.buildRow} {...flipKey(key)}>
              {it.mark !== null ? (
                <Mark mark={it.mark} name={label} editable onTap={() => change(i, { ...it, mark: nextMark(it.mark) })} />
              ) : (
                <span className={styles.mark} aria-hidden="true" />
              )}
              <span className={styles.buildText}>{label}</span>
              <CommitInput
                className={styles.rowNumberField}
                inputMode="text"
                aria-label={t.rowValueField(label)}
                placeholder="—"
                value={it.value}
                maxChars={LIST_LIMITS.value}
                onCommit={(text) => {
                  const value = normalizeListValue(text);
                  if (value !== it.value) change(i, { ...it, value });
                  return value;
                }}
              />
              {more}
            </li>
          );
        })}
      </ul>
      {withMarks && <p className={styles.marksHint}>{t.marksHint}</p>}
      <div className={styles.addRow}>
        <button
          ref={rows.addRef}
          type="button"
          className={styles.addButton}
          aria-label={t.addRowLabel}
          aria-describedby={full ? limitId : undefined}
          disabled={full}
          onClick={() => add('row', latest.current.length, null)}
        >
          <Plus aria-hidden="true" />
          {t.addRow}
        </button>
        <button
          type="button"
          className={styles.addButton}
          aria-label={t.addHeaderLabel}
          aria-describedby={full ? limitId : undefined}
          disabled={full}
          onClick={() => add('header', latest.current.length, null)}
        >
          <Plus aria-hidden="true" />
          {t.addHeader}
        </button>
      </div>
      {full && (
        <p id={limitId} className={styles.note}>
          {t.listLimit}
        </p>
      )}
      {opened && (
        <BuildRowMenu
          key={rows.keys[rows.open]}
          title={opened.name || (opened.kind === 'header' ? t.newHeader : t.newRow)}
          name={opened.name}
          maxChars={LIST_LIMITS.name}
          onName={(text) => rename(rows.open, text)}
          index={rows.open}
          count={shown.length}
          onMove={(dir) => move(rows.open, dir)}
          onRemove={() => remove(rows.open)}
          anchor={rows.anchor}
          onClose={close}
        >
          {opened.kind === 'row' ? (
            <MarkSwitch
              on={opened.mark !== null}
              onChange={(on) => {
                const row = current.current?.item ?? latest.current[rows.open]!;
                if (row.kind === 'row') change(rows.open, switchMark(row, on));
              }}
            />
          ) : (
            <>
              <RowMenuAction
                disabled={full || draft !== null}
                aria-describedby={full ? menuLimitId : undefined}
                onClick={() => add('row', groupEnd(latest.current, rows.open), rows.keys[rows.open]!)}
              >
                {t.addRowHere}
              </RowMenuAction>
              {full && (
                <p id={menuLimitId} className={styles.menuNote}>
                  {t.listLimit}
                </p>
              )}
            </>
          )}
        </BuildRowMenu>
      )}
    </>
  );
}

function MarkSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className={styles.switch} onClick={() => onChange(!on)}>
      <span className={styles.switchText}>{t.markSwitch}</span>
      <span className={`${styles.track} ${on ? styles.trackOn : ''}`} aria-hidden="true">
        <i />
      </span>
    </button>
  );
}
