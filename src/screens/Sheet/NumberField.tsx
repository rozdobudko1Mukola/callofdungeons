import { useEffect, useId, useRef, useState } from 'react';
import { parseInteger, parseSignedInput, signed as withSign } from '../../domain/blocks';
import { limitToMax } from '../../domain/numbers';
import { uk } from '../../strings/uk';
import styles from './Blocks.module.css';

type Props = {
  label: string;
  value: number;
  onCommit: (value: number) => void;
  /**
   * Signed field (бонус ініціативи, decision 110): the ordinary keyboard, no
   * «±»; «+3», «3», «−2», «-2» are taken, empty is 0, anything else is an
   * error under the field and the stored value stays. Shows «+3», «−2», «0».
   * Unsigned fields take 0 and up only (рішення 9).
   */
  signed?: boolean;
  /** Current / max pair (рішення 11): a larger typed value is saved as the max. 0 = no limit. */
  max?: number;
  autoFocus?: boolean;
  onDone?: () => void;
  className?: string;
  /**
   * Max of a «Ресурс ±» row (decision 102): 0 shows as an empty field with
   * the grey placeholder, a typed 0 or an empty field saves 0 (no limit).
   */
  emptyZero?: { placeholder: string };
  /** Only the input, named by `label` for screen readers: a cell of a row (225). */
  plain?: boolean;
};

const show = (n: number, signed?: boolean, emptyZero?: boolean) => (signed ? withSign(n) : emptyZero && n === 0 ? '' : String(n));

/**
 * Number field of the «Збірка» (DESIGN_SYSTEM BuildBlock `pp-field`): label
 * on top, the number below. Saves on blur or Enter; a value that is not an
 * integer (or negative in an unsigned field) goes back to the stored one.
 */
export function NumberField({ label, value, onCommit, signed, max = 0, autoFocus, onDone, className, emptyZero, plain }: Props) {
  const id = useId();
  const ez = emptyZero !== undefined;
  const [text, setText] = useState(show(value, signed, ez));
  const [error, setError] = useState(false);
  const focused = useRef(false);
  // The number the field shows now, before the stored value comes back from the database.
  const shown = useRef(value);

  // A change from another device shows unless the field is being edited.
  useEffect(() => {
    if (!focused.current) {
      shown.current = value;
      setText(show(value, signed, ez));
    }
  }, [value, signed, ez]);

  const save = (n: number) => {
    const before = shown.current;
    shown.current = n;
    setText(show(n, signed, ez));
    if (n !== before) onCommit(n);
  };

  const commit = () => {
    if (signed) {
      const n = parseSignedInput(text);
      setError(n === null);
      if (n === null) setText(show(shown.current, signed, ez));
      else save(n);
      return;
    }
    const n = ez && text.trim() === '' ? 0 : parseInteger(text);
    if (n === null || n < 0) setText(show(shown.current, signed, ez));
    // A stored number over the max is not rewritten by only looking at the field (279).
    else save(n === shown.current ? n : limitToMax(n, max));
  };

  const input = (
    <input
      id={id}
      aria-label={plain ? label : undefined}
      className={plain ? className : styles.fieldInput}
      inputMode={signed ? 'text' : 'numeric'}
      pattern={signed ? undefined : '[0-9]*'}
      aria-invalid={error || undefined}
      aria-describedby={error ? `${id}-error` : undefined}
      enterKeyHint="done"
      autoComplete="off"
      value={text}
      placeholder={emptyZero?.placeholder}
      // oxlint-disable-next-line jsx-a11y/no-autofocus -- Set only where a tap on the number itself opens the field (240).
      autoFocus={autoFocus}
      onFocus={(e) => {
        focused.current = true;
        e.currentTarget.select();
      }}
      onChange={(e) => {
        setText(e.target.value.slice(0, 8));
        setError(false);
      }}
      onBlur={() => {
        focused.current = false;
        commit();
        onDone?.();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          setText(show(shown.current, signed, ez));
          focused.current = false;
          onDone?.();
        }
      }}
    />
  );
  if (plain) return input;
  const field = (
    <label className={`${styles.field} ${signed ? styles.signedInput : (className ?? '')}`} htmlFor={id}>
      <small>{label}</small>
      {input}
    </label>
  );
  if (!signed) return field;
  return (
    <div className={`${styles.signedField} ${className ?? ''}`}>
      {field}
      {error && (
        <p id={`${id}-error`} className={styles.fieldError} role="alert">
          {uk.sheet.errInteger}
        </p>
      )}
    </div>
  );
}
