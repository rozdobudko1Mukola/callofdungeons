import { TriangleAlert, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './Banner.module.css';

type Props = {
  /** `offline`: no network (wifi-off). `danger`: action error near the action. */
  kind: 'offline' | 'danger';
  children: ReactNode;
};

/** Message strip from DESIGN_SYSTEM розд. 7 (offline and action error). */
export function Banner({ kind, children }: Props) {
  const Icon = kind === 'offline' ? WifiOff : TriangleAlert;
  return (
    <div className={`${styles.banner} ${styles[kind]}`} role={kind === 'danger' ? 'alert' : 'status'}>
      <Icon className={styles.icon} aria-hidden="true" />
      <p className={styles.text}>{children}</p>
    </div>
  );
}
