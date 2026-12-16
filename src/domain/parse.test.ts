import { describe, expect, it } from 'vitest';
import { parseCampaign, parseCharacter, parseMembership, toTime } from './parse';

describe('reading documents', () => {
  it('PARSE-1: Firestore timestamps become dates; pending server time is null', () => {
    const d = new Date('2026-12-16T10:00:00Z');
    expect(toTime({ toDate: () => d })).toBe(d);
    expect(toTime(null)).toBeNull();
  });

  it('PARSE-2: character without campaign has null campaignId and unlinkReason', () => {
    const c = parseCharacter('c1', { ownerUid: 'u1', campaignId: null, unlinkReason: null, name: 'Арін', level: 3 });
    expect(c).toMatchObject({ id: 'c1', campaignId: null, unlinkReason: null, name: 'Арін', level: 3, className: '' });
    expect(c.summary).toEqual({ hp: 0, hpMax: 0, ac: 0, passivePerception: 0, initiativeBonus: 0 });
  });

  it('PARSE-3: unknown unlink reason and units fall back safely', () => {
    expect(parseCharacter('c1', { unlinkReason: 'weird' }).unlinkReason).toBeNull();
    const k = parseCampaign('k1', { name: 'Тіні', settings: { distanceUnit: 'ft', weightUnit: 'x' } });
    expect(k.settings.distanceUnit).toBe('ft');
    expect(k.settings.weightUnit).toBe('kg');
    expect(k.settings.abilityNames).toHaveLength(6);
  });

  it('PARSE-4: master membership has no character', () => {
    expect(parseMembership('k1_u1', { campaignId: 'k1', uid: 'u1', role: 'master', characterId: null })).toMatchObject({
      role: 'master',
      characterId: null,
    });
  });
});
