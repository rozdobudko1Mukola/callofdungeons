// Self-unlink from a deleted campaign (0.4.1, decision 187, DATA_MODEL
// сценарій 6a): when to try and how often. The rules decide whether the
// campaign is really gone; a refused attempt is silent.

import { actions } from './actions';
import type { DocState } from './hooks';

const codeOf = (error: unknown) => (error as { code?: unknown } | null)?.code;

/**
 * The server says the campaign cannot be read. While the membership is still
 * there the rules let the player read, so the answer is «no document»;
 * without it the read is denied, and «deleted» looks like «no access».
 */
export function maybeDeleted(campaign: DocState<unknown>): boolean {
  if (campaign.status === 'missing') return !campaign.fromCache;
  return campaign.status === 'error' && codeOf(campaign.error) === 'permission-denied';
}

/** Tried in this app start: a refused attempt is not repeated until the next one. */
const tried = new Set<string>();

export async function trySelfUnlink(p: { uid: string; campaignId: string; characterId: string }): Promise<void> {
  const key = `${p.characterId}/${p.campaignId}`;
  if (tried.has(key)) return;
  tried.add(key);
  try {
    await actions.unlinkFromDeletedCampaign(p);
  } catch (error) {
    // No answer from the server (the network dropped): try again when it is back.
    if (codeOf(error) !== 'permission-denied') tried.delete(key);
  }
}
