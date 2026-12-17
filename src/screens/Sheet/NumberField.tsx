import { useEffect, useId, useRef, useState } from 'react';
import { parseInteger } from '../../domain/blocks';
import { flipSign, limitToMax } from '../../domain/numbers';
import { uk } from '../../strings/uk';
import styles from './Blocks.module.css';

type Props = {
  label: string;
  value: number;
  onCommit: (value: number) => void;
  /**
   * Signed field (бонус ініціативи): shows «+3» and has a «±» button, since
   * the numeric keyboard of a phone has no minus. Unsigned fields take
   * 0 and up only (рішення 9).
   */
  signed?: boolean;
  /** Current / max pair (рішення 11): a larger typed value is saved as the max. 0 = no limit. */
  max?: number;
  autoFocus?: boolean;
  onDone?: () => void;
  className?: string;
};

const show = (n: number, signed?: boolean) => (signed && n >= 0 ? `+${n}` : String(n));

/**
 * Number field of the «Збірка» (DESIGN_SYSTEM BuildBlock `pp-field`): label
 * on top, the number below. Saves on blur or Enter; a value that is not an
 * integer (or negative in an unsigned field) goes back to the stored one.
 */
export function NumberField({ label, value, onCommit, signed, max = 0, autoFocus, onDone, className }: Props) {
  const id = useId();
  const [text, setText] = useState(show(value, signed));
  const focused = useRef(false);
  // The number the field shows now: «±» right after a typed value flips that
  // one, before the stored value comes back from the database.
  const shown = useRef(value);

  // A change from another device shows unless the field is being edited.
  useEffect(() => {
    if (!focused.current) {
      shown.current = value;
      setText(show(value, signed));
    }
  }, [value, signed]);

  const save = (n: number) => {
    const before = shown.current;
    shown.current = n;
    setText(show(n, signed));
    if (n !== before) onCommit(n);
  };

  const commit = () => {
    const n = parseInteger(text);
    if (n === null || (!signed && n < 0)) setText(show(shown.current, signed));
    else save(limitToMax(n, max));
  };

  const field = (
    <label className={`${styles.field} ${signed ? styles.signedInput : (className ?? '')}`} htmlFor={id}>
      <small>{label}</small>
      <input
        id={id}
        className={styles.fieldInput}
        inputMode="numeric"
        pattern={signed ? undefined : '[0-9]*'}
        enterKeyHint="done"
        autoComplete="off"
        value={text}
        autoFocus={autoFocus}
        onFocus={(e) => {
          focused.current = true;
          e.currentTarget.select();
        }}
        onChange={(e) => setText(e.target.value.slice(0, 8))}
        onBlur={() => {
          focused.current = false;
          commit();
          onDone?.();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            setText(show(shown.current, signed));
            focused.current = false;
            onDone?.();
          }
        }}
      />
    </label>
  );
  if (!signed) return field;
  return (
    <div className={`${styles.signedField} ${className ?? ''}`}>
      {field}
      <button
        type="button"
        className={styles.iconButton}
        aria-label={uk.sheet.flipSign}
        onClick={() => save(flipSign(shown.current))}
      >
        <span aria-hidden="true">±</span>
      </button>
    </div>
  );
}
