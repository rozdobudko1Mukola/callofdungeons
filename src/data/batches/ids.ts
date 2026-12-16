/** `memberships/{campaignId}_{uid}` (DATA_MODEL розд. 3). */
export function membershipId(campaignId: string, uid: string): string {
  return `${campaignId}_${uid}`;
}
