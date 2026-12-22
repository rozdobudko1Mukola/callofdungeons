import { TriangleAlert } from 'lucide-react';
import { useId } from 'react';
import { charLength, limitChars } from '../../domain/text';
import styles from './Field.module.css';

type Props = {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  /** Limit in characters (code points); also applied to pasted text. */
  maxChars: number;
  /** Show the «480 / 500» counter from this many characters. */
  counterFrom?: number;
  rows?: number;
  placeholder?: string;
  error?: string | null;
  /** `false`: a longer text stays as pasted and the caller shows the error. */
  cut?: boolean;
};

/** A multi-line Field (DESIGN_SYSTEM Field): line breaks kept, the same limit and counter. */
export function TextAreaField({ label, value, onValueChange, maxChars, counterFrom, rows = 5, placeholder, error, cut = true }: Props) {
  const id = useId();
  const length = charLength(value);
  const showCounter = length >= (counterFrom ?? maxChars - 20);
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <textarea
        id={id}
        className={`${styles.input} ${styles.textarea} ${error ? styles.invalidArea : ''}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        value={value}
        rows={rows}
        placeholder={placeholder}
        onChange={(e) => onValueChange(cut ? limitChars(e.target.value, maxChars) : e.target.value)}
      />
      {(error || showCounter) && (
        <div className={styles.below}>
          {error ? (
            <p id={`${id}-error`} className={styles.error}>
              <TriangleAlert className={styles.errorIcon} aria-hidden="true" />
              <span>{error}</span>
            </p>
          ) : (
            <span />
          )}
          {showCounter && (
            <span className={styles.counter}>
              {length} / {maxChars}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
