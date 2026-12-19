import styles from './Segmented.module.css';

type Option<T extends string> = {
  value: T;
  label: string;
  /** A future option (decision 98): grey with its tag, a press does nothing; `label` is what a screen reader reads. */
  later?: { tag: string; label: string };
};

type Props<T extends string> = {
  label: string;
  options: Option<T>[];
  value: T | null;
  onChange: (value: T) => void;
  /** Wider buttons that share the row (level 1–6). */
  stretch?: boolean;
};

/** Segmented switch (DESIGN_SYSTEM Segmented, ModeSwitch): acts at once. */
export function Segmented<T extends string>({ label, options, value, onChange, stretch }: Props<T>) {
  return (
    <div className={`${styles.seg} ${stretch ? styles.stretch : ''}`} role="group" aria-label={label}>
      {options.map((o) =>
        o.later ? (
          <button key={o.value} type="button" className={styles.later} aria-disabled="true" aria-label={o.later.label}>
            {o.label}
            <span className={styles.tag} aria-hidden="true">
              {o.later.tag}
            </span>
          </button>
        ) : (
          <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ),
      )}
    </div>
  );
}
