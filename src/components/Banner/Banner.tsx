import { TriangleAlert, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './Banner.module.css';

type Props = {
  /** `offline`: no network (wifi-off). `danger`: action error near the action. */
  kind: 'offline' | 'danger';
  children: ReactNode;
  /** Optional action on the right («Ще раз»). */
  action?: ReactNode;
};

/** Message strip from DESIGN_SYSTEM розд. 7 (offline and action error). */
export function Banner({ kind, children, action }: Props) {
  const Icon = kind === 'offline' ? WifiOff : TriangleAlert;
  return (
    <div className={`${styles.banner} ${styles[kind]}`} role={kind === 'danger' ? 'alert' : 'status'}>
      <Icon className={styles.icon} aria-hidden="true" />
      <p className={styles.text}>{children}</p>
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}
