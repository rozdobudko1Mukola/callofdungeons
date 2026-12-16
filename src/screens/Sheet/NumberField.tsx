import { useEffect, useId, useRef, useState } from 'react';
import { parseInteger } from '../../domain/blocks';
import styles from './Blocks.module.css';

type Props = {
  label: string;
  value: number;
  onCommit: (value: number) => void;
  /** Lowest allowed value (ХП: 0). */
  min?: number;
  /** Shows «+3» for the initiative bonus. */
  signed?: boolean;
  autoFocus?: boolean;
  onDone?: () => void;
  className?: string;
};

const show = (n: number, signed?: boolean) => (signed && n >= 0 ? `+${n}` : String(n));

/**
 * Number field of the «Збірка» (DESIGN_SYSTEM BuildBlock `pp-field`): label
 * on top, the number below. Saves on blur or Enter; a value that is not an
 * integer goes back to the stored one.
 */
export function NumberField({ label, value, onCommit, min, signed, autoFocus, onDone, className }: Props) {
  const id = useId();
  const [text, setText] = useState(show(value, signed));
  const focused = useRef(false);

  // A change from another device shows unless the field is being edited.
  useEffect(() => {
    if (!focused.current) setText(show(value, signed));
  }, [value, signed]);

  const commit = () => {
    const n = parseInteger(text);
    if (n === null || (min !== undefined && n < min)) setText(show(value, signed));
    else {
      setText(show(n, signed));
      if (n !== value) onCommit(n);
    }
  };

  return (
    <label className={`${styles.field} ${className ?? ''}`} htmlFor={id}>
      <small>{label}</small>
      <input
        id={id}
        className={styles.fieldInput}
        inputMode="numeric"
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
            setText(show(value, signed));
            focused.current = false;
            onDone?.();
          }
        }}
      />
    </label>
  );
}
