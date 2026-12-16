import styles from './Skeleton.module.css';

type Props = {
  /** Number of placeholder cards. */
  count?: number;
  /** Card height token, e.g. `var(--card-min-h)`. */
  height?: string;
  label: string;
};

/** Loading skeleton: cards of the same shape, no full-screen spinner. */
export function Skeleton({ count = 3, height = 'var(--card-min-h)', label }: Props) {
  return (
    <div className={styles.list} role="status" aria-busy="true">
      <span className="visually-hidden">{label}</span>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={styles.card} style={{ height }} aria-hidden="true" />
      ))}
    </div>
  );
}
