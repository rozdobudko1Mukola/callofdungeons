import { useEffect, useId, useRef, useState } from 'react';
import { parseSpeedInput, speedNumber, speedText, speedUnit } from '../../domain/speed';
import type { DistanceUnit } from '../../domain/types';
import { uk } from '../../strings/uk';
import styles from './Blocks.module.css';

type Props = { value: number | null; unit: DistanceUnit; onCommit: (value: number | null) => void };

/**
 * «Швидкість» in «Збірка» (0.5, decision 210): one decimal, comma or dot;
 * empty is «—». A wrong text stays in the field with the error under it, and
 * the stored value is kept.
 */
export function SpeedField({ value, unit, onCommit }: Props) {
  const id = useId();
  const [text, setText] = useState(speedNumber(value));
  const [error, setError] = useState(false);
  const focused = useRef(false);
  const shown = useRef(value);

  // A change from another device shows unless the field is being edited.
  useEffect(() => {
    if (focused.current) return;
    shown.current = value;
    setText(speedNumber(value));
    setError(false);
  }, [value]);

  const commit = () => {
    const n = parseSpeedInput(text);
    setError(n === undefined);
    if (n === undefined) return;
    setText(speedNumber(n));
    if (n === shown.current) return;
    shown.current = n;
    onCommit(n);
  };

  return (
    <div className={styles.signedField}>
      <label className={styles.field} htmlFor={id}>
        <small>{uk.sheet.speedField(speedUnit(unit))}</small>
        <input
          id={id}
          className={styles.fieldInput}
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          placeholder="—"
          aria-invalid={error || undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          value={text}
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
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') {
              setText(speedNumber(shown.current));
              setError(false);
            }
          }}
        />
      </label>
      {error && (
        <p id={`${id}-error`} className={styles.fieldError} role="alert">
          {uk.sheet.errSpeed(speedText(shown.current, unit))}
        </p>
      )}
    </div>
  );
}
