import { describe, expect, it } from 'vitest';
import { creatureData } from './bestiary';
import { backupCreatures, campaignBackupFile, campaignBackupFileV1 } from '../test/campaignBackupFixture';
import { CAMPAIGN_BACKUP_FORMAT, campaignBackupFileName, readCampaignBackup } from './campaignBackup';
import { makeBackup } from './backup';
import { newPublicSheet } from './sheet';

const plan = (raw: string) => {
  const r = readCampaignBackup(raw);
  if (!r.ok) throw new Error(r.reason);
  return r.plan;
};
const reason = (raw: string) => {
  const r = readCampaignBackup(raw);
  return r.ok ? 'ok' : r.reason;
};

describe('campaign copy (decision 131)', () => {
  it('CB-01: the file holds format, settings, descriptions, combat, roster and applied states', () => {
    const f = JSON.parse(campaignBackupFile());
    expect(f.format).toBe(CAMPAIGN_BACKUP_FORMAT);
    expect(f.formatVersion).toBe(2);
    expect(f.bestiary).toEqual(backupCreatures);
    expect(f.combat.participants.n1).toMatchObject({ creatureId: 'srd-goblin', speed: '6 м' });
    expect(f.campaign).toEqual({
      name: 'Загублені копальні',
      settings: {
        distanceUnit: 'ft',
        weightUnit: 'lb',
        conditions: ['Виснаження', 'Отруєний', 'Натхненний'],
        conditionDescriptions: { Натхненний: 'Перевага на\nодин кидок' },
      },
    });
    expect(Object.keys(f.combat.participants)).toEqual(['p_u2', 'n1', 'p_u3', 'n2']);
    expect(f.combat.out).toEqual({ u3: true });
    expect(f.roster).toHaveLength(2);
    expect(f.appliedStates).toEqual([{ character: 'Арін', state: 'Натхненний' }]);
  });

  it('CB-02: restore keeps name, units, states with descriptions; combat has NPCs only, the turn moves off a player', () => {
    const p = plan(campaignBackupFile());
    expect(p).toMatchObject({ name: 'Загублені копальні', distanceUnit: 'ft', weightUnit: 'lb', roster: ['Арін', 'Лілея'] });
    expect(p.conditions).toEqual({
      conditions: ['Виснаження', 'Отруєний', 'Натхненний'],
      descriptions: { Натхненний: 'Перевага на\nодин кидок' },
    });
    expect(p.combat?.round).toBe(3);
    expect(Object.keys(p.combat!.participants)).toEqual(['n1', 'n2']);
    expect(p.combat?.turn).toBe('n1');
    expect(p.combat!.participants.n2).toMatchObject({ kind: 'npc', name: 'Корчмар', notes: 'Ховається за бочками', hp: 7 });
  });

  it('a turn on an NPC stays; a combat of players only is no combat', () => {
    expect(plan(campaignBackupFile((f) => (f.combat.turn = 'n2'))).combat?.turn).toBe('n2');
    const onlyPlayers = campaignBackupFile((f) => {
      delete f.combat.participants.n1;
      delete f.combat.participants.n2;
    });
    expect(plan(onlyPlayers).combat).toBeNull();
    expect(plan(campaignBackupFile((f) => (f.combat = null))).combat).toBeNull();
  });

  it('CB-04: a character copy is told apart; anything else is broken', () => {
    const character = JSON.stringify(makeBackup({ name: 'Арін', className: '', level: 1, race: '' }, newPublicSheet(), null));
    expect(reason(character)).toBe('character');
    expect(reason('{"hello":1}')).toBe('bad');
    expect(reason('not json')).toBe('bad');
    expect(reason('[]')).toBe('bad');
  });

  it('a newer format version: its own reason', () => {
    expect(reason(campaignBackupFile((f) => (f.formatVersion = 3)))).toBe('newer');
  });

  it('CB-05: limits as the rules: 31 states, a repeat, a long description or name, a description of no state', () => {
    const states = Array.from({ length: 31 }, (_, i) => `Стан ${i + 1}`);
    expect(reason(campaignBackupFile((f) => (f.campaign.settings.conditions = states)))).toBe('bad');
    expect(
      reason(
        campaignBackupFile((f) => {
          f.campaign.settings.conditions = states.slice(0, 30);
          f.campaign.settings.conditionDescriptions = { 'Стан 30': 'Опис' };
        }),
      ),
    ).toBe('ok');
    expect(reason(campaignBackupFile((f) => f.campaign.settings.conditions.push('отруєний')))).toBe('bad');
    expect(reason(campaignBackupFile((f) => (f.campaign.settings.conditionDescriptions.Натхненний = 'х'.repeat(501))))).toBe('bad');
    expect(reason(campaignBackupFile((f) => (f.campaign.settings.conditionDescriptions.Сліпий = 'Нічого не бачить')))).toBe('bad');
    expect(reason(campaignBackupFile((f) => (f.campaign.name = 'К'.repeat(61))))).toBe('bad');
    expect(reason(campaignBackupFile((f) => (f.campaign.name = ' ')))).toBe('bad');
    expect(reason(campaignBackupFile((f) => (f.campaign.settings.distanceUnit = 'km')))).toBe('bad');
  });

  it('a broken NPC or a round out of range breaks the file', () => {
    expect(reason(campaignBackupFile((f) => (f.combat.participants.n1.hp = -1)))).toBe('bad');
    expect(reason(campaignBackupFile((f) => (f.combat.participants.n1.kind = 'boss')))).toBe('bad');
    expect(reason(campaignBackupFile((f) => (f.combat.round = 0)))).toBe('bad');
    expect(reason(campaignBackupFile((f) => (f.combat.participants['bad id!'] = f.combat.participants.n1)))).toBe('bad');
  });

  it('an empty description is dropped', () => {
    expect(plan(campaignBackupFile((f) => (f.campaign.settings.conditionDescriptions.Натхненний = ''))).conditions.descriptions).toEqual(
      {},
    );
  });

  it('BB-01: every creature with its id, all fields and notes; NPCs keep creatureId and speed', () => {
    const p = plan(campaignBackupFile());
    expect(p.creatures.map((c) => ({ id: c.id, ...creatureData(c) }))).toEqual(backupCreatures);
    expect(p.combat!.participants.n1).toMatchObject({ creatureId: 'srd-goblin', speed: '6 м' });
    expect(p.combat!.participants.n2).not.toHaveProperty('creatureId');
  });

  it('BB-05: a file of version 1 is restored without creatures', () => {
    const p = plan(campaignBackupFileV1());
    expect(p.creatures).toEqual([]);
    expect(Object.keys(p.combat!.participants)).toEqual(['n1', 'n2']);
  });

  it.each<[string, (f: any) => void]>([
    ['a name of 41 letters', (f) => (f.bestiary[1].name = 'я'.repeat(41))],
    ['no name', (f) => delete f.bestiary[1].name],
    ['hpMax in words', (f) => (f.bestiary[0].hpMax = 'сім')],
    ['ac 1000', (f) => (f.bestiary[0].ac = 1000)],
    ['five abilities', (f) => f.bestiary[0].abilities.pop()],
    ['a long ability', (f) => (f.bestiary[0].abilities[0] = 'я'.repeat(13))],
    ['actions of 5001', (f) => (f.bestiary[0].actions = 'я'.repeat(5001))],
    ['notes not a text', (f) => (f.bestiary[0].notes = 5)],
    ['the same id twice', (f) => (f.bestiary[1].id = 'c-full')],
    ['an id with a slash', (f) => (f.bestiary[1].id = 'a/b')],
    ['no bestiary in version 2', (f) => delete f.bestiary],
    ['a long speed of an NPC', (f) => (f.combat.participants.n1.speed = 'я'.repeat(101))],
  ])('BB-06: %s breaks the whole file', (_, edit) => {
    expect(reason(campaignBackupFile(edit))).toBe('bad');
  });

  it('file name from the campaign name and the date', () => {
    expect(campaignBackupFileName('Загублені копальні', new Date(2026, 11, 18))).toMatch(/^kampaniia-.+-2026-12-18\.json$/);
  });
});
