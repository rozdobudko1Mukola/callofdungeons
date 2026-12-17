import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import { hpLevel } from '../../domain/blocks';
import type { HpData } from '../../domain/types';
import { actions } from '../../data/actions';
import { uk } from '../../strings/uk';
import { BlockFrame, BuildFrame } from './BlockFrame';
import { NumberField } from './NumberField';
import { useSheet } from './sheetContext';
import styles from './Blocks.module.css';

type Props = { hp: HpData };

/**
 * ХП (DESIGN_SYSTEM HitPoints): ± change the current HP by 1, a tap on the
 * number opens the exact value. Never below 0; no upper limit (no formulas:
 * the player decides). HP above 0 resets death saves in the same write.
 */
export function HitPoints({ hp }: Props) {
  const { characterId, mode, track, openSettings, openMove } = useSheet();
  const [exact, setExact] = useState(false);
  const change = (c: Partial<Pick<HpData, 'current' | 'max' | 'temp'>>) =>
    track(actions.changeHp(characterId, hp, c));

  if (mode === 'build') {
    return (
      <BuildFrame
        title={uk.sheet.hp}
        typeName={uk.sheet.typeNames.hp}
        onMove={() => openMove({ kind: 'system', keys: ['hp'] })}
        onSettings={() => openSettings({ kind: 'system', keys: ['hp'] })}
      >
        <div className={styles.fields3}>
          <NumberField label={uk.sheet.hpFields.current} value={hp.current} min={0} onCommit={(current) => change({ current })} />
          <NumberField label={uk.sheet.hpFields.max} value={hp.max} min={0} onCommit={(max) => change({ max })} />
          <NumberField label={uk.sheet.hpFields.temp} value={hp.temp} min={0} onCommit={(temp) => change({ temp })} />
        </div>
        <p className={styles.note}>{uk.sheet.systemNote}</p>
      </BuildFrame>
    );
  }

  const bar = hpLevel(hp.current, hp.max);
  return (
    <BlockFrame title={uk.sheet.hp} tags={['visible']}>
      <div className={styles.hpRow}>
        <button
          type="button"
          className={styles.iconButton}
          aria-label={uk.sheet.hpMinus}
          disabled={hp.current <= 0}
          onClick={() => change({ current: hp.current - 1 })}
        >
          <Minus aria-hidden="true" />
        </button>
        <div className={styles.hpValue}>
          {exact ? (
            <NumberField
              label={uk.sheet.hpExact}
              value={hp.current}
              min={0}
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
          <p className={styles.hpTemp}>{uk.sheet.hpTemp(hp.temp)}</p>
        </div>
        <button
          type="button"
          className={styles.iconButton}
          aria-label={uk.sheet.hpPlus}
          onClick={() => change({ current: hp.current + 1 })}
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
