import { uk } from '../../strings/uk';
import styles from './ClassLevel.module.css';

type Props = { className: string; level: number; tone?: string; read?: boolean };

/**
 * «Паладин рів. 3» (decision 133): a long class is cut with an ellipsis, the
 * level stays whole. Visual only — the card's aria-label carries the full text; with
 * `read` there is no such label, and it is read itself.
 */
export function ClassLevel({ className, level, tone = '', read = false }: Props) {
  return (
    <span className={`${styles.wrap} ${tone}`} aria-hidden={!read || undefined}>
      {className && (
        <span className={styles.cls}>
          <span>{className}</span>
        </span>
      )}{' '}
      <span className={styles.lvl}>{uk.home.level(level)}</span>
    </span>
  );
}
