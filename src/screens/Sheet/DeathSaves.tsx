import { IconActivityHeartbeat } from '@tabler/icons-react';
import type { HpData } from '../../domain/types';
import { actions } from '../../data/actions';
import { uk } from '../../strings/uk';
import { BlockFrame } from './BlockFrame';
import { useSheet } from './sheetContext';
import styles from './Blocks.module.css';

type Props = { hp: HpData; /** Read-only sheet: just changed by the player. */ lit?: boolean };

/**
 * Смерть-рятунки (DESIGN_SYSTEM DeathSaves): only at 0 HP. A tap on the
 * n-th circle sets n marks; a tap on the last marked one takes it back.
 */
export function DeathSaves({ hp, lit }: Props) {
  const { characterId, mode, track } = useSheet();
  const readOnly = mode === 'read';
  const ds = hp.deathSaves;
  const set = (row: 'successes' | 'failures', i: number) => {
    const n = ds[row] === i ? i - 1 : i;
    track(actions.changeDeathSaves(characterId, { ...ds, [row]: n }));
  };

  const row = (key: 'successes' | 'failures', title: string, cls: string | undefined) => (
    <div className={styles.dsRow} role="group" aria-label={`${title}: ${ds[key]} з 3`}>
      <span>{title}</span>
      <span className={styles.pips}>
        {[1, 2, 3].map((i) => {
          const cn = `${styles.pip} ${cls ?? ''} ${ds[key] >= i ? styles.on : ''}`;
          // Read-only sheet (26): shown only, the group label gives the count.
          if (readOnly)
            return (
              <span key={i} className={cn} aria-hidden="true">
                <i />
              </span>
            );
          return (
            <button
              key={i}
              type="button"
              className={cn}
              aria-label={uk.sheet.pip(title, i)}
              aria-pressed={ds[key] >= i}
              onClick={() => set(key, i)}
            >
              <i aria-hidden="true" />
            </button>
          );
        })}
      </span>
    </div>
  );

  return (
    <BlockFrame
      title={uk.sheet.deathSaves}
      danger
      lit={lit}
      icon={<IconActivityHeartbeat aria-hidden="true" stroke={1.75} />}
      aside={<span className={styles.tag}>{uk.sheet.deathTag}</span>}
    >
      {row('successes', uk.sheet.successes, styles.ok)}
      {row('failures', uk.sheet.failures, styles.fail)}
    </BlockFrame>
  );
}
