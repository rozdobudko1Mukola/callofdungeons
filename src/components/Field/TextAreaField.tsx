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
};

/** A multi-line Field (DESIGN_SYSTEM Field): line breaks kept, the same limit and counter. */
export function TextAreaField({ label, value, onValueChange, maxChars, counterFrom, rows = 5, placeholder }: Props) {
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
        className={`${styles.input} ${styles.textarea}`}
        value={value}
        rows={rows}
        placeholder={placeholder}
        onChange={(e) => onValueChange(limitChars(e.target.value, maxChars))}
      />
      {showCounter && (
        <div className={styles.below}>
          <span />
          <span className={styles.counter}>
            {length} / {maxChars}
          </span>
        </div>
      )}
    </div>
  );
}
