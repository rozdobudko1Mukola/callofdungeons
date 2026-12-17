// Read-only sheet of the master (scheme 26, spec розд. 18). Pure logic: which
// blocks the player has just changed, which tabs the master sees.

import { sheetTabs, type TabView } from './blocks';
import type { PublicSheet } from './types';

/** Key of the death saves in the highlight map (they live inside `hp.data`). */
export const DEATH_SAVES_KEY = 'deathSaves';

/**
 * One signature per block the master sees: a system key, `deathSaves`, or a
 * regular block id. A block whose signature changes has been changed by the
 * player. Order and tab are left out: moving a block is not a change of its
 * values.
 */
export function blockSignatures(pub: PublicSheet): Record<string, string> {
  const out: Record<string, string> = {};
  const system = pub.system as Partial<PublicSheet['system']>;
  for (const [key, block] of Object.entries(system)) {
    if (!block) continue;
    if (key === 'hp') {
      const { deathSaves, ...hp } = (block.data ?? {}) as { deathSaves?: unknown };
      out.hp = JSON.stringify(hp);
      out[DEATH_SAVES_KEY] = JSON.stringify(deathSaves ?? null);
    } else out[key] = JSON.stringify(block.data ?? null);
  }
  for (const tab of Object.values(pub.tabs)) {
    for (const [id, raw] of Object.entries((tab?.blocks ?? {}) as Record<string, unknown>)) {
      const b = (raw ?? {}) as Record<string, unknown>;
      out[id] = JSON.stringify([b.title, b.type, b.mode, b.data]);
    }
  }
  return out;
}

/**
 * Keys whose signature differs from the one seen before. A key seen for the
 * first time (opening the sheet, a block shown again by the player) is not a
 * change. Updates `seen`.
 */
export function changedKeys(seen: Map<string, string>, current: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [key, sig] of Object.entries(current)) {
    const before = seen.get(key);
    if (before !== undefined && before !== sig) out.push(key);
    seen.set(key, sig);
  }
  return out;
}

/**
 * Tabs of the read-only sheet: only the public part, and without empty tabs.
 * Hidden blocks never reach the master's device (they are in `sheet/private`);
 * a tab with nothing to show is absent, not empty (spec розд. 18).
 */
export function readTabs(pub: PublicSheet): TabView[] {
  return sheetTabs(pub, null).filter((t) => t.items.length > 0);
}
