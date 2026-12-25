// Read-only sheet of the master (scheme 26, spec розд. 18). Pure logic: which
// blocks the player has just changed, which tabs the master sees.

import { sheetTabs, withoutUnsetBonus, type TabView } from './blocks';
import { isEmptySpells } from './spells';
import type { PublicSheet } from './types';
import { isEmptyWeapons } from './weapons';

/** Key of the death saves in the highlight map (they live inside `hp.data`). */
export const DEATH_SAVES_KEY = 'deathSaves';

/**
 * JSON with object keys sorted: the same values give the same text whatever
 * order the fields arrive in (the server, the device cache). Lists keep their order.
 */
export function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  );
}

/**
 * One signature per block the master sees: a system key, `deathSaves`, or a
 * regular block id. A block whose signature changes has been changed by the
 * player. Order and tab are left out: moving a block is not a change of its
 * values; nor is the order of fields (`stableJson`).
 */
export function blockSignatures(pub: PublicSheet): Record<string, string> {
  const out: Record<string, string> = {};
  const system = pub.system as Partial<PublicSheet['system']>;
  // The first value of a sheet made before 0.5 (speed) or 0.10.4 (the bonus) is a change too.
  if (!system.speed) out.speed = stableJson({ value: null });
  if (!system.proficiencyBonus) out.proficiencyBonus = stableJson({ value: null });
  for (const [key, block] of Object.entries(system)) {
    if (!block) continue;
    if (key === 'hp') {
      const { deathSaves, ...hp } = (block.data ?? {}) as { deathSaves?: unknown };
      out.hp = stableJson(hp);
      out[DEATH_SAVES_KEY] = stableJson(deathSaves ?? null);
    } else out[key] = stableJson(block.data ?? null);
  }
  for (const tab of Object.values(pub.tabs)) {
    for (const [id, raw] of Object.entries((tab?.blocks ?? {}) as Record<string, unknown>)) {
      const b = (raw ?? {}) as Record<string, unknown>;
      out[id] = stableJson([b.title, b.type, b.mode, b.data]);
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
 * a tab with nothing to show is absent, not empty (spec розд. 18). «Закляття»
 * without a spell and «Зброя» without a weapon are nothing to show (spec/spells.md
 * «Майстер», spec/weapons.md «Майстер і копія»).
 */
export function readTabs(pub: PublicSheet): TabView[] {
  return withoutUnsetBonus(sheetTabs(pub, null), pub)
    .map((t) => ({ ...t, items: t.items.filter((i) => i.kind === 'system' || !(isEmptySpells(i.block) || isEmptyWeapons(i.block))) }))
    .filter((t) => t.items.length > 0);
}
