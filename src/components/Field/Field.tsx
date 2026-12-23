import { TriangleAlert } from 'lucide-react';
import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { charLength, limitChars } from '../../domain/text';
import styles from './Field.module.css';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'maxLength'> & {
  /** Visible label; omit only when `aria-labelledby` names the field. */
  label?: string;
  value: string;
  onValueChange: (value: string) => void;
  error?: string | null;
  /** Limit in characters (code points); also applied to pasted text. */
  maxChars?: number;
  /** Show the «39 / 40» counter from this many characters. */
  counterFrom?: number;
  /** Hint under the field; the error takes its place. */
  hint?: string;
  /** Extra class of the input (the large code field, схема 30). */
  inputClassName?: string;
  /** A 44 px button inside the field on the right («Показати пароль»). */
  trailing?: ReactNode;
};

/** Text field from DESIGN_SYSTEM розд. 6 (Field). */
export const Field = forwardRef<HTMLInputElement, Props>(function Field(
  { label, value, onValueChange, error, maxChars, counterFrom, hint, inputClassName, trailing, id, required, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const length = charLength(value);
  const showCounter = maxChars !== undefined && length >= (counterFrom ?? maxChars - 5);
  const describedBy = [rest['aria-describedby'], error ? errorId : hint ? hintId : null].filter(Boolean).join(' ');

  const input = (
    <input
      ref={ref}
      id={inputId}
      className={`${styles.input} ${error ? styles.invalid : ''} ${inputClassName ?? ''}`}
      value={value}
      onChange={(e) => onValueChange(maxChars ? limitChars(e.target.value, maxChars) : e.target.value)}
      aria-invalid={error ? true : undefined}
      aria-required={required || undefined}
      {...rest}
      aria-describedby={describedBy || undefined}
    />
  );

  return (
    <div className={styles.field}>
      {label && (
        <label className={styles.label} htmlFor={inputId}>
          {label}
          {required && (
            <span className={styles.required} aria-hidden="true">
              {' *'}
            </span>
          )}
        </label>
      )}
      {trailing ? (
        <div className={styles.withTrailing}>
          {input}
          {trailing}
        </div>
      ) : (
        input
      )}
      {hint && !error && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
      {(error || showCounter) && (
        <div className={styles.below}>
          {error ? (
            <p id={errorId} className={styles.error}>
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
});
