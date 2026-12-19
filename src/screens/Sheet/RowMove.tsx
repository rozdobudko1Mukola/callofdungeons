import { ChevronDown, ChevronUp } from 'lucide-react';
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { uk } from '../../strings/uk';
import styles from './Blocks.module.css';

export type MoveDir = -1 | 1;

/** Where the focus goes after a move: the item's new place and the button pressed. */
export type MoveFocus = { index: number; dir: MoveDir } | null;

type Props = {
  index: number;
  count: number;
  /** No buttons on a new item that is not saved yet; the slots stay. */
  disabled?: boolean;
  onMove: (dir: MoveDir) => void;
  /**
   * The row's delete button (decision 146): on the first and the last row it
   * takes the slot of the missing arrow. Pass it only when `deleteInSlot` is true.
   */
  remove?: ReactNode;
};

/** The first and the last saved row show their delete button in the arrow slot (146). */
export const deleteInSlot = (index: number, count: number, disabled = false) =>
  !disabled && (index === 0 || index === count - 1);

/**
 * «▲» and «▼» of a row or header in «Збірка» (decision 103): 44 px each,
 * screen reader «Вище» / «Нижче». The first item has no «▲», the last no
 * «▼»; the delete button takes the missing arrow's slot (146), otherwise the
 * empty slot stays so the other button does not shift. In the reading order
 * the delete button always comes after the arrows («Вище», «Нижче», «Видалити»).
 */
export function RowMove({ index, count, disabled, onMove, remove }: Props) {
  const up = !disabled && index > 0;
  const down = !disabled && index < count - 1;
  const empty = <span className={styles.rowMoveButton} aria-hidden="true" />;
  const upButton = (
    <button type="button" className={styles.rowMoveButton} aria-label={uk.sheet.moveUp} data-dir="-1" onClick={() => onMove(-1)}>
      <ChevronUp aria-hidden="true" />
    </button>
  );
  const downButton = (
    <button type="button" className={styles.rowMoveButton} aria-label={uk.sheet.moveDown} data-dir="1" onClick={() => onMove(1)}>
      <ChevronDown aria-hidden="true" />
    </button>
  );
  if (!remove)
    return (
      <span className={styles.rowMove} data-move-index={index}>
        {up ? upButton : empty}
        {down ? downButton : empty}
      </span>
    );
  // The delete button stands in the slot of the missing arrow: in the «▲»
  // slot on the first row (shown first, read after «▼»), in the «▼» slot on
  // the last one; a single row has no arrows — delete and an empty slot.
  const first = !up;
  return (
    <span className={styles.rowMove} data-move-index={index}>
      {up && upButton}
      {down && downButton}
      <span className={`${styles.rowMoveDelete} ${first ? styles.rowMoveFirst : ''}`}>{remove}</span>
      {!up && !down && empty}
    </span>
  );
}

/**
 * Keeps the focus on the moved item: the same button at its new place, or
 * the other one if that button is gone at the edge. Runs when the items
 * come back from the database (offline: from the local write at once).
 */
export function useMoveFocus(listRef: RefObject<HTMLElement | null>, focus: MoveFocus, version: unknown, done: () => void) {
  const last = useRef<unknown>(version);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!focus || !list || last.current === version) {
      last.current = version;
      return;
    }
    last.current = version;
    const slot = list.querySelector(`[data-move-index="${focus.index}"]`);
    const same = slot?.querySelector<HTMLButtonElement>(`button[data-dir="${focus.dir}"]`);
    const other = slot?.querySelector<HTMLButtonElement>('button[data-dir]');
    (same ?? other)?.focus();
    done();
  }, [listRef, focus, version, done]);
}
