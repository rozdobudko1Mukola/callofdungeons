import { useEffect, useRef, useState } from 'react';
import { tooltipFor } from './tooltipTarget';
import styles from './Tooltip.module.css';

const HOVER = '(hover: hover)';
const DELAY_MS = 400;

type Tip = { text: string; x: number; y: number; below: boolean };

/**
 * Hover tooltips on desktop (decision 108). Only on a device with hover: an
 * icon-only button or mark shows its screen-reader text (except ⋮ and «±»),
 * a truncated text shows the full text only when it is cut. The same text
 * shows on keyboard focus. Hidden from screen readers: they already read
 * the label. One layer for the whole app, nothing to add per button.
 */
export function TooltipLayer() {
  const [tip, setTip] = useState<Tip | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shownFor = useRef<Element | null>(null);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const hover = () => window.matchMedia(HOVER).matches;
    const clear = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
    const hide = () => {
      clear();
      shownFor.current = null;
      setTip(null);
    };
    const show = (el: Element, text: string) => {
      const r = el.getBoundingClientRect();
      const below = r.bottom + 40 < window.innerHeight;
      shownFor.current = el;
      setTip({ text, x: r.left + r.width / 2, y: below ? r.bottom : r.top, below });
    };
    const onOver = (e: MouseEvent) => {
      if (!hover() || !(e.target instanceof Element)) return;
      const found = tooltipFor(e.target);
      if (!found) {
        hide();
        return;
      }
      if (found.el === shownFor.current) return;
      clear();
      setTip(null);
      timer.current = setTimeout(() => show(found.el, found.text), DELAY_MS);
    };
    const onFocus = (e: FocusEvent) => {
      if (!hover() || !(e.target instanceof Element) || !e.target.matches(':focus-visible')) return;
      const found = tooltipFor(e.target);
      clear();
      if (found) show(found.el, found.text);
      else hide();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide();
    };
    document.addEventListener('mouseover', onOver);
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', hide);
    document.addEventListener('pointerdown', hide);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('blur', hide);
    return () => {
      clear();
      document.removeEventListener('mouseover', onOver);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('focusout', hide);
      document.removeEventListener('pointerdown', hide);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('blur', hide);
    };
  }, []);

  if (!tip) return null;
  return (
    <div
      className={`${styles.tooltip} ${tip.below ? styles.below : styles.above}`}
      style={{ left: tip.x, top: tip.y }}
      aria-hidden="true"
      data-testid="tooltip"
    >
      {tip.text}
    </div>
  );
}
