import { describe, expect, it } from 'vitest';
import type { Character } from './types';
import { diffLinked, withCampaignName } from './unlink';

const ch = (id: string, campaignId: string | null, unlinkReason: Character['unlinkReason'] = null) =>
  ({ id, name: `N${id}`, campaignId, unlinkReason }) as Character;

describe('unlink notices (схема 27, сценарій 14)', () => {
  it('UNL-1: a new device remembers links and shows nothing', () => {
    const { next, notices } = diffLinked({}, [ch('a', 'k1'), ch('b', null, 'removed')]);
    expect(notices).toEqual([]);
    expect(next).toEqual({ a: { campaignId: 'k1', campaignName: null } });
  });

  it('UNL-2: a seen link that is gone with a reason gives one notice with the remembered name', () => {
    const prev = { a: { campaignId: 'k1', campaignName: 'Тіні' } };
    const { next, notices } = diffLinked(prev, [ch('a', null, 'campaignDeleted')]);
    expect(notices).toEqual([{ characterId: 'a', characterName: 'Na', campaignName: 'Тіні', reason: 'campaignDeleted' }]);
    expect(next).toEqual({});
    // The next snapshot gives nothing more.
    expect(diffLinked(next, [ch('a', null, 'campaignDeleted')]).notices).toEqual([]);
  });

  it('UNL-3: removed and added back while offline: no notice; a deleted character is forgotten', () => {
    const prev = { a: { campaignId: 'k1', campaignName: 'Тіні' }, b: { campaignId: 'k1', campaignName: 'Тіні' } };
    const { next, notices } = diffLinked(prev, [ch('a', 'k1')]);
    expect(notices).toEqual([]);
    expect(next).toEqual({ a: { campaignId: 'k1', campaignName: 'Тіні' } });
  });

  it('UNL-4: moved to another campaign keeps no old name; without a reason no notice', () => {
    const prev = { a: { campaignId: 'k1', campaignName: 'Тіні' }, b: { campaignId: 'k1', campaignName: 'Тіні' } };
    const { next, notices } = diffLinked(prev, [ch('a', 'k2'), ch('b', null)]);
    expect(notices).toEqual([]);
    expect(next).toEqual({ a: { campaignId: 'k2', campaignName: null } });
  });

  it('UNL-5: the campaign name is remembered for every character in it', () => {
    const linked = { a: { campaignId: 'k1', campaignName: null }, b: { campaignId: 'k2', campaignName: null } };
    const next = withCampaignName(linked, 'k1', 'Тіні');
    expect(next).toEqual({ a: { campaignId: 'k1', campaignName: 'Тіні' }, b: { campaignId: 'k2', campaignName: null } });
    expect(withCampaignName(next, 'k1', 'Тіні')).toBe(next);
  });
});
