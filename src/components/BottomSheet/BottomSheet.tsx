import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { uk } from '../../strings/uk';
import styles from './BottomSheet.module.css';

type Props = {
  title: string;
  /** One line under the title (a combat card in preparation). */
  sub?: ReactNode;
  /** Buttons or a tag between the title and ✕; then ✕ gets the first focus. */
  headerActions?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** Element to focus when the sheet opens; the first focusable one by default. */
  initialFocus?: React.RefObject<HTMLElement | null>;
  /** Name of ✕ for screen readers («Закрити меню»). */
  closeLabel?: string;
  /** Confirmations (28B) have no ✕: «Скасувати» closes them. */
  closeButton?: boolean;
  /** Notices (27): no ✕, the scrim and Esc do nothing; only the button inside closes. */
  modal?: boolean;
  /** Icon above the title (27). */
  icon?: ReactNode;
};

/** A drag shorter than this is a tap (✕ inside the header keeps working). */
const DRAG_START_PX = 6;
/** Released past this part of the height, or flicked faster: the sheet closes. */
const CLOSE_SHARE = 0.3;
const FLICK_PX_PER_MS = 0.5;

/** Open sheets, the last one on top: Esc closes only that one (a sheet opened from a drawer). */
const openSheets: symbol[] = [];

type Drag = { id: number; startY: number; lastY: number; lastT: number; speed: number; active: boolean };

/**
 * Bottom sheet (DESIGN_SYSTEM BottomSheet): scrim, handle, title and ✕.
 * Closes with ✕, a tap on the scrim, Esc and a drag down by the handle or
 * the header (design/components.md MenuSheet, 0.4-fixes item 8): released past
 * ~30 % of the height or flicked — closes, otherwise snaps back. A scrolled
 * body first scrolls back to the top, then the sheet moves. Notices (`modal`)
 * do not move. Focus returns to the opener.
 */
export function BottomSheet({ title, sub, headerActions, onClose, children, initialFocus, closeLabel, closeButton = true, modal = false, icon }: Props) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  const body = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [offset, setOffsetState] = useState(0);
  const offsetRef = useRef(0);
  const setOffset = (v: number) => {
    offsetRef.current = v;
    setOffsetState(v);
  };
  const [dragging, setDragging] = useState(false);

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (modal || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag.current = { id: e.pointerId, startY: e.clientY, lastY: e.clientY, lastT: performance.now(), speed: 0, active: false };
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.active) {
      if (e.clientY - d.startY < DRAG_START_PX) return;
      d.active = true;
      setDragging(true);
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    let delta = e.clientY - d.lastY;
    const now = performance.now();
    const dt = Math.max(1, now - d.lastT);
    d.speed = delta / dt;
    d.lastY = e.clientY;
    d.lastT = now;
    // Scrolled content goes back to the top first, then the sheet moves.
    const b = body.current;
    if (delta > 0 && b && b.scrollTop > 0) {
      const used = Math.min(delta, b.scrollTop);
      b.scrollTop -= used;
      delta -= used;
    }
    setOffset(Math.max(0, offsetRef.current + delta));
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.active) return;
    setDragging(false);
    const height = panel.current?.getBoundingClientRect().height ?? 0;
    const o = offsetRef.current;
    if (o > height * CLOSE_SHARE || (o > 0 && d.speed > FLICK_PX_PER_MS)) close.current();
    else setOffset(0);
  };
  const onCancel = () => {
    drag.current = null;
    setDragging(false);
    setOffset(0);
  };

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const target =
      initialFocus?.current ??
      (headerActions ? closeRef.current : null) ??
      panel.current?.querySelector<HTMLElement>('input, button:not([disabled]), [tabindex="0"]') ?? panel.current;
    target?.focus();
    const self = Symbol('sheet');
    openSheets.push(self);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !modal && openSheets.at(-1) === self) close.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      openSheets.splice(openSheets.indexOf(self), 1);
      opener?.focus?.();
    };
    // Runs once per opening.
  }, []);

  return (
    <div className={styles.layer}>
      <div className={styles.scrim} onClick={() => !modal && close.current()} aria-hidden="true" />
      <div
        ref={panel}
        className={styles.sheet}
        role={modal ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={offset > 0 ? { transform: `translateY(${offset}px)` } : undefined}
        data-dragging={dragging || undefined}
      >
        <div
          className={`${styles.grab} ${modal ? '' : styles.grabbable}`}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onCancel}
        >
          <div className={styles.handle} aria-hidden="true" />
          {icon && (
            <div className={styles.icon} aria-hidden="true">
              {icon}
            </div>
          )}
          <div className={styles.head}>
            <div className={styles.heading}>
              <h2 id={titleId} className={styles.title}>
                {title}
              </h2>
              {sub && <p className={styles.sub}>{sub}</p>}
            </div>
            {headerActions}
            {closeButton && !modal && (
              <button ref={closeRef} type="button" className={styles.close} aria-label={closeLabel ?? uk.sheet.close} onClick={() => close.current()}>
                <X aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        <div ref={body} className={styles.body}>
          {children}
        </div>
      </div>
    </div>
  );
}
