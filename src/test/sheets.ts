import { newPublicSheet } from '../domain/sheet';
import type { PublicSheet } from '../domain/types';

/**
 * A sheet as made before 0.8, without «Зброя»: the tests of places, columns and
 * tabs count the blocks of «Основна», whatever a new character gets later.
 */
export function sheetBefore08(newId?: () => string): PublicSheet {
  const pub = newPublicSheet(newId);
  const { blocks } = pub.tabs.combat!;
  for (const [id, b] of Object.entries(blocks)) if (b.type === 'weapons') delete blocks[id];
  return pub;
}
