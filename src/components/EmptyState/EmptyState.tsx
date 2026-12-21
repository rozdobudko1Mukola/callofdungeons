import type { ReactNode } from 'react';
import { CornerOrnament, EmptyVault } from '../Ornament/Ornament';
import styles from './EmptyState.module.css';

type Props = {
  /** None in the preparation of a fight: only the vault and the actions. */
  title?: string;
  text?: string;
  /** Actions in the centre of the empty state (DESIGN_SYSTEM розд. 7). */
  children?: ReactNode;
};

/**
 * Empty state: frame with corner masonry, the vault with steps, title, one
 * sentence and the actions (DESIGN_SYSTEM розд. 6–7, spec розд. 20 v20).
 */
export function EmptyState({ title, text, children }: Props) {
  return (
    <section className={styles.frame} aria-labelledby={title ? 'empty-title' : undefined}>
      <CornerOrnament className={styles.cornerStart} />
      <CornerOrnament position="end" className={styles.cornerEnd} />
      <EmptyVault />
      {title && (
        <h2 id="empty-title" className={styles.title}>
          {title}
        </h2>
      )}
      {text && <p className={styles.text}>{text}</p>}
      {children && <div className={styles.actions}>{children}</div>}
    </section>
  );
}
