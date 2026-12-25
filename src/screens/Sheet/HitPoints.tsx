import { Minus, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { hpLevel, parseInteger } from '../../domain/blocks';
import { hpMinusChange } from '../../domain/sheet';
import { canIncrease } from '../../domain/numbers';
import type { HpData } from '../../domain/types';
import { actions } from '../../data/actions';
import { uk } from '../../strings/uk';
import { BlockFrame, BuildFrame } from './BlockFrame';
import { NumberField } from './NumberField';
import { useSheet } from './sheetContext';
import styles from './Blocks.module.css';

type Props = { hp: HpData };

/**
 * ХП (DESIGN_SYSTEM HitPoints): «−» lowers temp HP first, then current
 * (рішення 17); «+» raises current only, a tap on the
 * number opens the exact value. Never below 0; never above a set max
 * (рішення 11: max 0 = no limit; a lower max lowers current in the same
 * write; temp HP has no limit). HP above 0 resets death saves in the same write.
 */
export function HitPoints({ hp }: Props) {
  const { characterId, mode, track, openSettings, openMove, lit } = useSheet();
  const [exact, setExact] = useState(false);
  const change = (c: Partial<Pick<HpData, 'current' | 'max' | 'temp'>>) =>
    track(actions.changeHp(characterId, hp, c));

  if (mode === 'build') {
    return (
      <BuildFrame
        title={uk.sheet.hp}
        onMove={() => openMove({ kind: 'system', keys: ['hp'] })}
        onSettings={() => openSettings({ kind: 'system', keys: ['hp'] })}
      >
        <div className={styles.fields3}>
          <NumberField label={uk.sheet.hpFields.current} value={hp.current} max={hp.max} onCommit={(current) => change({ current })} />
          <NumberField label={uk.sheet.hpFields.max} value={hp.max} onCommit={(max) => change({ max })} />
          <NumberField label={uk.sheet.hpFields.temp} value={hp.temp} onCommit={(temp) => change({ temp })} />
        </div>
        <p className={styles.note}>{uk.sheet.systemNote}</p>
      </BuildFrame>
    );
  }

  const bar = hpLevel(hp.current, hp.max);
  if (mode === 'read') {
    // Read-only sheet (26): no ± and no exact value, no «видно майстру».
    return (
      <BlockFrame title={uk.sheet.hp} lit={lit?.has('hp')}>
        <div className={styles.hpValue}>
          <p className={styles.hpNumber} aria-label={uk.sheet.hpReadValue(hp.current, hp.max)}>
            <span className={styles.numXl}>{hp.current}</span>
            <small className={styles.hpMax}> / {hp.max}</small>
          </p>
          <p className={styles.hpTemp}>{uk.sheet.hpTemp(hp.temp)}</p>
        </div>
        <div className={`${styles.bar} ${styles[bar.level]}`} role="img" aria-label={uk.dashboard.hpLabel(Math.round(bar.percent))}>
          <i style={{ width: `${bar.percent}%` }} />
        </div>
      </BlockFrame>
    );
  }
  const minus = hpMinusChange(hp);
  return (
    <BlockFrame title={uk.sheet.hp} tags={['visible']}>
      <div className={styles.hpRow}>
        <button
          type="button"
          className={styles.iconButton}
          aria-label={uk.sheet.hpMinus}
          disabled={minus === null}
          onClick={() => minus && change(minus)}
          data-icon
        >
          <Minus aria-hidden="true" />
        </button>
        <div className={styles.hpValue}>
          {exact ? (
            <NumberField
              label={uk.sheet.hpExact}
              value={hp.current}
              max={hp.max}
              // oxlint-disable-next-line jsx-a11y/no-autofocus -- Opened by a tap on the number itself (240).
              autoFocus
              className={styles.hpExact}
              onCommit={(current) => change({ current })}
              onDone={() => setExact(false)}
            />
          ) : (
            <button
              type="button"
              className={styles.hpNumber}
              aria-label={uk.sheet.hpValue(hp.current, hp.max)}
              onClick={() => setExact(true)}
            >
              <span className={styles.numXl}>{hp.current}</span>
              <small className={styles.hpMax}> / {hp.max}</small>
            </button>
          )}
          <TempHp temp={hp.temp} onSave={(temp) => change({ temp })} />
        </div>
        <button
          type="button"
          className={styles.iconButton}
          aria-label={uk.sheet.hpPlus}
          disabled={!canIncrease(hp.current, hp.max)}
          onClick={() => change({ current: hp.current + 1 })}
          data-icon
        >
          <Plus aria-hidden="true" />
        </button>
      </div>
      <div className={`${styles.bar} ${styles[bar.level]}`} aria-hidden="true">
        <i style={{ width: `${bar.percent}%` }} />
      </div>
    </BlockFrame>
  );
}

/**
 * «тимчасові ХП: N» in «Гра» (290): a tap opens its field in the same place.
 * The typed number replaces the old one, the current HP stays. Empty or
 * letters: the error under it, the stored value stays.
 */
function TempHp({ temp, onSave }: { temp: number; onSave: (temp: number) => void }) {
  const id = useId();
  // null: the field is closed.
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const commit = () => {
    if (text === null) return;
    setText(null);
    const n = parseInteger(text);
    const bad = n === null || n < 0;
    setError(bad);
    if (!bad && n !== temp) onSave(n);
  };
  return (
    <>
      {text === null ? (
        <button
          type="button"
          className={styles.hpTempTap}
          aria-label={uk.sheet.hpTempTap(temp)}
          aria-describedby={error ? `${id}-error` : undefined}
          onClick={() => {
            setError(false);
            setText(String(temp));
          }}
        >
          {uk.sheet.hpTemp(temp)}
        </button>
      ) : (
        <label className={`${styles.field} ${styles.hpExact}`} htmlFor={id}>
          <small>{uk.sheet.hpTempField}</small>
          <input
            id={id}
            className={styles.fieldInput}
            inputMode="numeric"
            pattern="[0-9]*"
            enterKeyHint="done"
            autoComplete="off"
            // oxlint-disable-next-line jsx-a11y/no-autofocus -- Opened by a tap on the number itself (240).
            autoFocus
            value={text}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setText(e.target.value.slice(0, 6))}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
              if (e.key === 'Escape') setText(null);
            }}
          />
        </label>
      )}
      {error && (
        <p id={`${id}-error`} className={styles.fieldError} role="alert">
          {uk.sheet.errHpTemp}
        </p>
      )}
    </>
  );
}
