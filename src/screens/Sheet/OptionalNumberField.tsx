import { useEffect, useId, useRef, useState } from 'react';
import { signed } from '../../domain/blocks';
import { parseProficiencyInput } from '../../domain/proficiency';
import { parseSpeedInput, speedNumber, speedText, speedUnit } from '../../domain/speed';
import type { DistanceUnit } from '../../domain/types';
import { uk } from '../../strings/uk';
import styles from './Blocks.module.css';

type Props = {
  label: string;
  value: number | null;
  /** The number as it stands in the field, `''` for null. A stable function: it is a dependency. */
  show: (value: number | null) => string;
  /** null = empty, undefined = not a value. */
  parse: (raw: string) => number | null | undefined;
  /** The error under the field; `kept` is the stored value. */
  error: (kept: number | null) => string;
  inputMode: 'decimal' | 'numeric';
  onCommit: (value: number | null) => void;
};

/**
 * A number of «Збірка» that may be empty («—»). A wrong text stays in the
 * field with the error under it, and the stored value is kept.
 */
function OptionalNumberField({ label, value, show, parse, error: errorText, inputMode, onCommit }: Props) {
  const id = useId();
  const [text, setText] = useState(show(value));
  const [error, setError] = useState(false);
  const focused = useRef(false);
  const shown = useRef(value);

  // A change from another device shows unless the field is being edited.
  useEffect(() => {
    if (focused.current) return;
    shown.current = value;
    setText(show(value));
    setError(false);
  }, [value, show]);

  const commit = () => {
    const n = parse(text);
    setError(n === undefined);
    if (n === undefined) return;
    setText(show(n));
    if (n === shown.current) return;
    shown.current = n;
    onCommit(n);
  };

  return (
    <div className={styles.signedField}>
      <label className={styles.field} htmlFor={id}>
        <small>{label}</small>
        <input
          id={id}
          className={styles.fieldInput}
          inputMode={inputMode}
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
              setText(show(shown.current));
              setError(false);
            }
          }}
        />
      </label>
      {error && (
        <p id={`${id}-error`} className={styles.fieldError} role="alert">
          {errorText(shown.current)}
        </p>
      )}
    </div>
  );
}

/** «Швидкість» (0.5, decision 210): one decimal, comma or dot; the unit is only a label. */
export function SpeedField({ value, unit, onCommit }: { value: number | null; unit: DistanceUnit; onCommit: (value: number | null) => void }) {
  return (
    <OptionalNumberField
      label={uk.sheet.speedField(speedUnit(unit))}
      value={value}
      show={speedNumber}
      parse={parseSpeedInput}
      error={(kept) => uk.sheet.errSpeed(speedText(kept, unit))}
      inputMode="decimal"
      onCommit={onCommit}
    />
  );
}

const withSign = (value: number | null) => (value === null ? '' : signed(value));

/** «Бонус майстерності» (0.10.4, decision 293): a whole number 0–99, shown with its sign. */
export function ProficiencyField({ value, onCommit }: { value: number | null; onCommit: (value: number | null) => void }) {
  return (
    <OptionalNumberField
      label={uk.sheet.proficiencyField}
      value={value}
      show={withSign}
      parse={parseProficiencyInput}
      error={(kept) => uk.sheet.errProficiency(withSign(kept) || '—')}
      inputMode="numeric"
      onCommit={onCommit}
    />
  );
}
