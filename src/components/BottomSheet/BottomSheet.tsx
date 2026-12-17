import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { uk } from '../../strings/uk';
import styles from './BottomSheet.module.css';

type Props = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Element to focus when the sheet opens; the first focusable one by default. */
  initialFocus?: React.RefObject<HTMLElement | null>;
  /** Name of ✕ for screen readers («Закрити меню»). */
  closeLabel?: string;
  /** Confirmations (28B) have no ✕: «Скасувати» closes them. */
  closeButton?: boolean;
};

/**
 * Bottom sheet (DESIGN_SYSTEM BottomSheet): scrim, handle, title and ✕.
 * Closes with ✕, a tap on the scrim and Esc; focus returns to the opener.
 */
export function BottomSheet({ title, onClose, children, initialFocus, closeLabel, closeButton = true }: Props) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const target =
      initialFocus?.current ??
      panel.current?.querySelector<HTMLElement>('input, button:not([disabled]), [tabindex="0"]') ??
      panel.current;
    target?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
    // Runs once per opening.
  }, []);

  return (
    <div className={styles.layer}>
      <div className={styles.scrim} onClick={() => close.current()} aria-hidden="true" />
      <div ref={panel} className={styles.sheet} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className={styles.handle} aria-hidden="true" />
        <div className={styles.head}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          {closeButton && (
            <button
              type="button"
              className={styles.close}
              aria-label={closeLabel ?? uk.sheet.close}
              onClick={() => close.current()}
            >
              <X aria-hidden="true" />
            </button>
          )}
        </div>
        <div className={styles.body}>{children}</div>
      </div>
    </div>
  );
}
