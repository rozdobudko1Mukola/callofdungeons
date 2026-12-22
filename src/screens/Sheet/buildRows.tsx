import { ChevronDown, ChevronUp } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { RowMenu, RowMenuAction, RowMenuLine, RowMenuPair } from '../../components/RowMenu/RowMenu';
import { useFlip, useRowKeys } from '../../app/useFlip';
import { uk } from '../../strings/uk';
import { CommitInput } from './CommitInput';
import styles from './Blocks.module.css';

const t = uk.sheet;

export type MoveDir = -1 | 1;

/**
 * Stored rows with the last local change shown at once: a second change right
 * after the first starts from it, not from the list before it.
 */
export function useLocalRows<T>(stored: T[], onSave: (rows: T[]) => void) {
  const [local, setLocal] = useState<{ over: T[]; rows: T[] } | null>(null);
  const rows = local?.over === stored ? local.rows : stored;
  const latest = useRef(rows);
  latest.current = rows;
  const save = (next: T[]) => {
    latest.current = next;
    setLocal({ over: stored, rows: next });
    onSave(next);
  };
  return { rows, latest, save };
}

/**
 * Rows of a block in «Збірка» without ids: their keys, the open menu ⋯ and
 * the focus. The menu follows its row; a row deleted on another device closes
 * it (RM-18). `focusOn` puts the focus on the ⋯ of a row after the menu has
 * closed; without a row, on the first «+» button under the list.
 */
export function useBuildRows(shown: readonly unknown[]) {
  const listRef = useRef<HTMLUListElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const { keys, apply } = useRowKeys(shown);
  useFlip(listRef);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const open = openKey === null ? -1 : keys.indexOf(openKey);
  const [focus, setFocus] = useState<{ key: string | null } | null>(null);

  const button = useCallback(
    (key: string | null) => listRef.current?.querySelector<HTMLElement>(`[data-flip-item="${key}"] [data-row-menu]`) ?? null,
    [],
  );

  // After the sheet has given the focus back to its opener, which may be gone.
  useEffect(() => {
    if (focus) (button(focus.key) ?? addRef.current)?.focus();
  }, [focus, button]);

  const gone = openKey !== null && open === -1;
  useEffect(() => {
    if (gone) setOpenKey(null);
  }, [gone]);

  return {
    listRef,
    addRef,
    keys,
    apply,
    /** Index of the row whose menu is open, or −1. */
    open,
    openMenu: (key: string) => setOpenKey(key),
    closeTo: (key: string | null) => {
      setOpenKey(null);
      setFocus({ key });
    },
    anchor: () => button(openKey),
  };
}

type MenuProps = {
  title: string;
  name: string;
  maxChars: number;
  /** Returns the name to show: the saved one, or the old one when nothing is saved. */
  onName: (text: string) => string;
  /** Items between the name and «Вище»: the mark switch, «+ рядок у цю групу». */
  children?: ReactNode;
  index: number;
  count: number;
  onMove: (dir: MoveDir) => void;
  onRemove: () => void;
  /** Why the row cannot be deleted. */
  keep?: string;
  anchor: () => HTMLElement | null;
  onClose: () => void;
};

/** Menu ⋯ of a row in «Збірка» (225), one for «Список» and «Ресурс ±». */
export function BuildRowMenu({ title, name, maxChars, onName, children, index, count, onMove, onRemove, keep, anchor, onClose }: MenuProps) {
  const keepId = useId();
  const nameId = useId();
  const up = useRef<HTMLButtonElement>(null);
  const down = useRef<HTMLButtonElement>(null);
  const pressed = useRef<MoveDir | null>(null);
  const first = index === 0;
  const last = index === count - 1;
  // The pressed button is off at the edge: the focus goes to the other one.
  useEffect(() => {
    if (pressed.current === -1 && first && !last) down.current?.focus();
    if (pressed.current === 1 && last && !first) up.current?.focus();
  }, [first, last]);
  const move = (dir: MoveDir) => {
    pressed.current = dir;
    onMove(dir);
  };
  return (
    <RowMenu title={title} anchor={anchor} onClose={onClose}>
      <div className={styles.menuName}>
        <label className={styles.label} htmlFor={nameId}>
          {t.rowNameField}
        </label>
        <CommitInput id={nameId} className={styles.rowField} value={name} maxChars={maxChars} onCommit={onName} />
      </div>
      {children}
      <RowMenuPair>
        <RowMenuAction ref={up} icon={<ChevronUp aria-hidden="true" />} disabled={first} onClick={() => move(-1)}>
          {t.moveUp}
        </RowMenuAction>
        <RowMenuAction ref={down} icon={<ChevronDown aria-hidden="true" />} disabled={last} onClick={() => move(1)}>
          {t.moveDown}
        </RowMenuAction>
      </RowMenuPair>
      <p className={styles.menuNote} aria-live="polite">
        {t.rowPlace(index + 1, count)}
      </p>
      <RowMenuLine />
      <RowMenuAction danger disabled={keep !== undefined} aria-describedby={keep ? keepId : undefined} onClick={onRemove}>
        {uk.rowMenu.remove}
      </RowMenuAction>
      {keep && (
        <p id={keepId} className={styles.menuNote}>
          {keep}
        </p>
      )}
    </RowMenu>
  );
}
