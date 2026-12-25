import { IconShieldHalf } from '@tabler/icons-react';
import { signed, type SheetItem, type SystemKey } from '../../domain/blocks';
import type { SystemBlocks } from '../../domain/types';
import { actions } from '../../data/actions';
import { uk } from '../../strings/uk';
import { BuildFrame, JustChanged } from './BlockFrame';
import { readProficiency } from '../../domain/proficiency';
import { readSpeed, speedNumber, speedUnit } from '../../domain/speed';
import { NumberField } from './NumberField';
import { ProficiencyField, SpeedField } from './OptionalNumberField';
import { systemTitle } from './systemTitles';
import { useSheet } from './sheetContext';
import styles from './Blocks.module.css';

type NumberKey = 'ac' | 'initiativeBonus' | 'passivePerception';
type TileKey = NumberKey | 'speed' | 'proficiencyBonus';

const LABEL: Record<TileKey, string> = {
  ac: uk.sheet.ac,
  initiativeBonus: uk.sheet.initiative,
  passivePerception: uk.sheet.passive,
  speed: uk.sheet.speed,
  proficiencyBonus: uk.sheet.proficiency,
};
const FIELD: Record<NumberKey, string> = uk.sheet.tileFields;

type Props = { keys: SystemKey[]; system: SystemBlocks; items: SheetItem[] };

const SHORT: Record<TileKey, string> = uk.sheet.tileShort;

/**
 * КЗ · Ініціатива · Пас. уваж. · Швидкість · Майст. (DESIGN_SYSTEM StatTiles): static system
 * blocks, shown in «Гра», typed in «Збірка». The summary for the master's
 * card is written in the same batch. Four or five in a row have short labels (217);
 * five stand 3 + 2 where they do not fit (293). «Бонус майстерності» next
 * to any other tile is short: its full name is wider than half a phone.
 */
export function StatTiles({ keys, system, items }: Props) {
  const { characterId, distanceUnit, mode, track, openSettings, openMove, lit } = useSheet();
  const tiles = keys.filter((k): k is TileKey => k in LABEL);
  const value = (k: NumberKey) => system[k].data.value;
  const speed = readSpeed(system.speed?.data?.value);
  const bonus = readProficiency(system.proficiencyBonus?.data?.value);
  // One line: the number and a smaller unit (277).
  const speedShown = speed === null ? '—' : (
    <>
      {speedNumber(speed)}
      <small className={styles.unit}> {speedUnit(distanceUnit)}</small>
    </>
  );
  const shown = (k: TileKey) => {
    if (k === 'speed') return speedShown;
    if (k === 'proficiencyBonus') return bonus === null ? '—' : signed(bonus);
    return k === 'initiativeBonus' ? signed(value(k)) : value(k);
  };
  // An older sheet: the first value creates the block where it is shown.
  const create = (key: 'speed' | 'proficiencyBonus') => {
    const place = items.find((i) => i.kind === 'system' && i.key === key);
    return place?.kind === 'system' && place.absent ? { tabId: place.absent, order: place.order } : undefined;
  };

  if (mode === 'build') {
    const title = systemTitle(tiles);
    return (
      <BuildFrame
        title={title}
        dashed
        onMove={() => openMove({ kind: 'system', keys: tiles })}
        onSettings={() => openSettings({ kind: 'system', keys: tiles })}
      >
        <div className={tiles.length >= 4 ? styles.fields2 : styles.fields3}>
          {tiles.map((k) =>
            k === 'speed' ? (
              <SpeedField key={k} value={speed} unit={distanceUnit} onCommit={(v) => track(actions.changeSpeed(characterId, v, create(k)))} />
            ) : k === 'proficiencyBonus' ? (
              <ProficiencyField key={k} value={bonus} onCommit={(v) => track(actions.changeProficiency(characterId, v, create(k)))} />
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

  // Equal tiles; one whose number or caption needs more takes a little from the others (277).
  const five = tiles.length === 5;
  const columns = five ? undefined : `repeat(${tiles.length}, minmax(min-content, 1fr))`;
  const row = (
    <div className={`${styles.tiles} ${five ? styles.tiles5 : ''}`} style={{ gridTemplateColumns: columns }}>
      {tiles.map((k) => {
        // Read-only sheet (26): a tile the player has just changed is lit, with the words too.
        const on = mode === 'read' && lit?.has(k);
        return (
          <section key={k} className={`${styles.tile} ${on ? styles.lit : ''}`} aria-label={k === 'speed' && speed === null ? uk.sheet.speedEmpty : LABEL[k]}>
            <h2 className={styles.label} aria-label={LABEL[k]}>
              {k === 'ac' && <IconShieldHalf aria-hidden="true" stroke={1.75} />}
              <span>{tiles.length >= 4 || (k === 'proficiencyBonus' && tiles.length > 1) ? SHORT[k] : LABEL[k]}</span>
            </h2>
            <p className={styles.numMd}>{shown(k)}</p>
            {on && <JustChanged />}
          </section>
        );
      })}
    </div>
  );
  return five ? <div className={styles.tilesBox}>{row}</div> : row;
}
