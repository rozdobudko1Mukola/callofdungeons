import { conditionsData, type Unit } from '../../domain/blocks';
import type { SystemBlocks } from '../../domain/types';
import { Conditions } from './Conditions';
import { HitPoints } from './HitPoints';
import { RegularBlock } from './RegularBlock';
import { StatTiles } from './StatTiles';
import { systemTitle } from './systemTitles';

/** One unit of a tab: a regular block, a system block or the row of tiles. */
export function UnitView({ unit, system }: { unit: Unit; system: SystemBlocks }) {
  const { row } = unit;
  if (row.kind === 'tiles') return <StatTiles keys={row.keys} system={system} items={unit.items} />;
  if (row.kind === 'block') return <RegularBlock block={row.block} blockRef={row.ref} />;
  if (row.key === 'hp') return system.hp?.data ? <HitPoints hp={system.hp.data} /> : null;
  if (row.key === 'conditions') return <Conditions data={conditionsData(system)} />;
  return null;
}

/** Title of a unit as the move menu and the announcements say it («КЗ · Ініціатива · Пас. уваж.» for the tiles). */
export function unitTitle(unit: Unit): string {
  const { row } = unit;
  if (row.kind === 'block') return row.block.title;
  return systemTitle(row.kind === 'tiles' ? row.keys : [row.key]);
}
