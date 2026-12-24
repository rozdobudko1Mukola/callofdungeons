import { splitNumber } from '../../domain/combat';
import styles from './NumberedName.module.css';

/**
 * Name of an NPC (277): «Гоблін-лучник… 2» — a number at the end is always
 * seen, only the text before it is cut. Visual only, the stored name stays.
 */
export function NumberedName({ name }: { name: string }) {
  const parts = splitNumber(name);
  if (!parts) return name;
  return (
    <span className={styles.wrap}>
      <span className={styles.text}>{parts.text}</span>{' '}
      <span className={styles.number}>{parts.number}</span>
    </span>
  );
}
