import type { SystemKey } from '../../domain/blocks';
import { uk } from '../../strings/uk';

const t = uk.sheet;

const TITLES: Record<SystemKey, string> = {
  hp: t.hp,
  ac: t.ac,
  initiativeBonus: t.initiative,
  passivePerception: t.passive,
  speed: t.speed,
  proficiencyBonus: t.proficiency,
  conditions: t.conditions,
};

/**
 * Title of a system block or of the row of tiles. Five tiles have the short
 * names of the tiles themselves («КЗ · Ініц. · Пас. ув. · Швидк. · Майст.»):
 * the full ones do not fit in the two lines of the header in a 320 px column.
 */
export function systemTitle(keys: readonly SystemKey[]): string {
  const short: Partial<Record<SystemKey, string>> = keys.length > 4 ? t.tileShort : {};
  return keys.map((k) => short[k] ?? TITLES[k]).join(' · ');
}
