import { IconShieldHalf } from '@tabler/icons-react';
import { lockableSystemKeys, signed, type SystemKey } from '../../domain/blocks';
import type { SystemBlocks } from '../../domain/types';
import { actions } from '../../data/actions';
import { uk } from '../../strings/uk';
import { BuildFrame, JustChanged } from './BlockFrame';
import { NumberField } from './NumberField';
import { useSheet } from './sheetContext';
import styles from './Blocks.module.css';

type TileKey = 'ac' | 'initiativeBonus' | 'passivePerception';

const LABEL: Record<TileKey, string> = {
  ac: uk.sheet.ac,
  initiativeBonus: uk.sheet.initiative,
  passivePerception: uk.sheet.passive,
};
const FIELD: Record<TileKey, string> = uk.sheet.tileFields;

type Props = { keys: SystemKey[]; system: SystemBlocks };

/**
 * КЗ · Ініціатива · Пас. уваж. (DESIGN_SYSTEM StatTiles): static system
 * blocks, shown in «Гра», typed in «Збірка». The summary for the master's
 * card is written in the same batch.
 */
export function StatTiles({ keys, system }: Props) {
  const { characterId, mode, track, openSettings, openMove, lit } = useSheet();
  const tiles = keys.filter((k): k is TileKey => k in LABEL);
  const value = (k: TileKey) => system[k].data.value;

  if (mode === 'build') {
    const title = tiles.map((k) => LABEL[k]).join(' · ');
    // The three static tiles share one lock icon: locked when all of them are.
    const lockable = lockableSystemKeys(system, tiles);
    const locked = lockable.length > 0 && lockable.every((k) => system[k].locked);
    return (
      <BuildFrame
        title={title}
        typeName={uk.sheet.typeNames.tiles}
        dashed
        onMove={() => openMove({ kind: 'system', keys: tiles })}
        onSettings={() => openSettings({ kind: 'system', keys: tiles })}
        lock={
          lockable.length > 0
            ? { locked, onToggle: () => track(actions.setSystemLocked(characterId, lockable, !locked)) }
            : undefined
        }
      >
        {locked ? (
          <>
            <div className={styles.fields3}>
              {tiles.map((k) => (
                <p key={k} className={styles.lockedTile}>
                  <span className={styles.caption}>{FIELD[k]}</span>
                  <span className={styles.numMd}>{k === 'initiativeBonus' ? signed(value(k)) : value(k)}</span>
                </p>
              ))}
            </div>
            <p className={styles.note}>{uk.sheet.lockedNote}</p>
          </>
        ) : (
          <div className={styles.fields3}>
            {tiles.map((k) => (
              <NumberField
                key={k}
                label={FIELD[k]}
                value={value(k)}
                signed={k === 'initiativeBonus'}
                onCommit={(v) => track(actions.changeSystemValue(characterId, k, v))}
              />
            ))}
          </div>
        )}
      </BuildFrame>
    );
  }

  return (
    <div className={styles.tiles} style={{ gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))` }}>
      {tiles.map((k) => {
        // Read-only sheet (26): a tile the player has just changed is lit, with the words too.
        const on = mode === 'read' && lit?.has(k);
        return (
          <section key={k} className={`${styles.tile} ${on ? styles.lit : ''}`} aria-label={LABEL[k]}>
            <h2 className={styles.label}>
              {k === 'ac' && <IconShieldHalf aria-hidden="true" stroke={1.75} />}
              <span>{LABEL[k]}</span>
            </h2>
            <p className={styles.numMd}>{k === 'initiativeBonus' ? signed(value(k)) : value(k)}</p>
            {on && <JustChanged />}
          </section>
        );
      })}
    </div>
  );
}
