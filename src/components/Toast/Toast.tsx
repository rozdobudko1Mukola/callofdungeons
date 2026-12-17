import type { ReactNode } from 'react';
import styles from './Toast.module.css';

type Props = {
  icon?: ReactNode;
  children: ReactNode;
  /** Quiet accent button on the right («Повернути»). */
  action?: { label: string; onClick: () => void };
  /** The screen has a pinned button at the bottom: the strip stands above it. */
  raised?: boolean;
  /** Placed by the screen (HomeShell toast slot) instead of the window bottom. */
  anchored?: boolean;
};

/**
 * Toast (DESIGN_SYSTEM Toast): a strip at the bottom of the screen, read out
 * by screen readers. The caller hides it (5 s with an action, 3 s without).
 */
export function Toast({ icon, children, action, raised, anchored }: Props) {
  return (
    <div className={`${styles.layer} ${raised ? styles.raised : ''} ${anchored ? styles.anchored : ''}`}>
      <div className={styles.toast} role="status">
        {icon && <span className={styles.icon}>{icon}</span>}
        <p className={styles.text}>{children}</p>
        {action && (
          <button type="button" className={styles.action} onClick={action.onClick}>
            {action.label}
          </button>
        )}
      </div>
    </div>
  );
}
