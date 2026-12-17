// Unlink notices (spec розд. 18 схема 27, DATA_MODEL сценарій 14): the
// player's device remembers which of their characters were in which
// campaign; a character that this device saw linked and now sees without a
// campaign, with a reason from the master, gets one notice. A new device
// remembers nothing, so it shows nothing (decided 16.12.2026).

import type { Character, UnlinkReason } from './types';

/** Characters this device saw in a campaign: id → campaign and its last known name. */
export type Linked = Record<string, { campaignId: string; campaignName: string | null }>;

export type UnlinkNotice = {
  characterId: string;
  characterName: string;
  campaignName: string | null;
  reason: UnlinkReason;
};

/**
 * Compares the remembered links with the current characters. A character
 * removed and added back while the device was offline is linked again: no
 * notice. A character deleted by the player is forgotten.
 */
export function diffLinked(prev: Linked, characters: Character[]): { next: Linked; notices: UnlinkNotice[] } {
  const next: Linked = {};
  const notices: UnlinkNotice[] = [];
  for (const c of characters) {
    const was = prev[c.id];
    if (c.campaignId !== null) {
      next[c.id] = { campaignId: c.campaignId, campaignName: was?.campaignId === c.campaignId ? was.campaignName : null };
    } else if (was && c.unlinkReason) {
      notices.push({ characterId: c.id, characterName: c.name, campaignName: was.campaignName, reason: c.unlinkReason });
    }
  }
  return { next, notices };
}

/** Remembers the campaign's name (the player cannot read it after the unlink). */
export function withCampaignName(linked: Linked, campaignId: string, name: string): Linked {
  let changed = false;
  const next: Linked = {};
  for (const [id, l] of Object.entries(linked)) {
    if (l.campaignId === campaignId && l.campaignName !== name) {
      next[id] = { ...l, campaignName: name };
      changed = true;
    } else next[id] = l;
  }
  return changed ? next : linked;
}
