import { Ellipsis } from 'lucide-react';
import { forwardRef, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLayout } from '../../app/useLayout';
import { uk } from '../../strings/uk';
import { BottomSheet } from '../BottomSheet/BottomSheet';
import styles from './RowMenu.module.css';

/** Room between the menu, its button and the edges of the window. */
const GAP = 8;

type Props = {
  /** Full name of the row: title of the sheet, name of the menu for screen readers. */
  title: string;
  /** The ⋯ button of the row, looked up when the menu opens. */
  anchor: () => HTMLElement | null;
  onClose: () => void;
  children: ReactNode;
  /** Under the button, not beside it: a button in a horizontal row (tabs, 0.7). */
  below?: boolean;
  /** Plain lines on the phone too: a menu of actions only, without fields. */
  plain?: boolean;
  /** Changes when an action moves the button: the menu goes after it (tabs, 0.10.7). */
  follow?: number;
};

/**
 * Menu «⋯» of a row (decision 225): a bottom sheet on the phone, a menu next
 * to the button on the tablet and desktop. Focus goes to the menu itself, not
 * to a field (240). A field inside saves before the menu closes. The caller
 * returns the focus to the row.
 */
export function RowMenu({ title, anchor, onClose, children, below, plain, follow }: Props) {
  const phone = useLayout() === 'phone';
  const close = () => {
    // A field saves on leaving it; removed from the page it would not.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    onClose();
  };
  if (phone) {
    return (
      <BottomSheet title={title} onClose={close}>
        <div className={`${styles.items} ${plain ? styles.plain : ''}`}>{children}</div>
      </BottomSheet>
    );
  }
  return (
    <Popover title={title} anchor={anchor} onClose={close} below={below} follow={follow}>
      {children}
    </Popover>
  );
}

function Popover({ title, anchor, onClose, children, below, follow }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const close = useRef(onClose);
  close.current = onClose;

  // To the right of the button; no room there: to its left. Always inside the window.
  // It stays put while «Вище» / «Нижче» move the row, so the button stays under the finger,
  // unless the caller asks it to `follow`.
  useLayoutEffect(() => {
    const put = () => {
      const button = anchor();
      const menu = panel.current;
      if (!button || !menu) return;
      button.scrollIntoView?.({ block: 'nearest' });
      const b = button.getBoundingClientRect();
      const { width, height } = menu.getBoundingClientRect();
      const right = b.right + GAP;
      const left = below ? b.left : right + width + GAP <= window.innerWidth ? right : b.left - GAP - width;
      setPlace({
        left: Math.max(GAP, Math.min(left, window.innerWidth - width - GAP)),
        top: Math.max(GAP, Math.min(below ? b.bottom : b.top, window.innerHeight - height - GAP)),
      });
    };
    put();
    window.addEventListener('resize', put);
    return () => window.removeEventListener('resize', put);
    // oxlint-disable-next-line react/exhaustive-deps -- Placed once per opening, when the button moves and when the window changes.
  }, [follow]);

  useLayoutEffect(() => panel.current?.focus({ preventScroll: true }), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return createPortal(
    <div className={styles.layer}>
      <div className={styles.outside} onClick={() => close.current()} aria-hidden="true" />
      <div
        ref={panel}
        className={`${styles.popover} ${styles.items}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        style={place ?? { visibility: 'hidden' }}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** «⋯» at the right of a row, 44 px: «Дії: Скритність». */
export function RowMenuButton({ name, open, onOpen }: { name: string; open: boolean; onOpen: () => void }) {
  return (
    <button
      type="button"
      className={styles.more}
      aria-label={uk.rowMenu.label(name)}
      aria-haspopup="dialog"
      aria-expanded={open}
      data-row-menu=""
      onClick={onOpen}
      data-icon
    >
      <Ellipsis aria-hidden="true" />
    </button>
  );
}

type ActionProps = {
  icon?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  'aria-describedby'?: string;
  onClick: () => void;
  children: ReactNode;
};

/** One action of the menu: a bordered button in the sheet, a plain line next to the button. */
export const RowMenuAction = forwardRef<HTMLButtonElement, ActionProps>(function RowMenuAction(
  { icon, danger, disabled, onClick, children, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      className={`${styles.action} ${danger ? styles.danger : ''}`}
      disabled={disabled}
      aria-describedby={rest['aria-describedby']}
      onClick={onClick}
    >
      {icon}
      {children}
    </button>
  );
});

/** «Вище» and «Нижче». */
export const RowMenuPair = ({ children }: { children: ReactNode }) => <div className={styles.pair}>{children}</div>;

/** Line above «Видалити» in the menu next to the button. */
export const RowMenuLine = () => <hr className={styles.line} aria-hidden="true" />;
