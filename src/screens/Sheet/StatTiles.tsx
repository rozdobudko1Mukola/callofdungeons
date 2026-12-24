import { IconShieldHalf } from '@tabler/icons-react';
import { signed, type SheetItem, type SystemKey } from '../../domain/blocks';
import type { SystemBlocks } from '../../domain/types';
import { actions } from '../../data/actions';
import { uk } from '../../strings/uk';
import { BuildFrame, JustChanged } from './BlockFrame';
import { readSpeed, speedNumber, speedUnit } from '../../domain/speed';
import { NumberField } from './NumberField';
import { SpeedField } from './SpeedField';
import { useSheet } from './sheetContext';
import styles from './Blocks.module.css';

type NumberKey = 'ac' | 'initiativeBonus' | 'passivePerception';
type TileKey = NumberKey | 'speed';

const LABEL: Record<TileKey, string> = {
  ac: uk.sheet.ac,
  initiativeBonus: uk.sheet.initiative,
  passivePerception: uk.sheet.passive,
  speed: uk.sheet.speed,
};
const FIELD: Record<NumberKey, string> = uk.sheet.tileFields;

type Props = { keys: SystemKey[]; system: SystemBlocks; items: SheetItem[] };

const SHORT: Record<TileKey, string> = uk.sheet.tileShort;

/**
 * КЗ · Ініціатива · Пас. уваж. · Швидкість (DESIGN_SYSTEM StatTiles): static system
 * blocks, shown in «Гра», typed in «Збірка». The summary for the master's
 * card is written in the same batch. Four in a row have short labels (217).
 */
export function StatTiles({ keys, system, items }: Props) {
  const { characterId, distanceUnit, mode, track, openSettings, openMove, lit } = useSheet();
  const tiles = keys.filter((k): k is TileKey => k in LABEL);
  const value = (k: NumberKey) => system[k].data.value;
  const speed = readSpeed(system.speed?.data?.value);
  // One line: the number and a smaller unit (277).
  const speedShown = speed === null ? '—' : (
    <>
      {speedNumber(speed)}
      <small className={styles.unit}> {speedUnit(distanceUnit)}</small>
    </>
  );
  const shown = (k: TileKey) =>
    k === 'speed' ? speedShown : k === 'initiativeBonus' ? signed(value(k)) : value(k);
  // A sheet made before 0.5: the first value creates the block where it is shown.
  const place = items.find((i) => i.kind === 'system' && i.key === 'speed');
  const create = place?.kind === 'system' && place.absent ? { tabId: place.absent, order: place.order } : undefined;

  if (mode === 'build') {
    const title = tiles.map((k) => LABEL[k]).join(' · ');
    return (
      <BuildFrame
        title={title}
        dashed
        onMove={() => openMove({ kind: 'system', keys: tiles })}
        onSettings={() => openSettings({ kind: 'system', keys: tiles })}
      >
        <div className={tiles.length === 4 ? styles.fields2 : styles.fields3}>
          {tiles.map((k) =>
            k === 'speed' ? (
              <SpeedField key={k} value={speed} unit={distanceUnit} onCommit={(v) => track(actions.changeSpeed(characterId, v, create))} />
            ) : (
            <NumberField
              key={k}
              label={FIELD[k]}
              value={value(k)}
              signed={k === 'initiativeBonus'}
              onCommit={(v) => track(actions.changeSystemValue(characterId, k, v))}
            />
            ),
          )}
        </div>
      </BuildFrame>
    );
  }

  // The speed is never broken or cut: its tile takes a little from the others when it must (277).
  const columns = tiles.map((k) => `minmax(${k === 'speed' ? 'min-content' : '0'}, 1fr)`).join(' ');
  return (
    <div className={styles.tiles} style={{ gridTemplateColumns: columns }}>
      {tiles.map((k) => {
        // Read-only sheet (26): a tile the player has just changed is lit, with the words too.
        const on = mode === 'read' && lit?.has(k);
        return (
          <section key={k} className={`${styles.tile} ${on ? styles.lit : ''}`} aria-label={k === 'speed' && speed === null ? uk.sheet.speedEmpty : LABEL[k]}>
            <h2 className={styles.label} aria-label={LABEL[k]}>
              {k === 'ac' && <IconShieldHalf aria-hidden="true" stroke={1.75} />}
              <span>{tiles.length === 4 ? SHORT[k] : LABEL[k]}</span>
            </h2>
            <p className={styles.numMd}>{shown(k)}</p>
            {on && <JustChanged />}
          </section>
        );
      })}
    </div>
  );
}
