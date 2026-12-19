// A campaign copy as CB-01 saves it: two players, custom descriptions, a combat.
import { makeCampaignBackup } from '../domain/campaignBackup';
import type { Combat } from '../domain/combat';

export const backupSavedAt = new Date(2026, 11, 18, 20, 15);

const npc = (id: string, order: number, name: string) => ({
  kind: 'npc' as const,
  id,
  order,
  initiative: 12,
  name,
  hp: 7,
  hpMax: 7,
  ac: 15,
  conditions: { items: ['Отруєний'], exhaustion: 0 },
  notes: 'Ховається за бочками',
  group: null,
  groupIndex: null,
});

export const backupCombat: Combat = {
  phase: 'active',
  round: 3,
  turn: 'p_u2',
  entries: [
    { kind: 'player', id: 'p_u2', uid: 'u2', order: 1, initiative: 18 },
    npc('n1', 2, 'Гоблін'),
    { kind: 'player', id: 'p_u3', uid: 'u3', order: 3, initiative: 9 },
    npc('n2', 4, 'Корчмар'),
  ],
  out: ['u3'],
};

export function campaignBackupFile(edit?: (f: any) => void): string {
  const f = JSON.parse(
    JSON.stringify(
      makeCampaignBackup({
        name: 'Загублені копальні',
        distanceUnit: 'ft',
        weightUnit: 'lb',
        conditions: { conditions: ['Виснаження', 'Отруєний', 'Натхненний'], descriptions: { Натхненний: 'Перевага на\nодин кидок' } },
        combat: backupCombat,
        roster: [
          { name: 'Арін', player: 'Мукола', className: 'Паладин', level: 3 },
          { name: 'Лілея', player: 'Оля', className: 'Друїд', level: 2 },
        ],
        appliedStates: [{ character: 'Арін', state: 'Натхненний' }],
        now: backupSavedAt,
      }),
    ),
  );
  edit?.(f);
  return JSON.stringify(f);
}
